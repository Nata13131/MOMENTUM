using SQLite;
using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;

namespace Momentum.AndroidBridge;

public class ChatMessageStore
{
    private readonly SQLiteAsyncConnection _database;
    private readonly Task _initialization;

    public ChatMessageStore(string? databasePath = null)
    {
        databasePath ??= System.IO.Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            "momentum_messages.db");

        _database = new SQLiteAsyncConnection(databasePath);
        _initialization = InitializeAsync();
    }

    private async Task InitializeAsync()
    {
        await _database.CreateTableAsync<MessageEntry>();

        await _database.CreateIndexAsync<MessageEntry>(
            x => x.ChatId);

        await _database.CreateIndexAsync<MessageEntry>(
            x => x.WhatsAppAccountId);

        await _database.CreateIndexAsync<MessageEntry>(
            x => x.TimestampUtc);

        await _database.CreateIndexAsync<MessageEntry>(
            x => x.IsSynced);
    }

    public async Task Initialize()
    {
        await _initialization;
    }

    public async Task SaveMessageAsync(MessageEntry message)
    {
        await _initialization;

        message.UpdatedAtUtc = DateTime.UtcNow;

        if (string.IsNullOrWhiteSpace(message.Id))
            message.Id = Guid.NewGuid().ToString();

        if (!string.IsNullOrWhiteSpace(message.SourceNotificationKey))
        {
            var existing = await _database.Table<MessageEntry>()
                .Where(x =>
                    x.WhatsAppAccountId == message.WhatsAppAccountId &&
                    x.SourceNotificationKey == message.SourceNotificationKey)
                .FirstOrDefaultAsync();

            if (existing != null)
            {
                message.Id = existing.Id;
                message.CreatedAtUtc = existing.CreatedAtUtc;
            }
        }

        await _database.InsertOrReplaceAsync(message, typeof(MessageEntry));
    }

    public async Task<List<MessageEntry>> GetChatHistoryAsync(
        string chatId,
        string accountId,
        int limit = 50,
        DateTime? beforeUtc = null)
    {
        await _initialization;

        var query = _database.Table<MessageEntry>()
            .Where(x =>
                x.ChatId == chatId &&
                x.WhatsAppAccountId == accountId);

        if (beforeUtc.HasValue)
        {
            query = query.Where(x => x.TimestampUtc < beforeUtc.Value);
        }

        var messages = await query
            .OrderByDescending(x => x.TimestampUtc)
            .Take(limit)
            .ToListAsync();

        messages.Reverse();
        return messages;
    }

    public async Task<List<MessageEntry>> GetLatestMessagesAsync(
        string chatId,
        string accountId,
        int limit = 50)
    {
        return await GetChatHistoryAsync(
            chatId,
            accountId,
            limit);
    }

    public async Task<List<MessageEntry>> GetAllMessagesAsync(
        string chatId,
        string accountId)
    {
        await _initialization;

        return await _database.Table<MessageEntry>()
            .Where(x =>
                x.ChatId == chatId &&
                x.WhatsAppAccountId == accountId)
            .OrderBy(x => x.TimestampUtc)
            .ToListAsync();
    }

    public async Task<List<MessageEntry>> SearchMessagesAsync(
        string accountId,
        string searchText,
        int limit = 100)
    {
        await _initialization;

        if (string.IsNullOrWhiteSpace(searchText))
            return new List<MessageEntry>();

        return await _database.Table<MessageEntry>()
            .Where(x =>
                x.WhatsAppAccountId == accountId &&
                (x.OriginalText.Contains(searchText) ||
                 x.TranslatedText.Contains(searchText)))
            .OrderByDescending(x => x.TimestampUtc)
            .Take(limit)
            .ToListAsync();
    }

    public async Task UpdateMessageStatusAsync(
        string messageId,
        string status)
    {
        await _initialization;

        var message = await _database.FindAsync<MessageEntry>(messageId);

        if (message == null)
            return;

        message.Status = status;
        message.UpdatedAtUtc = DateTime.UtcNow;

        await _database.UpdateAsync(message, typeof(MessageEntry));
    }

    public async Task MarkMessageSyncedAsync(string messageId)
    {
        await _initialization;

        var message = await _database.FindAsync<MessageEntry>(messageId);

        if (message == null)
            return;

        message.IsSynced = true;
        message.UpdatedAtUtc = DateTime.UtcNow;

        await _database.UpdateAsync(message, typeof(MessageEntry));
    }

    public async Task<List<MessageEntry>> GetPendingSyncMessagesAsync(
        int limit = 100)
    {
        await _initialization;

        return await _database.Table<MessageEntry>()
            .Where(x => !x.IsSynced)
            .OrderBy(x => x.TimestampUtc)
            .Take(limit)
            .ToListAsync();
    }

    public async Task<int> GetMessageCountAsync(
        string chatId,
        string accountId)
    {
        await _initialization;

        return await _database.Table<MessageEntry>()
            .Where(x =>
                x.ChatId == chatId &&
                x.WhatsAppAccountId == accountId)
            .CountAsync();
    }

    public async Task<List<MessageEntry>> GetAllStoredMessagesAsync()
    {
        await _initialization;

        return await _database.Table<MessageEntry>()
            .OrderByDescending(x => x.TimestampUtc)
            .ToListAsync();
    }

    public async Task<List<MessageEntry>> GetMessagesByContactAsync(
        string accountId,
        string contactName,
        int limit = 500)
    {
        await _initialization;

        if (string.IsNullOrWhiteSpace(accountId) ||
            string.IsNullOrWhiteSpace(contactName))
        {
            return new List<MessageEntry>();
        }

        var messages = await _database.Table<MessageEntry>()
            .Where(x =>
                x.WhatsAppAccountId == accountId &&
                x.ContactName == contactName)
            .OrderByDescending(x => x.TimestampUtc)
            .Take(limit)
            .ToListAsync();

        messages.Reverse();
        return messages;
    }
    public async Task DeleteMessageAsync(string messageId)
    {
        await _initialization;

        await _database.DeleteAsync<MessageEntry>(messageId);
    }
}


