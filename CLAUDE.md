# CLAUDE.md

Ứng dụng quản lý chi tiêu cá nhân (đồ án tốt nghiệp): thu/chi/chuyển khoản đa tiền tệ, ngân sách, khoản vay, khoản chi định kỳ, thông báo, trang admin, và dự báo chi tiêu 7 ngày kèm đề xuất cắt giảm.

## Kiến trúc

| Thư mục | Stack | Cổng |
|---|---|---|
| `expense-tracker-frontend/` | React 18, TypeScript, Vite 7, Tailwind 3 | 5173 (dev), 3000 (docker) |
| `ExpenseTrackerAPI/` | ASP.NET Core 8, EF Core 8, SignalR, Hangfire | 5000 |
| `AIServer/` | FastAPI, Prophet, pandas (Python 3.11) | 8000 |
| Postgres 15 | service `db` trong docker-compose | 5432 |

Frontend chỉ gọi API .NET. Chỉ API .NET gọi AIServer (`MlForecastClient` → `POST /api/ai/forecast-7days`). AIServer không truy cập DB: mọi dữ liệu nằm trong request. AIServer còn có `POST /api/ai/balance-forecast` (dự báo số dư theo khoảng 1–90 ngày, xem `AIServer/BALANCE_FORECAST.md`), API .NET chưa gọi endpoint này.

## Lệnh

```bash
# Toàn bộ hệ thống (cần .env ở root, xem Cấu hình)
docker compose up --build
docker compose up -d db ai-service        # chỉ hạ tầng, rồi chạy API/FE ở máy

# Backend (chạy trong ExpenseTrackerAPI/)
dotnet run --launch-profile http          # Swagger: http://localhost:5000/swagger
dotnet build ExpenseTrackerAPI.csproj
dotnet ef migrations add <Ten>            # cần cài dotnet-ef

# Frontend (chạy trong expense-tracker-frontend/)
npm install
npm run dev
npm run lint
npm run typecheck
npm run build                             # typecheck rồi vite build

# AIServer (chạy trong AIServer/, dùng Python 3.11)
pip install -r requirements.txt -r requirements-dev.txt
uvicorn app.main:app --port 8000 --reload

# Test
dotnet test ExpenseTrackerAPI.Tests       # chạy ở root, cần Docker đang bật
python -m pytest -q                       # chạy trong AIServer/
```

- Test backend dùng Postgres thật qua Testcontainers (tự dựng và tự xóa), không đụng DB dev. Sửa logic tiền, khoản vay hoặc ngân sách trong dự báo thì phải thêm test ở đây.
- CI (`.github/workflows/ci.yml`) chạy test backend, pytest và build frontend. Lint còn lỗi tồn đọng nên chưa chặn: yêu cầu là không thêm lỗi mới.
- Frontend chưa có test tự động: sửa giao diện thì mở trang đó lên kiểm tra.

## Cấu hình

Các file sau bị gitignore, không commit và không in giá trị ra:

- `.env` ở root: `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`.
- `ExpenseTrackerAPI/appsettings.json`: `ConnectionStrings:DefaultConnection`, `Jwt:{Key,Issuer,Audience}`, `Vapid:{Subject,PublicKey,PrivateKey}`, `CloudinarySettings:{CloudName,ApiKey,ApiSecret}`, `Forecast:CategoryShare:{HistoricalLookbackDays,SmoothingDays}`.

Cấu hình không bí mật:

- `ai_url` là URL của AIServer, mặc định `http://localhost:8000/`.
- `Cors:AllowedOrigins` là danh sách origin được phép (biến môi trường: `Cors__AllowedOrigins__0`), mặc định `localhost:3000` và `localhost:5173`.
- `VITE_API_ORIGIN` là origin của API, đọc lúc build. Để trống thì gọi cùng origin, qua proxy của Vite hoặc nginx.

Migration tự chạy khi API khởi động. Lỗi migration chỉ được ghi log, app vẫn chạy tiếp; nếu thiếu bảng/cột thì xem log khởi động trước.

Không có seed cho admin: tài khoản đăng ký luôn có role `User`, admin đầu tiên phải sửa `Role` trực tiếp trong DB.

## Backend

Một project duy nhất, chia thư mục theo tầng: `API/` (controller, hub, middleware) → `Application/` (service, interface, DTO) → `Domain/` (entity, enum); `Infrastructure/` chứa `AppDbContext` và client ngoài. Service dùng thẳng `AppDbContext`, không có repository.

Thêm tính năng: DTO → interface → service → đăng ký DI trong `Program.cs` → controller.

Quy tắc:

- Controller mới phải có `[Authorize]`. Không có fallback policy, nên thiếu attribute là endpoint công khai.
- Lấy userId từ claim `NameIdentifier`, không nhận từ client. Mọi truy vấn dữ liệu người dùng phải lọc theo `UserId`.
- `ActiveUserMiddleware` trả 403 kèm `code: "ACCOUNT_LOCKED"`; frontend dựa vào đúng mã này.
- Message lỗi trả cho người dùng viết bằng tiếng Việt.
- Đổi entity hoặc `OnModelCreating` thì phải thêm migration. Không sửa migration đã commit.
- Enum lưu dạng số và có bản sao ở `src/types/enum.ts`: không đổi giá trị cũ, thêm mới thì sửa cả hai nơi.

### Tiền và số dư

- Dùng `decimal`, không dùng `double`/`float`.
- `Account.Balance` là số dư thật, được cập nhật cùng lúc với `Transaction`. Mọi thay đổi số dư phải nằm trong DB transaction và khóa dòng tài khoản bằng `FOR UPDATE`. Dùng `AccountLedger.LockOwnedAccountAsync`, khóa nhiều tài khoản theo Id tăng dần. Khoản vay thì khóa dòng khoản vay trước, tài khoản sau.
- Sau khi thêm/sửa/xóa giao dịch phải gọi `AccountLedger.RebuildSnapshotsAsync` để tính lại `BalanceBefore`/`BalanceAfter`.
- `Amount`/`Currency` là tiền gốc. `ConvertedAmount`/`ConvertedCurrency` là số tiền đã áp vào tài khoản khi khác tiền tệ; luôn ghi **cả hai**. Khi sửa hoặc hoàn tác, dùng số đã lưu, không lấy lại tỷ giá mới.
- Không cho chi vượt số dư tài khoản. Vì vậy `StarterSetupService` (`POST /api/starter`, tạo sẵn "Tiền mặt" và danh mục cho người mới) phải hỏi số tiền đang có.
- Giao dịch có `LoanId` chỉ được sửa/xóa qua `LoanService`.
- Tính lãi và sinh lịch trả nợ nằm ở `LoanScheduleCalculator`, phân bổ tiền trả ở `LoanPaymentAllocator`. Hai lớp này không truy cập DB, giữ nguyên như vậy để dễ test.

### Thời gian

`TransactionDate` lưu UTC. "Ngày" và "tháng" nghiệp vụ tính theo giờ Việt Nam (UTC+7): dùng `VietnamTime` (`Today`, `ToDate`, `StartOfDayUtc`, `ToUtc`) để đổi mốc đầu ngày VN sang UTC rồi mới truy vấn, không dùng `DateTime.UtcNow.Date` hay `TransactionDate.Date`. Cột chỉ có ngày thì dùng `DateOnly`.

### Danh mục và ngân sách

- Danh mục tối đa hai cấp. Giao dịch chỉ gắn vào danh mục lá, không gắn vào danh mục có con.
- `CategoryTemplate` là mẫu do admin quản lý; `UserCategory` là bản của từng người dùng.
- Ngân sách theo tháng, `PeriodStart` luôn là ngày 1. `BudgetAggregationMode`: `Individual`, `ManualParent` (cha nhập tay, bao cả nhánh), `AggregateFromChildren` (cha tự cộng từ con). Không cộng ngân sách cha với con, sẽ bị tính trùng.
- `DefaultBudget` là mẫu lặp lại, sinh ra `Budget` từng tháng.

### Thông báo và tác vụ nền

- `NotificationService.CreateAsync` lưu DB và đẩy SignalR (`/hubs/notifications`); `PushNotificationService` gửi web push. Thông báo chỉ gửi một lần thì truyền `referenceKey` (có unique index).
- Hangfire chạy nhắc nợ mỗi giờ, lưu trong RAM nên mất trạng thái khi restart. `RecurringTransactionReminderWorker` chạy mỗi 15 phút.
- Khoản chi định kỳ chỉ để nhắc và dự báo. Hệ thống **không** tự tạo giao dịch hay trừ tiền.

## Dự báo chi tiêu

Luồng của `GET /api/forecast/overview`, điều phối bởi `ForecastAnalysisService`:

1. `ForecastDataService` tạo chuỗi chi tiêu theo ngày, loại giao dịch vay, thiếu danh mục, `RecurringKnown`, `Exceptional` và danh mục `Mandatory`; sau đó xếp mức sẵn sàng của dữ liệu.
2. AIServer chọn mô hình và trả dự báo tổng theo ngày.
3. Cộng khoản định kỳ và kỳ trả nợ sắp đến hạn, chia tổng xuống danh mục (`CategoryShareSmoothingCalculator`), so với số dư và ngân sách để ra mức rủi ro. Ngân sách cha gộp chi tiêu của con qua `ParentBudgetAllocator`, không tính trùng.
   Chưa có tài khoản thì `Balance.HasAccounts = false` và không cảnh báo thiếu số dư.
4. `ForecastRecommendationEngine` đề xuất cắt giảm theo `SpendingPriority`; không bao giờ đề xuất giảm `Mandatory`.

Chọn mô hình trong AIServer:

- `cold_start`: dưới 14 ngày lịch sử hoặc dưới 5 ngày có chi; dùng khảo sát onboarding.
- `baseline`: trung bình có trọng số của cùng thứ trong 8 tuần gần nhất.
- `prophet`: cần từ 42 ngày và 14 ngày có chi, và phải tốt hơn baseline ít nhất 5% WAPE qua rolling backtest (tối đa 3 fold).

Quy tắc:

- Ngưỡng 14/42/14/5 nằm ở cả `ForecastDataService.cs` và AIServer (`core/config.py`, `forecast_service.py`, docker-compose): sửa thì sửa đồng bộ.
- Hợp đồng JSON là camelCase, định nghĩa ở `MlForecastDtos.cs` và `app/schemas/forecast.py`: sửa cả hai cùng lúc.
- Mọi bước học từ dữ liệu (ví dụ ngưỡng cắt ngoại lệ IQR) phải tính riêng trên tập train của từng fold để tránh rò rỉ dữ liệu.
- Đổi thuật toán thì tăng `_MODEL_SELECTION_VERSION` để cache cũ không được dùng lại.

## Frontend

- Gọi API qua instance axios `src/services/api.ts` (tự gắn token, xử lý 401/403), mỗi miền một file trong `src/services/`. Không gọi axios hay fetch trực tiếp trong component.
- Kiểu dữ liệu ở `src/types/`, trang ở `src/pages/{user,admin,auth}/`, component theo tính năng ở `src/components/<TinhNang>/`, component dùng chung ở `src/components/Base/`.
- Route khai báo trong `App.tsx`, bọc bởi `ProtectedRoute`, `ForecastSurveyGuard` (mời làm khảo sát, người dùng có thể bấm "Để sau") hoặc `AdminRoute`.
- Chuỗi giao diện thêm vào cả `src/locales/vi.json` và `en.json`, dùng qua `useTranslation()`. Ngoài component (service, hằng số, callback trong effect) dùng `getT()`, điền giá trị bằng `fillText()`, cả hai ở `src/utils/i18n.ts`. Khóa được kiểm tra kiểu từ hai file này.
- API luôn trả câu tiếng Việt. Bản tiếng Anh nằm ở `src/locales/serverMessages.en.json`, khóa là nguyên văn câu tiếng Việt: thêm hoặc sửa câu lỗi, cảnh báo, thông báo ở backend thì sửa cả file này.
- Giao diện sáng và tối đều lấy màu từ biến CSS trong `src/index.css`, khai báo thành màu Tailwind ở `tailwind.config.js` (`ink`, `muted`, `paper`, `surface`, `line`, `primary`, `danger`...). Trong component không dùng mã hex, màu mặc định của Tailwind hay `dark:`. Biểu đồ lấy màu từ `src/theme/chartTheme.ts`.
- Chỉ có ba màu chính: tím mực, trắng xám, đỏ son. Đỏ chỉ dành cho vượt mức, quá hạn, lỗi và xóa. Quy tắc thiết kế đầy đủ ở `DESIGN.md`.
- Dùng lại lớp `.btn`, `.panel`, `.field` và component trong `components/Base/` (`SegmentedControl`, `IconButton`, `ActionMenu`, `SummaryStrip`, `PeriodNav`, `OLyBar`). Hộp thoại phải bọc trong `ModalPortal`.
- Điền sẵn số tiền vào ô nhập thì dùng `formatNumberForInput(amount, currency)`. Không đưa `String(amount)` vào `formatInputByCurrency`: dấu thập phân bị bỏ và số tiền tăng gấp 10.
- Ưu tiên điện thoại: kiểm tra ở 390px, 1280px và cả hai chế độ sáng, tối.
- File component nên dưới 800 dòng. `react-refresh` yêu cầu hằng số và hàm phụ nằm ở file `.ts` riêng, không chung file với component.

## Vấn đề đã biết

Xóa dòng tương ứng khi đã sửa.

- **Secret đã lộ trong lịch sử git:** `appsettings.json` từng được commit (`95fdcee`, `a6ec86b`) và đã lên GitHub. Phải đổi mật khẩu DB, khóa JWT, VAPID, Cloudinary; xóa file khỏi commit mới không đủ.
- `BudgetService`, `DefaultBudgetService`, `UserCategoryService` và `AdminCategoryTemplateService` dài 850–1.750 dòng và chưa có test. Viết test trước rồi mới tách.
- Lint còn 60 lỗi, 7 cảnh báo, chủ yếu là `any` và gọi `setState` trong effect.
- Khoản định kỳ đến hạn hôm nay vẫn được tính vào dự báo dù người dùng đã ghi giao dịch, vì hệ thống không liên kết hai bản ghi này.
- `sw.js` trỏ tới `/icons/icon-192x192.png` không có trong `public/` (`.gitignore` chặn `*.png`), nên thông báo đẩy không có icon.
- `[Range(typeof(decimal), "0.01", ...)]` trong `ForecastSurveyDtos.cs` và `RecurringTransactionWriteRequest.cs` đọc giới hạn theo culture của máy: chạy API trên Windows tiếng Việt thì lưu khảo sát và khoản định kỳ trả 500. Sửa bằng `ParseLimitsInInvariantCulture = true`; chạy trong Docker không bị.
- `ExpenseTrackerAPI/ExpenseTrackerAPI.sln` tham chiếu project MLServer, OCRServer không còn tồn tại; build bằng `.csproj`.
- Chế độ tiếng Anh: file Excel xuất ra và thông báo đẩy của trình duyệt vẫn là tiếng Việt vì được tạo ở backend.
- OCR hóa đơn và nhập giọng nói đã gỡ ở backend. `components/AI/`, `receiptService.ts` và các sự kiện `OCR_*` là code còn sót lại.
