import {
  Trash2,
  CheckCircle,
  X,
  Wallet,
  CalendarDays,
  Tag,
  MessageSquare,
  Banknote,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { TransactionType } from "../../types/enum";

interface ReceiptPreviewItem {
  tempId: string;
  selected: boolean;
  type: TransactionType;
  note?: string;
  amount: number;
  transactionDate: string;
  categoryId?: number | null;
  fromAccountId?: number | null;
  categoryName?: string;
  categoryConfidence?: number;
  quantity?: number;
  unitPrice?: number;
}

interface ReceiptPreviewListProps {
  data: any;
  accounts: any[];
  categories: any[];
  onConfirm: (finalData: any) => void;
  onCancel: () => void;
}

export default function ReceiptPreviewList({
  data,
  accounts,
  categories,
  onConfirm,
  onCancel,
}: ReceiptPreviewListProps) {
  const [items, setItems] = useState<ReceiptPreviewItem[]>([]);

  const toDateTimeLocalInput = (value?: string | Date | null) => {
    const date = value ? new Date(value) : new Date();

    const offset = date.getTimezoneOffset();
    const local = new Date(date.getTime() - offset * 60000);

    return local.toISOString().slice(0, 16);
  };

  const toUtcIsoString = (value: string) => {
    if (!value) return new Date().toISOString();

    // value từ input datetime-local thường có dạng yyyy-MM-ddTHH:mm
    return new Date(value).toISOString();
  };

  useEffect(() => {
    setItems(
      (data?.transactions || []).map((item: any, index: number) => ({
        ...item,
        tempId: item.tempId ?? `ocr-item-${index}`,
        selected: item.selected ?? true,
        type: item.type ?? TransactionType.Expense,
        fromAccountId: item.fromAccountId ?? accounts?.[0]?.id ?? null,
        categoryId: item.categoryId ?? null,
        amount: Number(item.amount || 0),
        transactionDate: toDateTimeLocalInput(item.transactionDate || data?.transactionDate)
      })),
    );
  }, [data?.jobId]);

  const selectedItems = useMemo(
    () => items.filter((item) => item.selected),
    [items],
  );

  const formatMoney = (value: number) => {
    return Number(value || 0).toLocaleString("vi-VN");
  };

  const handleRemove = (tempId: string) => {
    setItems((prev) => prev.filter((item) => item.tempId !== tempId));
  };

  const updateItem = (
    tempId: string,
    field: keyof ReceiptPreviewItem,
    value: any,
  ) => {
    setItems((prev) =>
      prev.map((item) =>
        item.tempId === tempId
          ? {
              ...item,
              [field]: value,
            }
          : item,
      ),
    );
  };

  const handleConfirm = () => {
    const finalItems = items
      .filter((item) => item.selected)
      .map((item) => ({
        tempId: item.tempId,
        note: item.note || "",
        amount: Number(item.amount || 0),
        type: item.type ?? TransactionType.Expense,
        transactionDate: toUtcIsoString(item.transactionDate),
        categoryId:
          item.categoryId !== null && item.categoryId !== undefined
            ? Number(item.categoryId)
            : null,
        fromAccountId:
          item.fromAccountId !== null && item.fromAccountId !== undefined
            ? Number(item.fromAccountId)
            : null,
        quantity: Number(item.quantity || 1),
        unitPrice: Number(item.unitPrice || item.amount || 0),
      }));

    console.log("Final OCR items before submit:", finalItems);

    onConfirm({
      jobId: data?.jobId,
      merchant: data?.merchant,
      transactionDate: data?.transactionDate
        ? new Date(data.transactionDate).toISOString()
        : null,
      transactions: finalItems,
    });
  };

  return (
    <div className="relative w-full max-w-8xl overflow-hidden">
      <div className="relative z-10">
        <div className="mb-2 flex justify-between">
          <h3 className="mt-1 text-xl font-semibold text-ink">
            Kết quả quét hoá đơn
          </h3>
          <button
            onClick={onCancel}
            title="Huỷ"
            className="inline-flex items-center justify-center rounded-lg transition hover:bg-subtle"
          >
            <X size={28} />
          </button>
        </div>

        {items.length === 0 && (
          <div className="py-4">
            <div
              className="rounded-xl border border-dashed border-line bg-surface p-8 text-center text-sm font-medium text-muted"
            >
              Không có giao dịch nào được nhận diện.
            </div>
          </div>
        )}

        {/* List */}
        <div className="max-h-[65vh] overflow-y-auto py-4">
          <div className="space-y-4">
            {items.map((item, index) => (
              <div
                key={item.tempId}
                className={`rounded-xl border border-line
                bg-surface p-4 transition
                 
                ${!item.selected ? "opacity-50 grayscale" : ""}`}
              >
                <div className="mb-4 flex items-start justify-between gap-3">
                  <label
                    className="flex cursor-pointer items-center gap-2 rounded-lg bg-subtle px-3 py-2 text-sm font-semibold text-ink"
                  >
                    <input
                      type="checkbox"
                      checked={!!item.selected}
                      onChange={(e) =>
                        updateItem(item.tempId, "selected", e.target.checked)
                      }
                      className="h-4 w-4 accent-primary"
                    />
                    Giao dịch #{index + 1}
                  </label>

                  <button
                    onClick={() => handleRemove(item.tempId)}
                    className="rounded-lg bg-danger-soft p-2 text-danger transition hover:bg-danger-soft"
                    title="Xóa giao dịch"
                  >
                    <Trash2 size={18} />
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                  {/* Note full row */}
                  <div className="lg:col-span-2">
                    <label className="mb-1 flex items-center gap-2 text-sm font-medium text-muted">
                      <MessageSquare size={14} />
                      Ghi chú
                    </label>

                    <input
                      className="w-full rounded-lg border border-line bg-surface px-4 py-3 text-sm font-normal text-ink outline-none transition placeholder:text-muted focus:border-primary focus:bg-surface"
                      value={item.note || ""}
                      onChange={(e) =>
                        updateItem(item.tempId, "note", e.target.value)
                      }
                      placeholder="Nhập ghi chú giao dịch"
                    />
                  </div>

                  {/* Amount + Date same row */}
                  <div>
                    <label className="mb-1 flex items-center gap-2 text-sm font-medium text-muted">
                      <Banknote size={14} />
                      Số tiền
                    </label>

                    <input
                      type="number"
                      className="w-full rounded-lg border border-line bg-surface px-4 py-3 text-sm font-semibold text-primary outline-none transition focus:border-primary focus:bg-surface"
                      value={item.amount || ""}
                      onChange={(e) =>
                        updateItem(
                          item.tempId,
                          "amount",
                          Number(e.target.value),
                        )
                      }
                    />
                  </div>

                  <div>
                    <label className="mb-1 flex items-center gap-2 text-sm font-medium text-muted">
                      <CalendarDays size={14} />
                      Ngày
                    </label>

                    <input
                      type="datetime-local"
                      className="w-full rounded-lg border border-line bg-surface px-4 py-3 text-sm font-normal text-ink outline-none transition focus:border-primary focus:bg-surface"
                      value={item.transactionDate || ""}
                      onChange={(e) =>
                        updateItem(
                          item.tempId,
                          "transactionDate",
                          e.target.value,
                        )
                      }
                    />
                  </div>

                  {/* Category + Account same row */}
                  <div>
                    <label className="mb-1 flex items-center gap-2 text-sm font-medium text-muted">
                      <Tag size={14} />
                      Danh mục
                    </label>

                    <select
                      className="w-full rounded-lg border border-line bg-surface px-4 py-3 text-sm font-normal text-ink outline-none transition focus:border-primary focus:bg-surface"
                      value={item.categoryId || ""}
                      onChange={(e) =>
                        updateItem(
                          item.tempId,
                          "categoryId",
                          e.target.value ? Number(e.target.value) : null,
                        )
                      }
                    >
                      <option value="">Chưa phân loại</option>

                      {categories.map((category: any) => (
                        <option key={category.id} value={category.id}>
                          {category.name}
                        </option>
                      ))}
                    </select>

                    {item.categoryConfidence !== undefined && (
                      <p className="mt-2 inline-flex rounded-full bg-primary-soft px-3 py-1 text-xs font-semibold text-muted">
                        AI confidence:{" "}
                        {Math.round(Number(item.categoryConfidence) * 100)}%
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="mb-1 flex items-center gap-2 text-sm font-medium text-muted">
                      <Wallet size={14} />
                      Tài khoản
                    </label>

                    <select
                      className="w-full rounded-lg border border-line bg-surface px-4 py-3 text-sm font-normal text-ink outline-none transition focus:border-primary focus:bg-surface"
                      value={item.fromAccountId || ""}
                      onChange={(e) =>
                        updateItem(
                          item.tempId,
                          "fromAccountId",
                          e.target.value ? Number(e.target.value) : null,
                        )
                      }
                    >
                      <option value="">Chọn tài khoản</option>

                      {accounts.map((account: any) => (
                        <option key={account.id} value={account.id}>
                          {account.name} - {formatMoney(account.balance)}{" "}
                          {account.currency || "VND"}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-subtle px-4 py-3 text-sm font-medium text-muted lg:col-span-2"
                  >
                    <span>{item.categoryName || "Chưa phân loại"}</span>

                    <span>
                      SL: {item.quantity || 1} | Đơn giá:{" "}
                      {formatMoney(item.unitPrice || item.amount || 0)}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="border-t border-line pt-2">
          <button
            onClick={handleConfirm}
            disabled={selectedItems.length === 0}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-4 text-sm font-semibold text-on-primary transition hover:bg-primary-strong disabled:cursor-not-allowed disabled:bg-primary-soft"
          >
            <CheckCircle size={21} />
            Xác nhận lưu {selectedItems.length} giao dịch
          </button>
        </div>
      </div>
    </div>
  );
}
