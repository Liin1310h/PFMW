import {
  ArrowDownRight,
  ArrowLeftRight,
  ArrowUpRight,
  BadgeInfo,
  BrainCircuit,
  CalendarDays,
  CalendarRange,
  CircleDollarSign,
  Clock3,
  HandCoins,
  Handshake,
  Images,
  MessageSquare,
  Percent,
  Repeat2,
  Tag,
  User,
  Wallet,
} from "lucide-react";

import { DynamicIcon } from "../Base/DynamicIcon";
import { useTranslation } from "../../hook/useTranslation";

import type { TransactionDetailType } from "../../types/transactionDetail";
import {
  ForecastTreatment,
  TransactionType,
  type ForecastTreatment as ForecastTreatmentValue,
} from "../../types/enum";

interface TransactionImageDetail {
  imageUrl?: string | null;
}

interface RichLoanDetail {
  id?: number;

  counterPartyName?: string | null;
  counterPartyType?: number | string | null;

  principalAmount?: number | null;
  remainingPrincipalAmount?: number | null;

  interestRate?: number | null;

  startDate?: string | null;
  dueDate?: string | null;

  isLending?: boolean | null;
  status?: number | string | null;
  repaymentMethod?: number | string | null;
}

type RichTransactionDetail = TransactionDetailType & {
  userCategoryId?: number | null;
  forecastTreatment?: ForecastTreatmentValue | null;

  imageUrls?: string[] | null;
  transactionImages?: TransactionImageDetail[] | null;

  loan?: RichLoanDetail | null;
};

interface Props {
  transaction: TransactionDetailType;
  onClose?: () => void;
}

export default function TransactionDetail({ transaction, onClose }: Props) {
  const { t } = useTranslation();

  if (!transaction) {
    return null;
  }

  const detail = transaction as RichTransactionDetail;

  const isExpense = detail.type === TransactionType.Expense;
  const isIncome = detail.type === TransactionType.Income;
  const isLend = detail.type === TransactionType.Lend;
  const isBorrow = detail.type === TransactionType.Borrow;
  const isTransfer = detail.type === TransactionType.Transfer;

  const imageUrls = normalizeImageUrls(detail);

  /*
   * Expense và Income luôn có vùng hiển thị danh mục.
   * Không phụ thuộc cứng vào categoryId vì một số response
   * có thể chỉ trả categoryName hoặc userCategoryId.
   */
  const showCategory = isExpense || isIncome;

  const formatMoney = (value?: number | null, currency?: string | null) => {
    if (value === undefined || value === null) {
      return "--";
    }

    const normalizedCurrency = currency?.trim() || "VND";

    try {
      return new Intl.NumberFormat("vi-VN", {
        style: "currency",
        currency: normalizedCurrency,
        maximumFractionDigits: 2,
      }).format(value);
    } catch {
      return `${value.toLocaleString("vi-VN")} ${normalizedCurrency}`;
    }
  };

  const formatDate = (date?: string | null) => {
    if (!date) {
      return "--";
    }

    const parsed = new Date(date);

    if (Number.isNaN(parsed.getTime())) {
      return date;
    }

    return parsed.toLocaleString("vi-VN", {
      hour12: false,
    });
  };

  const getTypeLabel = () => {
    switch (detail.type) {
      case TransactionType.Expense:
        return t.common.expense;

      case TransactionType.Income:
        return t.common.income;

      case TransactionType.Lend:
        return t.common.lend;

      case TransactionType.Borrow:
        return t.common.borrow;

      case TransactionType.Transfer:
        return t.common.transfer;

      default:
        return String(detail.type);
    }
  };

  const getTypeIcon = () => {
    switch (detail.type) {
      case TransactionType.Expense:
        return <ArrowDownRight size={18} />;

      case TransactionType.Income:
        return <ArrowUpRight size={18} />;

      case TransactionType.Lend:
        return <HandCoins size={18} />;

      case TransactionType.Borrow:
        return <Handshake size={18} />;

      case TransactionType.Transfer:
        return <ArrowLeftRight size={18} />;

      default:
        return <Wallet size={18} />;
    }
  };

  const getTypeBadgeClass = () => {
    switch (detail.type) {
      case TransactionType.Expense:
        return "bg-[#C86B3C] text-[#FFF4D8]";

      case TransactionType.Income:
        return "bg-[#6F8F72] text-[#FFF4D8]";

      case TransactionType.Lend:
        return "bg-[#5F8A8B] text-[#FFF4D8]";

      case TransactionType.Borrow:
        return "bg-[#C86B3C] text-[#FFF4D8]";

      case TransactionType.Transfer:
        return "bg-[#5F8A8B] text-[#FFF4D8]";

      default:
        return "bg-[#263B2B] text-[#F4E7C5]";
    }
  };

  const getAmountColor = () => {
    if (isExpense) {
      return "text-[#C86B3C]";
    }

    if (isIncome || isBorrow) {
      return "text-[#6F8F72]";
    }

    if (isLend || isTransfer) {
      return "text-[#5F8A8B]";
    }

    return "text-[#D6B56D]";
  };

  const getAmountPrefix = () => {
    if (isIncome || isBorrow) {
      return "+";
    }

    if (isTransfer) {
      return "";
    }

    return "-";
  };

  return (
    <div
      className="relative max-h-[90vh] w-full max-w-xl
      overflow-x-hidden overflow-y-auto rounded-[2rem]
      border border-[#D6B56D]/50
      bg-[#FFF9E8]
      shadow-[0_30px_90px_rgba(0,0,0,0.32)]
      animate-in fade-in zoom-in duration-300
      custom-scrollbar
      dark:border-[#F4E7C5]/10 dark:bg-[#263B2B]"
    >
      <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-[#D6B56D]/22 blur-3xl" />

      <div className="pointer-events-none absolute -bottom-24 -left-20 h-64 w-64 rounded-full bg-[#C86B3C]/14 blur-3xl" />

      {/* Header */}
      <div
        className="relative z-10 border-b border-[#D6B56D]/35
        p-6 pb-4 text-center
        dark:border-[#F4E7C5]/10"
      >
        <div
          className={`mb-3 inline-flex items-center gap-2
          rounded-xl px-3 py-1.5
          text-[10px] font-black uppercase shadow-sm
          ${getTypeBadgeClass()}`}
        >
          {getTypeIcon()}
          {getTypeLabel()}
        </div>

        <div className={`text-4xl font-black ${getAmountColor()}`}>
          {getAmountPrefix()}
          {formatMoney(detail.amount, detail.currency)}
        </div>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng chi tiết giao dịch"
            className="absolute right-4 top-4 rounded-xl p-2
            text-[#7A6F45] transition
            hover:bg-[#C86B3C] hover:text-[#FFF4D8]
            active:scale-95
            dark:text-[#F4E7C5] dark:hover:bg-[#C86B3C]"
          >
            ✕
          </button>
        )}
      </div>

      <div className="relative z-10 space-y-5 p-6">
        <DetailRow
          icon={<Wallet size={18} className="text-[#6F8F72]" />}
          iconClassName="bg-[#6F8F72]/15 dark:bg-[#6F8F72]/25"
          label={
            isTransfer ? "Tài khoản nguồn → tài khoản đích" : t.common.accounts
          }
          value={detail.accountName || "--"}
        />

        {showCategory && (
          <DetailRow
            icon={
              detail.categoryIcon ? (
                <DynamicIcon
                  name={detail.categoryIcon}
                  size={18}
                  color={detail.categoryColor || "#C86B3C"}
                />
              ) : (
                <Tag size={18} className="text-[#C86B3C]" />
              )
            }
            iconClassName="bg-[#D6B56D]/22"
            iconStyle={{
              backgroundColor: detail.categoryColor
                ? `${detail.categoryColor}20`
                : undefined,
            }}
            label={t.common.categories}
            value={detail.categoryName?.trim() || "Chưa phân loại"}
          />
        )}

        {isExpense && (
          <DetailRow
            icon={<BrainCircuit size={18} className="text-[#5F8A8B]" />}
            iconClassName="bg-[#5F8A8B]/15 dark:bg-[#5F8A8B]/25"
            label="Xử lý trong dự báo"
            value={getForecastTreatmentLabel(detail.forecastTreatment)}
            subValue={getForecastTreatmentDescription(detail.forecastTreatment)}
          />
        )}

        <DetailRow
          icon={<CalendarDays size={18} className="text-[#C86B3C]" />}
          iconClassName="bg-[#C86B3C]/14 dark:bg-[#C86B3C]/22"
          label={t.common.date}
          value={formatDate(detail.transactionDate)}
        />

        {detail.loan && (
          <div
            className="space-y-4 rounded-[1.5rem]
            border border-[#D6B56D]/35
            bg-[#F4E7C5]/35 p-4
            dark:border-[#F4E7C5]/10
            dark:bg-[#F4E7C5]/5"
          >
            <div className="flex items-center gap-2">
              <BadgeInfo size={16} className="text-[#5F8A8B]" />

              <p className="text-[10px] font-black uppercase tracking-widest text-[#5F8A8B] dark:text-[#D6B56D]">
                Thông tin khoản vay
              </p>
            </div>

            <DetailRow
              compact
              icon={<User size={18} className="text-[#5F8A8B]" />}
              iconClassName="bg-[#5F8A8B]/15 dark:bg-[#5F8A8B]/25"
              label={t.loan.counterParty}
              value={detail.loan.counterPartyName || "--"}
              subValue={getCounterPartyTypeLabel(detail.loan.counterPartyType)}
            />

            <DetailRow
              compact
              icon={<CircleDollarSign size={18} className="text-[#6F8F72]" />}
              iconClassName="bg-[#6F8F72]/15 dark:bg-[#6F8F72]/25"
              label="Số tiền gốc"
              value={formatMoney(detail.loan.principalAmount, detail.currency)}
            />

            <DetailRow
              compact
              icon={<Wallet size={18} className="text-[#C86B3C]" />}
              iconClassName="bg-[#C86B3C]/14 dark:bg-[#C86B3C]/22"
              label="Dư nợ gốc còn lại"
              value={formatMoney(
                detail.loan.remainingPrincipalAmount,
                detail.currency,
              )}
            />

            <DetailRow
              compact
              icon={
                <Percent
                  size={18}
                  className="text-[#9F7A2F] dark:text-[#D6B56D]"
                />
              }
              iconClassName="bg-[#D6B56D]/22 dark:bg-[#D6B56D]/20"
              label={t.loan.interest}
              value={
                detail.loan.interestRate != null
                  ? `${detail.loan.interestRate}%`
                  : "--"
              }
            />

            <DetailRow
              compact
              icon={<Repeat2 size={18} className="text-[#5F8A8B]" />}
              iconClassName="bg-[#5F8A8B]/15 dark:bg-[#5F8A8B]/25"
              label="Phương thức trả nợ"
              value={getRepaymentMethodLabel(detail.loan.repaymentMethod)}
            />

            <DetailRow
              compact
              icon={<BadgeInfo size={18} className="text-[#6F8F72]" />}
              iconClassName="bg-[#6F8F72]/15 dark:bg-[#6F8F72]/25"
              label="Trạng thái khoản vay"
              value={getLoanStatusLabel(detail.loan.status)}
            />

            <DetailRow
              compact
              icon={
                <CalendarRange
                  size={18}
                  className="text-[#263B2B] dark:text-[#F4E7C5]"
                />
              }
              iconClassName="bg-[#263B2B]/10 dark:bg-[#F4E7C5]/10"
              label="Ngày bắt đầu"
              value={formatDate(detail.loan.startDate)}
            />

            <DetailRow
              compact
              icon={
                <Clock3
                  size={18}
                  className="text-[#263B2B] dark:text-[#F4E7C5]"
                />
              }
              iconClassName="bg-[#263B2B]/10 dark:bg-[#F4E7C5]/10"
              label={t.loan.due}
              value={formatDate(detail.loan.dueDate)}
            />
          </div>
        )}

        {imageUrls.length > 0 && (
          <div>
            <div className="mb-3 flex items-center gap-2">
              <Images size={16} className="text-[#C86B3C]" />

              <p className="text-[10px] font-black uppercase tracking-widest text-[#6F8F72] dark:text-[#D6B56D]">
                Ảnh đính kèm ({imageUrls.length})
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {imageUrls.map((url, index) => (
                <a
                  key={`${url}-${index}`}
                  href={url}
                  target="_blank"
                  rel="noreferrer"
                  className="group overflow-hidden rounded-2xl
                  border border-[#D6B56D]/40
                  bg-[#F4E7C5]/45
                  dark:border-[#F4E7C5]/10"
                  title="Mở ảnh kích thước đầy đủ"
                >
                  <img
                    src={url}
                    alt={`Ảnh giao dịch ${index + 1}`}
                    loading="lazy"
                    className="h-28 w-full object-cover
                    transition-transform duration-300
                    group-hover:scale-105"
                  />
                </a>
              ))}
            </div>
          </div>
        )}

        <DetailRow
          icon={
            <MessageSquare
              size={18}
              className="text-[#7A6F45] dark:text-[#D6B56D]"
            />
          }
          iconClassName="bg-[#F4E7C5]/80 dark:bg-[#F4E7C5]/10"
          label={t.common.note}
          value={detail.note?.trim() || "--"}
          valueAsBox
        />
      </div>
    </div>
  );
}

function DetailRow({
  icon,
  iconClassName,
  iconStyle,
  label,
  value,
  subValue,
  compact = false,
  valueAsBox = false,
}: {
  icon: React.ReactNode;
  iconClassName: string;
  iconStyle?: React.CSSProperties;
  label: string;
  value: React.ReactNode;
  subValue?: React.ReactNode;
  compact?: boolean;
  valueAsBox?: boolean;
}) {
  return (
    <div className={`flex items-start gap-4 ${compact ? "" : ""}`}>
      <div
        className={`flex h-10 w-10 shrink-0 items-center
        justify-center rounded-xl ${iconClassName}`}
        style={iconStyle}
      >
        {icon}
      </div>

      <div className="min-w-0 flex-1">
        <p className="mb-1 text-[10px] font-black uppercase text-[#6F8F72] dark:text-[#D6B56D]">
          {label}
        </p>

        {valueAsBox ? (
          <div
            className="rounded-xl border border-[#D6B56D]/35
            bg-[#F4E7C5]/60 p-3
            text-sm leading-relaxed text-[#263B2B]
            dark:border-[#F4E7C5]/10
            dark:bg-[#F4E7C5]/10
            dark:text-[#F4E7C5]"
          >
            {value}
          </div>
        ) : (
          <p className="break-words text-sm font-bold text-[#263B2B] dark:text-[#F4E7C5]">
            {value}
          </p>
        )}

        {subValue && subValue !== "--" && (
          <p className="mt-1 text-xs font-semibold text-[#7A6F45] dark:text-[#F4E7C5]/60">
            {subValue}
          </p>
        )}
      </div>
    </div>
  );
}

function normalizeImageUrls(transaction: RichTransactionDetail): string[] {
  const directUrls = Array.isArray(transaction.imageUrls)
    ? transaction.imageUrls
    : [];

  const nestedUrls = Array.isArray(transaction.transactionImages)
    ? transaction.transactionImages
        .map((image) => image.imageUrl)
        .filter((url): url is string => Boolean(url?.trim()))
    : [];

  return Array.from(
    new Set(
      [...directUrls, ...nestedUrls]
        .map((url) => url?.trim())
        .filter((url): url is string => Boolean(url)),
    ),
  );
}

function getCounterPartyTypeLabel(value?: number | string | null): string {
  if (value === undefined || value === null || value === "") {
    return "--";
  }

  const normalized = String(value);

  const labels: Record<string, string> = {
    "1": "Cá nhân",
    "2": "Ngân hàng",
    "3": "Đơn vị kinh doanh",
    "4": "Khác",

    Personal: "Cá nhân",
    Bank: "Ngân hàng",
    Merchant: "Đơn vị kinh doanh",
    Other: "Khác",
  };

  return labels[normalized] ?? normalized;
}

function getRepaymentMethodLabel(value?: number | string | null): string {
  if (value === undefined || value === null || value === "") {
    return "--";
  }

  const normalized = String(value);

  const labels: Record<string, string> = {
    "1": "Không lãi",
    "2": "Trả một lần cuối kỳ",
    "3": "Trả góp lãi phẳng",
    "4": "Gốc đều",
    "5": "Khoản trả đều",
    "6": "Chỉ trả lãi",

    NoInterest: "Không lãi",
    SinglePayment: "Trả một lần cuối kỳ",
    FlatRateInstallment: "Trả góp lãi phẳng",
    EqualPrincipal: "Gốc đều",
    EqualPayment: "Khoản trả đều",
    InterestOnly: "Chỉ trả lãi",
  };

  return labels[normalized] ?? normalized;
}

function getLoanStatusLabel(value?: number | string | null): string {
  if (value === undefined || value === null || value === "") {
    return "--";
  }

  const normalized = String(value);

  const labels: Record<string, string> = {
    "1": "Đang hoạt động",
    "2": "Quá hạn",
    "3": "Đã hoàn tất",
    "4": "Đã hủy",

    Active: "Đang hoạt động",
    Overdue: "Quá hạn",
    Completed: "Đã hoàn tất",
    Cancelled: "Đã hủy",
  };

  return labels[normalized] ?? normalized;
}

function getForecastTreatmentLabel(
  value?: ForecastTreatmentValue | null,
): string {
  switch (value ?? ForecastTreatment.Normal) {
    case ForecastTreatment.RecurringKnown:
      return "Khoản định kỳ đã biết";

    case ForecastTreatment.Exceptional:
      return "Chi tiêu bất thường";

    case ForecastTreatment.Normal:
    default:
      return "Chi tiêu thông thường";
  }
}

function getForecastTreatmentDescription(
  value?: ForecastTreatmentValue | null,
): string {
  switch (value ?? ForecastTreatment.Normal) {
    case ForecastTreatment.RecurringKnown:
      return "Không đưa vào dữ liệu học máy vì đây là khoản đã biết trước.";

    case ForecastTreatment.Exceptional:
      return "Không đưa vào dữ liệu học máy vì không đại diện cho thói quen.";

    case ForecastTreatment.Normal:
    default:
      return "Được dùng để học và dự báo thói quen chi tiêu.";
  }
}
