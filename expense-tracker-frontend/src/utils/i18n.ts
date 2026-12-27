import en from "../locales/en.json";
import vi from "../locales/vi.json";

/**
 * Bản dịch cho code ngoài component (service, hàm phụ, hằng số) và cho callback
 * trong effect. Trong component thì dùng `useTranslation()` để đổi ngôn ngữ là
 * giao diện vẽ lại ngay.
 */
export const getT = () =>
  localStorage.getItem("language") === "en" ? (en satisfies typeof vi) : vi;

/** Điền giá trị vào các chỗ trống {0}, {1}... của một câu đã dịch. */
export const fillText = (text: string, ...values: unknown[]) =>
  text.replace(/\{(\d+)\}/g, (_, index) => String(values[Number(index)] ?? ""));
