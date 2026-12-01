using Android.App;
using Android.Service.Notification;
using Android.Util;
using System;

namespace Momentum.AndroidBridge;

public sealed class WhatsAppNotificationEventArgs : EventArgs
{
    public string PackageName { get; }
    public string ContactName { get; }
    public string MessageText { get; }
    public string NotificationKey { get; }
    public DateTime ReceivedAt { get; }

    public WhatsAppNotificationEventArgs(
        string packageName,
        string contactName,
        string messageText,
        string notificationKey,
        DateTime receivedAt)
    {
        PackageName = packageName;
        ContactName = contactName;
        MessageText = messageText;
        NotificationKey = notificationKey;
        ReceivedAt = receivedAt;
    }
}

[Service(
    Name = "com.companyname.Momentum.AndroidBridge.WhatsAppNotificationListener",
    Permission = "android.permission.BIND_NOTIFICATION_LISTENER_SERVICE",
    Exported = true)]
[IntentFilter(new[] { "android.service.notification.NotificationListenerService" })]
public class WhatsAppNotificationListener : NotificationListenerService
{
    private const string Tag = "MOMENTUM_WA_LISTENER";

    public static event EventHandler<WhatsAppNotificationEventArgs>? NotificationReceived;

    public override void OnListenerConnected()
    {
        base.OnListenerConnected();
        Log.Info(Tag, "Notification listener connected.");
    }

    public override void OnNotificationPosted(StatusBarNotification? sbn)
    {
        base.OnNotificationPosted(sbn);

        if (sbn == null)
            return;

        if (!string.Equals(
                sbn.PackageName,
                "com.whatsapp",
                StringComparison.Ordinal))
        {
            return;
        }

        var extras = sbn.Notification?.Extras;

        if (extras == null)
            return;

        var contactName =
            extras.GetCharSequence("android.title")?.ToString()
            ?? extras.GetCharSequence("android.conversationTitle")?.ToString()
            ?? string.Empty;

        var messageText =
            extras.GetCharSequence("android.text")?.ToString()
            ?? extras.GetCharSequence("android.bigText")?.ToString()
            ?? string.Empty;

        if (string.IsNullOrWhiteSpace(contactName) &&
            string.IsNullOrWhiteSpace(messageText))
        {
            return;
        }

        var receivedAt = DateTimeOffset
            .FromUnixTimeMilliseconds(sbn.PostTime)
            .LocalDateTime;

        var notificationKey = sbn.Key ?? string.Empty;

        Log.Info(
            Tag,
            $"WhatsApp notification received. " +
            $"ContactPresent={!string.IsNullOrWhiteSpace(contactName)}, " +
            $"TextPresent={!string.IsNullOrWhiteSpace(messageText)}, " +
            $"TextLength={messageText.Length}");

        NotificationReceived?.Invoke(
            this,
            new WhatsAppNotificationEventArgs(
                sbn.PackageName,
                contactName,
                messageText,
                notificationKey,
                receivedAt));
    }
}
