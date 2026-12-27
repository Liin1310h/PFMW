using ClosedXML.Excel;
using ExpenseTrackerAPI.Application.DTOs;
using ExpenseTrackerAPI.Application.Interfaces.User;
using ExpenseTrackerAPI.Domain.Entities;
using ExpenseTrackerAPI.Domain.Enums;
using ExpenseTrackerAPI.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace ExpenseTrackerAPI.Application.Services;

/// <summary>Tra cứu lịch sử và xuất Excel.</summary>
public partial class TransactionService
{
    #region Read and history

    public async Task<Transaction?> GetTransactionByIdAsync(
        int id,
        int userId)
    {
        return await _context.Transactions
            .AsNoTracking()
            .Include(t => t.UserCategory)
                .ThenInclude(c => c!.ParentCategory)
            .Include(t => t.FromAccount)
            .Include(t => t.ToAccount)
            .Include(t => t.Loan)
            .Include(t => t.TransactionImages)
            .FirstOrDefaultAsync(t =>
                t.Id == id &&
                t.UserId == userId);
    }

    public async Task<PagedResult<TransactionResponse>> GetHistoryAsync(
        int userId,
        int? accountId,
        TransactionType? type,
        int? categoryId,
        DateTime? fromDate,
        DateTime? toDate,
        string? searchQuery,
        bool? isIn,
        int page,
        int pageSize)
    {
        if (page < 1)
        {
            throw new ArgumentOutOfRangeException(
                nameof(page),
                "Trang phải lớn hơn hoặc bằng 1.");
        }

        if (pageSize < 1 ||
            pageSize > 100)
        {
            throw new ArgumentOutOfRangeException(
                nameof(pageSize),
                "Số phần tử mỗi trang phải từ 1 đến 100.");
        }

        var query = _context.Transactions
            .AsNoTracking()
            .Where(t => t.UserId == userId);

        if (accountId.HasValue)
        {
            query = query.Where(t =>
                t.FromAccountId == accountId.Value ||
                t.ToAccountId == accountId.Value);
        }

        if (categoryId.HasValue &&
            categoryId.Value > 0)
        {
            var categoryScopeIds =
                await GetCategoryScopeIdsAsync(
                    categoryId.Value,
                    userId);

            query = query.Where(t =>
                t.UserCategoryId.HasValue &&
                categoryScopeIds.Contains(
                    t.UserCategoryId.Value));
        }

        if (fromDate.HasValue)
        {
            var fromUtc =
                ConvertVietnamLocalToUtc(
                    fromDate.Value);

            query = query.Where(t =>
                t.TransactionDate >= fromUtc);
        }

        if (toDate.HasValue)
        {
            var toExclusiveUtc =
                ConvertVietnamLocalToUtc(
                    toDate.Value.Date.AddDays(1));

            query = query.Where(t =>
                t.TransactionDate < toExclusiveUtc);
        }

        if (type.HasValue)
        {
            if (type.Value is not (
                TransactionType.Borrow or
                TransactionType.Lend or
                TransactionType.Transfer or
                TransactionType.Expense or
                TransactionType.Income))
            {
                throw new ArgumentException(
                    "Filter type không hợp lệ.",
                    nameof(type));
            }

            query = query.Where(t =>
                t.Type == type.Value);
        }

        if (!string.IsNullOrWhiteSpace(
                searchQuery))
        {
            var normalizedSearch =
                searchQuery.Trim();

            query = query.Where(t =>
                EF.Functions.ILike(
                    t.Note,
                    $"%{normalizedSearch}%"));
        }

        if (isIn.HasValue)
        {
            if (accountId.HasValue)
            {
                query = isIn.Value
                    ? query.Where(t =>
                        t.ToAccountId ==
                        accountId.Value)
                    : query.Where(t =>
                        t.FromAccountId ==
                        accountId.Value);
            }
            else if (isIn.Value)
            {
                query = query.Where(t =>
                    t.Type ==
                        TransactionType.Income ||
                    t.Type ==
                        TransactionType.Borrow);
            }
            else
            {
                // Giữ nguyên hành vi cũ:
                // transfer được xem là dòng tiền ra khi không chọn account.
                query = query.Where(t =>
                    t.Type ==
                        TransactionType.Expense ||
                    t.Type ==
                        TransactionType.Lend ||
                    t.Type ==
                        TransactionType.Transfer);
            }
        }

        var totalCount =
            await query.CountAsync();

        var items = await query
            .OrderByDescending(t =>
                t.TransactionDate)
            .ThenByDescending(t => t.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(t =>
                new TransactionResponse
                {
                    Id = t.Id,
                    Amount = t.Amount,
                    Currency = t.Currency,
                    Type = t.Type,

                    ForecastTreatment =
                        t.ForecastTreatment,

                    TransactionDate =
                        t.TransactionDate,

                    ImageUrls =
                        t.TransactionImages
                            .Select(i => i.ImageUrl)
                            .ToList(),

                    Note = t.Note,

                    UserCategoryId =
                        t.UserCategoryId,

                    CategoryName =
                        t.UserCategory != null
                            ? t.UserCategory.Name
                            : "Chưa phân loại",

                    CategoryIcon =
                        t.UserCategory != null
                            ? t.UserCategory.Icon
                            : "tag",

                    CategoryColor =
                        t.UserCategory != null
                            ? t.UserCategory.Color
                            : "#CBD5E1",

                    FromAccountId =
                        t.FromAccountId,

                    ToAccountId =
                        t.ToAccountId,

                    AccountName =
                        t.Type ==
                        TransactionType.Transfer
                            ? t.FromAccount != null &&
                              t.ToAccount != null
                                ? t.FromAccount.Name +
                                  " → " +
                                  t.ToAccount.Name
                                : "Tài khoản không xác định"
                            : t.FromAccount != null
                                ? t.FromAccount.Name
                                : t.ToAccount != null
                                    ? t.ToAccount.Name
                                    : "Không xác định",

                    Loan = t.Loan != null
                        ? new LoanDto
                        {
                            Id = t.Loan.Id,

                            CounterPartyName =
                                t.Loan.CounterPartyName,

                            PrincipalAmount =
                                t.Loan.PrincipalAmount,

                            RemainingPrincipalAmount =
                                t.Loan.RemainingPrincipalAmount,

                            InterestRate =
                                t.Loan.InterestRate,

                            StartDate =
                                t.Loan.StartDate,

                            DueDate =
                                t.Loan.DueDate,

                            IsLending =
                                t.Loan.IsLending,

                            Status =
                                t.Loan.Status,

                            RepaymentMethod =
                                t.Loan.RepaymentMethod,

                            CounterPartyType =
                                t.Loan.CounterPartyType
                        }
                        : null
                })
            .ToListAsync();

        return new PagedResult<TransactionResponse>
        {
            Items = items,
            TotalCount = totalCount,
            Page = page,
            PageSize = pageSize
        };
    }

    public async Task<List<TransactionResponse>>
        GetTransactionsForExportAsync(
            int userId,
            int? accountId,
            int? categoryId,
            DateTime? fromDate,
            DateTime? toDate)
    {
        var query = _context.Transactions
            .AsNoTracking()
            .Where(t => t.UserId == userId);

        if (accountId.HasValue)
        {
            query = query.Where(t =>
                t.FromAccountId ==
                    accountId.Value ||
                t.ToAccountId ==
                    accountId.Value);
        }

        if (categoryId.HasValue &&
            categoryId.Value > 0)
        {
            var categoryScopeIds =
                await GetCategoryScopeIdsAsync(
                    categoryId.Value,
                    userId);

            query = query.Where(t =>
                t.UserCategoryId.HasValue &&
                categoryScopeIds.Contains(
                    t.UserCategoryId.Value));
        }

        if (fromDate.HasValue)
        {
            var fromUtc =
                ConvertVietnamLocalToUtc(
                    fromDate.Value);

            query = query.Where(t =>
                t.TransactionDate >= fromUtc);
        }

        if (toDate.HasValue)
        {
            var toExclusiveUtc =
                ConvertVietnamLocalToUtc(
                    toDate.Value.Date.AddDays(1));

            query = query.Where(t =>
                t.TransactionDate < toExclusiveUtc);
        }

        return await query
            .OrderByDescending(t =>
                t.TransactionDate)
            .ThenByDescending(t => t.Id)
            .Select(t =>
                new TransactionResponse
                {
                    Id = t.Id,
                    Amount = t.Amount,
                    Currency = t.Currency,
                    Type = t.Type,

                    ForecastTreatment =
                        t.ForecastTreatment,

                    TransactionDate =
                        t.TransactionDate,

                    ImageUrls =
                        t.TransactionImages
                            .Select(i => i.ImageUrl)
                            .ToList(),

                    Note = t.Note,

                    UserCategoryId =
                        t.UserCategoryId,

                    CategoryName =
                        t.UserCategory != null
                            ? t.UserCategory.Name
                            : "Chưa phân loại",

                    CategoryIcon =
                        t.UserCategory != null
                            ? t.UserCategory.Icon
                            : "tag",

                    CategoryColor =
                        t.UserCategory != null
                            ? t.UserCategory.Color
                            : "#CBD5E1",

                    FromAccountId =
                        t.FromAccountId,

                    ToAccountId =
                        t.ToAccountId,

                    AccountName =
                        t.Type ==
                        TransactionType.Transfer
                            ? t.FromAccount != null &&
                              t.ToAccount != null
                                ? t.FromAccount.Name +
                                  " → " +
                                  t.ToAccount.Name
                                : "Tài khoản không xác định"
                            : t.FromAccount != null
                                ? t.FromAccount.Name
                                : t.ToAccount != null
                                    ? t.ToAccount.Name
                                    : "Không xác định",

                    Loan = t.Loan != null
                        ? new LoanDto
                        {
                            Id = t.Loan.Id,

                            CounterPartyName =
                                t.Loan.CounterPartyName,

                            PrincipalAmount =
                                t.Loan.PrincipalAmount,

                            RemainingPrincipalAmount =
                                t.Loan.RemainingPrincipalAmount,

                            InterestRate =
                                t.Loan.InterestRate,

                            StartDate =
                                t.Loan.StartDate,

                            DueDate =
                                t.Loan.DueDate,

                            IsLending =
                                t.Loan.IsLending,

                            Status =
                                t.Loan.Status,

                            RepaymentMethod =
                                t.Loan.RepaymentMethod,

                            CounterPartyType =
                                t.Loan.CounterPartyType
                        }
                        : null
                })
            .ToListAsync();
    }

    #endregion

    #region Excel export

    public async Task<byte[]> ExportTransactionsToExcelAsync(
        int userId,
        int? accountId,
        int? categoryId,
        DateTime? fromDate,
        DateTime? toDate)
    {
        var data =
            await GetTransactionsForExportAsync(
                userId,
                accountId,
                categoryId,
                fromDate,
                toDate);

        if (data.Count == 0)
        {
            throw new InvalidOperationException(
                "Không có giao dịch nào phù hợp với bộ lọc để xuất file.");
        }

        using var workbook =
            new XLWorkbook();

        var worksheet =
            workbook.Worksheets.Add(
                "Transactions");

        worksheet.Cell(1, 1).Value =
            "Date";

        worksheet.Cell(1, 2).Value =
            "Type";

        worksheet.Cell(1, 3).Value =
            "Category";

        worksheet.Cell(1, 4).Value =
            "Account";

        worksheet.Cell(1, 5).Value =
            "Amount";

        worksheet.Cell(1, 6).Value =
            "Note";

        worksheet.Cell(1, 7).Value =
            "Forecast Treatment";

        for (var index = 0;
             index < data.Count;
             index++)
        {
            var row = index + 2;
            var item = data[index];

            worksheet.Cell(row, 1).Value =
                ConvertUtcToVietnamTime(
                    item.TransactionDate);

            worksheet.Cell(row, 1)
                .Style.DateFormat.Format =
                    "dd/MM/yyyy HH:mm";

            worksheet.Cell(row, 2).Value =
                item.Type switch
                {
                    TransactionType.Income =>
                        "Thu nhập",

                    TransactionType.Expense =>
                        "Chi tiêu",

                    TransactionType.Transfer =>
                        "Chuyển khoản",

                    TransactionType.Borrow =>
                        "Đi vay",

                    TransactionType.Lend =>
                        "Cho vay",

                    _ => item.Type.ToString()
                };

            worksheet.Cell(row, 3).Value =
                item.CategoryName;

            worksheet.Cell(row, 4).Value =
                item.AccountName;

            worksheet.Cell(row, 5).Value =
                (double)item.Amount;

            worksheet.Cell(row, 5)
                .Style.NumberFormat.Format =
                    "#,##0.00";

            worksheet.Cell(row, 6).Value =
                item.Note;

            worksheet.Cell(row, 7).Value =
                item.Type !=
                TransactionType.Expense
                    ? "Không áp dụng"
                    : item.ForecastTreatment switch
                    {
                        ForecastTreatment.Normal =>
                            "Chi tiêu thông thường",

                        ForecastTreatment.RecurringKnown =>
                            "Khoản định kỳ đã biết",

                        ForecastTreatment.Exceptional =>
                            "Chi tiêu bất thường",

                        _ => "Không xác định"
                    };
        }

        var headerRange =
            worksheet.Range(
                1,
                1,
                1,
                7);

        headerRange.Style.Font.Bold =
            true;

        worksheet.Columns()
            .AdjustToContents();

        using var stream =
            new MemoryStream();

        workbook.SaveAs(stream);

        return stream.ToArray();
    }

    #endregion
}
