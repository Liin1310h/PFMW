using ExpenseTrackerAPI.Application.Common;
using ExpenseTrackerAPI.Application.DTOs;
using ExpenseTrackerAPI.Application.Services;
using ExpenseTrackerAPI.Domain.Entities;
using ExpenseTrackerAPI.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace ExpenseTrackerAPI.Tests;

[Collection(DatabaseCollection.Name)]
public sealed class LoanServiceTests(DatabaseFixture fixture)
{
    private static readonly DateTime Start = new(2026, 1, 15);

    private static LoanRequest Request(
        int accountId,
        decimal principal = 12_000_000m,
        RepaymentMethod method = RepaymentMethod.NoInterest,
        decimal rate = 0m,
        InterestUnit unit = InterestUnit.PercentPerMonth,
        int duration = 12,
        DurationUnit durationUnit = DurationUnit.Month,
        bool isLending = false,
        string currency = "VND",
        DateTime? start = null) => new()
    {
        AccountId = accountId,
        Currency = currency,
        CounterPartyName = "An",
        PrincipalAmount = principal,
        RepaymentMethod = method,
        InterestRate = rate,
        InterestUnit = unit,
        Duration = duration,
        DurationUnit = durationUnit,
        IsLending = isLending,
        StartDate = start ?? Start
    };

    private async Task<Loan> CreateAsync(LoanRequest request, int userId)
    {
        await using var db = fixture.CreateContext();
        return await new LoanService(db, new FakeCurrencyService())
            .CreateLoanAsync(request, userId);
    }

    private async Task<Transaction> RepayAsync(RepaymentRequest request, int userId)
    {
        await using var db = fixture.CreateContext();
        return await new LoanService(db, new FakeCurrencyService())
            .ProcessRepaymentAsync(request, userId);
    }

    private async Task<List<RepaymentSchedule>> SchedulesAsync(int loanId)
    {
        await using var db = fixture.CreateContext();
        return await db.RepaymentSchedules
            .Where(x => x.LoanId == loanId)
            .OrderBy(x => x.Period)
            .ToListAsync();
    }

    private async Task<(int UserId, int AccountId)> SeedAsync(
        decimal balance = 100_000_000m,
        string currency = "VND")
    {
        var userId = await fixture.AddUserAsync();
        return (userId, await fixture.AddAccountAsync(userId, balance, currency));
    }

    // ----- Lịch trả nợ và lãi -----

    [Fact]
    public async Task EqualPrincipal_ChargesInterestOnDecliningBalance()
    {
        var (userId, accountId) = await SeedAsync();
        var loan = await CreateAsync(
            Request(accountId, method: RepaymentMethod.EqualPrincipal,
                rate: 12m, unit: InterestUnit.PercentPerYear),
            userId);

        var schedules = await SchedulesAsync(loan.Id);

        Assert.Equal(12, schedules.Count);
        Assert.All(schedules, x => Assert.Equal(1_000_000m, x.PrincipalAmount));
        Assert.Equal(120_000m, schedules[0].InterestAmount);
        Assert.Equal(110_000m, schedules[1].InterestAmount);
        Assert.Equal(10_000m, schedules[11].InterestAmount);
        Assert.Equal(780_000m, schedules.Sum(x => x.InterestAmount));
    }

    [Fact]
    public async Task EqualPayment_UsesAnnuityFormulaAndClosesAtZero()
    {
        var (userId, accountId) = await SeedAsync();
        var loan = await CreateAsync(
            Request(accountId, 10_000_000m, RepaymentMethod.EqualPayment,
                12m, InterestUnit.PercentPerYear),
            userId);

        var schedules = await SchedulesAsync(loan.Id);

        Assert.All(schedules.Take(11), x => Assert.Equal(888_487.89m, x.TotalAmount));
        Assert.InRange(schedules[11].TotalAmount, 888_487m, 888_489m);
        Assert.Equal(10_000_000m, schedules.Sum(x => x.PrincipalAmount));
        Assert.Equal(0m, schedules[11].ClosingPrincipalBalance);
    }

    [Fact]
    public async Task FlatRate_ChargesInterestOnOriginalPrincipal()
    {
        var (userId, accountId) = await SeedAsync();
        var loan = await CreateAsync(
            Request(accountId, method: RepaymentMethod.FlatRateInstallment, rate: 1m),
            userId);

        var schedules = await SchedulesAsync(loan.Id);

        Assert.All(schedules, x => Assert.Equal(120_000m, x.InterestAmount));
    }

    [Fact]
    public async Task InterestOnly_RepaysPrincipalInLastPeriod()
    {
        var (userId, accountId) = await SeedAsync();
        var loan = await CreateAsync(
            Request(accountId, 10_000_000m, RepaymentMethod.InterestOnly, 1m, duration: 3),
            userId);

        var schedules = await SchedulesAsync(loan.Id);

        Assert.Equal([0m, 0m, 10_000_000m], schedules.Select(x => x.PrincipalAmount));
        Assert.All(schedules, x => Assert.Equal(100_000m, x.InterestAmount));
    }

    [Theory]
    [InlineData(1, InterestUnit.PercentPerMonth, 3, DurationUnit.Month, 300_000)]
    [InlineData(12, InterestUnit.PercentPerYear, 1, DurationUnit.Year, 1_200_000)]
    [InlineData(36.5, InterestUnit.PercentPerYear, 10, DurationUnit.Day, 100_000)]
    public async Task SinglePayment_ChargesInterestForWholeTerm(
        double rate, InterestUnit unit, int duration, DurationUnit durationUnit, int expected)
    {
        var (userId, accountId) = await SeedAsync();
        var loan = await CreateAsync(
            Request(accountId, 10_000_000m, RepaymentMethod.SinglePayment,
                (decimal)rate, unit, duration, durationUnit),
            userId);

        var schedule = Assert.Single(await SchedulesAsync(loan.Id));

        Assert.Equal(expected, schedule.InterestAmount);
        Assert.Equal(10_000_000m + expected, schedule.TotalAmount);
    }

    [Fact]
    public async Task IndivisiblePrincipal_LosesNothingToRounding()
    {
        var (userId, accountId) = await SeedAsync();
        var loan = await CreateAsync(
            Request(accountId, 10_000_000m, RepaymentMethod.EqualPrincipal, 1m, duration: 3),
            userId);

        var schedules = await SchedulesAsync(loan.Id);

        Assert.Equal(3_333_333.33m, schedules[0].PrincipalAmount);
        Assert.Equal(3_333_333.34m, schedules[2].PrincipalAmount);
    }

    [Fact]
    public async Task DueDates_FollowVietnamCalendarAtMonthEnd()
    {
        var (userId, accountId) = await SeedAsync();
        var loan = await CreateAsync(
            Request(accountId, method: RepaymentMethod.EqualPrincipal, rate: 1m,
                duration: 3, start: new DateTime(2026, 1, 31)),
            userId);

        var dates = (await SchedulesAsync(loan.Id)).Select(x => VietnamTime.ToDate(x.DueDate));

        Assert.Equal(
            [new DateOnly(2026, 2, 28), new DateOnly(2026, 3, 31), new DateOnly(2026, 4, 30)],
            dates);
    }

    [Fact]
    public async Task PaymentDayOfMonth_IsADayInVietnam()
    {
        var (userId, accountId) = await SeedAsync();
        var request = Request(accountId, method: RepaymentMethod.EqualPrincipal,
            rate: 1m, duration: 2, start: new DateTime(2026, 1, 1));
        request.PaymentDayOfMonth = 15;

        var loan = await CreateAsync(request, userId);

        var dates = (await SchedulesAsync(loan.Id)).Select(x => VietnamTime.ToDate(x.DueDate));

        Assert.Equal([new DateOnly(2026, 2, 15), new DateOnly(2026, 3, 15)], dates);
    }

    // ----- Số dư -----

    [Theory]
    [InlineData(false, 15_000_000)]
    [InlineData(true, 5_000_000)]
    public async Task Disbursement_MovesAccountBalance(bool isLending, int expected)
    {
        var (userId, accountId) = await SeedAsync(10_000_000m);

        await CreateAsync(Request(accountId, 5_000_000m, isLending: isLending), userId);

        Assert.Equal(expected, await fixture.GetBalanceAsync(accountId));
    }

    [Fact]
    public async Task Lending_MoreThanBalance_ChangesNothing()
    {
        var (userId, accountId) = await SeedAsync(1_000_000m);

        await Assert.ThrowsAnyAsync<Exception>(() =>
            CreateAsync(Request(accountId, 5_000_000m, isLending: true), userId));

        await using var db = fixture.CreateContext();
        Assert.Equal(1_000_000m, await fixture.GetBalanceAsync(accountId));
        Assert.False(await db.Loans.AnyAsync(x => x.UserId == userId));
    }

    [Fact]
    public async Task CannotUseAnotherUsersAccountOrLoan()
    {
        var (ownerId, ownerAccount) = await SeedAsync();
        var (otherId, otherAccount) = await SeedAsync();
        var loan = await CreateAsync(Request(ownerAccount), ownerId);

        await Assert.ThrowsAnyAsync<Exception>(() =>
            CreateAsync(Request(ownerAccount), otherId));
        await Assert.ThrowsAnyAsync<Exception>(() => RepayAsync(
            new RepaymentRequest { LoanId = loan.Id, AccountId = otherAccount, Amount = 1m },
            otherId));
    }

    [Fact]
    public async Task ForeignCurrencyLoan_StoresConvertedAmountAndCurrency()
    {
        var (userId, accountId) = await SeedAsync(0m);
        var loan = await CreateAsync(Request(accountId, 100m, currency: "USD"), userId);

        await using var db = fixture.CreateContext();
        var transaction = await db.Transactions.SingleAsync(x => x.LoanId == loan.Id);

        Assert.Equal("USD", transaction.Currency);
        Assert.Equal(2_500_000m, transaction.ConvertedAmount);
        Assert.Equal("VND", transaction.ConvertedCurrency);
        Assert.Equal(2_500_000m, await fixture.GetBalanceAsync(accountId));
    }

    [Fact]
    public async Task BackdatedLoan_RebuildsLaterSnapshots()
    {
        var (userId, accountId) = await SeedAsync(0m);
        var later = await CreateAsync(
            Request(accountId, 1_000_000m, start: new DateTime(2026, 3, 1)), userId);
        var earlier = await CreateAsync(
            Request(accountId, 2_000_000m, start: new DateTime(2026, 2, 1)), userId);

        await using var db = fixture.CreateContext();
        var first = await db.Transactions.SingleAsync(x => x.LoanId == earlier.Id);
        var second = await db.Transactions.SingleAsync(x => x.LoanId == later.Id);

        Assert.Equal((0m, 2_000_000m), (first.BalanceBefore, first.BalanceAfter));
        Assert.Equal((2_000_000m, 3_000_000m), (second.BalanceBefore, second.BalanceAfter));
    }

    [Fact]
    public async Task Delete_RestoresBalance()
    {
        var (userId, accountId) = await SeedAsync(1_000_000m);
        var loan = await CreateAsync(Request(accountId, 5_000_000m), userId);

        await using (var db = fixture.CreateContext())
        {
            await new LoanService(db, new FakeCurrencyService())
                .DeleteLoanAsync(loan.Id, userId);
        }

        Assert.Equal(1_000_000m, await fixture.GetBalanceAsync(accountId));
    }

    // ----- Trả nợ -----

    [Fact]
    public async Task Repayment_PaysInterestBeforePrincipal()
    {
        var (userId, accountId) = await SeedAsync(0m);
        var loan = await CreateAsync(
            Request(accountId, method: RepaymentMethod.EqualPrincipal, rate: 1m), userId);

        await RepayAsync(new RepaymentRequest
        {
            LoanId = loan.Id, AccountId = accountId, Amount = 500_000m
        }, userId);

        var first = (await SchedulesAsync(loan.Id))[0];
        Assert.Equal(120_000m, first.PaidInterestAmount);
        Assert.Equal(380_000m, first.PaidPrincipalAmount);
        Assert.False(first.IsPaid);
        Assert.Equal(11_500_000m, await fixture.GetBalanceAsync(accountId));

        await using var db = fixture.CreateContext();
        Assert.Equal(11_620_000m, (await db.Loans.SingleAsync(x => x.Id == loan.Id))
            .RemainingPrincipalAmount);
    }

    [Fact]
    public async Task Repayment_OfFullAmount_CompletesLoan()
    {
        var (userId, accountId) = await SeedAsync(0m);
        var loan = await CreateAsync(Request(accountId, 5_000_000m), userId);

        await RepayAsync(new RepaymentRequest
        {
            LoanId = loan.Id, AccountId = accountId, Amount = 5_000_000m
        }, userId);

        await using var db = fixture.CreateContext();
        Assert.Equal(LoanStatus.Completed,
            (await db.Loans.SingleAsync(x => x.Id == loan.Id)).Status);
        Assert.Equal(0m, await fixture.GetBalanceAsync(accountId));
    }

    [Theory]
    [InlineData(null, 5_000_000)] // Vượt số phải trả của kỳ.
    [InlineData(2, 1_000)]        // Kỳ 1 chưa trả.
    public async Task Repayment_RejectsInvalidPayment(int? period, int amount)
    {
        var (userId, accountId) = await SeedAsync(0m);
        var loan = await CreateAsync(
            Request(accountId, method: RepaymentMethod.EqualPrincipal, rate: 1m), userId);

        await Assert.ThrowsAnyAsync<Exception>(() => RepayAsync(new RepaymentRequest
        {
            LoanId = loan.Id, AccountId = accountId, Amount = amount, Period = period
        }, userId));

        Assert.Equal(12_000_000m, await fixture.GetBalanceAsync(accountId));
    }

    [Fact]
    public async Task ConcurrentRepayments_OfSamePeriod_OnlyOneSucceeds()
    {
        var (userId, accountId) = await SeedAsync(20_000_000m);
        var loan = await CreateAsync(Request(accountId, 5_000_000m), userId);

        var attempts = Enumerable.Range(0, 4).Select(async _ =>
        {
            try
            {
                await RepayAsync(new RepaymentRequest
                {
                    LoanId = loan.Id, AccountId = accountId, Amount = 5_000_000m
                }, userId);
                return true;
            }
            catch (Exception)
            {
                return false;
            }
        });

        Assert.Single(await Task.WhenAll(attempts), succeeded => succeeded);
        Assert.Equal(20_000_000m, await fixture.GetBalanceAsync(accountId));
    }
}
