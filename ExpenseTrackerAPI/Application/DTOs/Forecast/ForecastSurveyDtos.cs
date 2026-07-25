using System.ComponentModel.DataAnnotations;

namespace ExpenseTrackerAPI.Application.DTOs.Forecast;

public sealed class SaveForecastSurveyRequest
{
    [Required]
    [RegularExpression(
        "^[A-Za-z]{3,10}$",
        ErrorMessage =
            "Đơn vị tiền tệ phải gồm từ 3 đến 10 chữ cái.")]
    public string Currency { get; set; } = "VND";

    [Range(
        typeof(decimal),
        "0.01",
        "9999999999999999",
        ErrorMessage =
            "Ngân sách chi tiêu phải lớn hơn 0.")]
    public decimal MonthlyVariableBudget { get; set; }

    [Range(
        typeof(decimal),
        "0.5",
        "3",
        ErrorMessage =
            "Hệ số chi tiêu cuối tuần phải từ 0.5 đến 3.")]
    public decimal WeekendMultiplier { get; set; } = 1m;

    [Range(
        1,
        7,
        ErrorMessage =
            "Số ngày chi tiêu trong tuần phải từ 1 đến 7.")]
    public int ActiveSpendingDaysPerWeek { get; set; } = 7;
}

public sealed class ForecastSurveyDto
{
    public string Currency { get; set; } = "VND";

    public decimal MonthlyVariableBudget { get; set; }

    public decimal WeekendMultiplier { get; set; }

    public int ActiveSpendingDaysPerWeek { get; set; }

    public bool IsCompleted { get; set; }

    public DateTime? SurveyCompletedAt { get; set; }

    public DateTime? UpdatedAt { get; set; }
}
