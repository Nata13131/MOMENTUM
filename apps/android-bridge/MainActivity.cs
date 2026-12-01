using Android.App;
using Android.Content;
using Android.OS;
using Android.Widget;
using Android.Net;
using Android.Graphics;
using Android.Graphics.Drawables;
using Android.Views;
using Android.Text;
using System;
using System.Collections.Generic;
using System.IO;
using System.Threading.Tasks;
using AndroidUri = Android.Net.Uri;

namespace Momentum.AndroidBridge;

[Activity(
    Label = "@string/app_name",
    MainLauncher = true,
    Exported = true,
    LaunchMode = Android.Content.PM.LaunchMode.SingleTop)]
[IntentFilter(new[] { Intent.ActionSend }, Categories = new[] { Intent.CategoryDefault }, DataMimeType = "*/*")]
[IntentFilter(new[] { Intent.ActionSendMultiple }, Categories = new[] { Intent.CategoryDefault }, DataMimeType = "*/*")]
public class MainActivity : Activity
{
    private const int VoiceNotesFolderRequestCode = 9201;
    private AndroidUri? _voiceNotesFolderUri;
    private AndroidFileStore? _fileStore;
    private ChatMessageStore? _messageStore;
    private CoreApiClient? _coreApiClient;
    private AuthTokenStore? _authTokenStore;
    private TextView? _loginStatusText;
    private bool _isAuthenticated;
    private string _currentUserRole = string.Empty;
    private readonly List<OrganizationDto> _organizations = new();
    private readonly List<WorkspaceDto> _workspaces = new();

    private LinearLayout? _accountCardsContainer;
    private LinearLayout? _mainContentContainer;
    private LinearLayout? _navigationContainer;
    private TextView? _statusText;

    private TextView? _outgoingPathText;
    private LinearLayout? _incomingFilesContainer;
    private LinearLayout? _outgoingFilesContainer;

    private string _selectedAccountId = "wa1";
    private string _chatFilterAccountId = "all";
    private string _currentSection = "chats";
    private string? _openedChatId;

    private readonly List<ChatEntry> _chats = new();

    private readonly List<AccountSlot> _accounts = new()
    {
        new AccountSlot("wa1", "WhatsApp 1", "РќРµ РїРѕРґРєР»СЋС‡С‘РЅ", null)
    };

    private static readonly Color BackgroundColor = Color.ParseColor("#101010");
    private static readonly Color SurfaceColor = Color.ParseColor("#201D18");
    private static readonly Color GoldColor = Color.ParseColor("#D8B66A");
    private static readonly Color MainTextColor = Color.ParseColor("#F3E9D4");
    private static readonly Color SecondaryTextColor = Color.ParseColor("#AAA49A");
    private static readonly Color BorderColor = Color.ParseColor("#45413A");

    protected override void OnCreate(Bundle? savedInstanceState)
    {
        RequestWindowFeature(WindowFeatures.NoTitle);
        base.OnCreate(savedInstanceState);
        try
        {
            var voiceNotesPreferences = GetSharedPreferences("momentum_voice_notes", FileCreationMode.Private);
            var savedVoiceNotesUri = voiceNotesPreferences?.GetString("folder_uri", null);

            if (!string.IsNullOrWhiteSpace(savedVoiceNotesUri))
                _voiceNotesFolderUri = AndroidUri.Parse(savedVoiceNotesUri);
        }
        catch (Exception)
        {
            _voiceNotesFolderUri = null;
        }

        Window?.SetStatusBarColor(BackgroundColor);
        Window?.SetNavigationBarColor(BackgroundColor);

        _fileStore = new AndroidFileStore(this);

        _messageStore = new ChatMessageStore();
        _ = _messageStore.Initialize();
        _fileStore.EnsureDirectories();

        _coreApiClient = new CoreApiClient();
        _authTokenStore = new AuthTokenStore(this);

        WhatsAppNotificationListener.NotificationReceived += OnWhatsAppNotificationReceived;

        _ = InitializeSessionAsync();
    }

    protected override void OnNewIntent(Intent? intent)
    {
        base.OnNewIntent(intent);

        if (intent != null)
        {
            SetIntent(intent, CurrentCaller);
            if (_isAuthenticated)
                HandleIncomingShare(intent);
        }
    }

    // ---------------------------------------------------------
    // AUTHENTICATION AND SESSION
    // ---------------------------------------------------------

    private async Task InitializeSessionAsync()
    {
        string? token;
        try
        {
            token = _authTokenStore?.ReadToken();
        }
        catch (Exception)
        {
            BuildLoginScreen("РќРµ СѓРґР°Р»РѕСЃСЊ РїСЂРѕС‡РёС‚Р°С‚СЊ СЃРѕС…СЂР°РЅС‘РЅРЅСѓСЋ СЃРµСЃСЃРёСЋ. Р’РѕР№РґРёС‚Рµ СЃРЅРѕРІР°.");
            return;
        }

        if (string.IsNullOrWhiteSpace(token))
        {
            BuildLoginScreen();
            return;
        }

        try
        {
            await LoadSessionDataAsync(token);
            _isAuthenticated = true;
            BuildWorkspaceScreen();
            SetStatus($"РЎРµСЃСЃРёСЏ РІРѕСЃСЃС‚Р°РЅРѕРІР»РµРЅР°. РћСЂРіР°РЅРёР·Р°С†РёР№: {_organizations.Count}; СЂР°Р±РѕС‡РёС… РїСЂРѕСЃС‚СЂР°РЅСЃС‚РІ: {_workspaces.Count}.");
            HandleIncomingShare(Intent);
        }
        catch (CoreApiException ex) when (ex.StatusCode == System.Net.HttpStatusCode.Unauthorized)
        {
            _authTokenStore?.ClearToken();
            BuildLoginScreen("РЎРµСЃСЃРёСЏ Р·Р°РІРµСЂС€РёР»Р°СЃСЊ. Р’РѕР№РґРёС‚Рµ СЃРЅРѕРІР°.");
        }
        catch (Exception)
        {
            // Keep the encrypted token. A temporary network failure must not log the operator out.
            BuildLoginScreen("РќРµ СѓРґР°Р»РѕСЃСЊ СЃРІСЏР·Р°С‚СЊСЃСЏ СЃ Core API. РџСЂРѕРІРµСЂСЊС‚Рµ, С‡С‚Рѕ СЃРµСЂРІРµСЂ Р·Р°РїСѓС‰РµРЅ Рё USB-С‚СѓРЅРЅРµР»СЊ Р°РєС‚РёРІРµРЅ.");
        }
    }

    private void BuildLoginScreen(string? message = null)
    {
        _isAuthenticated = false;
        _loginStatusText = null;
        _statusText = null;
        _mainContentContainer = null;
        _navigationContainer = null;
        _accountCardsContainer = null;
        _incomingFilesContainer = null;
        _outgoingFilesContainer = null;
        _outgoingPathText = null;

        var root = new LinearLayout(this)
        {
            Orientation = Orientation.Vertical
        };
        root.SetBackgroundColor(BackgroundColor);

        var scroll = new ScrollView(this)
        {
            FillViewport = true
        };

        var content = new LinearLayout(this)
        {
            Orientation = Orientation.Vertical
        };
        content.SetGravity(GravityFlags.CenterHorizontal);
        content.SetPadding(Dp(24), Dp(48), Dp(24), Dp(32));

        AddText(content, "MOMENTUM", 30, "#D8B66A", true, Dp(24), Dp(8));
        AddText(content, "РўРІРѕС‘ СЂР°Р±РѕС‡РµРµ РїСЂРѕСЃС‚СЂР°РЅСЃС‚РІРѕ", 14, "#AAA49A", false, 0, Dp(28));

        var panel = CreatePanel();
        panel.SetPadding(Dp(18), Dp(20), Dp(18), Dp(18));
        panel.AddView(CreateText("Р’С…РѕРґ РІ Р°РєРєР°СѓРЅС‚", 20, "#F3E9D4", true));
        panel.AddView(
            CreateText("Р’РІРµРґРёС‚Рµ UUID РїРѕР»СЊР·РѕРІР°С‚РµР»СЏ Рё РїР°СЂРѕР»СЊ MOMENTUM.", 12, "#AAA49A"),
            WithMargins(0, Dp(7), 0, Dp(16)));

        var savedCredentials = _authTokenStore?.ReadCredentials();
        var userIdInput = CreateLoginInput("UUID РїРѕР»СЊР·РѕРІР°С‚РµР»СЏ", false);
        userIdInput.Text = savedCredentials?.UserId ?? string.Empty;
        panel.AddView(userIdInput, WithMargins(0, 0, 0, Dp(12)));

        var passwordInput = CreateLoginInput("РџР°СЂРѕР»СЊ", true);
        passwordInput.Text = savedCredentials?.Password ?? string.Empty;
        var rememberMeCheckBox = new CheckBox(this)
        {
            Text = "Р—Р°РїРѕРјРЅРёС‚СЊ РјРµРЅСЏ",
            Checked = savedCredentials.HasValue
        };
        panel.AddView(passwordInput, WithMargins(0, 0, 0, Dp(14)));
        rememberMeCheckBox.SetTextColor(SecondaryTextColor);
        panel.AddView(rememberMeCheckBox, WithMargins(0, 0, 0, Dp(14)));

        var loginButton = CreateText("Р’РћР™РўР", 15, "#D8B66A", true);
        loginButton.Gravity = GravityFlags.Center;
        loginButton.SetPadding(Dp(12), Dp(14), Dp(12), Dp(14));
        loginButton.Background = RoundedBackground("#302719", "#D8B66A", 12);
        loginButton.Click += async (_, _) =>
        {
            await LoginAndLoadAsync(
                userIdInput.Text?.Trim() ?? string.Empty,
                passwordInput.Text ?? string.Empty,
                rememberMeCheckBox.Checked,
                loginButton);
        };
        panel.AddView(loginButton, WithMargins(0, Dp(4), 0, 0));

        var activateInvitationButton = CreateText("РђРљРўРР’РР РћР’РђРўР¬ РџР РР“Р›РђРЁР•РќРР•", 13, "#D8B66A", true);
        activateInvitationButton.Gravity = GravityFlags.Center;
        activateInvitationButton.SetPadding(Dp(12), Dp(12), Dp(12), Dp(12));
        activateInvitationButton.Background = RoundedBackground("#171614", "#51432A", 12);
        activateInvitationButton.Click += (_, _) => ShowInvitationActivationDialog();
        panel.AddView(activateInvitationButton, WithMargins(0, Dp(10), 0, 0));

        _loginStatusText = CreateText(message ?? "РџРѕРґРєР»СЋС‡РёС‚РµСЃСЊ Рє MOMENTUM Core API.", 12, "#AAA49A");
        _loginStatusText.SetPadding(Dp(4), Dp(14), Dp(4), Dp(4));
        panel.AddView(_loginStatusText);

        content.AddView(panel, WithMargins(0, 0, 0, Dp(12)));
        scroll.AddView(content);
        root.AddView(scroll, new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MatchParent,
            ViewGroup.LayoutParams.MatchParent));

        SetContentView(root);
    }

    private EditText CreateLoginInput(string hint, bool isPassword)
    {
        var input = new EditText(this)
        {
            Hint = hint,
            InputType = isPassword
                ? InputTypes.ClassText | InputTypes.TextVariationPassword
                : InputTypes.ClassText
        };
        input.SetSingleLine(true);
        input.SetTextColor(MainTextColor);
        input.SetHintTextColor(SecondaryTextColor);
        input.SetPadding(Dp(12), Dp(11), Dp(12), Dp(11));
        input.Background = RoundedBackground("#171614", "#51432A", 10);
        return input;
    }

    private void ShowInvitationActivationDialog()
    {
        var form = new LinearLayout(this)
        {
            Orientation = Orientation.Vertical
        };
        form.SetPadding(Dp(8), Dp(4), Dp(8), Dp(4));

        var codeInput = CreateLoginInput("РљРѕРґ РїСЂРёРіР»Р°С€РµРЅРёСЏ", false);
        var passwordInput = CreateLoginInput("РќРѕРІС‹Р№ РїР°СЂРѕР»СЊ (РјРёРЅРёРјСѓРј 12 СЃРёРјРІРѕР»РѕРІ)", true);
        var repeatPasswordInput = CreateLoginInput("РџРѕРІС‚РѕСЂРёС‚Рµ РїР°СЂРѕР»СЊ", true);

        form.AddView(codeInput, WithMargins(0, 0, 0, Dp(10)));
        form.AddView(passwordInput, WithMargins(0, 0, 0, Dp(10)));
        form.AddView(repeatPasswordInput, WithMargins(0, 0, 0, Dp(10)));

        var dialog = new AlertDialog.Builder(this)
            .SetTitle("РђРєС‚РёРІР°С†РёСЏ РїСЂРёРіР»Р°С€РµРЅРёСЏ")
            .SetView(form)
            .SetNegativeButton("РћС‚РјРµРЅР°", (sender, args) => { })
            .SetPositiveButton("РђРєС‚РёРІРёСЂРѕРІР°С‚СЊ", (sender, args) => { })
            .Create();

        dialog.Show();

        var activateButton = dialog.GetButton((int)DialogButtonType.Positive);
        

        activateButton.Click += async (_, _) =>
        {
            var code = codeInput.Text?.Trim() ?? string.Empty;
            var password = passwordInput.Text ?? string.Empty;
            var repeatPassword = repeatPasswordInput.Text ?? string.Empty;

            if (string.IsNullOrWhiteSpace(code) ||
                string.IsNullOrWhiteSpace(password) ||
                string.IsNullOrWhiteSpace(repeatPassword))
            {
                new AlertDialog.Builder(this)
                    .SetMessage("Р—Р°РїРѕР»РЅРёС‚Рµ РІСЃРµ РїРѕР»СЏ.")
                    .SetPositiveButton("РћРљ", (s, e) => { })
                    .Show();
                return;
            }

            if (password.Length < 12)
            {
                new AlertDialog.Builder(this)
                    .SetMessage("РџР°СЂРѕР»СЊ РґРѕР»Р¶РµРЅ СЃРѕРґРµСЂР¶Р°С‚СЊ РјРёРЅРёРјСѓРј 12 СЃРёРјРІРѕР»РѕРІ.")
                    .SetPositiveButton("РћРљ", (s, e) => { })
                    .Show();
                return;
            }

            if (password != repeatPassword)
            {
                new AlertDialog.Builder(this)
                    .SetMessage("РџР°СЂРѕР»Рё РЅРµ СЃРѕРІРїР°РґР°СЋС‚.")
                    .SetPositiveButton("РћРљ", (s, e) => { })
                    .Show();
                return;
            }

            if (_coreApiClient == null)
            {
                new AlertDialog.Builder(this)
                    .SetMessage("Core API РЅРµ РёРЅРёС†РёР°Р»РёР·РёСЂРѕРІР°РЅ.")
                    .SetPositiveButton("РћРљ", (s, e) => { })
                    .Show();
                return;
            }

            activateButton.Enabled = false;

            try
            {
                var result = await _coreApiClient.ActivateInvitationAsync(code, password);

                if (result.Success)
                {
                    dialog.Dismiss();

                    new AlertDialog.Builder(this)
                        .SetTitle("РђРєРєР°СѓРЅС‚ Р°РєС‚РёРІРёСЂРѕРІР°РЅ")
                        .SetMessage("РџСЂРёРіР»Р°С€РµРЅРёРµ СѓСЃРїРµС€РЅРѕ Р°РєС‚РёРІРёСЂРѕРІР°РЅРѕ. РўРµРїРµСЂСЊ РІС‹ РјРѕР¶РµС‚Рµ РІРѕР№С‚Рё РІ MOMENTUM.")
                        .SetPositiveButton("РћРљ", (sender, args) =>
                        {
                            BuildLoginScreen("РђРєРєР°СѓРЅС‚ Р°РєС‚РёРІРёСЂРѕРІР°РЅ. РўРµРїРµСЂСЊ РІРѕР№РґРёС‚Рµ.");
                        })
                        .Show();
                }
                else
                {
                    new AlertDialog.Builder(this)
                        .SetMessage(result.Message ?? "РќРµ СѓРґР°Р»РѕСЃСЊ Р°РєС‚РёРІРёСЂРѕРІР°С‚СЊ РїСЂРёРіР»Р°С€РµРЅРёРµ.")
                        .SetPositiveButton("РћРљ", (s, e) => { })
                        .Show();
                    activateButton.Enabled = true;
                }
            }
            catch (CoreApiException ex)
            {
                new AlertDialog.Builder(this)
                    .SetMessage($"РћС€РёР±РєР° Р°РєС‚РёРІР°С†РёРё: {ex.Message}")
                    .SetPositiveButton("РћРљ", (s, e) => { })
                    .Show();
                activateButton.Enabled = true;
            }
            catch (Exception ex)
            {
                new AlertDialog.Builder(this)
                    .SetMessage($"РќРµ СѓРґР°Р»РѕСЃСЊ РїРѕРґРєР»СЋС‡РёС‚СЊСЃСЏ: {ex.Message}")
                    .SetPositiveButton("РћРљ", (s, e) => { })
                    .Show();
                activateButton.Enabled = true;
            }
        };
    }
    private async Task LoginAndLoadAsync(string userId, string password, bool rememberMe, TextView loginButton)
    {
        if (_coreApiClient == null || _authTokenStore == null)
        {
            SetLoginStatus("РљРѕРјРїРѕРЅРµРЅС‚С‹ Р°РІС‚РѕСЂРёР·Р°С†РёРё РЅРµ РёРЅРёС†РёР°Р»РёР·РёСЂРѕРІР°РЅС‹.");
            return;
        }

        if (string.IsNullOrWhiteSpace(userId) || string.IsNullOrWhiteSpace(password))
        {
            SetLoginStatus("Р’РІРµРґРёС‚Рµ UUID РїРѕР»СЊР·РѕРІР°С‚РµР»СЏ Рё РїР°СЂРѕР»СЊ.");
            return;
        }

        loginButton.Enabled = false;
        SetLoginStatus("РџСЂРѕРІРµСЂСЏРµРј РґР°РЅРЅС‹Рµ Рё Р·Р°РіСЂСѓР¶Р°РµРј СЂР°Р±РѕС‡РёРµ РїСЂРѕСЃС‚СЂР°РЅСЃС‚РІР°...");

        try
        {
            var token = await _coreApiClient.LoginAsync(userId, password);
            await LoadSessionDataAsync(token);
            _authTokenStore.SaveToken(token);
            if (rememberMe)
                _authTokenStore.SaveCredentials(userId, password);
            else
                _authTokenStore.ClearCredentials();

            _isAuthenticated = true;
            BuildWorkspaceScreen();
            SetStatus($"Р’С…РѕРґ РІС‹РїРѕР»РЅРµРЅ. РћСЂРіР°РЅРёР·Р°С†РёР№: {_organizations.Count}; СЂР°Р±РѕС‡РёС… РїСЂРѕСЃС‚СЂР°РЅСЃС‚РІ: {_workspaces.Count}.");
            HandleIncomingShare(Intent);
        }
        catch (CoreApiException ex)
        {
            SetLoginStatus($"РћС€РёР±РєР° РІС…РѕРґР°: {ex.Message}");
        }
        catch (Exception ex)
        {
            SetLoginStatus($"РќРµ СѓРґР°Р»РѕСЃСЊ РїРѕРґРєР»СЋС‡РёС‚СЊСЃСЏ: {ex.Message}");
        }
        finally
        {
            loginButton.Enabled = true;
        }
    }

    private async Task LoadSessionDataAsync(string token)
    {
        if (_coreApiClient == null)
            throw new InvalidOperationException("Core API client is not initialized.");

        var currentUser = await _coreApiClient.GetCurrentUserAsync(token);
        _currentUserRole = currentUser.Role ?? string.Empty;

        var organizations = await _coreApiClient.GetOrganizationsAsync(token);
        var organizationWorkspaces = new List<WorkspaceDto>();

        foreach (var organization in organizations)
        {
            if (!organization.Active)
                continue;

            var items = await _coreApiClient.GetOrganizationWorkspacesAsync(organization.Id, token);
            foreach (var item in items)
                AddWorkspaceIfMissing(organizationWorkspaces, item);
        }

        var personalWorkspaces = await _coreApiClient.GetWorkspacesAsync(token);
        foreach (var item in personalWorkspaces)
            AddWorkspaceIfMissing(organizationWorkspaces, item);

        _organizations.Clear();
        foreach (var organization in organizations)
        {
            if (organization.Active)
                _organizations.Add(organization);
        }

        _workspaces.Clear();
        _workspaces.AddRange(organizationWorkspaces);
    }

    private static void AddWorkspaceIfMissing(List<WorkspaceDto> destination, WorkspaceDto candidate)
    {
        foreach (var existing in destination)
        {
            if (string.Equals(existing.Id, candidate.Id, StringComparison.Ordinal))
                return;
        }

        if (candidate.Active)
            destination.Add(candidate);
    }

    private void SetLoginStatus(string message)
    {
        if (_loginStatusText != null)
            _loginStatusText.Text = message;
    }

    private void Logout()
    {
        _authTokenStore?.ClearToken();
        _isAuthenticated = false;
        _organizations.Clear();
        _workspaces.Clear();
        BuildLoginScreen("Р’С‹ РІС‹С€Р»Рё РёР· Р°РєРєР°СѓРЅС‚Р°. Р”Р»СЏ РїСЂРѕРґРѕР»Р¶РµРЅРёСЏ РІРѕР№РґРёС‚Рµ СЃРЅРѕРІР°.");
    }

    // ---------------------------------------------------------
    // MAIN WORKSPACE
    // ---------------------------------------------------------

    private void BuildWorkspaceScreen()
    {
        // Mobile-first MOMENTUM shell: header, scrollable workspace, fixed bottom navigation.
        var root = new LinearLayout(this)
        {
            Orientation = Orientation.Vertical
        };
        root.SetBackgroundColor(BackgroundColor);

        // Unified brand header
        var header = new LinearLayout(this)
        {
            Orientation = Orientation.Horizontal
        };
        header.SetGravity(GravityFlags.CenterVertical);
        header.SetPadding(Dp(18), Dp(15), Dp(18), Dp(13));
        header.SetBackgroundColor(Color.ParseColor("#12110F"));

        var brand = new LinearLayout(this)
        {
            Orientation = Orientation.Vertical
        };
        brand.AddView(CreateText("MOMENTUM", 21, "#D8B66A", true));
        brand.AddView(
            CreateText("РњРћР‘РР›Р¬РќРћР• Р РђР‘РћР§Р•Р• РџР РћРЎРўР РђРќРЎРўР’Рћ", 9, "#AAA49A"),
            WithMargins(0, Dp(2), 0, 0));

        header.AddView(
            brand,
            new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WrapContent, 1));

        var statusBadge = CreateText("в—Џ  ACTIVE", 10, "#D8B66A", true);
        statusBadge.SetPadding(Dp(10), Dp(7), Dp(10), Dp(7));
        statusBadge.Background = RoundedBackground("#282117", "#51432A", 20);
        header.AddView(statusBadge);

        root.AddView(header, new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MatchParent, ViewGroup.LayoutParams.WrapContent));

        var divider = new View(this);
        divider.SetBackgroundColor(Color.ParseColor("#39332A"));
        root.AddView(divider, new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MatchParent, Dp(1)));

        // Scrollable mobile workspace
        var scroll = new ScrollView(this)
        {
            FillViewport = true,
            VerticalScrollBarEnabled = false
        };

        var body = new LinearLayout(this)
        {
            Orientation = Orientation.Vertical
        };
        body.SetPadding(Dp(16), Dp(17), Dp(16), Dp(22));

        AddText(body, "РђРљРљРђРЈРќРўР«", 11, "#D8B66A", true, 0, Dp(9));

        var accountScroll = new HorizontalScrollView(this)
        {
            HorizontalScrollBarEnabled = false
        };
        _accountCardsContainer = new LinearLayout(this)
        {
            Orientation = Orientation.Horizontal
        };
        accountScroll.AddView(_accountCardsContainer);
        body.AddView(accountScroll);

        _statusText = CreateText(
            "РњРѕР±РёР»СЊРЅРѕРµ РїСЂРѕСЃС‚СЂР°РЅСЃС‚РІРѕ РіРѕС‚РѕРІРѕ. РђРєРєР°СѓРЅС‚С‹ РїРѕРєР° РЅРµ РїРѕРґРєР»СЋС‡РµРЅС‹",
            12,
            "#AAA49A");
        _statusText.SetPadding(Dp(13), Dp(12), Dp(13), Dp(12));
        _statusText.Background = RoundedBackground("#1B1916", "#39332A", 12);
        body.AddView(_statusText, WithMargins(0, Dp(14), 0, Dp(17)));

        _mainContentContainer = new LinearLayout(this)
        {
            Orientation = Orientation.Vertical
        };
        body.AddView(_mainContentContainer);

        scroll.AddView(body);
        root.AddView(scroll, new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MatchParent, 0, 1));

        // Fixed navigation, always available on phone
        _navigationContainer = new LinearLayout(this)
        {
            Orientation = Orientation.Horizontal
        };
        _navigationContainer.SetBackgroundColor(Color.ParseColor("#191715"));
        _navigationContainer.SetPadding(Dp(5), Dp(7), Dp(5), Dp(7));

        var navDivider = new View(this);
        navDivider.SetBackgroundColor(Color.ParseColor("#39332A"));
        root.AddView(navDivider, new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MatchParent, Dp(1)));

        root.AddView(_navigationContainer, new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MatchParent, Dp(64)));

        SetContentView(root);

        RenderAccountCards();
        RenderNavigation();
        RenderSection();
    }
    // ---------------------------------------------------------
    // ACCOUNT SWITCHING
    // ---------------------------------------------------------

    private void RenderAccountCards()
    {
        if (_accountCardsContainer == null)
            return;

        _accountCardsContainer.RemoveAllViews();

        foreach (var account in _accounts)
        {
            bool selected = account.Id == _selectedAccountId;

            var card = new LinearLayout(this) { Orientation = Orientation.Vertical };
            card.SetGravity(GravityFlags.Center);

            card.SetPadding(Dp(8), Dp(8), Dp(8), Dp(8));

            card.Background = RoundedBackground(
                selected ? "#49391D" : "#252525",
                selected ? "#D8B66A" : "#454545",
                12);

            var cardParams = new LinearLayout.LayoutParams(
                Dp(100),
                Dp(94));

            cardParams.RightMargin = Dp(8);

            var logo = CreateText(
                "WA",
                15,
                "#D8B66A",
                true);

            logo.Gravity = GravityFlags.Center;
            logo.Background = RoundedBackground(
                "#363029", "#51432A", 50);

            card.AddView(
                logo,
                new LinearLayout.LayoutParams(Dp(34), Dp(34)));

            var name = CreateText(
                account.Name,
                11,
                "#F3E9D4",
                true);

            name.Gravity = GravityFlags.Center;

            card.AddView(
                name,
                WithMargins(0, Dp(5), 0, 0));

            var state = CreateText(
                selected ? "Р’С‹Р±СЂР°РЅ" : account.Status,
                9,
                selected ? "#D8B66A" : "#AAA49A");

            state.Gravity = GravityFlags.Center;

            card.AddView(state);

            card.Click += (_, _) =>
            {
                _selectedAccountId = account.Id;

                RenderAccountCards();

                if (_currentSection == "chats")
                    RenderSection();
                else
                    SetStatus($"Р’С‹Р±СЂР°РЅ {account.Name}. РџРѕРґРєР»СЋС‡РµРЅРёРµ РµС‰С‘ РЅРµ РЅР°СЃС‚СЂРѕРµРЅРѕ.");
            };

            _accountCardsContainer.AddView(card, cardParams);
        }
    }

    // ---------------------------------------------------------
    // NAVIGATION
    // ---------------------------------------------------------

    private void RenderNavigation()
    {
        if (_navigationContainer == null)
            return;

        _navigationContainer.RemoveAllViews();

        AddNavigationItem("вЊ‚", "home");
        AddNavigationItem("в—‰", "chats");
        AddNavigationItem("в™™", "accounts");
        AddNavigationItem("в‹Ї", "tools");
    }

    private void AddNavigationItem(string title, string section)
    {
        if (_navigationContainer == null)
            return;

        bool selected = _currentSection == section;

        var item = CreateText(
            title,
            25,
            selected ? "#D8B66A" : "#AAA49A",
            selected);

        item.Gravity = GravityFlags.Center;
        item.SetPadding(Dp(2), Dp(3), Dp(2), Dp(3));

        item.Click += (_, _) =>
        {
            _currentSection = section;
            RenderNavigation();
            RenderSection();
        };

        _navigationContainer.AddView(
            item,
            new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.MatchParent, 1));
    }

    // ---------------------------------------------------------
    // SECTION RENDERING
    // ---------------------------------------------------------

    private void RenderSection()
    {
        if (_mainContentContainer == null)
            return;

        _mainContentContainer.RemoveAllViews();

        switch (_currentSection)
        {
            case "home":
                RenderHomeSection();
                break;

            case "chats":
                RenderChatsSection();
                break;

            case "accounts":
                RenderAccountsSection();
                break;

            case "tools":
                RenderToolsSection();
                break;

            case "files":
                RenderBridgeSection();
                break;
        }
    }

    private void RenderHomeSection()
    {
        if (_mainContentContainer == null)
            return;

        AddText(
            _mainContentContainer,
            "Р”РѕР±СЂРѕ РїРѕР¶Р°Р»РѕРІР°С‚СЊ",
            25,
            "#F3E9D4",
            true);

        AddText(
            _mainContentContainer,
            "РўРІРѕС‘ СЂР°Р±РѕС‡РµРµ РїСЂРѕСЃС‚СЂР°РЅСЃС‚РІРѕ MOMENTUM",
            13,
            "#AAA49A",
            false,
            Dp(5),
            Dp(18));

        var accessPanel = CreatePanel();
        accessPanel.AddView(CreateText("Р”РѕСЃС‚СѓРї РѕРїРµСЂР°С‚РѕСЂР°", 15, "#D8B66A", true));
        accessPanel.AddView(
            CreateText($"РћСЂРіР°РЅРёР·Р°С†РёР№: {_organizations.Count}", 12, "#F3E9D4"),
            WithMargins(0, Dp(8), 0, Dp(3)));

        if (_organizations.Count == 0)
        {
            accessPanel.AddView(CreateText("РќРµС‚ Р°РєС‚РёРІРЅС‹С… РѕСЂРіР°РЅРёР·Р°С†РёР№.", 11, "#AAA49A"));
        }
        else
        {
            foreach (var organization in _organizations)
                AddActionButton(accessPanel, organization.Name + " В· РЈРїСЂР°РІР»РµРЅРёРµ", () => _ = ShowOrganizationMembersAsync(organization));
        }

        if (string.Equals(_currentUserRole, "owner", StringComparison.OrdinalIgnoreCase))
        {
        AddActionButton(
            accessPanel,
            "+ РЎРѕР·РґР°С‚СЊ РѕСЂРіР°РЅРёР·Р°С†РёСЋ",
            ShowCreateOrganizationDialog);
        }
        accessPanel.AddView(
            CreateText($"Р Р°Р±РѕС‡РёС… РїСЂРѕСЃС‚СЂР°РЅСЃС‚РІ: {_workspaces.Count}", 12, "#F3E9D4"),
            WithMargins(0, Dp(8), 0, Dp(3)));

        if (_workspaces.Count == 0)
        {
            accessPanel.AddView(CreateText("Р”РѕСЃС‚СѓРїРЅС‹Рµ СЂР°Р±РѕС‡РёРµ РїСЂРѕСЃС‚СЂР°РЅСЃС‚РІР° РЅРµ РЅР°Р№РґРµРЅС‹.", 11, "#AAA49A"));
        }
        else
        {
            foreach (var workspace in _workspaces)
            {
                var workspaceType = workspace.Type == "master"
                    ? "Р“Р»Р°РІРЅРѕРµ"
                    : workspace.Type == "worker" ? "РћРїРµСЂР°С‚РѕСЂ" : workspace.Type;
                accessPanel.AddView(CreateText($"вЂў {workspace.Name} В· {workspaceType}", 12, "#F3E9D4"));
            }
        }

        _mainContentContainer.AddView(accessPanel, WithMargins(0, 0, 0, Dp(18)));

        AddSectionCard(
            _mainContentContainer,
            "РџРµСЂРµРїРёСЃРєРё",
            "Р’СЃРµ РґРёР°Р»РѕРіРё РІ РѕРґРЅРѕРј СЂР°Р±РѕС‡РµРј РїСЂРѕСЃС‚СЂР°РЅСЃС‚РІРµ",
            "chats");

        AddSectionCard(
            _mainContentContainer,
            "РњРѕРё Р°РєРєР°СѓРЅС‚С‹",
            "РЈРїСЂР°РІР»РµРЅРёРµ РЅРµР·Р°РІРёСЃРёРјС‹РјРё Р°РєРєР°СѓРЅС‚Р°РјРё",
            "accounts");

        AddSectionCard(
            _mainContentContainer,
            "РРЅСЃС‚СЂСѓРјРµРЅС‚С‹",
            "РџРµСЂРµРІРѕРґС‡РёРє, РР-РїРѕРјРѕС‰РЅРёРє Рё Р·Р°РјРµС‚РєРё",
            "tools");

        AddSectionCard(
            _mainContentContainer,
            "РџРµСЂРµРґР°С‡Р° С„Р°Р№Р»РѕРІ",
            "Р Р°Р±РѕС‚Р° СЃ С„Р°Р№Р»Р°РјРё Android Bridge",
            "files");
    }

    private void ShowCreateOrganizationDialog()
    {
        var form = new LinearLayout(this)
        {
            Orientation = Orientation.Vertical
        };
        form.SetPadding(Dp(8), Dp(4), Dp(8), Dp(4));

        var organizationInput = CreateLoginInput("РќР°Р·РІР°РЅРёРµ РѕСЂРіР°РЅРёР·Р°С†РёРё", false);
        var adminNameInput = CreateLoginInput("РРјСЏ РїРµСЂРІРѕРіРѕ Р°РґРјРёРЅРёСЃС‚СЂР°С‚РѕСЂР°", false);
        var adminUsernameInput = CreateLoginInput("Р›РѕРіРёРЅ Р°РґРјРёРЅРёСЃС‚СЂР°С‚РѕСЂР° (РЅРµРѕР±СЏР·Р°С‚РµР»СЊРЅРѕ)", false);

        form.AddView(organizationInput, WithMargins(0, 0, 0, Dp(10)));
        form.AddView(adminNameInput, WithMargins(0, 0, 0, Dp(10)));
        form.AddView(adminUsernameInput, WithMargins(0, 0, 0, Dp(10)));

        var dialog = new AlertDialog.Builder(this)
            .SetTitle("РЎРѕР·РґР°С‚СЊ РѕСЂРіР°РЅРёР·Р°С†РёСЋ")
            .SetView(form)
            .SetNegativeButton("РћС‚РјРµРЅР°", (sender, args) => { })
            .SetPositiveButton("РЎРѕР·РґР°С‚СЊ", (sender, args) =>
            {
                _ = CreateOrganizationAsync(
                    organizationInput.Text?.Trim() ?? string.Empty,
                    adminNameInput.Text?.Trim() ?? string.Empty,
                    adminUsernameInput.Text?.Trim() ?? string.Empty);
            })
            .Create();

        dialog.Show();
    }

    private async Task CreateOrganizationAsync(
        string organizationName,
        string adminName,
        string adminUsername)
    {
        if (string.IsNullOrWhiteSpace(organizationName) ||
            string.IsNullOrWhiteSpace(adminName))
        {
            new AlertDialog.Builder(this)
                .SetTitle("РќРµ Р·Р°РїРѕР»РЅРµРЅС‹ РїРѕР»СЏ")
                .SetMessage("РЈРєР°Р¶РёС‚Рµ РЅР°Р·РІР°РЅРёРµ РѕСЂРіР°РЅРёР·Р°С†РёРё Рё РёРјСЏ РїРµСЂРІРѕРіРѕ Р°РґРјРёРЅРёСЃС‚СЂР°С‚РѕСЂР°.")
                .SetPositiveButton("OK", (sender, args) => { })
                .Show();
            return;
        }

        if (_coreApiClient == null || _authTokenStore == null)
        {
            SetStatus("РљРѕРјРїРѕРЅРµРЅС‚С‹ API РёР»Рё Р°РІС‚РѕСЂРёР·Р°С†РёРё РЅРµРґРѕСЃС‚СѓРїРЅС‹.");
            return;
        }

        var token = _authTokenStore.ReadToken();
        if (string.IsNullOrWhiteSpace(token))
        {
            SetStatus("РЎРµСЃСЃРёСЏ РЅРµ РЅР°Р№РґРµРЅР°. Р’РѕР№РґРёС‚Рµ СЃРЅРѕРІР°.");
            return;
        }

        try
        {
            var result = await _coreApiClient.CreateOrganizationAsync(
                organizationName,
                adminName,
                token,
                string.IsNullOrWhiteSpace(adminUsername) ? null : adminUsername);

            await LoadSessionDataAsync(token);
            RenderSection();

            new AlertDialog.Builder(this)
                .SetTitle("РћСЂРіР°РЅРёР·Р°С†РёСЏ СЃРѕР·РґР°РЅР°")
                .SetMessage(
                    $"РћСЂРіР°РЅРёР·Р°С†РёСЏ: {organizationName}\n\n" +
                    $"РђРґРјРёРЅРёСЃС‚СЂР°С‚РѕСЂ: {result.Username}\n\n" +
                    $"РљРѕРґ РїСЂРёРіР»Р°С€РµРЅРёСЏ:\n{result.InvitationCode}\n\n" +
                    $"Р”РµР№СЃС‚РІРёС‚РµР»РµРЅ РґРѕ: {result.ExpiresAt}\n\n" +
                    "РЎРѕС…СЂР°РЅРёС‚Рµ РєРѕРґ Рё РїРµСЂРµРґР°Р№С‚Рµ РµРіРѕ Р°РґРјРёРЅРёСЃС‚СЂР°С‚РѕСЂСѓ.")
                .SetPositiveButton("OK", (sender, args) => { })
                .Show();
        }
        catch (Exception ex)
        {
            new AlertDialog.Builder(this)
                .SetTitle("РќРµ СѓРґР°Р»РѕСЃСЊ СЃРѕР·РґР°С‚СЊ РѕСЂРіР°РЅРёР·Р°С†РёСЋ")
                .SetMessage(ex.Message)
                .SetPositiveButton("OK", (sender, args) => { })
                .Show();
        }
    }
    private async Task ShowOrganizationMembersAsync(OrganizationDto organization)
    {
        if (_coreApiClient == null || _authTokenStore == null)
            return;

        var token = _authTokenStore.ReadToken();

        if (string.IsNullOrWhiteSpace(token))
        {
            SetStatus("РЎРµСЃСЃРёСЏ РЅРµ РЅР°Р№РґРµРЅР°. Р’РѕР№РґРёС‚Рµ СЃРЅРѕРІР°.");
            return;
        }

        try
        {
            var members = await _coreApiClient.GetOrganizationMembersAsync(
                organization.Id,
                token);

            var message = new System.Text.StringBuilder();

            message.AppendLine($"РћСЂРіР°РЅРёР·Р°С†РёСЏ: {organization.Name}");
            message.AppendLine();
            message.AppendLine($"РЈС‡Р°СЃС‚РЅРёРєРѕРІ: {members.Count}");
            message.AppendLine();

            foreach (var member in members)
            {
                message.AppendLine(member.Name);
                message.AppendLine($"Р РѕР»СЊ: {member.Role}");
                message.AppendLine($"РЎС‚Р°С‚СѓСЃ: {(member.Active ? "РђРєС‚РёРІРµРЅ" : "РќРµР°РєС‚РёРІРµРЅ")}");
                message.AppendLine();
            }

            var dialog = new AlertDialog.Builder(this)
                .SetTitle("РЈРїСЂР°РІР»РµРЅРёРµ РѕСЂРіР°РЅРёР·Р°С†РёРµР№")
                .SetMessage(message.ToString())
                .SetPositiveButton("РџСЂРёРіР»Р°СЃРёС‚СЊ РѕРїРµСЂР°С‚РѕСЂР°", (sender, args) =>
                {
                    ShowInviteOperatorDialog(organization);
                })
                .SetNeutralButton("РћР±РЅРѕРІРёС‚СЊ", (sender, args) =>
                {
                    _ = ShowOrganizationMembersAsync(organization);
                })
                .SetNegativeButton("Р—Р°РєСЂС‹С‚СЊ", (sender, args) => { })
                .Create();

            dialog.Show();
        }
        catch (Exception ex)
        {
            new AlertDialog.Builder(this)
                .SetTitle("РќРµ СѓРґР°Р»РѕСЃСЊ Р·Р°РіСЂСѓР·РёС‚СЊ СѓС‡Р°СЃС‚РЅРёРєРѕРІ")
                .SetMessage(ex.Message)
                .SetPositiveButton("РџРѕРІС‚РѕСЂРёС‚СЊ", (sender, args) =>
                {
                    _ = ShowOrganizationMembersAsync(organization);
                })
                .SetNegativeButton("Р—Р°РєСЂС‹С‚СЊ", (sender, args) => { })
                .Show();
        }
    }

    private void ShowInviteOperatorDialog(OrganizationDto organization)
    {
        var form = new LinearLayout(this)
        {
            Orientation = Orientation.Vertical
        };

        form.SetPadding(Dp(8), Dp(4), Dp(8), Dp(4));

        var nameInput = CreateLoginInput("РРјСЏ РѕРїРµСЂР°С‚РѕСЂР°", false);
        var usernameInput = CreateLoginInput("Р›РѕРіРёРЅ (РЅРµРѕР±СЏР·Р°С‚РµР»СЊРЅРѕ)", false);

        form.AddView(nameInput, WithMargins(0, 0, 0, Dp(10)));
        form.AddView(usernameInput, WithMargins(0, 0, 0, Dp(10)));

        var dialog = new AlertDialog.Builder(this)
            .SetTitle("РџСЂРёРіР»Р°СЃРёС‚СЊ РѕРїРµСЂР°С‚РѕСЂР°")
            .SetView(form)
            .SetNegativeButton("РћС‚РјРµРЅР°", (sender, args) => { })
            .SetPositiveButton("РЎРѕР·РґР°С‚СЊ РїСЂРёРіР»Р°С€РµРЅРёРµ", (sender, args) =>
            {
                _ = CreateOperatorInvitationAsync(
                    organization,
                    nameInput.Text?.Trim() ?? string.Empty,
                    usernameInput.Text?.Trim() ?? string.Empty);
            })
            .Create();

        dialog.Show();
    }

    private async Task CreateOperatorInvitationAsync(
        OrganizationDto organization,
        string name,
        string username)
    {
        if (string.IsNullOrWhiteSpace(name))
        {
            new AlertDialog.Builder(this)
                .SetTitle("РќРµ СѓРєР°Р·Р°РЅРѕ РёРјСЏ")
                .SetMessage("Р’РІРµРґРёС‚Рµ РёРјСЏ РѕРїРµСЂР°С‚РѕСЂР°.")
                .SetPositiveButton("OK", (sender, args) => { })
                .Show();

            return;
        }

        if (_coreApiClient == null || _authTokenStore == null)
            return;

        var token = _authTokenStore.ReadToken();

        if (string.IsNullOrWhiteSpace(token))
        {
            SetStatus("РЎРµСЃСЃРёСЏ РЅРµ РЅР°Р№РґРµРЅР°. Р’РѕР№РґРёС‚Рµ СЃРЅРѕРІР°.");
            return;
        }

        try
        {
            var result = await _coreApiClient.InviteOperatorAsync(
                organization.Id,
                name,
                token,
                string.IsNullOrWhiteSpace(username) ? null : username);

            new AlertDialog.Builder(this)
                .SetTitle("РџСЂРёРіР»Р°С€РµРЅРёРµ СЃРѕР·РґР°РЅРѕ")
                .SetMessage(
                    $"РћСЂРіР°РЅРёР·Р°С†РёСЏ: {organization.Name}\n\n" +
                    $"РћРїРµСЂР°С‚РѕСЂ: {name}\n\n" +
                    $"Р›РѕРіРёРЅ: {result.Username}\n\n" +
                    $"РљРѕРґ РїСЂРёРіР»Р°С€РµРЅРёСЏ:\n{result.InvitationCode}\n\n" +
                    $"Р”РµР№СЃС‚РІРёС‚РµР»РµРЅ РґРѕ: {result.ExpiresAt}\n\n" +
                    "РџРµСЂРµРґР°Р№С‚Рµ РѕРїРµСЂР°С‚РѕСЂСѓ Р»РѕРіРёРЅ Рё РєРѕРґ РґР»СЏ Р°РєС‚РёРІР°С†РёРё.")
                .SetPositiveButton("OK", (sender, args) =>
                {
                    _ = ShowOrganizationMembersAsync(organization);
                })
                .Show();
        }
        catch (Exception ex)
        {
            new AlertDialog.Builder(this)
                .SetTitle("РќРµ СѓРґР°Р»РѕСЃСЊ СЃРѕР·РґР°С‚СЊ РїСЂРёРіР»Р°С€РµРЅРёРµ")
                .SetMessage(ex.Message)
                .SetPositiveButton("OK", (sender, args) => { })
                .Show();
        }
    }
    private void RenderChatsSection()
    {
        if (_mainContentContainer == null)
            return;

        if (!string.IsNullOrEmpty(_openedChatId))
        {
            var openedChat = _chats.Find(c => c.Id == _openedChatId);

            if (openedChat != null)
            {
                RenderChatDetailSection(openedChat);
                return;
            }

            _openedChatId = null;
        }

        AddText(
            _mainContentContainer,
            "РџРµСЂРµРїРёСЃРєРё",
            24,
            "#F3E9D4",
            true);

        AddText(
            _mainContentContainer,
            "Р’СЃРµ Р°РєРєР°СѓРЅС‚С‹",
            14,
            "#D8B66A",
            true,
            Dp(8),
            Dp(14));

        var filters = new LinearLayout(this)
        {
            Orientation = Orientation.Horizontal
        };

        filters.SetPadding(0, Dp(4), 0, Dp(4));

        void AddChatFilter(string id, string name)
        {
            bool selected = _chatFilterAccountId == id;

            var button = CreateText(
                name,
                12,
                selected ? "#D8B66A" : "#AAA49A",
                selected);

            button.Gravity = GravityFlags.Center;
            button.SetPadding(Dp(12), Dp(9), Dp(12), Dp(9));

            button.Background = RoundedBackground(
                selected ? "#49391D" : "#252525",
                selected ? "#D8B66A" : "#454545",
                10);

            var parameters = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WrapContent,
                ViewGroup.LayoutParams.WrapContent);

            parameters.RightMargin = Dp(7);

            button.Click += (_, _) =>
            {
                _chatFilterAccountId = id;
                RenderSection();
            };

            filters.AddView(button, parameters);
        }

        AddChatFilter("all", "Р’СЃРµ");

        foreach (var account in _accounts)
            AddChatFilter(account.Id, account.Name);

        _mainContentContainer.AddView(
            filters,
            WithMargins(0, Dp(5), 0, Dp(10)));

        var visibleChats = new List<ChatEntry>();

        foreach (var chat in _chats)
        {
            if (_chatFilterAccountId == "all" ||
                chat.AccountId == _chatFilterAccountId)
            {
                visibleChats.Add(chat);
            }
        }

        if (visibleChats.Count == 0)
        {
            var empty = CreatePanel();

            empty.AddView(
                CreateText("РџРѕРєР° РЅРµС‚ РїРµСЂРµРїРёСЃРѕРє", 17, "#F3E9D4", true));

            string description;

            if (_chatFilterAccountId == "all")
            {
                description =
                    "РџРµСЂРµРїРёСЃРєРё СЃРѕ РІСЃРµС… WhatsApp-Р°РєРєР°СѓРЅС‚РѕРІ Р±СѓРґСѓС‚ РѕС‚РѕР±СЂР°Р¶Р°С‚СЊСЃСЏ Р·РґРµСЃСЊ.";
            }
            else
            {
                AccountSlot? filteredAccount = null;

                foreach (var account in _accounts)
                {
                    if (account.Id == _chatFilterAccountId)
                    {
                        filteredAccount = account;
                        break;
                    }
                }

                description = filteredAccount == null
                    ? "Р’С‹Р±СЂР°РЅРЅС‹Р№ Р°РєРєР°СѓРЅС‚ РЅРµ РЅР°Р№РґРµРЅ."
                    : $"Р—РґРµСЃСЊ Р±СѓРґСѓС‚ РѕС‚РѕР±СЂР°Р¶Р°С‚СЊСЃСЏ РїРµСЂРµРїРёСЃРєРё Р°РєРєР°СѓРЅС‚Р° {filteredAccount.Name}.";
            }

            empty.AddView(
                CreateText(description, 13, "#AAA49A"),
                WithMargins(0, Dp(8), 0, 0));

            empty.AddView(
                CreateText(
                    "РџРѕСЃР»Рµ РїРѕРґРєР»СЋС‡РµРЅРёСЏ WhatsApp Р·РґРµСЃСЊ РїРѕСЏРІСЏС‚СЃСЏ РєРѕРЅС‚Р°РєС‚С‹, СЃРѕРѕР±С‰РµРЅРёСЏ Рё РјРµРґРёР°С„Р°Р№Р»С‹. РЈ РєР°Р¶РґРѕРіРѕ С‡Р°С‚Р° Р±СѓРґРµС‚ СѓРєР°Р·Р°РЅ Р°РєРєР°СѓРЅС‚, С‡РµСЂРµР· РєРѕС‚РѕСЂС‹Р№ РІРµРґС‘С‚СЃСЏ РїРµСЂРµРїРёСЃРєР°.",
                    12,
                    "#AAA49A"),
                WithMargins(0, Dp(8), 0, 0));

            _mainContentContainer.AddView(
                empty,
                WithMargins(0, Dp(5), 0, 0));

            return;
        }

        foreach (var chat in visibleChats)
        {
            var chatPanel = CreatePanel();

            var header = new LinearLayout(this)
            {
                Orientation = Orientation.Horizontal
            };

            header.SetGravity(GravityFlags.CenterVertical);

            var contactName = CreateText(
                chat.ContactName,
                15,
                "#F3E9D4",
                true);

            header.AddView(
                contactName,
                new LinearLayout.LayoutParams(
                    0,
                    ViewGroup.LayoutParams.WrapContent,
                    1));

            if (chat.UnreadCount > 0)
            {
                var unread = CreateText(
                    chat.UnreadCount.ToString(),
                    11,
                    "#101010",
                    true);

                unread.Gravity = GravityFlags.Center;
                unread.SetPadding(Dp(8), Dp(4), Dp(8), Dp(4));
                unread.Background = RoundedBackground(
                    "#D8B66A",
                    "#D8B66A",
                    20);

                header.AddView(unread);
            }

            chatPanel.AddView(header);

            string lastMessage = string.IsNullOrWhiteSpace(chat.LastMessage)
                ? "РЎРѕРѕР±С‰РµРЅРёРµ"
                : chat.LastMessage;

            chatPanel.AddView(
                CreateText(lastMessage, 12, "#AAA49A"),
                WithMargins(0, Dp(7), 0, Dp(8)));

            string accountName = "WhatsApp";

            foreach (var account in _accounts)
            {
                if (account.Id == chat.AccountId)
                {
                    accountName = account.Name;
                    break;
                }
            }

            var footer = new LinearLayout(this)
            {
                Orientation = Orientation.Horizontal
            };

            footer.SetGravity(GravityFlags.CenterVertical);

            var accountLabel = CreateText(
                accountName,
                10,
                "#D8B66A");

            footer.AddView(
                accountLabel,
                new LinearLayout.LayoutParams(
                    0,
                    ViewGroup.LayoutParams.WrapContent,
                    1));

            footer.AddView(
                CreateText(chat.LastMessageTime, 10, "#AAA49A"));

            chatPanel.AddView(footer);

            chatPanel.Click += (_, _) =>
            {
                _openedChatId = chat.Id;
                RenderSection();
            };

            _mainContentContainer.AddView(
                chatPanel,
                WithMargins(0, 0, 0, Dp(9)));
        }
    }
        private void RenderChatDetailSection(ChatEntry chat)
    {
        if (_mainContentContainer == null)
            return;

        var backButton = CreateText(
            "в†ђ РќР°Р·Р°Рґ Рє РїРµСЂРµРїРёСЃРєР°Рј",
            14,
            "#D8B66A",
            true);

        backButton.SetPadding(Dp(5), Dp(8), Dp(5), Dp(12));

        backButton.Click += (_, _) =>
        {
            _openedChatId = null;
            RenderSection();
        };

        _mainContentContainer.AddView(backButton);

        AddText(
            _mainContentContainer,
            chat.ContactName,
            24,
            "#F3E9D4",
            true,
            Dp(5),
            Dp(5));

        string accountName = "WhatsApp";

        foreach (var account in _accounts)
        {
            if (account.Id == chat.AccountId)
            {
                accountName = account.Name;
                break;
            }
        }

        AddText(
            _mainContentContainer,
            accountName,
            12,
            "#D8B66A",
            false,
            0,
            Dp(15));

        var historyContainer = new LinearLayout(this)
        {
            Orientation = Orientation.Vertical
        };

        historyContainer.SetPadding(
            Dp(4),
            Dp(4),
            Dp(4),
            Dp(8));

        _mainContentContainer.AddView(
            historyContainer,
            WithMargins(0, 0, 0, Dp(12)));

        _ = LoadChatHistoryAsync(
            chat.Id,
            chat.AccountId,
            historyContainer);

        var input = new EditText(this)
        {
            Hint = "Р’РІРµРґРёС‚Рµ СЃРѕРѕР±С‰РµРЅРёРµ...",
            TextSize = 14
        };

        input.SetTextColor(Color.ParseColor("#F3E9D4"));
        input.SetHintTextColor(Color.ParseColor("#AAA49A"));
        input.SetPadding(Dp(12), Dp(12), Dp(12), Dp(12));

        input.Background = RoundedBackground(
            "#201D18",
            "#45413A",
            12);

        _mainContentContainer.AddView(
            input,
            WithMargins(0, 0, 0, Dp(10)));
    }

    private async Task LoadChatHistoryAsync(
        string chatId,
        string accountId,
        LinearLayout historyContainer)
    {
        try
        {
            if (_messageStore == null)
                return;

            var messages = await _messageStore.GetChatHistoryAsync(
                chatId,
                accountId,
                50);

            RunOnUiThread(() =>
            {
                if (_openedChatId != chatId)
                    return;

                historyContainer.RemoveAllViews();

                if (messages == null || messages.Count == 0)
                {
                    AddText(
                        historyContainer,
                        "РСЃС‚РѕСЂРёСЏ СЃРѕРѕР±С‰РµРЅРёР№ РїРѕРєР° РїСѓСЃС‚Р°",
                        13,
                        "#AAA49A",
                        false,
                        Dp(8),
                        Dp(8));

                    return;
                }

                foreach (var message in messages)
                {
                    bool outgoing = message.Direction == "outgoing";

                    var messagePanel = CreatePanel();

                    AddText(
                        messagePanel,
                        message.OriginalText ?? "",
                        14,
                        "#F3E9D4");

                    AddText(
                        messagePanel,
                        message.TimestampUtc.ToLocalTime().ToString("dd.MM.yyyy HH:mm"),
                        10,
                        "#AAA49A",
                        false,
                        Dp(6));

                    var messageRow = new LinearLayout(this)
                    {
                        Orientation = Orientation.Horizontal
                    };

                    messageRow.AddView(
                        messagePanel,
                        new LinearLayout.LayoutParams(
                            Dp(280),
                            ViewGroup.LayoutParams.WrapContent));

                    var rowParams = new LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.MatchParent,
                        ViewGroup.LayoutParams.WrapContent);

                    rowParams.Gravity = outgoing
                        ? GravityFlags.Right
                        : GravityFlags.Left;

                    historyContainer.AddView(
                        messageRow,
                        rowParams);
                }
            });
        }
        catch (Exception ex)
        {
            RunOnUiThread(() =>
            {
                if (_openedChatId != chatId)
                    return;

                AddText(
                    historyContainer,
                    "РќРµ СѓРґР°Р»РѕСЃСЊ Р·Р°РіСЂСѓР·РёС‚СЊ РёСЃС‚РѕСЂРёСЋ СЃРѕРѕР±С‰РµРЅРёР№",
                    12,
                    "#E57373");

                System.Diagnostics.Debug.WriteLine(
                    "Chat history error: " + ex);
            });
        }
    }

    private void RenderAccountsSection()
    {
        if (_mainContentContainer == null)
            return;

        AddText(
            _mainContentContainer,
            "РЈРїСЂР°РІР»РµРЅРёРµ Р°РєРєР°СѓРЅС‚Р°РјРё",
            22,
            "#F3E9D4",
            true);

        AddText(
            _mainContentContainer,
            "РљР°Р¶РґС‹Р№ Р°РєРєР°СѓРЅС‚ Р±СѓРґРµС‚ РёРјРµС‚СЊ СЃРѕР±СЃС‚РІРµРЅРЅС‹Рµ РєРѕРЅС‚Р°РєС‚С‹ Рё РїРµСЂРµРїРёСЃРєРё.",
            13,
            "#AAA49A",
            false,
            Dp(6),
            Dp(15));

        foreach (var account in _accounts)
        {
            var row = CreatePanel();

            row.AddView(
                CreateText(account.Name, 15, "#F3E9D4", true));

            row.AddView(
                CreateText(
                    string.IsNullOrWhiteSpace(account.PhoneNumber)
                        ? account.Status
                        : $"{account.Status} В· {account.PhoneNumber}",
                    11,
                    "#AAA49A"),
                WithMargins(0, Dp(5), 0, 0));

            if (account.Id == _selectedAccountId)
            {
                row.Background = RoundedBackground(
                    "#302719", "#D8B66A", 12);

                row.AddView(
                    CreateText(
                        "Р’С‹Р±СЂР°РЅ РґР»СЏ СЂР°Р±РѕС‚С‹",
                        10,
                        "#D8B66A",
                        true),
                    WithMargins(0, Dp(5), 0, 0));
            }

            row.Click += (_, _) =>
            {
                _selectedAccountId = account.Id;
                RenderAccountCards();
                RenderSection();
                SetStatus($"Р’С‹Р±СЂР°РЅ {account.Name}.");
            };

            _mainContentContainer.AddView(
                row,
                WithMargins(0, 0, 0, Dp(9)));
        }

        AddActionButton(
            _mainContentContainer,
            "+ Р”РѕР±Р°РІРёС‚СЊ WhatsApp",
            ShowAddWhatsAppDialog);
    }

    private void ShowAddWhatsAppDialog()
    {
        var form = new LinearLayout(this)
        {
            Orientation = Orientation.Vertical
        };

        form.SetPadding(Dp(8), Dp(4), Dp(8), Dp(4));

        var nameInput = CreateLoginInput("РќР°Р·РІР°РЅРёРµ Р°РєРєР°СѓРЅС‚Р°", false);
        form.AddView(nameInput);

        var dialog = new AlertDialog.Builder(this)
            .SetTitle("Р”РѕР±Р°РІРёС‚СЊ WhatsApp")
            .SetView(form)
            .SetNegativeButton("РћС‚РјРµРЅР°", (sender, args) => { })
            .SetPositiveButton("Р”РѕР±Р°РІРёС‚СЊ", (sender, args) => { })
            .Create();

        dialog.Show();

        dialog.GetButton((int)DialogButtonType.Positive).Click += (_, _) =>
        {
            var name = nameInput.Text?.Trim() ?? string.Empty;

            if (string.IsNullOrWhiteSpace(name))
            {
                new AlertDialog.Builder(this)
                    .SetMessage("Р’РІРµРґРёС‚Рµ РЅР°Р·РІР°РЅРёРµ Р°РєРєР°СѓРЅС‚Р°.")
                    .SetPositiveButton("РћРљ", (sender, args) => { })
                    .Show();
                return;
            }

            int number = _accounts.Count + 1;
            string id = $"wa{number}";

            var account = new AccountSlot(
                id,
                name,
                "РќРµ РїРѕРґРєР»СЋС‡С‘РЅ",
                null);

            _accounts.Add(account);
            _selectedAccountId = account.Id;

            RenderAccountCards();
            RenderSection();

            SetStatus($"Р”РѕР±Р°РІР»РµРЅ Р°РєРєР°СѓРЅС‚ {account.Name}. РџРѕРґРєР»СЋС‡РµРЅРёРµ РµС‰С‘ РЅРµ РЅР°СЃС‚СЂРѕРµРЅРѕ.");

            dialog.Dismiss();
        };
    }
    private void RenderToolsSection()
    {
        if (_mainContentContainer == null)
            return;

        AddText(_mainContentContainer, "\u0415\u0449\u0451", 24, "#F3E9D4", true);

        AddSectionCard(
            _mainContentContainer,
            "\u0418\u0418-\u043f\u043e\u043c\u043e\u0449\u043d\u0438\u043a",
            "\u041f\u043e\u043c\u043e\u0449\u044c \u0432 \u043f\u043e\u0434\u0433\u043e\u0442\u043e\u0432\u043a\u0435 \u043e\u0442\u0432\u0435\u0442\u043e\u0432",
            null);

        AddSectionCard(
            _mainContentContainer,
            "\u0417\u0430\u043c\u0435\u0442\u043a\u0438",
            "\u0420\u0430\u0431\u043e\u0447\u0438\u0435 \u0437\u0430\u043f\u0438\u0441\u0438 \u0438 \u043a\u043e\u043d\u0442\u0435\u043a\u0441\u0442 \u043e\u0431\u0449\u0435\u043d\u0438\u044f",
            null);

        AddSectionCard(
            _mainContentContainer,
            "\u0424\u0430\u0439\u043b\u044b",
            "\u041f\u0435\u0440\u0435\u0434\u0430\u0447\u0430 \u0438 \u043f\u0440\u043e\u0441\u043c\u043e\u0442\u0440 \u0444\u0430\u0439\u043b\u043e\u0432",
            "files");

        AddActionButton(
            _mainContentContainer,
            "Р’С‹Р№С‚Рё РёР· Р°РєРєР°СѓРЅС‚Р°",
            Logout);
    }

    private void RenderBridgeSection()
    {
        if (_mainContentContainer == null)
            return;

        AddText(
            _mainContentContainer,
            "РџРµСЂРµРґР°С‡Р° С„Р°Р№Р»РѕРІ",
            22,
            "#F3E9D4",
            true);

        AddText(
            _mainContentContainer,
            "РЎРѕС…СЂР°РЅС‘РЅРЅР°СЏ С„СѓРЅРєС†РёСЏ Android Bridge",
            12,
            "#AAA49A",
            false,
            Dp(5),
            Dp(12));

        _outgoingPathText = CreateText(
            "",
            11,
            "#AAA49A");

        AddActionButton(
            _mainContentContainer,
            "РћР±РЅРѕРІРёС‚СЊ СЃРїРёСЃРєРё С„Р°Р№Р»РѕРІ",
            RefreshFileLists);

        AddActionButton(
            _mainContentContainer,
            "Р’С‹Р±СЂР°С‚СЊ РїР°РїРєСѓ WhatsApp Voice Notes",
            ChooseVoiceNotesFolder);

        AddText(
            _mainContentContainer,
            _voiceNotesFolderUri == null
                ? "РџР°РїРєР° РіРѕР»РѕСЃРѕРІС‹С… WhatsApp РЅРµ РїРѕРґРєР»СЋС‡РµРЅР°"
                : "РџР°РїРєР° РіРѕР»РѕСЃРѕРІС‹С… WhatsApp РїРѕРґРєР»СЋС‡РµРЅР°",
            11,
            "#AAA49A",
            false,
            Dp(5),
            Dp(8));

        AddText(
            _mainContentContainer,
            "РџРѕР»СѓС‡РµРЅРЅС‹Рµ С„Р°Р№Р»С‹",
            16,
            "#D8B66A",
            true,
            Dp(15),
            Dp(5));

        _incomingFilesContainer = new LinearLayout(this)
        {
            Orientation = Orientation.Vertical
        };

        _mainContentContainer.AddView(_incomingFilesContainer);

        AddText(
            _mainContentContainer,
            "Р¤Р°Р№Р»С‹ РґР»СЏ РїРµСЂРµРґР°С‡Рё",
            16,
            "#D8B66A",
            true,
            Dp(15),
            Dp(5));

        _outgoingPathText.SetPadding(
            Dp(5), Dp(5), Dp(5), Dp(8));

        _mainContentContainer.AddView(_outgoingPathText);

        _outgoingFilesContainer = new LinearLayout(this)
        {
            Orientation = Orientation.Vertical
        };

        _mainContentContainer.AddView(_outgoingFilesContainer);

        AddText(
            _mainContentContainer,
            "РџРµСЂРµРґР°С‡Р° С„Р°Р№Р»РѕРІ СЃРѕС…СЂР°РЅСЏРµС‚ РїСЂРµР¶РЅРёР№ РјРµС…Р°РЅРёР·Рј Android Bridge.",
            11,
            "#AAA49A",
            false,
            Dp(12),
            Dp(15));

        RefreshFileLists();
    }

    // ---------------------------------------------------------
    // UI HELPERS
    // ---------------------------------------------------------

    private TextView CreateText(
        string text,
        float size,
        string color,
        bool bold = false)
    {
        var view = new TextView(this)
        {
            Text = text,
            TextSize = size,
            Gravity = GravityFlags.CenterVertical
        };

        view.SetTextColor(Color.ParseColor(color));

        if (bold)
            view.SetTypeface(null, TypefaceStyle.Bold);

        return view;
    }

    private void AddText(
        LinearLayout parent,
        string text,
        float size,
        string color,
        bool bold = false,
        int top = 0,
        int bottom = 0)
    {
        parent.AddView(
            CreateText(text, size, color, bold),
            WithMargins(0, top, 0, bottom));
    }

    private LinearLayout CreatePanel()
    {
        var panel = new LinearLayout(this)
        {
            Orientation = Orientation.Vertical
        };

        panel.SetPadding(Dp(14), Dp(13), Dp(14), Dp(13));
        panel.Background = RoundedBackground(
            "#201D18", "#39332A", 12);

        return panel;
    }

    private void AddSectionCard(
        LinearLayout parent,
        string title,
        string subtitle,
        string? target)
    {
        var card = CreatePanel();

        card.AddView(
            CreateText(title, 16, "#F3E9D4", true));

        card.AddView(
            CreateText(subtitle, 12, "#AAA49A"),
            WithMargins(0, Dp(5), 0, 0));

        if (target != null)
        {
            card.Click += (_, _) =>
            {
                _currentSection = target;
                RenderNavigation();
                RenderSection();
            };
        }

        parent.AddView(
            card,
            WithMargins(0, 0, 0, Dp(10)));
    }

    private void AddActionButton(
        LinearLayout parent,
        string title,
        Action action)
    {
        var button = CreateText(
            title,
            14,
            "#D8B66A",
            true);

        button.Gravity = GravityFlags.Center;
        button.SetPadding(Dp(12), Dp(13), Dp(12), Dp(13));
        button.Background = RoundedBackground(
            "#302719", "#D8B66A", 12);

        button.Click += (_, _) => action();

        parent.AddView(
            button,
            WithMargins(0, Dp(5), 0, Dp(10)));
    }

    private GradientDrawable RoundedBackground(
        string fill,
        string stroke,
        int radius)
    {
        var drawable = new GradientDrawable();

        drawable.SetColor(Color.ParseColor(fill));
        drawable.SetCornerRadius(Dp(radius));
        drawable.SetStroke(Dp(1), Color.ParseColor(stroke));

        return drawable;
    }

    private LinearLayout.LayoutParams WithMargins(
        int left,
        int top,
        int right,
        int bottom)
    {
        var parameters = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MatchParent,
            ViewGroup.LayoutParams.WrapContent);

        parameters.LeftMargin = left;
        parameters.TopMargin = top;
        parameters.RightMargin = right;
        parameters.BottomMargin = bottom;

        return parameters;
    }

    private int Dp(int value)
    {
        return (int)(value * Resources.DisplayMetrics.Density + 0.5f);
    }

    private AccountSlot GetSelectedAccount()
    {
        foreach (var account in _accounts)
        {
            if (account.Id == _selectedAccountId)
                return account;
        }

        return _accounts[0];
    }

    private sealed class AccountSlot
    {
        public string Id { get; }
        public string Name { get; }
        public string Status { get; }
        public string? PhoneNumber { get; }

        public AccountSlot(
            string id,
            string name,
            string status = "РќРµ РїРѕРґРєР»СЋС‡С‘РЅ",
            string? phoneNumber = null)
        {
            Id = id;
            Name = name;
            Status = status;
            PhoneNumber = phoneNumber;
        }
    }

    private sealed class ChatEntry
    {
        public string Id { get; }
        public string AccountId { get; }
        public string ContactName { get; }
        public string LastMessage { get; }
        public string LastMessageTime { get; }
        public string MessageType { get; }
        public int UnreadCount { get; }

        public ChatEntry(
            string id,
            string accountId,
            string contactName,
            string lastMessage,
            string lastMessageTime,
            string messageType = "text",
            int unreadCount = 0)
        {
            Id = id;
            AccountId = accountId;
            ContactName = contactName;
            LastMessage = lastMessage;
            LastMessageTime = lastMessageTime;
            MessageType = messageType;
            UnreadCount = unreadCount;
        }
    }

    // ---------------------------------------------------------
    private void OnWhatsAppNotificationReceived(object? sender, WhatsAppNotificationEventArgs e)
    {
        RunOnUiThread(() =>
        {
            const string accountId = "wa1";
            var contactName = string.IsNullOrWhiteSpace(e.ContactName) ? "WhatsApp" : e.ContactName.Trim();
            var messageText = string.IsNullOrWhiteSpace(e.MessageText) ? "РќРѕРІРѕРµ СЃРѕРѕР±С‰РµРЅРёРµ" : e.MessageText.Trim();
            var index = _chats.FindIndex(c => c.AccountId == accountId && c.ContactName == contactName);

            string chatId;

            if (index >= 0)
            {
                var old = _chats[index];
                chatId = old.Id;
                _chats[index] = new ChatEntry(old.Id, old.AccountId, old.ContactName, messageText, e.ReceivedAt.ToString("HH:mm"), "text", old.UnreadCount + 1);
            }
            else
            {
                chatId = Guid.NewGuid().ToString();
                _chats.Insert(0, new ChatEntry(chatId, accountId, contactName, messageText, e.ReceivedAt.ToString("HH:mm"), "text", 1));
            }

            _ = SaveIncomingMessageAsync(chatId, accountId, contactName, messageText, e);

            if (_currentSection == "chats") RenderSection();
        });
    }

    private async Task SaveIncomingMessageAsync(string chatId, string accountId, string contactName, string messageText, WhatsAppNotificationEventArgs e)
    {
        try
        {
            if (_messageStore == null) return;

            await _messageStore.SaveMessageAsync(new MessageEntry
            {
                ChatId = chatId,
                WhatsAppAccountId = accountId,
                ContactName = contactName,
                Direction = "incoming",
                OriginalText = messageText,
                TranslatedText = string.Empty,
                MessageType = "text",
                TimestampUtc = e.ReceivedAt.ToUniversalTime(),
                Status = "received",
                SourceNotificationKey = e.NotificationKey,
                IsSynced = false
            });
        }
        catch (Exception)
        {
            RunOnUiThread(() => SetStatus("РџСЂРµРґСѓРїСЂРµР¶РґРµРЅРёРµ: РІС…РѕРґСЏС‰РµРµ СЃРѕРѕР±С‰РµРЅРёРµ РїРѕР»СѓС‡РµРЅРѕ, РЅРѕ РЅРµ СѓРґР°Р»РѕСЃСЊ СЃРѕС…СЂР°РЅРёС‚СЊ РµРіРѕ РІ РёСЃС‚РѕСЂРёРё."));
        }
    }

    // INCOMING FILES
    // ---------------------------------------------------------

    private async void HandleIncomingShare(Intent? intent)
    {
        if (_fileStore == null || intent == null)
            return;

        if (intent.Action != Intent.ActionSend &&
            intent.Action != Intent.ActionSendMultiple)
            return;

        var incomingUris = ExtractIncomingUris(intent);

        if (incomingUris.Count == 0)
        {
            SetStatus("РќРµ СѓРґР°Р»РѕСЃСЊ РЅР°Р№С‚Рё РїРµСЂРµРґР°РЅРЅС‹Р№ С„Р°Р№Р».");
            return;
        }

        var savedCount = 0;
        var errors = 0;

        foreach (var uri in incomingUris)
        {
            try
            {
                await _fileStore.CopyIncomingAsync(ContentResolver!, uri);
                savedCount++;
            }
            catch (Exception)
            {
                errors++;
            }
        }

        if (savedCount > 0 && errors == 0)
            SetStatus($"РџРѕР»СѓС‡РµРЅРѕ С„Р°Р№Р»РѕРІ: {savedCount}. РћСЂРёРіРёРЅР°Р»С‹ СЃРѕС…СЂР°РЅРµРЅС‹.");
        else if (savedCount > 0)
            SetStatus($"РЎРѕС…СЂР°РЅРµРЅРѕ С„Р°Р№Р»РѕРІ: {savedCount}. РќРµ СѓРґР°Р»РѕСЃСЊ РїРѕР»СѓС‡РёС‚СЊ: {errors}.");
        else
            SetStatus("РќРµ СѓРґР°Р»РѕСЃСЊ СЃРѕС…СЂР°РЅРёС‚СЊ РїРµСЂРµРґР°РЅРЅС‹Рµ С„Р°Р№Р»С‹.");

        if (_currentSection == "files")
            RefreshFileLists();
    }

    private static List<AndroidUri> ExtractIncomingUris(Intent intent)
    {
        var result = new List<AndroidUri>();
        var seen = new HashSet<string>(StringComparer.Ordinal);

        void AddUri(AndroidUri? uri)
        {
            if (uri == null)
                return;

            var key = uri.ToString();

            if (seen.Add(key))
                result.Add(uri);
        }

        var clipData = intent.ClipData;

        if (clipData != null)
        {
            for (var index = 0; index < clipData.ItemCount; index++)
                AddUri(clipData.GetItemAt(index)?.Uri);
        }

        if (intent.Action == Intent.ActionSendMultiple)
        {
            var streamItems = intent.GetParcelableArrayListExtra(
                Intent.ExtraStream);

            if (streamItems != null)
            {
                foreach (var item in streamItems)
                    AddUri(item as AndroidUri);
            }
        }
        else if (result.Count == 0)
        {
            AddUri(
                intent.GetParcelableExtra(Intent.ExtraStream)
                as AndroidUri);
        }

        return result;
    }

    // ---------------------------------------------------------
    // FILE BRIDGE
    // ---------------------------------------------------------

    private void RefreshFileLists()
    {
        if (_fileStore == null ||
            _incomingFilesContainer == null ||
            _outgoingFilesContainer == null)
            return;

        _fileStore.EnsureDirectories();

        _incomingFilesContainer.RemoveAllViews();
        _outgoingFilesContainer.RemoveAllViews();

        var incomingFiles = _fileStore.GetIncomingFiles();

        if (incomingFiles.Count == 0)
        {
            AddInfoRow(
                _incomingFilesContainer,
                "РџРѕРєР° РЅРµС‚ РїРѕР»СѓС‡РµРЅРЅС‹С… С„Р°Р№Р»РѕРІ.");
        }
        else
        {
            foreach (var file in incomingFiles)
            {
                AddInfoRow(
                    _incomingFilesContainer,
                    $"{file.Name} В· {AndroidFileStore.FormatSize(file.Length)}");
            }
        }

        var outgoingFiles = _fileStore.GetOutgoingFiles();

        if (outgoingFiles.Count == 0)
        {
            AddInfoRow(
                _outgoingFilesContainer,
                "РџРѕРєР° РЅРµС‚ С„Р°Р№Р»РѕРІ РґР»СЏ РїРµСЂРµРґР°С‡Рё.");
        }
        else
        {
            foreach (var file in outgoingFiles)
            {
                AddActionButton(
                    _outgoingFilesContainer,
                    $"РџРµСЂРµРґР°С‚СЊ С„Р°Р№Р»: {file.Name} ({AndroidFileStore.FormatSize(file.Length)})",
                    () => ShareOutgoingFile(file));
            }
        }

        if (_outgoingPathText != null)
        {
            _outgoingPathText.Text =
                $"РџР°РїРєР° С„Р°Р№Р»РѕРІ:\n{_fileStore.OutgoingDirectory}";
        }
    }

    private void AddInfoRow(
        LinearLayout container,
        string text)
    {
        var row = CreateText(text, 12, "#AAA49A");

        row.SetPadding(
            Dp(5), Dp(9), Dp(5), Dp(9));

        container.AddView(row);
    }

    private void ShareOutgoingFile(FileInfo file)
    {
        if (!file.Exists)
        {
            SetStatus("РСЃС…РѕРґСЏС‰РёР№ С„Р°Р№Р» РЅРµ РЅР°Р№РґРµРЅ.");
            RefreshFileLists();
            return;
        }

        try
        {
            var contentUri = BridgeFileProvider.BuildOutgoingUri(file);

            var shareIntent = new Intent(Intent.ActionSend);

            shareIntent.SetType(
                AndroidFileStore.GetMimeType(file));

            shareIntent.PutExtra(
                Intent.ExtraStream,
                contentUri);

            shareIntent.ClipData = ClipData.NewUri(
                ContentResolver,
                file.Name,
                contentUri);

            shareIntent.AddFlags(
                ActivityFlags.GrantReadUriPermission);

            var chooser = Intent.CreateChooser(
                shareIntent,
                "Р’С‹Р±РµСЂРёС‚Рµ РїСЂРёР»РѕР¶РµРЅРёРµ РґР»СЏ РїРµСЂРµРґР°С‡Рё С„Р°Р№Р»Р°");

            StartActivity(chooser);

            SetStatus("РћС‚РєСЂС‹С‚Рѕ СЃРёСЃС‚РµРјРЅРѕРµ РјРµРЅСЋ РїРµСЂРµРґР°С‡Рё С„Р°Р№Р»Р°.");
        }
        catch (ActivityNotFoundException)
        {
            SetStatus("РќР° СѓСЃС‚СЂРѕР№СЃС‚РІРµ РЅРµС‚ РїСЂРёР»РѕР¶РµРЅРёСЏ РґР»СЏ РїРµСЂРµРґР°С‡Рё С„Р°Р№Р»Р°.");
        }
        catch (Exception)
        {
            SetStatus("РќРµ СѓРґР°Р»РѕСЃСЊ РїРѕРґРіРѕС‚РѕРІРёС‚СЊ С„Р°Р№Р» РґР»СЏ РїРµСЂРµРґР°С‡Рё.");
        }
    }

    private void ChooseVoiceNotesFolder()
    {
        try
        {
            var intent = new Intent(Intent.ActionOpenDocumentTree);
            intent.AddFlags(ActivityFlags.GrantReadUriPermission);
            intent.AddFlags(ActivityFlags.GrantWriteUriPermission);
            intent.AddFlags(ActivityFlags.GrantPersistableUriPermission);
            StartActivityForResult(intent, VoiceNotesFolderRequestCode);
        }
        catch (Exception)
        {
            SetStatus("РќРµ СѓРґР°Р»РѕСЃСЊ РѕС‚РєСЂС‹С‚СЊ РІС‹Р±РѕСЂ РїР°РїРєРё WhatsApp Voice Notes.");
        }
    }
    protected override void OnActivityResult(int requestCode, Result resultCode, Intent? data)
    {
        base.OnActivityResult(requestCode, resultCode, data);

        if (requestCode != VoiceNotesFolderRequestCode)
            return;

        if (resultCode != Result.Ok || data?.Data == null)
        {
            SetStatus("Р’С‹Р±РѕСЂ РїР°РїРєРё WhatsApp Voice Notes РѕС‚РјРµРЅС‘РЅ.");
            return;
        }

        try
        {
            var folderUri = data.Data;

            var flags = data.Flags &
                (ActivityFlags.GrantReadUriPermission |
                 ActivityFlags.GrantWriteUriPermission);

            ContentResolver?.TakePersistableUriPermission(folderUri, flags);

            _voiceNotesFolderUri = folderUri;
            var voiceNotesPreferences = GetSharedPreferences("momentum_voice_notes", FileCreationMode.Private);
            var voiceNotesEditor = voiceNotesPreferences?.Edit();
            voiceNotesEditor?.PutString("folder_uri", folderUri.ToString());
            voiceNotesEditor?.Apply();

            SetStatus("РџР°РїРєР° WhatsApp Voice Notes РїРѕРґРєР»СЋС‡РµРЅР°.");
        }
        catch (Exception)
        {
            SetStatus("РќРµ СѓРґР°Р»РѕСЃСЊ СЃРѕС…СЂР°РЅРёС‚СЊ РґРѕСЃС‚СѓРї Рє РІС‹Р±СЂР°РЅРЅРѕР№ РїР°РїРєРµ.");
        }
    }
    private void SetStatus(string message)
    {
        if (_statusText != null)
            _statusText.Text = message;
    }
}










