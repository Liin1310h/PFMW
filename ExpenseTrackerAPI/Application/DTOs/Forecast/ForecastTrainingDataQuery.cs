using System.ComponentModel.DataAnnotations;

namespace ExpenseTrackerAPI.Application.DTOs.Forecast;

public sealed class ForecastTrainingDataQuery
{
    [Required]
    [RegularExpression(
        "^[A-Za-z]{3,10}$",
        ErrorMessage =
            "Đơn vị tiền tệ phải gồm từ 3 đến 10 chữ cái.")]
    public string Currency { get; set; } = "VND";

    [Range(
        7,
        1095,
        ErrorMessage =
            "Số ngày lịch sử phải nằm trong khoảng 7 đến 1095 ngày.")]
    public int HistoryDays { get; set; } = 365;

    public bool IncludeToday { get; set; }
}
