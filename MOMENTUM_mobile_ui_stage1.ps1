$ErrorActionPreference = "Stop"
$path = "apps\android-bridge\MainActivity.cs"
if (-not (Test-Path $path)) { throw "MainActivity.cs not found. Run from C:\MOMENTUM." }

$encoding = New-Object System.Text.UTF8Encoding($false)
$content = [System.IO.File]::ReadAllText((Resolve-Path $path), [System.Text.Encoding]::UTF8)

$pattern = '(?s)    private void BuildWorkspaceScreen\(\)\s*\{.*?(?=    // -+\r?\n    // ACCOUNT SWITCHING)'
$matches = [regex]::Matches($content, $pattern)
if ($matches.Count -ne 1) { throw "Expected exactly one BuildWorkspaceScreen method boundary. No file changed." }
$startIndex = $matches[0].Index
$endIndex = $matches[0].Index + $matches[0].Length

$newMethod = @'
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
            CreateText("МОЁ РАБОЧЕЕ ПРОСТРАНСТВО", 9, "#AAA49A"),
            WithMargins(0, Dp(2), 0, 0));

        header.AddView(
            brand,
            new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WrapContent, 1));

        var statusBadge = CreateText("●  ACTIVE", 10, "#D8B66A", true);
        statusBadge.Gravity = GravityFlags.Center;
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

        AddText(body, "АККАУНТЫ", 11, "#D8B66A", true, 0, Dp(9));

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
            "Мобильное пространство готово. Аккаунты пока не подключены.",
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

'@

$content = $content.Substring(0, $startIndex) + $newMethod + $content.Substring($endIndex)
[System.IO.File]::WriteAllText((Resolve-Path $path), $content, $encoding)
Write-Host "UPDATED: BuildWorkspaceScreen only"
Write-Host "No other files changed by this script."
