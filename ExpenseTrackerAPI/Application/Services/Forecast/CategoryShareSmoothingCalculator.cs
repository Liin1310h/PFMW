namespace ExpenseTrackerAPI.Application.Services.Forecast;

/// <summary>
/// Kết quả phân bổ dự báo cho một danh mục.
/// Các tỷ trọng có giá trị trong khoảng [0, 1].
/// </summary>
public sealed class CategoryShareAllocation
{
    public int CategoryId { get; init; }

    public decimal RecentAmount { get; init; }
    public decimal HistoricalAmount { get; init; }

    public decimal RecentShare { get; init; }
    public decimal HistoricalShare { get; init; }

    /// <summary>
    /// Trọng số dành cho dữ liệu gần đây:
    /// alpha = activeDays / (activeDays + smoothingDays).
    /// </summary>
    public decimal RecentWeight { get; init; }

    /// <summary>
    /// Tỷ trọng cuối cùng dùng để phân bổ tổng dự báo xuống danh mục.
    /// </summary>
    public decimal AllocationShare { get; init; }

    public int RecentActiveDayCount { get; init; }
}

/// <summary>
/// Tính tỷ trọng danh mục bằng cách kết hợp cơ cấu chi tiêu gần đây
/// và cơ cấu lịch sử tham chiếu. Bộ tính không truy cập cơ sở dữ liệu,
/// do đó có thể kiểm thử độc lập.
/// </summary>
public static class CategoryShareSmoothingCalculator
{
    public static IReadOnlyDictionary<int, CategoryShareAllocation> Calculate(
        IEnumerable<int> eligibleCategoryIds,
        IReadOnlyDictionary<int, decimal> recentAmounts,
        IReadOnlyDictionary<int, decimal> historicalAmounts,
        IReadOnlyDictionary<int, int> recentActiveDays,
        int smoothingDays)
    {
        ArgumentNullException.ThrowIfNull(eligibleCategoryIds);
        ArgumentNullException.ThrowIfNull(recentAmounts);
        ArgumentNullException.ThrowIfNull(historicalAmounts);
        ArgumentNullException.ThrowIfNull(recentActiveDays);

        if (smoothingDays <= 0)
        {
            throw new ArgumentOutOfRangeException(
                nameof(smoothingDays),
                "Hệ số làm mượt phải lớn hơn 0.");
        }

        var categoryIds = eligibleCategoryIds
            .Distinct()
            .OrderBy(id => id)
            .ToArray();

        if (categoryIds.Length == 0)
        {
            return new Dictionary<int, CategoryShareAllocation>();
        }

        var sanitizedRecent = categoryIds.ToDictionary(
            id => id,
            id => Math.Max(0m, recentAmounts.GetValueOrDefault(id)));

        var sanitizedHistorical = categoryIds.ToDictionary(
            id => id,
            id => Math.Max(0m, historicalAmounts.GetValueOrDefault(id)));

        var recentTotal = sanitizedRecent.Values.Sum();
        var historicalTotal = sanitizedHistorical.Values.Sum();

        // Không có dữ liệu ở cả hai cửa sổ: chia đều cho các danh mục đủ điều kiện.
        if (recentTotal <= 0m && historicalTotal <= 0m)
        {
            return BuildEqualAllocation(categoryIds);
        }

        var rawByCategory = new Dictionary<int, RawAllocation>();

        foreach (var categoryId in categoryIds)
        {
            var recentAmount = sanitizedRecent[categoryId];
            var historicalAmount = sanitizedHistorical[categoryId];

            var recentShare = recentTotal > 0m
                ? recentAmount / recentTotal
                : 0m;

            var historicalShare = historicalTotal > 0m
                ? historicalAmount / historicalTotal
                : 0m;

            var activeDays = Math.Max(
                0,
                recentActiveDays.GetValueOrDefault(categoryId));

            decimal recentWeight;
            decimal rawShare;

            if (recentTotal <= 0m)
            {
                // Không có chi tiêu gần đây: dùng cơ cấu lịch sử.
                recentWeight = 0m;
                rawShare = historicalShare;
            }
            else if (historicalTotal <= 0m)
            {
                // Chưa có lịch sử tham chiếu: dùng cơ cấu gần đây.
                recentWeight = 1m;
                rawShare = recentShare;
            }
            else
            {
                recentWeight =
                    (decimal)activeDays /
                    (activeDays + smoothingDays);

                rawShare =
                    recentWeight * recentShare +
                    (1m - recentWeight) * historicalShare;
            }

            rawByCategory[categoryId] = new RawAllocation
            {
                RecentAmount = recentAmount,
                HistoricalAmount = historicalAmount,
                RecentShare = recentShare,
                HistoricalShare = historicalShare,
                RecentWeight = recentWeight,
                RawShare = Math.Max(0m, rawShare),
                RecentActiveDayCount = activeDays
            };
        }

        var rawTotal = rawByCategory.Values.Sum(x => x.RawShare);

        // Nhánh phòng vệ. Về lý thuyết chỉ xảy ra khi dữ liệu đầu vào bất thường.
        if (rawTotal <= 0m)
        {
            var equal = BuildEqualAllocation(categoryIds);

            return categoryIds.ToDictionary(
                id => id,
                id => ToResult(
                    id,
                    rawByCategory[id],
                    equal[id].AllocationShare));
        }

        var normalizedShares = NormalizeShares(
            categoryIds,
            rawByCategory.ToDictionary(
                x => x.Key,
                x => x.Value.RawShare),
            rawTotal);

        return categoryIds.ToDictionary(
            id => id,
            id => ToResult(
                id,
                rawByCategory[id],
                normalizedShares[id]));
    }

    private static IReadOnlyDictionary<int, CategoryShareAllocation>
        BuildEqualAllocation(IReadOnlyList<int> categoryIds)
    {
        var shares = new Dictionary<int, decimal>();
        var assigned = 0m;

        for (var index = 0; index < categoryIds.Count; index++)
        {
            var categoryId = categoryIds[index];
            var share = index == categoryIds.Count - 1
                ? 1m - assigned
                : 1m / categoryIds.Count;

            shares[categoryId] = share;
            assigned += share;
        }

        return categoryIds.ToDictionary(
            id => id,
            id => new CategoryShareAllocation
            {
                CategoryId = id,
                RecentAmount = 0m,
                HistoricalAmount = 0m,
                RecentShare = 0m,
                HistoricalShare = 0m,
                RecentWeight = 0m,
                AllocationShare = shares[id],
                RecentActiveDayCount = 0
            });
    }

    private static IReadOnlyDictionary<int, decimal> NormalizeShares(
        IReadOnlyList<int> categoryIds,
        IReadOnlyDictionary<int, decimal> rawShares,
        decimal rawTotal)
    {
        var result = new Dictionary<int, decimal>();
        var assigned = 0m;

        for (var index = 0; index < categoryIds.Count; index++)
        {
            var categoryId = categoryIds[index];
            var remaining = Math.Max(0m, 1m - assigned);

            var share = index == categoryIds.Count - 1
                ? remaining
                : Math.Min(
                    remaining,
                    Math.Max(
                        0m,
                        rawShares[categoryId] / rawTotal));

            result[categoryId] = share;
            assigned += share;
        }

        return result;
    }

    private static CategoryShareAllocation ToResult(
        int categoryId,
        RawAllocation raw,
        decimal allocationShare)
    {
        return new CategoryShareAllocation
        {
            CategoryId = categoryId,
            RecentAmount = raw.RecentAmount,
            HistoricalAmount = raw.HistoricalAmount,
            RecentShare = raw.RecentShare,
            HistoricalShare = raw.HistoricalShare,
            RecentWeight = raw.RecentWeight,
            AllocationShare = allocationShare,
            RecentActiveDayCount = raw.RecentActiveDayCount
        };
    }

    private sealed class RawAllocation
    {
        public decimal RecentAmount { get; init; }
        public decimal HistoricalAmount { get; init; }
        public decimal RecentShare { get; init; }
        public decimal HistoricalShare { get; init; }
        public decimal RecentWeight { get; init; }
        public decimal RawShare { get; init; }
        public int RecentActiveDayCount { get; init; }
    }
}