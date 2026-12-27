import {
  TransactionType,
  type TransactionType as TransactionTypeValue,
} from "../types/enum";

/** Chỉ làm tròn khi hiển thị. Số gửi lên API phải lấy từ dữ liệu gốc. */
export const formatMoney = (
  amount: number,
  itemCurrency: string = "VND",
  language: string = "vi",
) => {
  const currency = itemCurrency?.trim() || "VND";

  return new Intl.NumberFormat(language === "vi" ? "vi-VN" : "en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: currency === "VND" ? 0 : 2,
  })
    .format(Number(amount || 0))
    .replace("-", "−");
};

/** Dấu của giao dịch: tiền vào "+", tiền ra "−", chuyển khoản không có dấu. */
export const amountSign = (type: TransactionTypeValue | number) => {
  if (type === TransactionType.Transfer) return "";

  return type === TransactionType.Income || type === TransactionType.Borrow
    ? "+"
    : "−";
};
