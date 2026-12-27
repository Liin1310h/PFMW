using ExpenseTrackerAPI.API.Hubs;
using ExpenseTrackerAPI.API.Middlewares;
using ExpenseTrackerAPI.Application.Interfaces;
using ExpenseTrackerAPI.Application.Interfaces.Admin;
using ExpenseTrackerAPI.Application.Interfaces.Auth;
using ExpenseTrackerAPI.Application.Interfaces.Notifications;
using ExpenseTrackerAPI.Application.Interfaces.User;
using ExpenseTrackerAPI.Application.Options;
using ExpenseTrackerAPI.Application.Services;
using ExpenseTrackerAPI.Application.Services.Admin;
using ExpenseTrackerAPI.Application.Services.Auth;
using ExpenseTrackerAPI.Infrastructure.Clients;
using ExpenseTrackerAPI.Infrastructure.Data;
using ExpenseTrackerAPI.Infrastructure.Services;
using Hangfire;
using Hangfire.MemoryStorage;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using System.Text;

var builder = WebApplication.CreateBuilder(args);

// DANH SÁCH SERVICE
builder.Services.AddControllers().AddJsonOptions(options =>
{
    options.JsonSerializerOptions.ReferenceHandler = System.Text.Json.Serialization.ReferenceHandler.IgnoreCycles;
});
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen();

builder.Services.AddSignalR();

// Danh sách origin đọc từ Cors:AllowedOrigins (env: Cors__AllowedOrigins__0, ...)
var allowedOrigins = builder.Configuration
    .GetSection("Cors:AllowedOrigins")
    .Get<string[]>();

if (allowedOrigins is not { Length: > 0 })
{
    allowedOrigins = ["http://localhost:3000", "http://localhost:5173"];
}

builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowFrontend",
        policy =>
        {
            policy.WithOrigins(allowedOrigins)
                  .AllowAnyHeader()
                  .AllowAnyMethod()
                  .AllowCredentials();
        });
});

// Kết nối DB
builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseNpgsql(
        builder.Configuration.GetConnectionString("DefaultConnection")
    ));
// Xác thực
builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
.AddJwtBearer(options =>
{
    options.TokenValidationParameters = new TokenValidationParameters
    {
        ValidateIssuer = true,
        ValidateAudience = true,
        ValidateLifetime = true,
        ValidateIssuerSigningKey = true,

        ValidIssuer = builder.Configuration["Jwt:Issuer"],
        ValidAudience = builder.Configuration["Jwt:Audience"],
        IssuerSigningKey = new SymmetricSecurityKey(
            Encoding.UTF8.GetBytes(builder.Configuration["Jwt:Key"] ?? throw new Exception("Không thấy JWT Key"))
        )
    };
    options.Events = new JwtBearerEvents
    {
        OnMessageReceived = context =>
        {
            var accessToken = context.Request.Query["access_token"];

            var path = context.HttpContext.Request.Path;

            if (!string.IsNullOrEmpty(accessToken) &&
                path.StartsWithSegments("/hubs/notifications"))
            {
                context.Token = accessToken;
            }

            return Task.CompletedTask;
        }
    };
});
// Phân quyền
builder.Services.AddAuthorization();

builder.Services.AddHttpContextAccessor();
// Đăng ký service
//---User---
builder.Services.AddMemoryCache();
builder.Services.AddScoped<IAuthService, AuthService>();
builder.Services.AddScoped<ISettingsService, SettingsService>();
builder.Services.AddScoped<IUserCategoryService, UserCategoryService>();
builder.Services.AddScoped<IAccountService, AccountService>();
builder.Services.AddScoped<IStarterSetupService, StarterSetupService>();
builder.Services.AddScoped<ITransactionService, TransactionService>();

builder.Services.AddHttpClient<ICurrencyService, CurrencyService>();
builder.Services.AddScoped<ILoanService, LoanService>();
builder.Services.AddScoped<ILoanReminderService, LoanReminderService>();
builder.Services.AddScoped<IBudgetService, BudgetService>();
builder.Services.AddScoped<IDefaultBudgetService, DefaultBudgetService>();
builder.Services.AddScoped<IDashboardService, DashboardService>();
builder.Services.AddScoped<IAnalyticsService, AnalyticsService>();

//---Forest---
builder.Services.AddScoped<IForecastSurveyService,ForecastSurveyService>();
builder.Services.AddScoped<IForecastDataService,ForecastDataService>();
builder.Services.AddScoped<IForecastMetadataService,ForecastMetadataService>();
builder.Services.AddScoped<IForecastAnalysisService,ForecastAnalysisService>();
builder.Services.AddScoped<IForecastRecommendationEngine,ForecastRecommendationEngine>();
builder.Services.AddScoped<IRecurringTransactionService,RecurringTransactionService>();
builder.Services.AddScoped<IPlannedExpenseProvider,RecurringPlannedExpenseProvider>();
builder.Services.AddHttpClient<IMlForecastClient,MlForecastClient>(
    client =>
    {
        var baseUrl =
            builder.Configuration["ai_url"]
            ?? "http://localhost:8000/";

        client.BaseAddress = new Uri(baseUrl);
        client.Timeout = TimeSpan.FromSeconds(75);
    });
builder.Services.AddHostedService<RecurringTransactionReminderWorker>();
builder.Services
    .AddOptions<ForecastCategoryShareOptions>()
    .BindConfiguration(ForecastCategoryShareOptions.SectionName)
    .ValidateDataAnnotations()
    .ValidateOnStart();
//---Admin---
builder.Services.AddScoped<IAdminDashboardService, AdminDashboardService>();
builder.Services.AddScoped<IAdminUserService, AdminUserService>();
builder.Services.AddScoped<IAdminCategoryTemplateService, AdminCategoryTemplateService>();

//---Notification---
builder.Services.AddScoped<INotificationService, NotificationService>();
builder.Services.AddScoped<IPushNotificationService, PushNotificationService>();

// Hangfire config
builder.Services.AddHangfire(config =>
{
    config.UseMemoryStorage();
});
builder.Services.AddHangfireServer();


var app = builder.Build();
using (var scope = app.Services.CreateScope())
{
    var services = scope.ServiceProvider;
    try
    {
        var context = services.GetRequiredService<AppDbContext>();
        // Lệnh này sẽ tự tạo Database và Bảng nếu chưa có dựa trên Migrations
        if (context.Database.GetPendingMigrations().Any())
        {
            context.Database.Migrate();
        }
    }
    catch (Exception ex)
    {
        var logger = services.GetRequiredService<ILogger<Program>>();
        logger.LogError(ex, "Một lỗi đã xảy ra khi khởi tạo database (Migration).");
    }
}
// Hangfire Dashboard
app.UseHangfireDashboard("/hangfire");

//TODO Đăng ký job nhắc hạn khoản vay định kỳ
//Mỗi 1h sẽ chạy ProcessReminderAsync để kiểm tra và gửi nhắc hạn cho user
Hangfire.RecurringJob.AddOrUpdate<ILoanReminderService>(
    "loan-reminder-job",
    x => x.ProcessReminderAsync(),
    Hangfire.Cron.Hourly
);


if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI(c =>
    {
        c.SwaggerEndpoint("/swagger/v1/swagger.json", "Expense Tracker API v1");
        c.RoutePrefix = "swagger"; // Đảm bảo truy cập được tại /swagger
    });
}

app.UseCors("AllowFrontend");
// app.UseHttpsRedirection();
app.UseAuthentication();
app.UseMiddleware<ActiveUserMiddleware>();
app.UseAuthorization();
app.MapControllers();
app.MapHub<NotificationHub>("hubs/notifications");

app.Run();