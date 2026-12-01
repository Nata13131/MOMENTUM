using SQLite;
using System;

namespace Momentum.AndroidBridge;

[Table("messages")]
public class MessageEntry
{
    [PrimaryKey]
    public string Id { get; set; } = Guid.NewGuid().ToString();

    [Indexed]
    public string ChatId { get; set; } = string.Empty;

    [Indexed]
    public string WhatsAppAccountId { get; set; } = string.Empty;

    public string ContactName { get; set; } = string.Empty;

    // incoming / outgoing
    public string Direction { get; set; } = string.Empty;

    public string OriginalText { get; set; } = string.Empty;

    public string TranslatedText { get; set; } = string.Empty;

    // text / image / video / audio / document / system
    public string MessageType { get; set; } = "text";

    [Indexed]
    public DateTime TimestampUtc { get; set; } = DateTime.UtcNow;

    // pending / sent / delivered / read / failed / received
    public string Status { get; set; } = "pending";

    public string AttachmentPath { get; set; } = string.Empty;

    public string AttachmentName { get; set; } = string.Empty;

    public string AttachmentMimeType { get; set; } = string.Empty;

    public long AttachmentSizeBytes { get; set; }

    public string SourceNotificationKey { get; set; } = string.Empty;

    [Indexed]
    public bool IsSynced { get; set; }

    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;

    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;
}
