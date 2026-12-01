using Android.AccessibilityServices;
using Android.App;
using Android.Content;
using Android.Views.Accessibility;
using Android.Util;
using System;

namespace Momentum.AndroidBridge;

[Service(
    Name = "com.companyname.Momentum.AndroidBridge.WhatsAppAccessibilityService",
    Permission = "android.permission.BIND_ACCESSIBILITY_SERVICE",
    Exported = true)]
[IntentFilter(new[] { "android.accessibilityservice.AccessibilityService" })]
public class WhatsAppAccessibilityService : AccessibilityService
{
    private const string Tag = "MOMENTUM_WA_ACCESSIBILITY";
    private const string WhatsAppPackage = "com.whatsapp";

    public override void OnAccessibilityEvent(AccessibilityEvent? e)
    {
        if (e == null)
            return;

        if (!string.Equals(
                e.PackageName?.ToString(),
                WhatsAppPackage,
                StringComparison.Ordinal))
        {
            return;
        }

        Log.Info(Tag,
            $"Event={e.EventType}, Class={e.ClassName}, Text={e.Text}");

        if (e.EventType == EventTypes.WindowStateChanged ||
            e.EventType == EventTypes.WindowContentChanged ||
            e.EventType == EventTypes.ViewScrolled)
        {
            var root = RootInActiveWindow;

            if (root != null)
            {
                LogVisibleText(root, 0);
                root.Recycle();
            }
        }
    }

    private void LogVisibleText(AccessibilityNodeInfo node, int depth)
    {
        if (depth > 30)
            return;

        var text = node.Text?.ToString();
        var description = node.ContentDescription?.ToString();

        if (!string.IsNullOrWhiteSpace(text))
            Log.Info(Tag, $"TEXT: {text}");

        if (!string.IsNullOrWhiteSpace(description))
            Log.Info(Tag, $"DESCRIPTION: {description}");

        for (int i = 0; i < node.ChildCount; i++)
        {
            var child = node.GetChild(i);

            if (child == null)
                continue;

            LogVisibleText(child, depth + 1);
            child.Recycle();
        }
    }

    public override void OnInterrupt()
    {
        Log.Warn(Tag, "Accessibility service interrupted.");
    }
}

