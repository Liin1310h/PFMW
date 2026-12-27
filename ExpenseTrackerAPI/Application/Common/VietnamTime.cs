namespace ExpenseTrackerAPI.Application.Common;

/// <summary>
/// Quy đổi giữa UTC (dữ liệu lưu trong DB) và giờ Việt Nam
/// (ngày, tháng theo nghiệp vụ).
/// </summary>
public static class VietnamTime
{
    public static readonly TimeZoneInfo Zone = ResolveZone();

    /// <summary>Ngày hiện tại theo giờ Việt Nam.</summary>
    public static DateOnly Today => ToDate(DateTime.UtcNow);

    /// <summary>
    /// Chuẩn hóa về UTC. Giá trị không có offset được hiểu là giờ Việt Nam.
    /// </summary>
    public static DateTime ToUtc(DateTime value)
    {
        return value.Kind switch
        {
            DateTimeKind.Utc => value,
            DateTimeKind.Local => value.ToUniversalTime(),
            _ => TimeZoneInfo.ConvertTimeToUtc(value, Zone)
        };
    }

    /// <summary>
    /// Đổi mốc UTC sang giờ Việt Nam. Giá trị không có Kind được hiểu là UTC,
    /// vì đó là cách dữ liệu được lưu trong DB.
    /// </summary>
    public static DateTime FromUtc(DateTime value)
    {
        var utc = value.Kind switch
        {
            DateTimeKind.Utc => value,
            DateTimeKind.Local => value.ToUniversalTime(),
            _ => DateTime.SpecifyKind(value, DateTimeKind.Utc)
        };

        return TimeZoneInfo.ConvertTimeFromUtc(utc, Zone);
    }

    /// <summary>Ngày Việt Nam chứa mốc UTC.</summary>
    public static DateOnly ToDate(DateTime utcValue)
    {
        return DateOnly.FromDateTime(FromUtc(utcValue));
    }

    /// <summary>Mốc UTC của 00:00 ngày Việt Nam.</summary>
    public static DateTime StartOfDayUtc(DateOnly date)
    {
        return ToUtc(date.ToDateTime(TimeOnly.MinValue));
    }

    private static TimeZoneInfo ResolveZone()
    {
        try
        {
            // Linux/Docker.
            return TimeZoneInfo.FindSystemTimeZoneById("Asia/Ho_Chi_Minh");
        }
        catch (TimeZoneNotFoundException)
        {
            // Windows.
            return TimeZoneInfo.FindSystemTimeZoneById("SE Asia Standard Time");
        }
    }
}
