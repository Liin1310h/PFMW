import { fillText, getT } from "../../utils/i18n";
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
import { formatDay, formatDayTime } from "../../utils/formatDate";
import { amountSign, formatMoney } from "../../utils/formatMoney";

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
  onEdit?: () => void;
  onDelete?: () => void;
}

export default function TransactionDetail({
  transaction,
  onClose,
  onEdit,
  onDelete,
}: Props) {
  const { t } = useTranslation();

  if (!transaction) {
    return null;
  }

  const detail = transaction as RichTransactionDetail;

  const isExpense = detail.type === TransactionType.Expense;
  const isIncome = detail.type === TransactionType.Income;
  const isBorrow = detail.type === TransactionType.Borrow;
  const isTransfer = detail.type === TransactionType.Transfer;

  const imageUrls = normalizeImageUrls(detail);

  /*
   * Expense và Income luôn có vùng hiển thị danh mục.
   * Không phụ thuộc cứng vào categoryId vì một số response
   * có thể chỉ trả categoryName hoặc userCategoryId.
   */
  const showCategory = isExpense || isIncome;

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

  const getAmountColor = () =>
    isIncome || isBorrow ? "text-primary" : "text-ink";

  return (
    <div
      className="relative max-h-[90vh] w-full max-w-xl overflow-x-hidden overflow-y-auto rounded-xl border border-line bg-surface shadow-overlay zoom-in duration-300 custom-scrollbar"
    >


      {/* Header */}
      <div
        className="relative z-10 border-b border-line p-6 pb-4 text-center"
      >
        <div
          className={`mb-3 inline-flex items-center gap-2
          rounded-xl px-3 py-1.5
          text-sm font-medium  
          bg-primary-soft text-primary`}
        >
          {getTypeIcon()}
          {getTypeLabel()}
        </div>

        <div className={`text-3xl font-semibold ${getAmountColor()}`}>
          {amountSign(detail.type)}
          {formatMoney(detail.amount, detail.currency ?? undefined)}
        </div>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label={t.transaction.closeTransactionDetails}
            className="absolute right-4 top-4 rounded-xl p-2 text-muted transition hover:bg-subtle hover:text-ink"
          >
            ✕
          </button>
        )}
      </div>

      <div className="relative z-10 space-y-5 p-6">
        <DetailRow
          icon={<Wallet size={18} className="text-muted" />}
          iconClassName="bg-primary-soft "
          label={
            isTransfer ? t.transaction.fromAccountToAccount : t.common.accounts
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
                  color="rgb(var(--primary))"
                />
              ) : (
                <Tag size={18} className="text-primary" />
              )
            }
            iconClassName="bg-subtle"
            label={t.common.categories}
            value={detail.categoryName?.trim() || t.transaction.uncategorized}
          />
        )}

        {isExpense && (
          <DetailRow
            icon={<BrainCircuit size={18} className="text-muted" />}
            iconClassName="bg-primary-soft "
            label={t.common.useInTheForecast}
            value={getForecastTreatmentLabel(detail.forecastTreatment)}
            subValue={getForecastTreatmentDescription(detail.forecastTreatment)}
          />
        )}

        <DetailRow
          icon={<CalendarDays size={18} className="text-primary" />}
          iconClassName="bg-primary-soft "
          label={t.common.date}
          value={detail.transactionDate ? formatDayTime(detail.transactionDate) : "--"}
        />

        {detail.loan && (
          <div
            className="space-y-4 rounded-xl border border-line bg-subtle p-4"
          >
            <div className="flex items-center gap-2">
              <BadgeInfo size={16} className="text-muted" />

              <p className="text-sm font-medium text-muted">
                {t.transaction.loanInformation}
              </p>
            </div>

            <DetailRow
              compact
              icon={<User size={18} className="text-muted" />}
              iconClassName="bg-primary-soft "
              label={t.loan.counterParty}
              value={detail.loan.counterPartyName || "--"}
              subValue={getCounterPartyTypeLabel(detail.loan.counterPartyType)}
            />

            <DetailRow
              compact
              icon={<CircleDollarSign size={18} className="text-muted" />}
              iconClassName="bg-primary-soft "
              label={t.transaction.originalAmount}
              value={formatMoney(detail.loan.principalAmount ?? 0, detail.currency ?? undefined)}
            />

            <DetailRow
              compact
              icon={<Wallet size={18} className="text-primary" />}
              iconClassName="bg-primary-soft "
              label={t.transaction.principalLeft}
              value={formatMoney(
                detail.loan.remainingPrincipalAmount ?? 0,
                detail.currency ?? undefined,
              )}
            />

            <DetailRow
              compact
              icon={
                <Percent
                  size={18}
                  className="text-muted"
                />
              }
              iconClassName="bg-subtle "
              label={t.loan.interest}
              value={
                detail.loan.interestRate != null
                  ? `${detail.loan.interestRate}%`
                  : "--"
              }
            />

            <DetailRow
              compact
              icon={<Repeat2 size={18} className="text-muted" />}
              iconClassName="bg-primary-soft "
              label={t.common.repaymentMethod}
              value={getRepaymentMethodLabel(detail.loan.repaymentMethod)}
            />

            <DetailRow
              compact
              icon={<BadgeInfo size={18} className="text-muted" />}
              iconClassName="bg-primary-soft "
              label={t.loan.statusFilter}
              value={getLoanStatusLabel(detail.loan.status)}
            />

            <DetailRow
              compact
              icon={
                <CalendarRange
                  size={18}
                  className="text-ink"
                />
              }
              iconClassName="bg-primary-soft "
              label={t.common.startDate}
              value={detail.loan.startDate ? formatDay(detail.loan.startDate) : "--"}
            />

            <DetailRow
              compact
              icon={
                <Clock3
                  size={18}
                  className="text-ink"
                />
              }
              iconClassName="bg-primary-soft "
              label={t.loan.due}
              value={detail.loan.dueDate ? formatDay(detail.loan.dueDate) : "--"}
            />
          </div>
        )}

        {imageUrls.length > 0 && (
          <div>
            <div className="mb-3 flex items-center gap-2">
              <Images size={16} className="text-primary" />

              <p className="text-sm font-medium text-muted">
                {t.transaction.photos}{imageUrls.length})
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {imageUrls.map((url, index) => (
                <a
                  key={`${url}-${index}`}
                  href={url}
                  target="_blank"
                  rel="noreferrer"
                  className="group overflow-hidden rounded-lg border border-line bg-subtle"
                  title={t.transaction.openTheFullSizePhoto}
                >
                  <img
                    src={url}
                    alt={fillText(t.transaction.transactionPhoto, index + 1)}
                    loading="lazy"
                    className="h-28 w-full object-cover transition-transform duration-300"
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
              className="text-muted"
            />
          }
          iconClassName="bg-subtle "
          label={t.common.note}
          value={detail.note?.trim() || "--"}
          valueAsBox
        />
      </div>

      {(onEdit || onDelete) && (
        <div className="flex gap-3 border-t border-line p-4">
          {onDelete && (
            <button
              type="button"
              onClick={onDelete}
              className="btn min-h-11 flex-1 text-danger hover:bg-danger-soft"
            >
              {t.common.delete}
            </button>
          )}
          {onEdit && (
            <button
              type="button"
              onClick={onEdit}
              className="btn-secondary flex-1"
            >
              {t.common.edit}
            </button>
          )}
        </div>
      )}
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
        <p className="mb-1 text-sm font-medium text-muted">
          {label}
        </p>

        {valueAsBox ? (
          <div
            className="rounded-xl border border-line bg-subtle p-3 text-sm leading-relaxed text-ink"
          >
            {value}
          </div>
        ) : (
          <p className="break-words text-sm font-medium text-ink">
            {value}
          </p>
        )}

        {subValue && subValue !== "--" && (
          <p className="mt-1 text-sm font-medium text-muted">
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
    "1": getT().common.person,
    "2": getT().common.bank,
    "3": getT().transaction.business,
    "4": getT().common.other,

    Personal: getT().common.person,
    Bank: getT().common.bank,
    Merchant: getT().transaction.business,
    Other: getT().common.other,
  };

  return labels[normalized] ?? normalized;
}

function getRepaymentMethodLabel(value?: number | string | null): string {
  if (value === undefined || value === null || value === "") {
    return "--";
  }

  const normalized = String(value);

  const labels: Record<string, string> = {
    "1": getT().common.interestFree,
    "2": getT().common.repayOnceAtTheEnd,
    "3": getT().common.instalmentsFlatInterest,
    "4": getT().transaction.equalPrincipal,
    "5": getT().transaction.equalInstalments,
    "6": getT().transaction.interestOnly,

    NoInterest: getT().common.interestFree,
    SinglePayment: getT().common.repayOnceAtTheEnd,
    FlatRateInstallment: getT().common.instalmentsFlatInterest,
    EqualPrincipal: getT().transaction.equalPrincipal,
    EqualPayment: getT().transaction.equalInstalments,
    InterestOnly: getT().transaction.interestOnly,
  };

  return labels[normalized] ?? normalized;
}

function getLoanStatusLabel(value?: number | string | null): string {
  if (value === undefined || value === null || value === "") {
    return "--";
  }

  const normalized = String(value);

  const labels: Record<string, string> = {
    "1": getT().common.active,
    "2": getT().common.overdue,
    "3": getT().transaction.completed,
    "4": getT().common.cancelled,

    Active: getT().common.active,
    Overdue: getT().common.overdue,
    Completed: getT().transaction.completed,
    Cancelled: getT().common.cancelled,
  };

  return labels[normalized] ?? normalized;
}

function getForecastTreatmentLabel(
  value?: ForecastTreatmentValue | null,
): string {
  switch (value ?? ForecastTreatment.Normal) {
    case ForecastTreatment.RecurringKnown:
      return getT().common.knownRecurringPayment;

    case ForecastTreatment.Exceptional:
      return getT().common.unusualSpending;

    case ForecastTreatment.Normal:
    default:
      return getT().common.regularSpending;
  }
}

function getForecastTreatmentDescription(
  value?: ForecastTreatmentValue | null,
): string {
  switch (value ?? ForecastTreatment.Normal) {
    case ForecastTreatment.RecurringKnown:
      return getT().transaction.notUsedToLearnYourHabits;

    case ForecastTreatment.Exceptional:
      return getT().transaction.notUsedToLearnYourHabits2;

    case ForecastTreatment.Normal:
    default:
      return getT().common.usedToLearnAndForecastYour;
  }
}
