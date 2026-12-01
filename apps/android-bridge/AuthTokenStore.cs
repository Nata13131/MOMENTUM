using System;
using System.IO;
using System.Text;
using Android.Content;
using Android.Security.Keystore;
using Java.Security;
using Javax.Crypto;
using Javax.Crypto.Spec;

namespace Momentum.AndroidBridge;

public sealed class AuthTokenStore
{
    private const string KeyAlias = "momentum.auth.token.aes.v1";
    private const string PreferencesName = "momentum_secure_session";
    private const string CiphertextKey = "encrypted_token";
    private const string IvKey = "token_iv";

    private const string CredentialsKeyAlias = "momentum.auth.credentials.aes.v1";
    private const string CredentialsCiphertextKey = "encrypted_credentials";
    private const string CredentialsIvKey = "credentials_iv";

    private readonly ISharedPreferences _preferences;

    public AuthTokenStore(Context context)
    {
        _preferences = context.GetSharedPreferences(
            PreferencesName,
            FileCreationMode.Private)
            ?? throw new InvalidOperationException("Unable to open token preferences.");
    }

    public void SaveToken(string token)
    {
        if (string.IsNullOrWhiteSpace(token))
            throw new ArgumentException("Token cannot be empty.", nameof(token));

        var cipher = Cipher.GetInstance("AES/GCM/NoPadding")
            ?? throw new InvalidOperationException("AES-GCM cipher is unavailable.");

        cipher.Init(CipherMode.EncryptMode, GetOrCreateKey());

        var encrypted = cipher.DoFinal(Encoding.UTF8.GetBytes(token))
            ?? throw new InvalidOperationException("Token encryption returned no data.");
        var iv = cipher.GetIV()
            ?? throw new InvalidOperationException("Token encryption returned no IV.");

        var editor = _preferences.Edit()
            ?? throw new InvalidOperationException("Unable to edit token preferences.");

        editor.PutString(CiphertextKey, Convert.ToBase64String(encrypted));
        editor.PutString(IvKey, Convert.ToBase64String(iv));

        if (!editor.Commit())
            throw new InvalidOperationException("Unable to persist encrypted token.");
    }

    public string? ReadToken()
    {
        var encryptedValue = _preferences.GetString(CiphertextKey, null);
        var ivValue = _preferences.GetString(IvKey, null);

        if (string.IsNullOrWhiteSpace(encryptedValue) ||
            string.IsNullOrWhiteSpace(ivValue))
            return null;

        try
        {
            var encrypted = Convert.FromBase64String(encryptedValue);
            var iv = Convert.FromBase64String(ivValue);

            var cipher = Cipher.GetInstance("AES/GCM/NoPadding")
                ?? throw new InvalidOperationException("AES-GCM cipher is unavailable.");

            cipher.Init(
                CipherMode.DecryptMode,
                GetOrCreateKey(),
                new GCMParameterSpec(128, iv));

            var plaintext = cipher.DoFinal(encrypted)
                ?? throw new InvalidOperationException("Token decryption returned no data.");

            return Encoding.UTF8.GetString(plaintext);
        }
        catch (Exception)
        {
            ClearToken();
            return null;
        }
    }

    public void SaveCredentials(string userId, string password)
    {
        if (string.IsNullOrWhiteSpace(userId) || string.IsNullOrWhiteSpace(password))
            throw new ArgumentException("Credentials cannot be empty.");

        var payload =
            Convert.ToBase64String(Encoding.UTF8.GetBytes(userId)) + "|" +
            Convert.ToBase64String(Encoding.UTF8.GetBytes(password));

        var cipher = Cipher.GetInstance("AES/GCM/NoPadding")
            ?? throw new InvalidOperationException("AES-GCM cipher is unavailable.");

        cipher.Init(CipherMode.EncryptMode, GetOrCreateCredentialsKey());

        var encrypted = cipher.DoFinal(Encoding.UTF8.GetBytes(payload))
            ?? throw new InvalidOperationException("Credentials encryption returned no data.");
        var iv = cipher.GetIV()
            ?? throw new InvalidOperationException("Credentials encryption returned no IV.");

        var editor = _preferences.Edit()
            ?? throw new InvalidOperationException("Unable to edit credentials preferences.");

        editor.PutString(CredentialsCiphertextKey, Convert.ToBase64String(encrypted));
        editor.PutString(CredentialsIvKey, Convert.ToBase64String(iv));

        if (!editor.Commit())
            throw new InvalidOperationException("Unable to persist encrypted credentials.");
    }

    public (string UserId, string Password)? ReadCredentials()
    {
        var encryptedValue = _preferences.GetString(CredentialsCiphertextKey, null);
        var ivValue = _preferences.GetString(CredentialsIvKey, null);

        if (string.IsNullOrWhiteSpace(encryptedValue) ||
            string.IsNullOrWhiteSpace(ivValue))
            return null;

        try
        {
            var encrypted = Convert.FromBase64String(encryptedValue);
            var iv = Convert.FromBase64String(ivValue);

            var cipher = Cipher.GetInstance("AES/GCM/NoPadding")
                ?? throw new InvalidOperationException("AES-GCM cipher is unavailable.");

            cipher.Init(
                CipherMode.DecryptMode,
                GetOrCreateCredentialsKey(),
                new GCMParameterSpec(128, iv));

            var plaintext = cipher.DoFinal(encrypted)
                ?? throw new InvalidOperationException("Credentials decryption returned no data.");

            var parts = Encoding.UTF8.GetString(plaintext).Split('|');
            if (parts.Length != 2)
                throw new InvalidOperationException("Stored credentials have an invalid format.");

            var userId = Encoding.UTF8.GetString(Convert.FromBase64String(parts[0]));
            var password = Encoding.UTF8.GetString(Convert.FromBase64String(parts[1]));

            if (string.IsNullOrWhiteSpace(userId) || string.IsNullOrWhiteSpace(password))
                throw new InvalidOperationException("Stored credentials are empty.");

            return (userId, password);
        }
        catch (Exception)
        {
            ClearCredentials();
            return null;
        }
    }

    public void ClearCredentials()
    {
        var editor = _preferences.Edit()
            ?? throw new InvalidOperationException("Unable to edit credentials preferences.");

        editor.Remove(CredentialsCiphertextKey);
        editor.Remove(CredentialsIvKey);

        if (!editor.Commit())
            throw new InvalidOperationException("Unable to clear saved credentials.");
    }

    private static IKey GetOrCreateCredentialsKey()
    {
        var keyStore = KeyStore.GetInstance("AndroidKeyStore")
            ?? throw new InvalidOperationException("Android Keystore is unavailable.");

        keyStore.Load((Stream?)null, null);

        var existingKey = keyStore.GetKey(CredentialsKeyAlias, null);
        if (existingKey != null)
            return existingKey;

        var generator = KeyGenerator.GetInstance(
            KeyProperties.KeyAlgorithmAes,
            "AndroidKeyStore")
            ?? throw new InvalidOperationException("AES key generator is unavailable.");

        var keySpec = new KeyGenParameterSpec.Builder(
                CredentialsKeyAlias,
                KeyStorePurpose.Encrypt | KeyStorePurpose.Decrypt)
            .SetBlockModes(KeyProperties.BlockModeGcm)
            .SetEncryptionPaddings(KeyProperties.EncryptionPaddingNone)
            .SetRandomizedEncryptionRequired(true)
            .Build();

        generator.Init(keySpec);

        return generator.GenerateKey()
            ?? throw new InvalidOperationException("Unable to generate credentials Keystore key.");
    }

    public void ClearToken()
    {
        var editor = _preferences.Edit()
            ?? throw new InvalidOperationException("Unable to edit token preferences.");

        editor.Remove(CiphertextKey);
        editor.Remove(IvKey);
        editor.Commit();
    }

    private static IKey GetOrCreateKey()
    {
        var keyStore = KeyStore.GetInstance("AndroidKeyStore")
            ?? throw new InvalidOperationException("Android Keystore is unavailable.");

        keyStore.Load((Stream?)null, null);

        var existingKey = keyStore.GetKey(KeyAlias, null);
        if (existingKey != null)
            return existingKey;

        var generator = KeyGenerator.GetInstance(
            KeyProperties.KeyAlgorithmAes,
            "AndroidKeyStore")
            ?? throw new InvalidOperationException("AES key generator is unavailable.");

        var keySpec = new KeyGenParameterSpec.Builder(
                KeyAlias,
                KeyStorePurpose.Encrypt | KeyStorePurpose.Decrypt)
            .SetBlockModes(KeyProperties.BlockModeGcm)
            .SetEncryptionPaddings(KeyProperties.EncryptionPaddingNone)
            .SetRandomizedEncryptionRequired(true)
            .Build();

        generator.Init(keySpec);

        return generator.GenerateKey()
            ?? throw new InvalidOperationException("Unable to generate Android Keystore key.");
    }
}
