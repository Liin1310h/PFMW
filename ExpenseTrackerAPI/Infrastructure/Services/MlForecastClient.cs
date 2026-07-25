using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using ExpenseTrackerAPI.Application.DTOs.Forecast.ML;
using ExpenseTrackerAPI.Application.Interfaces;

namespace ExpenseTrackerAPI.Infrastructure.Clients;

public sealed class MlForecastClient : IMlForecastClient
{
    private readonly HttpClient _httpClient;

    public MlForecastClient(HttpClient httpClient)
    {
        _httpClient = httpClient;
    }

    public async Task<MlForecastResponseDto> ForecastAsync(
        MlForecastRequestDto request,
        CancellationToken cancellationToken = default)
    {
        using var response = await _httpClient.PostAsJsonAsync(
            "api/ai/forecast-7days",
            request,
            cancellationToken);

        if (!response.IsSuccessStatusCode)
        {
            var body = await response.Content.ReadAsStringAsync(
                cancellationToken);

            throw new MlForecastClientException(
                response.StatusCode,
                string.IsNullOrWhiteSpace(body)
                    ? "ML service trả về lỗi không có nội dung."
                    : body);
        }

        var result = await response.Content
            .ReadFromJsonAsync<MlForecastResponseDto>(
                cancellationToken: cancellationToken);

        return result
            ?? throw new MlForecastClientException(
                HttpStatusCode.BadGateway,
                "ML service trả về response rỗng.");
    }
}

public sealed class MlForecastClientException : Exception
{
    public HttpStatusCode StatusCode { get; }

    public MlForecastClientException(
        HttpStatusCode statusCode,
        string message)
        : base(message)
    {
        StatusCode = statusCode;
    }
}
