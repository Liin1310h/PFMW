using System.Security.Claims;
using ExpenseTrackerAPI.Application.DTOs.Forecast;
using ExpenseTrackerAPI.Application.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ExpenseTrackerAPI.API.Controllers;

[ApiController]
[Authorize]
[Route("api/forecast")]
public sealed class ForecastController : ControllerBase
{
    private readonly IForecastDataService _forecastDataService;
    private readonly IForecastMetadataService _forecastMetadataService;
    private readonly IForecastAnalysisService _forecastAnalysisService;
    private readonly IForecastSurveyService _forecastSurveyService;

    public ForecastController(
        IForecastDataService forecastDataService,
        IForecastMetadataService forecastMetadataService,
        IForecastAnalysisService forecastAnalysisService,
        IForecastSurveyService forecastSurveyService)
    {
        _forecastDataService = forecastDataService;
        _forecastMetadataService = forecastMetadataService;
        _forecastAnalysisService = forecastAnalysisService;
        _forecastSurveyService = forecastSurveyService;
    }

    /// <summary>
    /// Lấy tổng quan dự báo chi tiêu và mức độ rủi ro.
    /// </summary>
    [HttpGet("overview")]
    public async Task<ActionResult<ForecastOverviewDto>> GetOverview(
        [FromQuery] ForecastAnalysisQuery query,
        CancellationToken cancellationToken = default)
    {
        var result =
            await _forecastAnalysisService.GetForecastOverviewAsync(
                GetCurrentUserId(),
                query,
                cancellationToken);

        return Ok(result);
    }

    /// <summary>
    /// Dự báo số dư theo khoảng cho 7–90 ngày tới (mặc định 30 ngày):
    /// số dư cuối mỗi ngày nằm trong khoảng 80%, kèm xác suất bị âm tiền.
    /// </summary>
    [HttpGet("balance")]
    public async Task<ActionResult<BalanceForecastDto>> GetBalanceForecast(
        [FromQuery] BalanceForecastQuery query,
        CancellationToken cancellationToken = default)
    {
        try
        {
            var result =
                await _forecastAnalysisService.GetBalanceForecastAsync(
                    GetCurrentUserId(),
                    query,
                    cancellationToken);

            return Ok(result);
        }
        catch (ArgumentException error)
            when (error.ParamName == nameof(query))
        {
            return BadRequest(new { Message = error.Message });
        }
    }

    /// <summary>
    /// Thử tình huống: so số dư khi có và khi không có một món định mua,
    /// trả thẳng hoặc trả góp.
    /// </summary>
    [HttpPost("balance/scenario")]
    public async Task<ActionResult<PurchaseScenarioDto>> GetPurchaseScenario(
        [FromBody] PurchaseScenarioRequest request,
        CancellationToken cancellationToken = default)
    {
        try
        {
            var result =
                await _forecastAnalysisService.GetPurchaseScenarioAsync(
                    GetCurrentUserId(),
                    request,
                    cancellationToken);

            return Ok(result);
        }
        catch (ArgumentException error)
            when (error.ParamName is "request" or "query")
        {
            return BadRequest(new { Message = error.Message });
        }
    }

    /// <summary>
    /// Lấy tập dữ liệu lịch sử được sử dụng cho dự báo.
    /// Chủ yếu phục vụ kiểm tra và phát triển.
    /// </summary>
    [HttpGet("training-data")]
    public async Task<ActionResult<ForecastTrainingDatasetDto>>
        GetTrainingData(
            [FromQuery] ForecastTrainingDataQuery query,
            CancellationToken cancellationToken = default)
    {
        var result =
            await _forecastDataService.BuildTrainingDatasetAsync(
                GetCurrentUserId(),
                query.Currency,
                query.HistoryDays,
                query.IncludeToday,
                cancellationToken);

        return Ok(result);
    }

    /// <summary>
    /// Lấy thông tin khảo sát dự báo của người dùng.
    /// Nếu chưa làm khảo sát thì IsCompleted bằng false.
    /// </summary>
    [HttpGet("survey")]
    public async Task<ActionResult<ForecastSurveyDto>> GetSurvey(
        CancellationToken cancellationToken = default)
    {
        var result =
            await _forecastSurveyService.GetAsync(
                GetCurrentUserId(),
                cancellationToken);

        return Ok(result);
    }

    /// <summary>
    /// Tạo mới hoặc cập nhật thông tin khảo sát dự báo.
    /// </summary>
    [HttpPut("survey")]
    public async Task<ActionResult<ForecastSurveyDto>> SaveSurvey(
        [FromBody] SaveForecastSurveyRequest request,
        CancellationToken cancellationToken = default)
    {
        var result =
            await _forecastSurveyService.SaveAsync(
                GetCurrentUserId(),
                request,
                cancellationToken);

        return Ok(result);
    }

    /// <summary>
    /// Cập nhật mức độ ưu tiên chi tiêu của danh mục.
    /// </summary>
    [HttpPatch("categories/{categoryId:int}/priority")]
    public async Task<IActionResult> UpdateCategoryPriority(
        int categoryId,
        [FromBody] UpdateSpendingPriorityRequest request,
        CancellationToken cancellationToken = default)
    {
        await _forecastMetadataService.UpdateCategoryPriorityAsync(
            GetCurrentUserId(),
            categoryId,
            request.Priority,
            request.ApplyToChildren,
            cancellationToken);

        return NoContent();
    }

    /// <summary>
    /// Cập nhật cách xử lý một giao dịch trong dự báo.
    /// </summary>
    [HttpPatch("transactions/{transactionId:int}/treatment")]
    public async Task<IActionResult> UpdateTransactionTreatment(
        int transactionId,
        [FromBody] UpdateForecastTreatmentRequest request,
        CancellationToken cancellationToken = default)
    {
        await _forecastMetadataService.UpdateTransactionTreatmentAsync(
            GetCurrentUserId(),
            transactionId,
            request.Treatment,
            cancellationToken);

        return NoContent();
    }

    private int GetCurrentUserId()
    {
        var rawUserId =
            User.FindFirstValue(ClaimTypes.NameIdentifier) ??
            User.FindFirstValue("userId") ??
            User.FindFirstValue("id") ??
            User.FindFirstValue("sub");

        if (!int.TryParse(rawUserId, out var userId) ||
            userId <= 0)
        {
            throw new UnauthorizedAccessException(
                "Không xác định được người dùng từ access token.");
        }

        return userId;
    }
}