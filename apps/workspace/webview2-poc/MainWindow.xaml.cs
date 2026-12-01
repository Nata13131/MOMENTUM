using System.IO;
using System.Diagnostics;
using System.ComponentModel;
using System.Runtime.InteropServices;
using System.Text.Json;
using System.Windows;
using System.Windows.Interop;
using Microsoft.Web.WebView2.Core;
using WebViewControl = Microsoft.Web.WebView2.Wpf.WebView2CompositionControl;

namespace Momentum.WebView2.Poc;

public partial class MainWindow : Window
{
    // Android screen prototype: the original Android app is mirrored by scrcpy.
    private const string WhatsAppUrl = "https://web.whatsapp.com/"; // Retained for the untouched legacy profile-removal code.
    private const string AdbPath = @"C:\Android\platform-tools\adb.exe";
    private const string AdbDeviceSerial = "1196525432018449";
    private const string AndroidOutgoingDirectory = "/sdcard/Android/data/com.companyname.Momentum.AndroidBridge/files/momentum-bridge/outgoing";
    private const string ScrcpyPath = @"C:\Android\scrcpy\scrcpy-win64-v5.0.1\scrcpy.exe";
    private const string ScrcpyWindowTitle = "MOMENTUM-Android-PoC";

    private Process? _scrcpyProcess;
    private bool _ownsScrcpyProcess;
    private AndroidWindowHost? _androidHost;

    private readonly string _dataDirectory = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
        "MOMENTUM",
        "WebView2-PoC");
    private readonly List<WhatsAppAccount> _accounts = [];
    private readonly Dictionary<string, WebViewControl> _views = new(StringComparer.Ordinal);
    private readonly Dictionary<string, Task> _viewInitializationTasks = new(StringComparer.Ordinal);
    private Rect? _whatsAppBounds;
    private string? _activeAccountId;

    public MainWindow()
    {
        InitializeComponent();
        Closed += MainWindow_Closed;
    }

    private async void Window_Loaded(object sender, RoutedEventArgs e)
    {
        try
        {
            Directory.CreateDirectory(_dataDirectory);
            await LoadAccountsAsync();
            await InitializeWorkspaceAsync();
        }
        catch (Exception exception)
        {
            MessageBox.Show(this, $"Не удалось открыть MOMENTUM: {exception.Message}",
                "MOMENTUM", MessageBoxButton.OK, MessageBoxImage.Error);
        }
    }

    private async Task InitializeWorkspaceAsync()
    {
        var workspaceDataFolder = Path.Combine(_dataDirectory, "workspace-profile");
        Directory.CreateDirectory(workspaceDataFolder);
        var environment = await CoreWebView2Environment.CreateAsync(userDataFolder: workspaceDataFolder);
        await WorkspaceView.EnsureCoreWebView2Async(environment);
        WorkspaceView.CoreWebView2.WebMessageReceived += WorkspaceWebMessageReceived;
        var accountsJson = JsonSerializer.Serialize(_accounts.Select(account => new { id = account.Id, label = account.Label }));
        var bridgeScript = $$"""
            const pendingCommands = new Map();
            window.chrome.webview.addEventListener('message', (event) => {
              const result = event.data;
              if (result?.type !== 'momentumCommandResult' || typeof result.requestId !== 'string') return;
              const pending = pendingCommands.get(result.requestId);
              if (!pending) return;
              pendingCommands.delete(result.requestId);
              window.clearTimeout(pending.timeoutId);
              result.success ? pending.resolve(result) : pending.reject(new Error(result.error || 'Command failed'));
            });
            window.momentumDesktop = {
              openWhatsApp: (accountId, accountLabel) => {
                window.chrome.webview.postMessage({ type: 'openWhatsApp', accountId, accountLabel });
                return Promise.resolve({ opened: true });
              },
              removeWhatsAppAccount: (accountId) => new Promise((resolve, reject) => {
                const requestId = crypto.randomUUID();
                const timeoutId = window.setTimeout(() => {
                  pendingCommands.delete(requestId);
                  reject(new Error('Удаление не подтверждено настольной оболочкой'));
                }, 20000);
                pendingCommands.set(requestId, { resolve: () => resolve(), reject, timeoutId });
                window.chrome.webview.postMessage({ type: 'removeWhatsAppAccount', accountId, requestId });
              }),
              sendFileToAndroid: () => new Promise((resolve, reject) => {
                const requestId = crypto.randomUUID();
                const timeoutId = window.setTimeout(() => {
                  pendingCommands.delete(requestId);
                  reject(new Error('Передача файла не подтверждена настольной оболочкой'));
                }, 120000);
                pendingCommands.set(requestId, {
                  resolve: (result) => { window.clearTimeout(timeoutId); resolve(result); },
                  reject: (error) => { window.clearTimeout(timeoutId); reject(error); },
                  timeoutId
                });
                window.chrome.webview.postMessage({ type: 'sendFileToAndroid', requestId });
              }),
              setWhatsAppBounds: (bounds) => {
                window.chrome.webview.postMessage(bounds
                  ? { type: 'whatsAppBounds', visible: true, ...bounds }
                  : { type: 'whatsAppBounds', visible: false });
              }
            };
            try {
              localStorage.setItem('momentum-whatsapp-accounts', {{JsonSerializer.Serialize(accountsJson)}});
            } catch {
              // The desktop bridge must remain available if local storage is blocked for this origin.
            }
            """;
        await WorkspaceView.CoreWebView2.AddScriptToExecuteOnDocumentCreatedAsync(bridgeScript);

        var workspaceUrl = Environment.GetEnvironmentVariable("MOMENTUM_WORKSPACE_URL");
        if (!string.IsNullOrWhiteSpace(workspaceUrl) && Uri.TryCreate(workspaceUrl, UriKind.Absolute, out var url))
        {
            WorkspaceView.Source = url;
            return;
        }

        var configuredIndex = Environment.GetEnvironmentVariable("MOMENTUM_WORKSPACE_DIST");
        var indexPath = !string.IsNullOrWhiteSpace(configuredIndex)
            ? configuredIndex
            : Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "..", "..", "..", "..", "dist", "index.html"));
        if (!File.Exists(indexPath))
        {
            throw new FileNotFoundException("Сначала соберите интерфейс MOMENTUM (npm run build).", indexPath);
        }
        WorkspaceView.Source = new Uri(Path.GetFullPath(indexPath));
    }

    private async Task LoadAccountsAsync()
    {
        var accountsFile = Path.Combine(_dataDirectory, "accounts.json");
        if (File.Exists(accountsFile))
        {
            try
            {
                var saved = JsonSerializer.Deserialize<List<WhatsAppAccount>>(await File.ReadAllTextAsync(accountsFile));
                if (saved is not null)
                {
                    _accounts.AddRange(saved.Where(IsValidAccount).OrderBy(account => AccountNumber(account.Label)));
                }
            }
            catch (JsonException)
            {
                // Keep existing browser profile folders; recreate only the account-list metadata.
            }
        }

        if (_accounts.Count == 0 && !File.Exists(accountsFile))
        {
            _accounts.Add(new WhatsAppAccount("account-1", "WhatsApp 1"));
            _accounts.Add(new WhatsAppAccount("account-2", "WhatsApp 2"));
            await SaveAccountsAsync();
        }
    }

    private static bool IsValidAccount(WhatsAppAccount account) =>
        !string.IsNullOrWhiteSpace(account.Id) &&
        account.Id.Length <= 80 &&
        account.Id.All(character => char.IsAsciiLetterOrDigit(character) || character is '-' or '_') &&
        account.Label.StartsWith("WhatsApp ", StringComparison.Ordinal);

    private static int AccountNumber(string label) =>
        int.TryParse(label.AsSpan("WhatsApp ".Length), out var number) ? number : int.MaxValue;

    private async Task SaveAccountsAsync()
    {
        var accountsFile = Path.Combine(_dataDirectory, "accounts.json");
        await File.WriteAllTextAsync(accountsFile, JsonSerializer.Serialize(_accounts));
    }

    private async void WorkspaceWebMessageReceived(object? sender, CoreWebView2WebMessageReceivedEventArgs e)
    {
        try
        {
            using var message = JsonDocument.Parse(e.WebMessageAsJson);
            var root = message.RootElement;
            if (root.ValueKind != JsonValueKind.Object ||
                !root.TryGetProperty("type", out var type) || type.ValueKind != JsonValueKind.String)
            {
                return;
            }
            WriteDiagnostic($"Message received: {type.GetString()}");

            if (type.GetString() == "whatsAppBounds")
            {
                if (!root.TryGetProperty("visible", out var visible) || visible.ValueKind != JsonValueKind.True)
                {
                    _whatsAppBounds = null;
                    BrowserHost.Visibility = Visibility.Collapsed;
                    return;
                }

                if (TryGetNumber(root, "x", out var x) && TryGetNumber(root, "y", out var y) &&
                    TryGetNumber(root, "width", out var width) && TryGetNumber(root, "height", out var height) &&
                    width > 0 && height > 0)
                {
                    _whatsAppBounds = new Rect(x, y, width, height);
                    WriteDiagnostic($"Bounds received: {x:0.##},{y:0.##} {width:0.##}x{height:0.##}; host={ContentHost.ActualWidth:0.##}x{ContentHost.ActualHeight:0.##}");
                    ApplyWhatsAppBounds();
                }
                else
                {
                    WriteDiagnostic("Bounds message has invalid coordinates.");
                }
                return;
            }

            if (type.GetString() == "removeWhatsAppAccount")
            {
                if (!root.TryGetProperty("requestId", out var requestValue) || requestValue.ValueKind != JsonValueKind.String ||
                    !root.TryGetProperty("accountId", out var accountValue) || accountValue.ValueKind != JsonValueKind.String)
                {
                    return;
                }

                var requestId = requestValue.GetString();
                var accountId = accountValue.GetString();
                if (string.IsNullOrWhiteSpace(requestId) || string.IsNullOrWhiteSpace(accountId) ||
                    accountId.Length > 80 || accountId.Any(character => !char.IsAsciiLetterOrDigit(character) && character is not '-' and not '_'))
                {
                    return;
                }

                try
                {
                    await RemoveWhatsAppAccountAsync(accountId);
                    ReplyToWorkspace(requestId, true, null);
                }
                catch (Exception exception)
                {
                    WriteDiagnostic($"Account removal failed: {exception.GetType().Name}: {exception.Message}");
                    ReplyToWorkspace(requestId, false, "Не удалось удалить аккаунт с этого компьютера.");
                }
                return;
            }
            if (type.GetString() == "sendFileToAndroid")
            {
                if (!root.TryGetProperty("requestId", out var fileRequestValue) ||
                    fileRequestValue.ValueKind != JsonValueKind.String)
                {
                    return;
                }

                var fileRequestId = fileRequestValue.GetString();
                if (string.IsNullOrWhiteSpace(fileRequestId))
                {
                    return;
                }

                try
                {
                    var remoteFileName = await PickAndPushFileToAndroidAsync();
                    if (remoteFileName is null)
                    {
                        ReplyToWorkspace(fileRequestId, true, null, canceled: true);
                    }
                    else
                    {
                        ReplyToWorkspace(fileRequestId, true, null, fileName: remoteFileName);
                    }
                }
                catch (Exception exception)
                {
                    WriteDiagnostic($"Android file transfer failed: {exception.GetType().Name}: {exception.Message}");
                    ReplyToWorkspace(fileRequestId, false,
                        "Не удалось передать файл на Android. Проверьте подключение телефона и повторите попытку.");
                }
                return;
            }

            if (type.GetString() != "openWhatsApp" ||
                !root.TryGetProperty("accountId", out var idValue) || idValue.ValueKind != JsonValueKind.String ||
                !root.TryGetProperty("accountLabel", out var labelValue) || labelValue.ValueKind != JsonValueKind.String)
            {
                return;
            }

            var id = idValue.GetString();
            var label = labelValue.GetString();
            if (id is null || label is null)
            {
                return;
            }

            var account = _accounts.FirstOrDefault(existing => existing.Id == id);
            if (account is null)
            {
                account = new WhatsAppAccount(id, label);
                if (!IsValidAccount(account))
                {
                    return;
                }
                _accounts.Add(account);
                await SaveAccountsAsync();
            }
            await ShowAccountAsync(account);
        }
        catch (JsonException)
        {
            // Ignore malformed messages from the workspace page.
        }
    }

    private async Task RemoveWhatsAppAccountAsync(string accountId)
    {
        var account = _accounts.FirstOrDefault(item => item.Id == accountId);
        if (account is null)
        {
            throw new InvalidOperationException("Аккаунт уже удалён.");
        }

        if (_viewInitializationTasks.TryGetValue(accountId, out var pendingInitialization))
        {
            await pendingInitialization;
            _viewInitializationTasks.Remove(accountId);
        }

        if (_views.TryGetValue(accountId, out var view))
        {
            if (view.CoreWebView2 is not null)
            {
                await view.CoreWebView2.Profile.ClearBrowsingDataAsync(CoreWebView2BrowsingDataKinds.AllProfile);
            }
            view.Visibility = Visibility.Collapsed;
            BrowserHost.Children.Remove(view);
            view.Dispose();
            _views.Remove(accountId);
        }

        if (_activeAccountId == accountId)
        {
            _activeAccountId = null;
            BrowserHost.Visibility = Visibility.Collapsed;
        }

        var profilesRoot = Path.GetFullPath(Path.Combine(_dataDirectory, "profiles"));
        var accountProfile = Path.GetFullPath(Path.Combine(profilesRoot, accountId));
        var profilesPrefix = profilesRoot.TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar) + Path.DirectorySeparatorChar;
        if (!accountProfile.StartsWith(profilesPrefix, StringComparison.OrdinalIgnoreCase))
        {
            throw new InvalidOperationException("Недопустимый путь профиля аккаунта.");
        }
        if (Directory.Exists(accountProfile))
        {
            Directory.Delete(accountProfile, recursive: true);
        }

        _accounts.Remove(account);
        await SaveAccountsAsync();
        WriteDiagnostic("WhatsApp account and local profile removed.");
    }

    private async Task<string?> PickAndPushFileToAndroidAsync()
    {
        var dialog = new Microsoft.Win32.OpenFileDialog
        {
            Title = "Выберите файл для передачи в Android Bridge",
            Filter = "Все файлы (*.*)|*.*",
            CheckFileExists = true,
            Multiselect = false
        };

        if (dialog.ShowDialog(this) != true)
        {
            return null;
        }

        if (!File.Exists(AdbPath))
        {
            throw new FileNotFoundException("Не найден adb.exe.", AdbPath);
        }

        // Add a timestamp to avoid overwriting a file already present in Android Bridge.
        var remoteFileName = $"{DateTime.Now:yyyyMMdd_HHmmss_fff}_{Path.GetFileName(dialog.FileName)}";
        var remotePath = $"{AndroidOutgoingDirectory}/{remoteFileName}";

        var startInfo = new ProcessStartInfo
        {
            FileName = AdbPath,
            UseShellExecute = false,
            CreateNoWindow = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true
        };
        startInfo.ArgumentList.Add("-s");
        startInfo.ArgumentList.Add(AdbDeviceSerial);
        startInfo.ArgumentList.Add("push");
        startInfo.ArgumentList.Add(dialog.FileName);
        startInfo.ArgumentList.Add(remotePath);

        using var process = Process.Start(startInfo)
            ?? throw new InvalidOperationException("Не удалось запустить adb.exe.");

        var standardOutputTask = process.StandardOutput.ReadToEndAsync();
        var standardErrorTask = process.StandardError.ReadToEndAsync();
        await process.WaitForExitAsync();

        var standardOutput = await standardOutputTask;
        var standardError = await standardErrorTask;

        if (process.ExitCode != 0)
        {
            var details = string.IsNullOrWhiteSpace(standardError)
                ? standardOutput.Trim()
                : standardError.Trim();
            throw new InvalidOperationException(
                string.IsNullOrWhiteSpace(details) ? $"ADB завершился с кодом {process.ExitCode}." : details);
        }

        WriteDiagnostic($"File pushed to Android Bridge outgoing: {remoteFileName}");
        return remoteFileName;
    }
    private void ReplyToWorkspace(string requestId, bool success, string? error, string? fileName = null, bool canceled = false)
    {
        var response = JsonSerializer.Serialize(new
        {
            type = "momentumCommandResult",
            requestId,
            success,
            error,
            fileName,
            canceled,
        });
        WorkspaceView.CoreWebView2.PostWebMessageAsJson(response);
    }
    private static bool TryGetNumber(JsonElement value, string propertyName, out double number)
    {
        number = 0;
        return value.TryGetProperty(propertyName, out var property) &&
            property.ValueKind == JsonValueKind.Number && property.TryGetDouble(out number) &&
            double.IsFinite(number);
    }

    private void ApplyWhatsAppBounds()
    {
        if (_activeAccountId is null || _whatsAppBounds is not Rect bounds ||
            ContentHost.ActualWidth <= 0 || ContentHost.ActualHeight <= 0)
        {
            BrowserHost.Visibility = Visibility.Collapsed;
            return;
        }

        var left = Math.Clamp(bounds.X, 0, ContentHost.ActualWidth);
        var top = Math.Clamp(bounds.Y, 0, ContentHost.ActualHeight);
        var width = Math.Min(bounds.Width, ContentHost.ActualWidth - left);
        var height = Math.Min(bounds.Height, ContentHost.ActualHeight - top);
        if (width <= 1 || height <= 1)
        {
            BrowserHost.Visibility = Visibility.Collapsed;
            return;
        }

        BrowserHost.Margin = new Thickness(left, top, 0, 0);
        BrowserHost.Width = width;
        BrowserHost.Height = height;
        BrowserHost.Visibility = Visibility.Visible;
    }

    private async Task ShowAccountAsync(WhatsAppAccount account)
    {
        try
        {
            _activeAccountId = account.Id;
            WorkspaceView.Visibility = Visibility.Visible;

            if (_whatsAppBounds is Rect)
            {
                ApplyWhatsAppBounds();
            }
            else
            {
                BrowserHost.Margin = new Thickness(0);
                BrowserHost.Width = 1;
                BrowserHost.Height = 1;
                BrowserHost.Visibility = Visibility.Visible;
            }

            if (_androidHost is null)
            {
                _androidHost = new AndroidWindowHost();
                BrowserHost.Children.Add(_androidHost);
            }

            BrowserHost.UpdateLayout();
            await EnsureScrcpyWindowAsync();

            if (_scrcpyProcess is null || _scrcpyProcess.HasExited)
                throw new InvalidOperationException("Процесс scrcpy не запущен.");

            _scrcpyProcess.Refresh();
            var windowHandle = _scrcpyProcess.MainWindowHandle;
            if (windowHandle == IntPtr.Zero)
                throw new InvalidOperationException("Не удалось получить HWND окна scrcpy.");

            _androidHost.Attach(windowHandle);
            ApplyWhatsAppBounds();
            BrowserHost.UpdateLayout();
            _androidHost.RefreshSize();

            WriteDiagnostic($"Android window attached; selected account={account.Label}; HWND={windowHandle}.");
        }
        catch (Exception exception)
        {
            WriteDiagnostic($"Android open failed: {exception.GetType().Name}: {exception.Message}");
            _androidHost?.Detach();
            _activeAccountId = null;
            BrowserHost.Visibility = Visibility.Collapsed;

            // If this attempt launched scrcpy but could not attach it, do not leave an orphan process.
            StopOwnedScrcpyProcess();

            MessageBox.Show(
                this,
                $"Не удалось открыть Android: {exception.Message}",
                "MOMENTUM Android",
                MessageBoxButton.OK,
                MessageBoxImage.Error);
        }
    }

    private async Task EnsureScrcpyWindowAsync()
    {
        if (_scrcpyProcess is not null)
        {
            try
            {
                _scrcpyProcess.Refresh();
                if (!_scrcpyProcess.HasExited && _scrcpyProcess.MainWindowHandle != IntPtr.Zero)
                    return;
            }
            catch (InvalidOperationException)
            {
                _scrcpyProcess.Dispose();
                _scrcpyProcess = null;
            }
        }

        foreach (var candidate in Process.GetProcessesByName("scrcpy"))
        {
            try
            {
                candidate.Refresh();
                if (!candidate.HasExited &&
                    candidate.MainWindowHandle != IntPtr.Zero &&
                    string.Equals(candidate.MainWindowTitle, ScrcpyWindowTitle, StringComparison.Ordinal))
                {
                    _scrcpyProcess = candidate;
                    _ownsScrcpyProcess = false;
                    WriteDiagnostic("Using the already running scrcpy window.");
                    return;
                }
            }
            catch (InvalidOperationException)
            {
                // The process may exit while the window list is being inspected.
            }

            if (!ReferenceEquals(candidate, _scrcpyProcess))
                candidate.Dispose();
        }

        if (!File.Exists(ScrcpyPath))
            throw new FileNotFoundException("Не найден scrcpy.exe.", ScrcpyPath);

        var startInfo = new ProcessStartInfo
        {
            FileName = ScrcpyPath,
            Arguments = $"--window-title={ScrcpyWindowTitle} --no-audio",
            WorkingDirectory = Path.GetDirectoryName(ScrcpyPath)!,
            UseShellExecute = false
        };

        _scrcpyProcess = Process.Start(startInfo)
            ?? throw new InvalidOperationException("Не удалось запустить scrcpy.");
        _ownsScrcpyProcess = true;

        for (var attempt = 0; attempt < 100; attempt++)
        {
            await Task.Delay(100);
            _scrcpyProcess.Refresh();

            if (_scrcpyProcess.HasExited)
                throw new InvalidOperationException("scrcpy завершился во время запуска.");

            if (_scrcpyProcess.MainWindowHandle != IntPtr.Zero &&
                string.Equals(_scrcpyProcess.MainWindowTitle, ScrcpyWindowTitle, StringComparison.Ordinal))
            {
                WriteDiagnostic("Started scrcpy and found its window.");
                return;
            }
        }

        throw new TimeoutException("Окно scrcpy не появилось за 10 секунд.");
    }

    private void MainWindow_Closed(object? sender, EventArgs e)
    {
        _androidHost?.Detach();
        StopOwnedScrcpyProcess();

        _scrcpyProcess?.Dispose();
        _scrcpyProcess = null;
    }

    private void StopOwnedScrcpyProcess()
    {
        if (!_ownsScrcpyProcess || _scrcpyProcess is null)
            return;

        try
        {
            if (!_scrcpyProcess.HasExited)
                _scrcpyProcess.Kill();
        }
        catch (Exception exception)
        {
            WriteDiagnostic($"scrcpy shutdown warning: {exception.Message}");
        }
        finally
        {
            _scrcpyProcess.Dispose();
            _scrcpyProcess = null;
            _ownsScrcpyProcess = false;
        }
    }

    private async Task InitializeAccountViewAsync(WhatsAppAccount account, WebViewControl view)
    {
        var userDataFolder = Path.Combine(_dataDirectory, "profiles", account.Id);
        Directory.CreateDirectory(userDataFolder);
        WriteDiagnostic("Creating account WebView2 environment.");
        var environment = await CoreWebView2Environment.CreateAsync(userDataFolder: userDataFolder);
        WriteDiagnostic("Account WebView2 environment ready.");
        await view.EnsureCoreWebView2Async(environment);
        WriteDiagnostic("Account WebView2 core ready.");
        view.Source = new Uri(WhatsAppUrl);
        WriteDiagnostic("WhatsApp Web navigation started.");
    }
    private void WriteDiagnostic(string message)
    {
        try
        {
            File.AppendAllText(Path.Combine(_dataDirectory, "webview2-diagnostics.log"),
                $"{DateTimeOffset.Now:O} {message}{Environment.NewLine}");
        }
        catch
        {
            // Diagnostics are best effort and must not interrupt the desktop host.
        }
    }

    private sealed class AndroidWindowHost : HwndHost
    {
        private const int GWL_STYLE = -16;
        private const int GWL_EXSTYLE = -20;
        private const long WS_CHILD = 0x40000000L;
        private const long WS_VISIBLE = 0x10000000L;
        private const long WS_POPUP = unchecked((long)0x80000000L);
        private const long WS_CAPTION = 0x00C00000L;
        private const long WS_THICKFRAME = 0x00040000L;
        private const long WS_SYSMENU = 0x00080000L;
        private const long WS_MINIMIZEBOX = 0x00020000L;
        private const long WS_MAXIMIZEBOX = 0x00010000L;
        private const long WS_EX_WINDOWEDGE = 0x00000100L;
        private const long WS_EX_CLIENTEDGE = 0x00000200L;
        private const long WS_EX_STATICEDGE = 0x00020000L;
        private const long WS_EX_DLGMODALFRAME = 0x00000001L;
        private const long WS_EX_APPWINDOW = 0x00040000L;
        private const long WS_EX_TOOLWINDOW = 0x00000080L;
        private const uint SWP_NOZORDER = 0x0004;
        private const uint SWP_NOACTIVATE = 0x0010;
        private const uint SWP_FRAMECHANGED = 0x0020;
        private const int SW_SHOW = 5;

        private IntPtr _hostHandle;
        private IntPtr _attachedWindow;
        private IntPtr _originalParent;
        private IntPtr _originalStyle;
        private IntPtr _originalExStyle;
        private bool _attached;

        protected override HandleRef BuildWindowCore(HandleRef hwndParent)
        {
            _hostHandle = CreateWindowExW(
                0,
                "static",
                "",
                (int)(WS_CHILD | WS_VISIBLE),
                0, 0, 1, 1,
                hwndParent.Handle,
                IntPtr.Zero,
                GetModuleHandleW(null),
                IntPtr.Zero);

            if (_hostHandle == IntPtr.Zero)
                throw new Win32Exception(Marshal.GetLastWin32Error());

            return new HandleRef(this, _hostHandle);
        }

        public void Attach(IntPtr target)
        {
            if (target == IntPtr.Zero || !IsWindow(target))
                throw new InvalidOperationException("HWND окна scrcpy недействителен.");

            if (_hostHandle == IntPtr.Zero || !IsWindow(_hostHandle))
                throw new InvalidOperationException("Окно-контейнер Android ещё не создано.");

            if (_attached && _attachedWindow == target)
            {
                ResizeAttachedWindow();
                return;
            }

            Detach();

            _attachedWindow = target;
            _originalParent = GetParent(target);
            _originalStyle = GetWindowLongPtrCompat(target, GWL_STYLE);
            _originalExStyle = GetWindowLongPtrCompat(target, GWL_EXSTYLE);

            try
            {
                var frameStyles = WS_CAPTION | WS_THICKFRAME | WS_SYSMENU | WS_MINIMIZEBOX | WS_MAXIMIZEBOX;
                var childStyle = (_originalStyle.ToInt64() & ~WS_POPUP & ~frameStyles) | WS_CHILD | WS_VISIBLE;
                var frameExStyles = WS_EX_WINDOWEDGE | WS_EX_CLIENTEDGE | WS_EX_STATICEDGE | WS_EX_DLGMODALFRAME;
                var childExStyle = (_originalExStyle.ToInt64() & ~WS_EX_APPWINDOW & ~frameExStyles) | WS_EX_TOOLWINDOW;

                SetWindowLongPtrCompat(target, GWL_STYLE, new IntPtr(childStyle));
                SetWindowLongPtrCompat(target, GWL_EXSTYLE, new IntPtr(childExStyle));
                SetParent(target, _hostHandle);

                if (GetParent(target) != _hostHandle)
                    throw new Win32Exception(Marshal.GetLastWin32Error(), "Не удалось встроить окно scrcpy через SetParent.");

                _attached = true;
                SetWindowPos(target, IntPtr.Zero, 0, 0, 1, 1,
                    SWP_NOZORDER | SWP_NOACTIVATE | SWP_FRAMECHANGED);
                ShowWindow(target, SW_SHOW);
                ResizeAttachedWindow();
            }
            catch
            {
                // Restore the external window if reparenting failed partway through.
                if (IsWindow(target))
                {
                    SetParent(target, _originalParent);
                    SetWindowLongPtrCompat(target, GWL_STYLE, _originalStyle);
                    SetWindowLongPtrCompat(target, GWL_EXSTYLE, _originalExStyle);
                    SetWindowPos(target, IntPtr.Zero, 0, 0, 0, 0,
                        SWP_NOZORDER | SWP_NOACTIVATE | SWP_FRAMECHANGED);
                }

                _attachedWindow = IntPtr.Zero;
                _attached = false;
                throw;
            }
        }

        public void RefreshSize() => ResizeAttachedWindow();

        public void Detach()
        {
            if (!_attached)
                return;

            if (IsWindow(_attachedWindow))
            {
                SetParent(_attachedWindow, _originalParent);
                SetWindowLongPtrCompat(_attachedWindow, GWL_STYLE, _originalStyle);
                SetWindowLongPtrCompat(_attachedWindow, GWL_EXSTYLE, _originalExStyle);
                SetWindowPos(_attachedWindow, IntPtr.Zero, 0, 0, 0, 0,
                    SWP_NOZORDER | SWP_NOACTIVATE | SWP_FRAMECHANGED);
                ShowWindow(_attachedWindow, SW_SHOW);
            }

            _attachedWindow = IntPtr.Zero;
            _attached = false;
        }

        protected override void OnWindowPositionChanged(Rect rcBoundingBox)
        {
            base.OnWindowPositionChanged(rcBoundingBox);
            ResizeAttachedWindow();
        }

        private void ResizeAttachedWindow()
        {
            if (!_attached || !IsWindow(_attachedWindow) ||
                !GetClientRect(_hostHandle, out var rect))
                return;

            var width = rect.Right - rect.Left;
            var height = rect.Bottom - rect.Top;
            if (width <= 0 || height <= 0)
                return;

            SetWindowPos(_attachedWindow, IntPtr.Zero, 0, 0, width, height,
                SWP_NOZORDER | SWP_NOACTIVATE);
        }

        protected override void DestroyWindowCore(HandleRef hwnd)
        {
            Detach();
            if (_hostHandle != IntPtr.Zero)
            {
                DestroyWindow(_hostHandle);
                _hostHandle = IntPtr.Zero;
            }
        }

        private static IntPtr GetWindowLongPtrCompat(IntPtr window, int index) =>
            IntPtr.Size == 8
                ? GetWindowLongPtr64(window, index)
                : new IntPtr(GetWindowLong32(window, index));

        private static IntPtr SetWindowLongPtrCompat(IntPtr window, int index, IntPtr value) =>
            IntPtr.Size == 8
                ? SetWindowLongPtr64(window, index, value)
                : new IntPtr(SetWindowLong32(window, index, value.ToInt32()));

        [DllImport("user32.dll", EntryPoint = "CreateWindowExW", CharSet = CharSet.Unicode, SetLastError = true)]
        private static extern IntPtr CreateWindowExW(
            int exStyle, string className, string windowName, int style,
            int x, int y, int width, int height, IntPtr parent, IntPtr menu,
            IntPtr instance, IntPtr param);

        [DllImport("kernel32.dll", EntryPoint = "GetModuleHandleW", CharSet = CharSet.Unicode)]
        private static extern IntPtr GetModuleHandleW(string? moduleName);

        [DllImport("user32.dll", SetLastError = true)]
        private static extern IntPtr SetParent(IntPtr child, IntPtr parent);

        [DllImport("user32.dll")]
        private static extern IntPtr GetParent(IntPtr window);

        [DllImport("user32.dll", EntryPoint = "GetWindowLongPtrW", SetLastError = true)]
        private static extern IntPtr GetWindowLongPtr64(IntPtr window, int index);

        [DllImport("user32.dll", EntryPoint = "GetWindowLongW", SetLastError = true)]
        private static extern int GetWindowLong32(IntPtr window, int index);

        [DllImport("user32.dll", EntryPoint = "SetWindowLongPtrW", SetLastError = true)]
        private static extern IntPtr SetWindowLongPtr64(IntPtr window, int index, IntPtr value);

        [DllImport("user32.dll", EntryPoint = "SetWindowLongW", SetLastError = true)]
        private static extern int SetWindowLong32(IntPtr window, int index, int value);

        [DllImport("user32.dll", SetLastError = true)]
        private static extern bool SetWindowPos(
            IntPtr window, IntPtr insertAfter, int x, int y, int width, int height, uint flags);

        [StructLayout(LayoutKind.Sequential)]
        private struct RECT
        {
            public int Left;
            public int Top;
            public int Right;
            public int Bottom;
        }

        [DllImport("user32.dll", SetLastError = true)]
        private static extern bool GetClientRect(IntPtr window, out RECT rect);

        [DllImport("user32.dll")]
        private static extern bool IsWindow(IntPtr window);

        [DllImport("user32.dll", SetLastError = true)]
        private static extern bool DestroyWindow(IntPtr window);

        [DllImport("user32.dll")]
        private static extern bool ShowWindow(IntPtr window, int command);
    }

    private sealed record WhatsAppAccount(string Id, string Label);
}
