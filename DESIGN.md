---
name: Expensy
description: Sổ chi tiêu vở ô ly, đếm tiền bằng ô, ba màu dịu, có chế độ sáng và tối
colors:
  primary: "#56488f"
  primary-strong: "#453977"
  primary-soft: "#e8e5f3"
  on-primary: "#ffffff"
  danger: "#ab3a44"
  danger-soft: "#f7e8e9"
  paper: "#f6f6f9"
  surface: "#ffffff"
  subtle: "#eeedf3"
  line: "#dcdae6"
  ink: "#2a2540"
  muted: "#625d7a"
  primary-dark: "#aca0de"
  primary-strong-dark: "#beb4e8"
  primary-soft-dark: "#363052"
  on-primary-dark: "#1c182c"
  danger-dark: "#e89297"
  danger-soft-dark: "#442930"
  paper-dark: "#191723"
  surface-dark: "#221f2f"
  subtle-dark: "#2d2a3c"
  line-dark: "#3c384e"
  ink-dark: "#e8e5f2"
  muted-dark: "#aaa4c1"
typography:
  display:
    fontFamily: "Lexend Variable, system-ui, sans-serif"
    fontSize: "48px"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "-0.025em"
  headline:
    fontFamily: "Lexend Variable, system-ui, sans-serif"
    fontSize: "30px"
    fontWeight: 600
    lineHeight: "36px"
    letterSpacing: "-0.025em"
  title:
    fontFamily: "Lexend Variable, system-ui, sans-serif"
    fontSize: "18px"
    fontWeight: 600
    lineHeight: "28px"
  body-lg:
    fontFamily: "Lexend Variable, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: "24px"
  body:
    fontFamily: "Lexend Variable, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: "20px"
  label:
    fontFamily: "Lexend Variable, system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: "16px"
rounded:
  none: "0px"
  md: "6px"
  lg: "8px"
  xl: "12px"
  full: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "20px"
  2xl: "24px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.body}"
    rounded: "{rounded.lg}"
    padding: "0 16px"
    height: "44px"
  button-primary-hover:
    backgroundColor: "{colors.primary-strong}"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.lg}"
    padding: "0 16px"
    height: "44px"
  button-secondary-hover:
    backgroundColor: "{colors.subtle}"
  icon-button:
    textColor: "{colors.muted}"
    rounded: "{rounded.lg}"
    size: "44px"
  icon-button-danger:
    textColor: "{colors.danger}"
    rounded: "{rounded.lg}"
    size: "44px"
  panel:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.xl}"
    padding: "20px"
  field:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body-lg}"
    rounded: "{rounded.lg}"
    padding: "0 12px"
    height: "44px"
  chip:
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.lg}"
    padding: "0 14px"
    height: "44px"
  chip-selected:
    backgroundColor: "{colors.primary-soft}"
    textColor: "{colors.primary}"
  segmented-track:
    backgroundColor: "{colors.subtle}"
    rounded: "{rounded.lg}"
    padding: "4px"
  segmented-option-selected:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "0 12px"
    height: "36px"
  nav-item:
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.lg}"
    padding: "0 12px"
    height: "40px"
  nav-item-active:
    backgroundColor: "{colors.primary-soft}"
    textColor: "{colors.primary}"
  oly-bar:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.none}"
    height: "14px"
---

# Design System: Expensy

## Overview

**Creative North Star: "Vở ô ly hạ tông"**

Tiền được đếm bằng ô. Expensy mượn trang vở ô ly quen thuộc và làm dịu nó xuống: mực tím trầm trên nền trắng xám, đường kẻ mảnh, mặt phẳng. Ô ly không phải hoa văn nền; nó chỉ xuất hiện ở nơi mỗi ô thật sự mang một lượng tiền hoặc một phần ngân sách.

Yêu cầu bắt buộc của chủ dự án: "style nhã nhặn, không quá chói mắt, dùng tối đa 3 màu chính". Chế độ sáng và tối đều phải giữ. Số tiền là thứ nổi nhất trên màn hình, mọi phần khác lùi lại phía sau bằng màu chữ phụ và đường kẻ nhạt.

Điện thoại là màn hình chính: điều khiển lớn, nút Ghi luôn ở thanh dưới. Máy tính dùng thêm bề ngang để xem kỹ, không đổi kiểu điều khiển.

**Key Characteristics:**
- Ba màu: tím mực, trắng xám, đỏ son.
- Một họ chữ Lexend, chữ số đều bề ngang.
- Mặt phẳng, viền 1px; bóng chỉ dành cho lớp phủ.
- Góc bo 8px cho điều khiển, 12px cho khung; ô ly vuông góc.
- Thanh ô ly và logo ba cột ô ly là dấu hiệu nhận diện.

## Colors

Bảng màu trầm, hơi ngả tím ở cả nền lẫn chữ. Nguồn gốc là biến CSS dạng RGB trong `expense-tracker-frontend/src/index.css`; hex ở đầu file là giá trị tương đương. Token có hậu tố `-dark` là giá trị của cùng biến đó khi có lớp `.dark`, không phải tên màu riêng để dùng trong component.

### Primary
- **Tím mực** (`primary`): nút chính, mục đang chọn, liên kết, viền focus, đường biểu đồ, ô đã đếm. Ở chế độ tối, màu này sáng lên và chữ trên nó chuyển thành tím đen (`on-primary`).
- **Tím mực đậm** (`primary-strong`): chỉ cho trạng thái hover và nhấn của nền tím mực.
- **Tím giấy thấm** (`primary-soft`): nền của mục đang chọn (menu, chip, nhãn ngày) và nền ô biểu tượng danh mục.

### Secondary
- **Đỏ son** (`danger`): vượt mức, quá hạn, lỗi và xóa.
- **Đỏ son nhạt** (`danger-soft`): nền hover của nút xóa và nền nhãn quá hạn.

### Neutral
- **Giấy** (`paper`): nền toàn trang.
- **Mặt khung** (`surface`): khung nội dung, thanh bên, thanh trên, thanh dưới, ô nhập.
- **Xám tím nhạt** (`subtle`): hover, rãnh của nút chọn đoạn, khung chờ tải.
- **Đường kẻ** (`line`): mọi viền, đường chia hàng và lưới ô ly.
- **Mực** (`ink`): chữ chính và số tiền.
- **Mực nhạt** (`muted`): nhãn, chú thích, biểu tượng nghỉ. Đủ tương phản cho chữ nhỏ trên giấy, mặt khung và xám tím nhạt ở cả hai chế độ.

### Named Rules
**The Ba Màu Rule.** Giao diện chỉ có tím mực, trắng xám và đỏ son. Cần phân biệt thêm thì đổi độ đậm của tím hoặc xám, không thêm sắc mới. Xanh lá cho thu nhập hay vàng cho cảnh báo đều không dùng: thu và chi phân biệt bằng dấu + và −, "sắp hết" ghi bằng chữ.

**The Đỏ Có Lý Do Rule.** Đỏ son chỉ dùng cho vượt mức, quá hạn, lỗi và xóa. Khoản chi bình thường viết bằng mực. Đỏ luôn đi kèm chữ hoặc biểu tượng nói rõ lý do.

**The Token Tự Đổi Rule.** Component dùng token (`bg-surface`, `text-ink`, `text-on-primary`), token tự đổi theo chế độ nên không cần `dark:`. Chữ trên nền tím hoặc đỏ đặc luôn là `text-on-primary`; chữ trắng cứng sẽ khó đọc ở chế độ tối.

Người dùng được chọn màu cho danh mục và tài khoản từ bảng màu trầm có sẵn. Đó là dữ liệu của họ, không phải màu giao diện. Biểu tượng danh mục trong danh sách hiện bằng tím mực trên nền tím giấy thấm.

## Typography

**Display Font:** Lexend Variable (dự phòng system-ui, sans-serif)
**Body Font:** Lexend Variable (cùng họ)

**Character:** Một họ chữ tròn, thoáng, dễ đọc tiếng Việt có dấu. Thứ bậc đến từ cỡ và độ đậm, không từ họ chữ thứ hai. Chữ số đều bề ngang (`tabular-nums`) áp dụng toàn trang để các cột tiền thẳng hàng.

### Hierarchy
- **Display** (600, 48px, dòng 1): số tiền đang nhập trong ô ghi nhanh. Lớn nhất trang.
- **Headline** (600, 30px, dòng 36px): một con số chính của khung, như tổng 7 ngày tới hay tổng số dư. Tổng phụ và tiêu đề đăng nhập dùng 24px.
- **Title** (600, 18px, dòng 28px): tên trang ở thanh trên, tiêu đề khung, số trong dải tóm tắt.
- **Body lớn** (400 hoặc 500, 16px, dòng 24px): tên và số tiền của một hàng, chữ ô nhập trên điện thoại.
- **Body** (400, 14px, dòng 20px): cỡ mặc định của nhãn, chú thích, nút, menu. Dùng 500 khi cần nhấn. Đoạn văn dài giới hạn 65ch.
- **Label** (400, 12px, dòng 16px): thanh dưới, giờ thông báo, trục biểu đồ. Không dùng cho nội dung cần đọc kỹ.

### Named Rules
**The Số Tiền Trước Rule.** Trong mỗi khung, số tiền chính lớn hoặc đậm hơn nhãn của nó. Nhãn dùng mực nhạt.

**The Một Cách Viết Rule.** Tiền đi qua `formatMoney` (`1.250.000 ₫`), ngày đi qua `formatDay` (`27/12/2026`), `formatDayMonth` (`27/12`) hoặc `formatDayTime`. Dấu giao dịch lấy từ `amountSign`: tiền vào "+", tiền ra "−" (dấu trừ thật U+2212), chuyển khoản không có dấu. Dạng rút gọn "1,3 tr" chỉ dùng cho trục biểu đồ.

## Layout

Khung ứng dụng cao đúng màn hình, nội dung cuộn bên trong. Từ 1024px có thanh bên 240px bên trái và thanh trên 56px; nội dung rộng tối đa 1280px, lề 24px. Dưới 1024px bỏ thanh bên, thêm thanh dưới 5 mục, lề 16px; mục "Thêm" mở menu trượt từ bên phải.

Trang tổng quan mở đầu bằng khung ghi nhanh, rồi biểu đồ dự báo 7 ngày. Điện thoại xếp một cột theo thứ tự việc cần làm; máy tính chia hai cột bằng nhau. Các khung cách nhau 16px, hai nhóm lớn cách nhau 24px.

Nhịp khoảng cách theo bước 4px. Phổ biến nhất là 8px và 12px bên trong một nhóm, 16px giữa các khung. Bên trong khung là 16px trên điện thoại, 20px từ 640px. Danh sách là các hàng chia bằng đường kẻ, tên bên trái, số tiền thẳng lề phải.

**The Một Ngón Tay Rule.** Trên điện thoại, mục bấm cao ít nhất 44px. Từ 768px, nút biểu tượng có thể thu về 36px; mục menu bên thu về 40px từ 1024px.

## Elevation & Depth

Hệ thống phẳng. Chiều sâu đến từ ba lớp nền (giấy, mặt khung, xám tím nhạt) và viền 1px. Khung nằm trên trang không có bóng.

### Shadow Vocabulary
- **Overlay** (`box-shadow: 0 16px 40px -12px rgb(20 17 32 / 0.28)`): hộp thoại, menu trượt và bảng thả xuống, tức những gì nổi tạm thời trên trang.

Phía sau hộp thoại là lớp phủ `rgb(20 17 32 / 0.5)`, không làm mờ nền. Lớp phủ hiện dần trong 160ms.

### Named Rules
**The Phẳng Rule.** Có bóng nghĩa là đang nổi tạm thời và sẽ đóng lại. Mọi thứ khác dùng viền.

## Shapes

Góc bo nhẹ và nhất quán theo vai trò: 12px cho khung và hộp thoại, 8px cho nút, ô nhập, chip và mục menu, 6px cho phần nằm trong một điều khiển khác. Hình tròn chỉ dành cho chấm trạng thái và số đếm thông báo.

Ô ly giữ góc vuông, kẻ bằng đường 1px, không bo và không đổ màu chuyển. Logo là ba cột ô ly trắng trên nền tím mực bo góc, trùng với `public/icon.svg`.

Biểu tượng lấy từ Lucide, nét mảnh, thường 16 đến 20px, cùng màu với chữ bên cạnh.

## Components

Cùng một việc thì cùng một kiểu điều khiển trên mọi trang. Lớp dùng chung `.btn-primary`, `.btn-secondary`, `.panel`, `.field` nằm trong `src/index.css`; component dùng chung nằm trong `src/components/Base/`.

### Buttons
- **Shape:** bo 8px, cao tối thiểu 44px, chữ 14px đậm 500. Nút Lưu của biểu mẫu chính cao 48px, chữ 16px, trọn bề ngang.
- **Primary:** nền tím mực, chữ `on-primary`. Mỗi khung chỉ có một nút chính.
- **Hover / Focus:** hover đổi nền sang tím mực đậm. Focus bàn phím là viền 2px tím mực, cách 2px. Vô hiệu thì mờ còn 55%.
- **Secondary:** nền mặt khung, viền đường kẻ, hover nền xám tím nhạt.
- **Icon button** (`IconButton`): không viền, bắt buộc có `label` để làm tooltip và tên cho trình đọc màn hình. Bản `danger` chữ đỏ, hover nền đỏ nhạt, chỉ cho hành động xóa.

### Chips
- **Style:** chọn danh mục khi ghi nhanh. Viền đường kẻ, bo 8px, cao 44px, tối đa 7 chip rồi đến nút "Khác"; danh mục hay dùng xếp trước.
- **State:** đang chọn thì viền và chữ tím mực, nền tím giấy thấm, chữ đậm 500.

### Segmented control
Dùng `SegmentedControl` để chọn một trong vài lựa chọn ngắn: Chi tiêu / Thu nhập, Tuần / Tháng. Rãnh xám tím nhạt, mục đang chọn nổi bằng nền mặt khung, không dùng bóng hay màu tím.

### Cards / Containers
- **Corner Style:** bo 12px.
- **Background:** mặt khung trên nền giấy.
- **Shadow Strategy:** không có, xem Elevation & Depth.
- **Border:** 1px đường kẻ.
- **Internal Padding:** 16px, 20px từ 640px.

Số liệu tóm tắt dùng `SummaryStrip`: một dải phẳng giữa các đường kẻ, xếp dọc trên điện thoại, ngang từ 640px. Không tách thành nhiều thẻ số liệu.

### Inputs / Fields
- **Style:** cao 44px, viền đường kẻ, nền mặt khung, bo 8px. Chữ 16px trên điện thoại, 14px từ 640px.
- **Focus:** viền tím mực và vòng 2px tím mực 25%.
- **Error / Disabled:** lỗi là dòng chữ đỏ 14px dưới biểu mẫu với `role="alert"`, nói rõ cần làm gì.
- **Ô số tiền ghi nhanh:** chỉ có đường kẻ dưới 2px, đổi sang tím mực khi focus; nút "000" thêm ba số không cho VND.

### Navigation
- **Thanh bên:** ba nhóm chia bằng đường kẻ, nút "Ghi giao dịch" ở trên cùng. Mục đang mở có nền tím giấy thấm và chữ tím mực.
- **Thanh dưới:** cao tối thiểu 56px, nút Ghi ở giữa là khối tím mực đặc. Mục đang mở chỉ đổi màu và độ đậm chữ.
- **ActionMenu:** nút "⋯" mở danh sách thao tác có chữ, dùng khi một dòng có từ ba thao tác trở lên. Thao tác xóa đứng cuối, chữ đỏ. Khối chứa nó không được đặt `overflow-hidden`.
- **PeriodNav:** lùi hoặc tiến một tuần, một tháng, kỳ hiện tại nằm giữa hai mũi tên.

### Dialogs
Mọi hộp thoại đi qua `ModalPortal`: đóng bằng Escape, giữ focus bên trong, đóng xong trả focus về chỗ cũ. Khung bo 12px, viền đường kẻ, bóng Overlay. Xác nhận dùng `ConfirmModal`; bản `danger` dành cho xóa, còn lại truyền `variant="primary"` vì mặc định là `danger`.

### ForecastChart
Biểu đồ cột dự báo 7 ngày. Mỗi ngày một cột, số tiền rút gọn ("1,8 tr") ghi trên đầu cột nên không cần trục dọc; dưới cột là thứ và ngày. Tím mực đặc là khoản sắp phải trả, tím mực 55% là dự báo, cách nhau 2px. Rê chuột hoặc chạm một cột để xem số tiền đầy đủ và khoảng dao động bên dưới. Không tô đỏ theo ngày: vượt mức là chuyện của cả tuần, được nói bằng chữ ở câu tóm tắt và khung "Nên giảm ở đâu".

### OLyBar
Thanh ngân sách 20 ô, cao 14px. Trong mức, cả thanh là ngân sách và một ô là 5%. Vượt mức, cả thanh là số đã chi, vạch mực đậm đánh dấu ngân sách và chỉ phần sau vạch có màu đỏ. Luôn đi kèm số tiền và phần trăm bằng chữ.

### Charts
Biểu đồ Chart.js lấy màu qua `useChartTheme`, vì thư viện không đọc được biến CSS. Đổi token trong `index.css` thì phải đổi cả `src/theme/chartTheme.ts`. Đường thẳng 2px tím mực, vùng dưới tô rất nhạt, chỉ kẻ lưới ngang.

### Motion
Chuyển động chỉ báo trạng thái: đổi màu khi hover, lớp phủ hiện dần, khung chờ tải nhấp nháy nhẹ. Khi hệ điều hành bật giảm chuyển động, thời lượng về gần 0.

## Do's and Don'ts

### Do:
- **Do** giữ tối đa 3 màu chính và kiểm tra mỗi màn hình ở cả chế độ sáng và tối.
- **Do** dùng token màu và các lớp `.btn-primary`, `.btn-secondary`, `.panel`, `.field` trước khi viết lớp riêng.
- **Do** dùng ô ly khi mỗi ô mang một giá trị đếm được, và ghi giá trị đó ra.
- **Do** dùng `formatMoney` và nhóm `formatDay` cho mọi số tiền và ngày.
- **Do** giữ mục bấm cao ít nhất 44px trên điện thoại.
- **Do** ghi chữ trên nút ở thanh công cụ (Lọc, Xuất Excel, Ngân sách mặc định), kể cả trên điện thoại; trạng thái trống phải có nút để làm bước tiếp theo.
- **Do** đặt `aria-label` cho nút chỉ có biểu tượng; ưu tiên `IconButton`.

### Don't:
- **Don't** dùng đỏ son ngoài vượt mức, quá hạn, lỗi và xóa.
- **Don't** thêm màu giao diện thứ tư, kể cả xanh lá cho thu nhập hay vàng cho cảnh báo.
- **Don't** viết `text-white`, `bg-white` hoặc mã hex trong component giao diện.
- **Don't** dùng ô ly làm hoa văn nền hay trang trí.
- **Don't** thêm bóng cho khung nằm trên trang.
- **Don't** mở đầu trang tổng quan bằng một hàng thẻ số liệu; ô ghi giao dịch đứng đầu.
