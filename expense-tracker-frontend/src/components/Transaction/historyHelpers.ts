import { TransactionType } from "../../types/enum";

export type HistoryTransaction = {
  id: number;
  amount: number;
  currency: string;
  type: TransactionType;
  transactionDate: string;
  note?: string;
  categoryId?: number | null;
  categoryName?: string;
  categoryIcon?: string;
  categoryColor?: string;
  fromAccountId?: number | null;
  toAccountId?: number | null;
  accountName?: string;
  imageUrls?: string[];
  loan?: any;
};

export const isLoanTransaction = (transaction: HistoryTransaction) => {
  return (
    !!transaction.loan ||
    transaction.type === TransactionType.Lend ||
    transaction.type === TransactionType.Borrow
  );
};

export const canEditOrDelete = (transaction: HistoryTransaction) => {
  return !isLoanTransaction(transaction);
};

/** Tiền vào dùng màu chính; tiền ra để màu chữ thường cho dễ đọc. */
export const getAmountColor = (transaction: HistoryTransaction) =>
  transaction.type === TransactionType.Income ||
  transaction.type === TransactionType.Borrow
    ? "text-primary"
    : "text-ink";

export const getTypeIcon = (item: HistoryTransaction) => {
  if (item.type === TransactionType.Transfer) return "ArrowLeftRight";
  if (item.type === TransactionType.Borrow) return "HandCoins";
  if (item.type === TransactionType.Lend) return "HandHeart";
  if (item.type === TransactionType.Income) return "TrendingUp";
  return item.categoryIcon || "Tag";
};
