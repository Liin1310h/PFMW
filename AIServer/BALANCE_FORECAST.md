# Dự báo số dư theo khoảng

`POST /api/ai/balance-forecast` trả về số dư cuối mỗi ngày trong 1–90 ngày tới dưới dạng khoảng, ví dụ "80% khả năng còn 1,2–2 triệu vào ngày 25", kèm xác suất bị âm tiền. Mặc định là 30 ngày, khoảng 80%.

## Cách tính

Số dư ngày t = số dư hiện tại + các khoản đã biết đến ngày t − chi biến động đến ngày t.

- **Khoản đã biết** (`scheduledFlows`): lương, khoản định kỳ, kỳ trả nợ. Số dương là tiền vào, số âm là tiền ra. Cộng thẳng, không có sai số.
- **Chi biến động** (`dailySpending`): giống request dự báo 7 ngày, BE đã loại khoản định kỳ, bắt buộc và khoản vay. Mô phỏng 2.000 lần:
  - Từ 3 tuần lịch sử trở lên: lấy mẫu lại từng tuần trong tối đa 26 tuần gần nhất, giữ nguyên thói quen theo thứ trong tuần. Mỗi đường mô phỏng có bộ trọng số riêng cho các tuần (bootstrap Bayes), nên lịch sử càng ngắn thì khoảng càng rộng.
  - Một phần đường được thay bằng mô hình có đuôi dày hơn (tỉ lệ 4/(số tuần + 4): 50% khi có 4 tuần, khoảng 13% khi có 26 tuần), vì lịch sử ngắn thường chưa có các khoản lớn hiếm gặp.
  - Dưới 3 tuần (cold start): dùng khảo sát lúc bắt đầu, trộn với trung bình lịch sử ngắn, cộng sai số lớn cho mức chi cả kỳ. Kết quả có `reliability = low` và cảnh báo `COLD_START`.
- Cùng một request luôn cho cùng kết quả (seed lấy từ nội dung request), để màn hình không nhảy số.

Kết quả gồm `points` (từng ngày), `target` (ngày người dùng hỏi, mặc định ngày cuối), `lowestBalance` (số dư thấp nhất cả kỳ) và `probabilityEverNegative`.

Mã cảnh báo cho FE: `COLD_START`, `SURVEY_USED`, `SHORT_HISTORY` (dưới 6 tuần), `LONG_HORIZON` (trên 30 ngày), `NO_SCHEDULED_INCOME` (không có thu nhập đã biết nên số dư chỉ đi xuống; nên nhắc người dùng thêm lương như khoản định kỳ).

## Độ phủ trên dữ liệu giả lập

`python scripts/backtest_balance.py` dự báo lại quá khứ của 200 người dùng giả lập cho mỗi ô, rồi đếm tỉ lệ số thật nằm trong khoảng 80%. Khoảng tốt thì phủ khoảng 80%. "Rộng" là độ rộng khoảng chia cho tổng chi thật trong kỳ.

| Hồ sơ | Lịch sử (ngày) | 30 ngày | 60 ngày | 90 ngày |
|---|---|---|---|---|
| steady | 28 | 87% (rộng 96%) | 74% (rộng 85%) | 86% (rộng 87%) |
| steady | 56 | 88% (rộng 86%) | 82% (rộng 73%) | 85% (rộng 70%) |
| steady | 120 | 84% (rộng 72%) | 80% (rộng 59%) | 91% (rộng 54%) |
| steady | 182 | 84% (rộng 74%) | 86% (rộng 53%) | 81% (rộng 46%) |
| spiky | 28 | 61% (rộng 178%) | 68% (rộng 127%) | 64% (rộng 120%) |
| spiky | 56 | 70% (rộng 160%) | 71% (rộng 122%) | 69% (rộng 102%) |
| spiky | 120 | 74% (rộng 151%) | 77% (rộng 111%) | 80% (rộng 99%) |
| spiky | 182 | 76% (rộng 165%) | 82% (rộng 106%) | 76% (rộng 93%) |
| payday | 28 | 90% (rộng 110%) | 82% (rộng 92%) | 88% (rộng 96%) |
| payday | 56 | 88% (rộng 96%) | 87% (rộng 81%) | 88% (rộng 77%) |
| payday | 120 | 88% (rộng 81%) | 82% (rộng 67%) | 92% (rộng 61%) |
| payday | 182 | 88% (rộng 87%) | 88% (rộng 61%) | 86% (rộng 53%) |
| drift | 28 | 72% (rộng 81%) | 62% (rộng 71%) | 72% (rộng 73%) |
| drift | 56 | 76% (rộng 74%) | 66% (rộng 62%) | 68% (rộng 59%) |
| drift | 120 | 68% (rộng 62%) | 63% (rộng 51%) | 68% (rộng 46%) |
| drift | 182 | 78% (rộng 64%) | 71% (rộng 46%) | 60% (rộng 40%) |

Mỗi ô có sai số khoảng ±3 điểm phần trăm. Hồ sơ: `steady` chi đều hằng ngày, `spiky` nhiều ngày không chi và thỉnh thoảng mua món lớn, `payday` chi gấp đôi tuần đầu tháng, `drift` mức chi tăng dần 40%.

Đọc bảng:

- Chi đều hoặc theo nhịp tháng thì khoảng 80% phủ 74–92%, hơi rộng hơn cần.
- Chi thất thường với lịch sử ngắn thì khoảng hẹp hơn thực tế (61–76%), vì món lớn chưa từng mua thì mô hình không biết. Phần "thử tình huống" là chỗ đưa món lớn dự định mua vào.
- Mức chi đang tăng dần thì khoảng bị lệch (60–78%), kỳ càng dài càng lệch. Mô hình chưa tính xu hướng.
- Khoảng rộng, khoảng 50–100% tổng chi cả kỳ. Phần hữu ích nhất là cận dưới và xác suất âm tiền, không phải con số giữa.
- Đây là dữ liệu giả lập. Bảng chỉ cho biết thuật toán hợp lý, chưa nói gì về người dùng thật.

## Trong app

`GET /api/forecast/balance?currency=VND&horizonDays=30` của API .NET gom dữ liệu rồi gọi endpoint này:

- Số dư hiện tại: tổng số dư các tài khoản chưa lưu trữ, đổi sang `currency`.
- Tiền ra đã biết: khoản định kỳ và kỳ trả nợ, giống thẻ "Khoản sắp phải trả".
- Tiền vào: khoản định kỳ hiện chỉ có khoản chi, nên API đoán khoản thu đều đặn từ lịch sử (`RegularIncomeEstimator`). Một danh mục thu được tính khi có thu trong ít nhất 2 của 3 tháng gần nhất, lấy số tiền tháng thấp nhất, vào ngày thường nhận. Các khoản này có `isEstimated = true` và được ghi rõ trên thẻ.
- Chi biến động: cùng dữ liệu với dự báo 7 ngày, 182 ngày gần nhất.

Dashboard có thẻ "Số dư 30 ngày tới": khoảng 80%, mức giữa, số dư thấp nhất trong kỳ và khả năng có lúc âm tiền.

## Thử tình huống

`POST /api/ai/balance-scenario` nhận request như trên, thêm `scenarioFlows` (các khoản sẽ phát sinh nếu người dùng quyết định, ví dụ tiền trả trước và các kỳ trả góp, số âm). Kết quả có `baseline` (không có các khoản đó) và `withScenario` (có), mỗi phần gồm từng ngày, ngày mục tiêu, số dư thấp nhất và xác suất có lúc âm tiền.

Hai phần dùng chung các đường mô phỏng, nên chênh lệch giữa chúng chỉ đến từ các khoản thử thêm, không lẫn sai số ngẫu nhiên. Phần `baseline` trùng với dự báo số dư thường cho cùng dữ liệu.

API .NET có `POST /api/forecast/balance/scenario`: nhận giá, tiền trả trước, số tháng, lãi suất năm (dư nợ giảm dần) và phí chuyển đổi (% số tiền vay, trả vào ngày mua), tính lịch trả bằng `InstallmentPlanCalculator`, rồi gửi các kỳ nằm trong khoảng dự báo (mặc định 90 ngày). Các kỳ sau khoảng đó được đếm trong `paymentsAfterHorizon` để giao diện ghi chú.

## Chưa làm

- Thu nhập không đều (làm thêm, được cho tiền) không được tính, nên dự báo thiên về thận trọng.
- Khoản chi thuộc danh mục bắt buộc mà người dùng không khai báo là khoản định kỳ bị loại khỏi chi biến động và cũng không có trong `scheduledFlows`, nên số dư dự báo có thể cao hơn thực tế.
- Tổng cận dưới và cận trên của dự báo 7 ngày hiện được tính bằng cách cộng cận từng ngày. Về lý thuyết cách cộng này làm khoảng cả tuần quá rộng, nhưng thử trên dữ liệu giả lập thì khoảng từng ngày của baseline lại quá hẹp, hai lỗi bù nhau và độ phủ cả tuần vẫn gần 80% với chi đều (62% với chi thất thường). Nếu chỉ sửa phép cộng thì độ phủ tụt còn khoảng 33%, nên PR này giữ nguyên. Cách sửa đúng là cho dự báo 7 ngày dùng chung bộ mô phỏng này.
