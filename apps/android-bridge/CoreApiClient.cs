using System;
using System.Collections.Generic;
using System.Net;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.Json.Serialization.Metadata;
using System.Threading;
using System.Threading.Tasks;

namespace Momentum.AndroidBridge;

/// <summary>
/// HTTP client for the existing MOMENTUM Core API.
/// The default localhost endpoint is intended for USB development via:
/// adb reverse tcp:3000 tcp:3000
/// </summary>
public sealed class CoreApiClient : IDisposable
{
    private readonly HttpClient _http;

    public CoreApiClient(string baseAddress = "http://localhost:3000/")
    {
        if (!Uri.TryCreate(baseAddress, UriKind.Absolute, out var baseUri) ||
            (baseUri.Scheme != Uri.UriSchemeHttp && baseUri.Scheme != Uri.UriSchemeHttps))
        {
            throw new ArgumentException("A valid HTTP or HTTPS Core API address is required.", nameof(baseAddress));
        }

        var normalizedAddress = baseAddress.EndsWith("/", StringComparison.Ordinal)
            ? baseAddress
            : baseAddress + "/";

        _http = new HttpClient
        {
            BaseAddress = new Uri(normalizedAddress, UriKind.Absolute),
            Timeout = TimeSpan.FromSeconds(20)
        };
    }

    public async Task<string> LoginAsync(
        string userId,
        string password,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(userId))
            throw new ArgumentException("User ID is required.", nameof(userId));

        if (string.IsNullOrEmpty(password))
            throw new ArgumentException("Password is required.", nameof(password));

        var payload = new LoginRequest
        {
            UserId = userId.Trim(),
            Password = password
        };

        var json = JsonSerializer.Serialize(payload, CoreApiJsonContext.Default.LoginRequest);
        using var content = new StringContent(json, Encoding.UTF8, "application/json");
        using var response = await _http.PostAsync(
            "api/v1/auth/login",
            content,
            cancellationToken).ConfigureAwait(false);

        var responseBody = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        EnsureSuccess(response.StatusCode, responseBody);

        var result = JsonSerializer.Deserialize(responseBody, CoreApiJsonContext.Default.LoginResponse);
        if (result is null || string.IsNullOrWhiteSpace(result.Token))
            throw new InvalidOperationException("Core API returned an invalid login response.");

        return result.Token;
    }

    public Task<CurrentUserResponse> GetCurrentUserAsync(
        string token,
        CancellationToken cancellationToken = default)
    {
        return GetAsync(
            "api/v1/auth/me",
            token,
            CoreApiJsonContext.Default.CurrentUserResponse,
            cancellationToken);
    }
    public Task<List<OrganizationDto>> GetOrganizationsAsync(
        string token,
        CancellationToken cancellationToken = default)
    {
        return GetAsync(
            "api/v1/organizations",
            token,
            CoreApiJsonContext.Default.ListOrganizationDto,
            cancellationToken);
    }

    public Task<List<WorkspaceDto>> GetWorkspacesAsync(
        string token,
        CancellationToken cancellationToken = default)
    {
        return GetAsync(
            "api/v1/workspaces",
            token,
            CoreApiJsonContext.Default.ListWorkspaceDto,
            cancellationToken);
    }

    public Task<List<WorkspaceDto>> GetOrganizationWorkspacesAsync(
        string organizationId,
        string token,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(organizationId))
            throw new ArgumentException("Organization ID is required.", nameof(organizationId));

        var path = $"api/v1/organizations/{Uri.EscapeDataString(organizationId)}/workspaces";
        return GetAsync(
            path,
            token,
            CoreApiJsonContext.Default.ListWorkspaceDto,
            cancellationToken);
    }

    public Task<List<OrganizationMemberDto>> GetOrganizationMembersAsync(
        string organizationId,
        string token,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(organizationId))
            throw new ArgumentException("Organization ID is required.", nameof(organizationId));

        var path = $"api/v1/organizations/{Uri.EscapeDataString(organizationId)}/members";
        return GetAsync(path, token, CoreApiJsonContext.Default.ListOrganizationMemberDto, cancellationToken);
    }

    public Task<CreateOrganizationResponse> CreateOrganizationAsync(
        string name,
        string firstAdminName,
        string token,
        string? firstAdminUsername = null,
        CancellationToken cancellationToken = default)
    {
        var payload = new CreateOrganizationRequest
        {
            Name = name.Trim(),
            FirstAdminName = firstAdminName.Trim(),
            FirstAdminUsername = string.IsNullOrWhiteSpace(firstAdminUsername)
                ? null
                : firstAdminUsername.Trim()
        };

        return PostAsync(
            "api/v1/organizations",
            token,
            payload,
            CoreApiJsonContext.Default.CreateOrganizationRequest,
            CoreApiJsonContext.Default.CreateOrganizationResponse,
            cancellationToken);
    }

    public async Task<ActivateInvitationResponse> ActivateInvitationAsync(
        string code,
        string password,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(code))
            throw new ArgumentException("Invitation code is required.", nameof(code));

        if (string.IsNullOrWhiteSpace(password))
            throw new ArgumentException("Password is required.", nameof(password));

        var payload = new ActivateInvitationRequest
        {
            Code = code.Trim(),
            Password = password
        };

        var json = JsonSerializer.Serialize(
            payload,
            CoreApiJsonContext.Default.ActivateInvitationRequest);

        using var content = new StringContent(json, Encoding.UTF8, "application/json");

        using var response = await _http.PostAsync(
            "api/v1/invitations/activate",
            content,
            cancellationToken).ConfigureAwait(false);

        var responseBody = await response.Content.ReadAsStringAsync(
            cancellationToken).ConfigureAwait(false);

        EnsureSuccess(response.StatusCode, responseBody);

        return JsonSerializer.Deserialize(
            responseBody,
            CoreApiJsonContext.Default.ActivateInvitationResponse)
            ?? throw new InvalidOperationException(
                "Core API returned an empty or invalid activation response.");
    }
    public Task<InviteOperatorResponse> InviteOperatorAsync(
        string organizationId,
        string name,
        string token,
        string? username = null,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(organizationId))
            throw new ArgumentException("Organization ID is required.", nameof(organizationId));

        var payload = new InviteOperatorRequest
        {
            Name = name.Trim(),
            Role = "operator",
            Username = string.IsNullOrWhiteSpace(username) ? null : username.Trim()
        };

        var path = $"api/v1/organizations/{Uri.EscapeDataString(organizationId)}/invitations";
        return PostAsync(
            path,
            token,
            payload,
            CoreApiJsonContext.Default.InviteOperatorRequest,
            CoreApiJsonContext.Default.InviteOperatorResponse,
            cancellationToken);
    }

    private async Task<TResponse> PostAsync<TRequest, TResponse>(
        string relativePath,
        string token,
        TRequest payload,
        JsonTypeInfo<TRequest> requestTypeInfo,
        JsonTypeInfo<TResponse> responseTypeInfo,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(token))
            throw new ArgumentException("Session token is required.", nameof(token));

        var json = JsonSerializer.Serialize(payload, requestTypeInfo);
        using var content = new StringContent(json, Encoding.UTF8, "application/json");
        using var request = new HttpRequestMessage(HttpMethod.Post, relativePath)
        {
            Content = content
        };
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);

        using var response = await _http.SendAsync(
            request,
            HttpCompletionOption.ResponseHeadersRead,
            cancellationToken).ConfigureAwait(false);

        var responseBody = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        EnsureSuccess(response.StatusCode, responseBody);

        return JsonSerializer.Deserialize(responseBody, responseTypeInfo)
            ?? throw new InvalidOperationException("Core API returned an empty or invalid response.");
    }
    private async Task<T> GetAsync<T>(
        string relativePath,
        string token,
        JsonTypeInfo<T> jsonTypeInfo,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(token))
            throw new ArgumentException("Session token is required.", nameof(token));

        using var request = new HttpRequestMessage(HttpMethod.Get, relativePath);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);

        using var response = await _http.SendAsync(
            request,
            HttpCompletionOption.ResponseHeadersRead,
            cancellationToken).ConfigureAwait(false);

        var responseBody = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        EnsureSuccess(response.StatusCode, responseBody);

        return JsonSerializer.Deserialize(responseBody, jsonTypeInfo)
            ?? throw new InvalidOperationException("Core API returned an empty or invalid response.");
    }

    private static void EnsureSuccess(HttpStatusCode statusCode, string responseBody)
    {
        if ((int)statusCode >= 200 && (int)statusCode <= 299)
            return;

        var message = $"Core API request failed with HTTP {(int)statusCode}.";
        try
        {
            using var document = JsonDocument.Parse(responseBody);
            if (document.RootElement.TryGetProperty("error", out var error) &&
                error.ValueKind == JsonValueKind.String)
            {
                message = error.GetString() ?? message;
            }
        }
        catch (JsonException)
        {
            // Keep the generic message for non-JSON error responses.
        }

        throw new CoreApiException(statusCode, message);
    }

    public void Dispose() => _http.Dispose();

    internal sealed class LoginRequest
    {
        [JsonPropertyName("userId")]
        public string UserId { get; init; } = string.Empty;

        [JsonPropertyName("password")]
        public string Password { get; init; } = string.Empty;
    }

    internal sealed class LoginResponse
    {
        [JsonPropertyName("token")]
        public string Token { get; init; } = string.Empty;
    }
    public sealed class CurrentUserResponse
    {
        [JsonPropertyName("userId")]
        public string UserId { get; init; } = string.Empty;

        [JsonPropertyName("role")]
        public string Role { get; init; } = string.Empty;
    }
}

public sealed class ActivateInvitationRequest
{
    [JsonPropertyName("code")]
    public string Code { get; init; } = string.Empty;

    [JsonPropertyName("password")]
    public string Password { get; init; } = string.Empty;
}

public sealed class ActivateInvitationResponse
{
    [JsonPropertyName("success")]
    public bool Success { get; init; }

    [JsonPropertyName("message")]
    public string Message { get; init; } = string.Empty;
}
public sealed class CreateOrganizationRequest
{
    [JsonPropertyName("name")]
    public string Name { get; init; } = string.Empty;

    [JsonPropertyName("firstAdminName")]
    public string FirstAdminName { get; init; } = string.Empty;

    [JsonPropertyName("firstAdminUsername")]
    public string? FirstAdminUsername { get; init; }
}

public sealed class CreateOrganizationResponse
{
    [JsonPropertyName("organizationId")]
    public string OrganizationId { get; init; } = string.Empty;

    [JsonPropertyName("userId")]
    public string UserId { get; init; } = string.Empty;

    [JsonPropertyName("username")]
    public string Username { get; init; } = string.Empty;

    [JsonPropertyName("invitationCode")]
    public string InvitationCode { get; init; } = string.Empty;

    [JsonPropertyName("expiresAt")]
    public string ExpiresAt { get; init; } = string.Empty;
}

public sealed class InviteOperatorRequest
{
    [JsonPropertyName("name")]
    public string Name { get; init; } = string.Empty;

    [JsonPropertyName("role")]
    public string Role { get; init; } = "operator";

    [JsonPropertyName("username")]
    public string? Username { get; init; }
}

public sealed class InviteOperatorResponse
{
    [JsonPropertyName("userId")]
    public string UserId { get; init; } = string.Empty;

    [JsonPropertyName("username")]
    public string Username { get; init; } = string.Empty;

    [JsonPropertyName("invitationCode")]
    public string InvitationCode { get; init; } = string.Empty;

    [JsonPropertyName("expiresAt")]
    public string ExpiresAt { get; init; } = string.Empty;
}
public sealed class OrganizationMemberDto
{
    [JsonPropertyName("organizationId")]
    public string OrganizationId { get; init; } = string.Empty;

    [JsonPropertyName("userId")]
    public string UserId { get; init; } = string.Empty;

    [JsonPropertyName("name")]
    public string Name { get; init; } = string.Empty;

    [JsonPropertyName("role")]
    public string Role { get; init; } = string.Empty;

    [JsonPropertyName("active")]
    public bool Active { get; init; }

    [JsonPropertyName("createdAt")]
    public string CreatedAt { get; init; } = string.Empty;
}

public sealed class OrganizationDto
{
    [JsonPropertyName("id")]
    public string Id { get; init; } = string.Empty;

    [JsonPropertyName("name")]
    public string Name { get; init; } = string.Empty;

    [JsonPropertyName("active")]
    public bool Active { get; init; }

    [JsonPropertyName("createdAt")]
    public string CreatedAt { get; init; } = string.Empty;
}

public sealed class WorkspaceDto
{
    [JsonPropertyName("id")]
    public string Id { get; init; } = string.Empty;

    [JsonPropertyName("name")]
    public string Name { get; init; } = string.Empty;

    [JsonPropertyName("type")]
    public string Type { get; init; } = string.Empty;

    [JsonPropertyName("organizationId")]
    public string OrganizationId { get; init; } = string.Empty;

    [JsonPropertyName("ownerId")]
    public string OwnerId { get; init; } = string.Empty;

    [JsonPropertyName("active")]
    public bool Active { get; init; }

    [JsonPropertyName("createdAt")]
    public string CreatedAt { get; init; } = string.Empty;
}

[JsonSourceGenerationOptions(PropertyNameCaseInsensitive = true)]
[JsonSerializable(typeof(CoreApiClient.LoginRequest))]
[JsonSerializable(typeof(CoreApiClient.LoginResponse))]
[JsonSerializable(typeof(CoreApiClient.CurrentUserResponse))]
[JsonSerializable(typeof(ActivateInvitationRequest))]
[JsonSerializable(typeof(ActivateInvitationResponse))]
[JsonSerializable(typeof(CreateOrganizationRequest))]
[JsonSerializable(typeof(CreateOrganizationResponse))]
[JsonSerializable(typeof(InviteOperatorRequest))]
[JsonSerializable(typeof(InviteOperatorResponse))][JsonSerializable(typeof(List<OrganizationDto>))]
[JsonSerializable(typeof(List<OrganizationMemberDto>))]
[JsonSerializable(typeof(List<WorkspaceDto>))]
internal partial class CoreApiJsonContext : JsonSerializerContext
{
}

public sealed class CoreApiException : Exception
{
    public HttpStatusCode StatusCode { get; }

    public CoreApiException(HttpStatusCode statusCode, string message) : base(message)
    {
        StatusCode = statusCode;
    }
}



