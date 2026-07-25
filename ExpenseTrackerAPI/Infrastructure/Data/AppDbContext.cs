using Microsoft.EntityFrameworkCore;
using ExpenseTrackerAPI.Domain.Entities;
using ExpenseTrackerAPI.Domain.Enums;

namespace ExpenseTrackerAPI.Infrastructure.Data;

public class AppDbContext : DbContext
{
    public AppDbContext(DbContextOptions<AppDbContext> options) : base(options) { }

    public DbSet<User> Users { get; set; }
    public DbSet<CategoryTemplate> CategoryTemplates { get; set; }
    public DbSet<UserCategory> UserCategories { get; set; }
    public DbSet<Account> Accounts { get; set; }
    public DbSet<Transaction> Transactions { get; set; }
    public DbSet<Loan> Loans { get; set; }
    public DbSet<RepaymentSchedule> RepaymentSchedules { get; set; }
    public DbSet<UserSetting> UserSettings { get; set; }
    public DbSet<Budget> Budgets { get; set; }
    public DbSet<DefaultBudget> DefaultBudgets { get; set; }
    public DbSet<Notification> Notifications { get; set; }
    public DbSet<PushSubscriptionEntity> PushSubscriptions { get; set; }
    public DbSet<TransactionImage> TransactionImages { get; set; }
    public DbSet<RecurringTransaction> RecurringTransactions { get; set; }
    public DbSet<UserForecastProfile> UserForecastProfiles => Set<UserForecastProfile>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        // --- Cấu hình Transaction ---
        modelBuilder.Entity<Transaction>(entity =>
        {
            entity.HasIndex(x => x.UserId);
            entity.HasIndex(x => x.FromAccountId);
            entity.HasIndex(x => x.ToAccountId);
            entity.HasIndex(x => x.UserCategoryId);
            entity.HasIndex(x => x.TransactionDate);

            entity.HasOne(x => x.FromAccount)
                .WithMany(x => x.TransactionsFrom)
                .HasForeignKey(x => x.FromAccountId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(x => x.ToAccount)
                .WithMany(x => x.TransactionsTo)
                .HasForeignKey(x => x.ToAccountId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(x => x.UserCategory)
                .WithMany(x => x.Transactions)
                .HasForeignKey(x => x.UserCategoryId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(x => x.User)
                .WithMany()
                .HasForeignKey(x => x.UserId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        // --- Cấu hình TransactionImage ---
        modelBuilder.Entity<TransactionImage>(entity =>
        {
            entity.HasOne(i => i.Transaction)
                .WithMany(t => t.TransactionImages)
                .HasForeignKey(i => i.TransactionId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.Property(i => i.ImageUrl)
                .HasMaxLength(500)
                .IsRequired();
        });

        modelBuilder.Entity<RecurringTransaction>(entity =>
        {
            entity.Property(x => x.Name)
                .HasMaxLength(100)
                .IsRequired();

            entity.Property(x => x.Amount)
                .HasPrecision(18, 2);

            entity.Property(x => x.Currency)
                .HasMaxLength(10)
                .IsRequired();

            entity.Property(x => x.Note)
                .HasMaxLength(500);

            entity.Property(x => x.Interval)
                .HasDefaultValue(1);

            entity.Property(x => x.IsActive)
                .HasDefaultValue(true);

            entity.HasIndex(x => x.UserId);

            entity.HasIndex(x => new
            {
                x.UserId,
                x.IsActive,
                x.NextOccurrenceDate
            });

            entity.HasOne(x => x.User)
                .WithMany()
                .HasForeignKey(x => x.UserId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(x => x.Account)
                .WithMany()
                .HasForeignKey(x => x.AccountId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(x => x.UserCategory)
                .WithMany()
                .HasForeignKey(x => x.UserCategoryId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.ToTable(table =>
            {
                table.HasCheckConstraint(
                    "CK_RecurringTransactions_Amount",
                    "\"Amount\" > 0");

                table.HasCheckConstraint(
                    "CK_RecurringTransactions_Frequency",
                    "\"Frequency\" IN (1, 2, 3, 4)");

                table.HasCheckConstraint(
                    "CK_RecurringTransactions_Interval",
                    "\"Interval\" >= 1");

                table.HasCheckConstraint(
                    "CK_RecurringTransactions_EndDate",
                    "\"EndDate\" IS NULL OR \"EndDate\" >= \"StartDate\"");

                table.HasCheckConstraint(
                    "CK_RecurringTransactions_NextOccurrence",
                    "\"NextOccurrenceDate\" >= \"StartDate\"");
            });
        });


        // --- Cấu hình Loan ---
        modelBuilder.Entity<Loan>(entity =>
        {
            entity.Property(l => l.Currency)
                .HasMaxLength(10)
                .IsRequired();

            entity.Property(l => l.PrincipalAmount)
                .HasPrecision(18, 2);

            entity.Property(l => l.RemainingPrincipalAmount)
                .HasPrecision(18, 2);

            entity.Property(l => l.InterestRate)
                .HasPrecision(9, 4);

            entity.Property(l => l.LateFeeRate)
                .HasPrecision(9, 4);

            entity.Property(l => l.PrepaymentFeeRate)
                .HasPrecision(9, 4);

            entity.Property(l => l.CounterPartyName)
                .HasMaxLength(255)
                .IsRequired();

            entity.HasOne(l => l.User)
                .WithMany(u => u.Loans)
                .HasForeignKey(l => l.UserId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasMany(l => l.Schedules)
                .WithOne(r => r.Loan)
                .HasForeignKey(r => r.LoanId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasMany(l => l.Transactions)
                .WithOne(t => t.Loan)
                .HasForeignKey(t => t.LoanId)
                .OnDelete(DeleteBehavior.SetNull);
        });

        modelBuilder.Entity<RepaymentSchedule>(entity =>
        {
            entity.Property(r => r.OpeningPrincipalBalance).HasPrecision(18, 2);
            entity.Property(r => r.PrincipalAmount).HasPrecision(18, 2);
            entity.Property(r => r.InterestAmount).HasPrecision(18, 2);
            entity.Property(r => r.FeeAmount).HasPrecision(18, 2);
            entity.Property(r => r.PenaltyAmount).HasPrecision(18, 2);
            entity.Property(r => r.TotalAmount).HasPrecision(18, 2);
            entity.Property(r => r.ClosingPrincipalBalance).HasPrecision(18, 2);

            entity.Property(r => r.PaidPrincipalAmount).HasPrecision(18, 2);
            entity.Property(r => r.PaidInterestAmount).HasPrecision(18, 2);
            entity.Property(r => r.PaidFeeAmount).HasPrecision(18, 2);
            entity.Property(r => r.PaidPenaltyAmount).HasPrecision(18, 2);
            entity.Property(r => r.PaidTotalAmount).HasPrecision(18, 2);

            entity.HasOne(r => r.Loan)
                .WithMany(l => l.Schedules)
                .HasForeignKey(r => r.LoanId)
                .OnDelete(DeleteBehavior.Cascade);
        });
        // --- Account ---
        modelBuilder.Entity<Account>(entity =>
        {
            entity.HasIndex(x => x.UserId);

            entity.HasOne(x => x.User)
                .WithMany(x => x.Accounts)
                .HasForeignKey(x => x.UserId)
                .OnDelete(DeleteBehavior.Restrict);

        });

        // --- User & Settings ---
        modelBuilder.Entity<User>(entity =>
        {
            entity.HasIndex(u => u.Email).IsUnique();
        });

        modelBuilder.Entity<UserSetting>(entity =>
        {
            entity.HasIndex(s => s.UserId).IsUnique();
            entity.Property(s => s.DefaultCurrency).HasMaxLength(3);
            entity.Property(s => s.Language).HasMaxLength(10); // Tăng lên 10 cho an toàn (vi-VN)
            entity.Property(s => s.Theme).HasMaxLength(20);
        });

        modelBuilder.Entity<UserForecastProfile>(
            entity =>
            {
                entity.ToTable(
                    "UserForecastProfiles");

                entity.HasKey(
                    profile => profile.Id);

                entity.HasIndex(
                        profile => profile.UserId)
                    .IsUnique();

                entity.Property(
                        profile =>
                            profile.MonthlyVariableBudget)
                    .HasPrecision(18, 2);

                entity.Property(
                        profile =>
                            profile.WeekendMultiplier)
                    .HasPrecision(5, 2);

                entity.HasOne(
                        profile => profile.User)
                    .WithOne(
                        user => user.ForecastProfile)
                    .HasForeignKey<UserForecastProfile>(
                        profile => profile.UserId)
                    .OnDelete(DeleteBehavior.Cascade);
            });

        modelBuilder.Entity<Budget>(entity =>
        {
            entity.HasOne(x => x.UserCategory)
                .WithMany(x => x.Budgets)
                .HasForeignKey(x => x.UserCategoryId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.Property(x => x.Amount)
                .HasPrecision(18, 2);

            entity.Property(x => x.Currency)
                .HasMaxLength(10)
                .IsRequired();

            entity.Property(x => x.AggregationMode)
                .HasDefaultValue(BudgetAggregationMode.Individual)
                .ValueGeneratedNever();

            entity.Property(x => x.IsAutoAllocated)
                .HasDefaultValue(false);

            entity.Property(x => x.IsCustomized)
                .HasDefaultValue(false);

            // Mỗi danh mục chỉ có một ngân sách trong một tháng.
            entity.HasIndex(x => new
                {
                    x.UserCategoryId,
                    x.PeriodStart
                })
                .IsUnique();

            entity.HasIndex(x => x.PeriodStart);

            entity.HasIndex(x => new
                {
                    x.PeriodStart,
                    x.AggregationMode
                });

            entity.ToTable(table =>
            {
                table.HasCheckConstraint(
                    "CK_Budgets_Amount",
                    "\"Amount\" >= 0"
                );

                table.HasCheckConstraint(
                    "CK_Budgets_PeriodStart_FirstDay",
                    "EXTRACT(DAY FROM \"PeriodStart\") = 1"
                );

                table.HasCheckConstraint(
                    "CK_Budgets_AggregationMode",
                    "\"AggregationMode\" IN (1, 2, 3)"
                );
            });
        });

        modelBuilder.Entity<DefaultBudget>(entity =>
        {
            entity.HasOne(x => x.UserCategory)
                .WithMany(x => x.DefaultBudgets)
                .HasForeignKey(x => x.UserCategoryId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.Property(x => x.Amount)
                .HasPrecision(18, 2);

            entity.Property(x => x.Currency)
                .HasMaxLength(10)
                .IsRequired();

           entity.Property(x => x.AggregationMode)
                .HasDefaultValue(
                    BudgetAggregationMode.Individual)
                .ValueGeneratedNever();

            entity.Property(x => x.IsAutoAllocated)
                .HasDefaultValue(false);

            // Không cho cùng một danh mục có hai cấu hình
            // bắt đầu từ cùng một tháng.
            entity.HasIndex(x => new
                {
                    x.UserCategoryId,
                    x.EffectiveFromMonth
                })
                .IsUnique();

            // Mỗi danh mục chỉ có tối đa một cấu hình
            // chưa xác định tháng kết thúc.
            entity.HasIndex(x => x.UserCategoryId)
                .HasFilter("\"EffectiveToMonth\" IS NULL")
                .IsUnique();

            entity.HasIndex(x => new
                {
                    x.UserCategoryId,
                    x.EffectiveFromMonth,
                    x.EffectiveToMonth
                });

            entity.HasIndex(x => new
                {
                    x.EffectiveFromMonth,
                    x.EffectiveToMonth
                });

            entity.ToTable(table =>
            {
                table.HasCheckConstraint(
                    "CK_DefaultBudgets_Amount",
                    "\"Amount\" >= 0"
                );

                table.HasCheckConstraint(
                    "CK_DefaultBudgets_EffectivePeriod",
                    "\"EffectiveToMonth\" IS NULL " +
                    "OR \"EffectiveToMonth\" >= \"EffectiveFromMonth\""
                );

                table.HasCheckConstraint(
                    "CK_DefaultBudgets_FromMonth_FirstDay",
                    "EXTRACT(DAY FROM \"EffectiveFromMonth\") = 1"
                );

                table.HasCheckConstraint(
                    "CK_DefaultBudgets_ToMonth_FirstDay",
                    "\"EffectiveToMonth\" IS NULL " +
                    "OR EXTRACT(DAY FROM \"EffectiveToMonth\") = 1"
                );

                table.HasCheckConstraint(
                    "CK_DefaultBudgets_AggregationMode",
                    "\"AggregationMode\" IN (1, 2, 3)"
                );
            });
        });

        modelBuilder.Entity<CategoryTemplate>(entity =>
        {
            entity.HasIndex(x => x.Code)
                .IsUnique();

            entity.HasIndex(x => new
                {
                    x.ParentTemplateId,
                    x.SortOrder
                });

            entity.HasOne(x => x.ParentTemplate)
                .WithMany(x => x.Children)
                .HasForeignKey(x => x.ParentTemplateId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasIndex(x => x.ParentTemplateId)
                .HasFilter("\"IsFallback\" = TRUE")
                .IsUnique();
            
            entity.ToTable(table =>
                {
                    table.HasCheckConstraint(
                        "CK_CategoryTemplates_FallbackHasParent",
                        "\"IsFallback\" = FALSE OR \"ParentTemplateId\" IS NOT NULL"
                    );
                });
        });

        modelBuilder.Entity<UserCategory>(entity =>
        {
            entity.HasIndex(x => x.UserId);
            entity.HasIndex(x => new
                {
                    x.ParentCategoryId,
                    x.SortOrder
                });

            entity.HasOne(x => x.User)
                .WithMany(x => x.UserCategories)
                .HasForeignKey(x => x.UserId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(x => x.ParentCategory)
                .WithMany(x => x.Children)
                .HasForeignKey(x => x.ParentCategoryId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasIndex(x => x.ParentCategoryId)
                .HasFilter("\"IsFallback\" = TRUE")
                .IsUnique();

            entity.HasIndex(x => new
                {
                    x.UserId,
                    x.NormalizedName
                })
                .HasFilter("\"ParentCategoryId\" IS NULL")
                .IsUnique();

            entity.HasIndex(x => new
                {
                    x.UserId,
                    x.ParentCategoryId,
                    x.NormalizedName
                })
                .HasFilter("\"ParentCategoryId\" IS NOT NULL")
                .IsUnique();
            entity.ToTable(table =>
                {
                    table.HasCheckConstraint(
                        "CK_UserCategories_FallbackHasParent",
                        "\"IsFallback\" = FALSE OR \"ParentCategoryId\" IS NOT NULL"
                    );
                });

        });

        modelBuilder.Entity<Notification>(entity =>
        {
            entity.HasOne(n => n.User)
                .WithMany()
                .HasForeignKey(n => n.UserId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.Property(n => n.Title)
                .HasMaxLength(200)
                .IsRequired();

            entity.Property(n => n.Message)
                .HasMaxLength(1000)
                .IsRequired();

            entity.Property(n => n.Type)
                .HasMaxLength(50)
                .IsRequired();

            entity.Property(n => n.ReferenceKey)
                .HasMaxLength(200);

            entity.Property(n => n.RedirectUrl)
                .HasMaxLength(500);

            entity.HasIndex(n => new { n.UserId, n.Type, n.ReferenceKey })
                .IsUnique()
                .HasFilter("\"ReferenceKey\" IS NOT NULL");
        });
    }
}