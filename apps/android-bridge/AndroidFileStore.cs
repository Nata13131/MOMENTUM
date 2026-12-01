using Android.Content;
using Android.Database;
using Android.OS;
using Android.Provider;
using Android.Webkit;
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
using AndroidUri = Android.Net.Uri;

namespace Momentum.AndroidBridge;

public sealed class AndroidFileStore
{
    public string RootDirectory { get; }
    public string IncomingDirectory { get; }
    public string OutgoingDirectory { get; }

    public AndroidFileStore(Context context)
    {
        var externalRoot = context.GetExternalFilesDir(null)?.AbsolutePath;
        var appRoot = !string.IsNullOrWhiteSpace(externalRoot)
            ? externalRoot
            : context.FilesDir?.AbsolutePath;

        if (string.IsNullOrWhiteSpace(appRoot))
            throw new InvalidOperationException("Android не предоставил каталог файлов приложения.");

        RootDirectory = Path.Combine(appRoot, "momentum-bridge");
        IncomingDirectory = Path.Combine(RootDirectory, "incoming");
        OutgoingDirectory = Path.Combine(RootDirectory, "outgoing");
    }

    public void EnsureDirectories()
    {
        Directory.CreateDirectory(IncomingDirectory);
        Directory.CreateDirectory(OutgoingDirectory);
    }

    public IReadOnlyList<FileInfo> GetIncomingFiles()
    {
        EnsureDirectories();
        return new DirectoryInfo(IncomingDirectory)
            .EnumerateFiles()
            .OrderByDescending(file => file.LastWriteTimeUtc)
            .ToList();
    }

    public IReadOnlyList<FileInfo> GetOutgoingFiles()
    {
        EnsureDirectories();
        return new DirectoryInfo(OutgoingDirectory)
            .EnumerateFiles()
            .OrderByDescending(file => file.LastWriteTimeUtc)
            .ToList();
    }

    public async Task<FileInfo> CopyIncomingAsync(ContentResolver resolver, AndroidUri uri)
    {
        EnsureDirectories();

        var mimeType = resolver.GetType(uri) ?? "application/octet-stream";
        var originalName = TryGetDisplayName(resolver, uri);
        if (string.IsNullOrWhiteSpace(originalName))
            originalName = uri.LastPathSegment;

        var safeName = SanitizeFileName(originalName, mimeType);
        var destination = Path.Combine(
            IncomingDirectory,
            $"{DateTime.UtcNow:yyyyMMdd-HHmmss-fff}_{Guid.NewGuid():N}_{safeName}");

        try
        {
            using var input = resolver.OpenInputStream(uri)
                ?? throw new IOException("Источник не предоставил поток для чтения.");

            await using (var output = new FileStream(
                destination,
                FileMode.CreateNew,
                FileAccess.Write,
                FileShare.None,
                bufferSize: 81920,
                useAsync: true))
            {
                await input.CopyToAsync(output);
                await output.FlushAsync();
            }

            return new FileInfo(destination);
        }
        catch
        {
            try
            {
                if (File.Exists(destination))
                    File.Delete(destination);
            }
            catch
            {
                // Preserve the original read/copy exception.
            }

            throw;
        }
    }

    private static string? TryGetDisplayName(ContentResolver resolver, AndroidUri uri)
    {
        try
        {
            using var cursor = resolver.Query(
                uri,
                new[] { OpenableColumns.DisplayName },
                null,
                null,
                null);

            if (cursor != null && cursor.MoveToFirst())
            {
                var index = cursor.GetColumnIndex(OpenableColumns.DisplayName);
                if (index >= 0 && !cursor.IsNull(index))
                    return cursor.GetString(index);
            }
        }
        catch
        {
            // Some providers do not expose a display name; use a safe fallback.
        }

        return null;
    }

    private static string SanitizeFileName(string? input, string mimeType)
    {
        var name = (input ?? "attachment").Replace('\\', '/');
        name = name.Split('/').LastOrDefault() ?? "attachment";

        var invalid = new HashSet<char>(Path.GetInvalidFileNameChars());
        foreach (var character in "<>:\"/\\|?*")
            invalid.Add(character);

        var safe = new string(name.Select(character =>
            char.IsControl(character) || invalid.Contains(character) ? '_' : character).ToArray());
        safe = safe.Trim().Trim('.');

        if (string.IsNullOrWhiteSpace(safe))
            safe = "attachment";

        if (safe.Length > 120)
            safe = safe[..120];

        if (string.IsNullOrEmpty(Path.GetExtension(safe)))
        {
            var extension = MimeTypeMap.Singleton?.GetExtensionFromMimeType(mimeType);
            if (!string.IsNullOrWhiteSpace(extension))
                safe += "." + extension;
        }

        return safe;
    }

    public static string GetMimeType(FileInfo file)
    {
        var extension = Path.GetExtension(file.Name).TrimStart('.').ToLowerInvariant();
        if (!string.IsNullOrWhiteSpace(extension))
        {
            var mimeType = MimeTypeMap.Singleton?.GetMimeTypeFromExtension(extension);
            if (!string.IsNullOrWhiteSpace(mimeType))
                return mimeType;
        }

        return "application/octet-stream";
    }

    public static string FormatSize(long bytes)
    {
        string[] units = { "Б", "КБ", "МБ", "ГБ", "ТБ" };
        double value = bytes;
        var unit = 0;

        while (value >= 1024 && unit < units.Length - 1)
        {
            value /= 1024;
            unit++;
        }

        return $"{value:0.#} {units[unit]}";
    }
}

[ContentProvider(
    new[] { "com.companyname.momentum.androidbridge.files" },
    Exported = false,
    GrantUriPermissions = true)]
public sealed class BridgeFileProvider : ContentProvider
{
    public const string Authority = "com.companyname.momentum.androidbridge.files";

    public static AndroidUri BuildOutgoingUri(FileInfo file)
    {
        return new AndroidUri.Builder()
            .Scheme("content")
            .Authority(Authority)
            .AppendPath("outgoing")
            .AppendPath(file.Name)
            .Build();
    }

    public override bool OnCreate() => true;

    public override string? GetType(AndroidUri? uri)
    {
        var file = ResolveOutgoingFile(uri);
        return file == null ? null : AndroidFileStore.GetMimeType(file);
    }

    public override ICursor? Query(
        AndroidUri? uri,
        string[]? projection,
        string? selection,
        string[]? selectionArgs,
        string? sortOrder)
    {
        var file = ResolveOutgoingFile(uri);
        if (file == null || !file.Exists)
            return null;

        var cursor = new MatrixCursor(new[]
        {
            OpenableColumns.DisplayName,
            OpenableColumns.Size
        });

        cursor.AddRow(new Java.Lang.Object[]
        {
            new Java.Lang.String(file.Name),
            new Java.Lang.Long(file.Length)
        });

        return cursor;
    }

    public override ParcelFileDescriptor? OpenFile(AndroidUri? uri, string? mode)
    {
        if (!string.Equals(mode, "r", StringComparison.Ordinal))
            throw new FileNotFoundException("Разрешено только чтение исходящего файла.");

        var file = ResolveOutgoingFile(uri);
        if (file == null || !file.Exists)
            throw new FileNotFoundException("Исходящий файл не найден.");

        return ParcelFileDescriptor.Open(
            new Java.IO.File(file.FullName),
            ParcelFileMode.ReadOnly);
    }

    public override AndroidUri? Insert(AndroidUri? uri, ContentValues? values)
        => throw new NotSupportedException("Provider is read-only.");

    public override int Delete(AndroidUri? uri, string? selection, string[]? selectionArgs)
        => throw new NotSupportedException("Provider is read-only.");

    public override int Update(
        AndroidUri? uri,
        ContentValues? values,
        string? selection,
        string[]? selectionArgs)
        => throw new NotSupportedException("Provider is read-only.");

    private FileInfo? ResolveOutgoingFile(AndroidUri? uri)
    {
        if (uri == null || Context == null)
            return null;

        var segments = uri.PathSegments;
        if (segments == null || segments.Count != 2 || segments[0] != "outgoing")
            return null;

        var fileName = segments[1];
        if (string.IsNullOrWhiteSpace(fileName) || fileName != Path.GetFileName(fileName))
            return null;

        var externalRoot = Context.GetExternalFilesDir(null)?.AbsolutePath;
        var appRoot = !string.IsNullOrWhiteSpace(externalRoot)
            ? externalRoot
            : Context.FilesDir?.AbsolutePath;

        if (string.IsNullOrWhiteSpace(appRoot))
            return null;

        var outgoingRoot = Path.GetFullPath(Path.Combine(appRoot, "momentum-bridge", "outgoing"));
        var candidate = Path.GetFullPath(Path.Combine(outgoingRoot, fileName));
        var prefix = outgoingRoot.TrimEnd(Path.DirectorySeparatorChar) + Path.DirectorySeparatorChar;

        if (!candidate.StartsWith(prefix, StringComparison.Ordinal))
            return null;

        return new FileInfo(candidate);
    }
}
