using System.ComponentModel.DataAnnotations;

namespace ExpenseTrackerAPI.Application.Options;

public sealed class ForecastCategoryShareOptions
{
    public const string SectionName = "Forecast:CategoryShare";

    /// <summary>
    /// Số ngày nằm trước cửa sổ gần đây, dùng làm cơ cấu tham chiếu.
    /// </summary>
    [Range(14, 365)]
    public int HistoricalLookbackDays { get; init; } = 60;

    /// <summary>
    /// K trong alpha = activeDays / (activeDays + K).
    /// K càng lớn thì tỷ trọng càng ổn định và phản ứng chậm hơn.
    /// </summary>
    [Range(1, 180)]
    public int SmoothingDays { get; init; } = 14;
}