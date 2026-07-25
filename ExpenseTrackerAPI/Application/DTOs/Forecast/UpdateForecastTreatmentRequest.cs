using System.ComponentModel.DataAnnotations;
using ExpenseTrackerAPI.Domain.Enums;

namespace ExpenseTrackerAPI.Application.DTOs.Forecast;

public sealed class UpdateForecastTreatmentRequest
{
    [EnumDataType(
        typeof(ForecastTreatment),
        ErrorMessage =
            "Cách xử lý giao dịch trong dự báo không hợp lệ.")]
    public ForecastTreatment Treatment { get; set; }
}
