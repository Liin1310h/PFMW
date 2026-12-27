import { useTranslation } from "../../hook/useTranslation";
import { useEffect, useMemo, useState } from "react";
import { getExchangeRate } from "../../services/currencyService";
import { ArrowRightLeft, X, CircleDollarSign } from "lucide-react";
import {
  formatInputByCurrency,
  formatNumberForInput,
  parseInputToNumber,
} from "../../utils/currencyFormatter";
import ModalPortal from "../Base/ModalPortal";

interface CurrencyConvertProps {
  from: string;
  to: string;
  amount: number;
  onDone: (convertedAmount: number) => void;
  onClose: () => void;
}

export default function CurrencyConvertModal({
  from,
  to,
  amount,
  onDone,
  onClose,
}: CurrencyConvertProps) {
  const { t } = useTranslation();
  const [loading, setLoading] = useState(false);
  const [rate, setRate] = useState<number>(0);
  const [inputAmount, setInputAmount] = useState(amount.toString());
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    setInputAmount(formatNumberForInput(amount, from));
  }, [amount, from]);

  useEffect(() => {
    const getRate = async () => {
      setLoading(true);

      try {
        const res = await getExchangeRate(from, to);

        if (!res || typeof res.result !== "number") {
          setRate(0);
        } else {
          setRate(res.result ?? 0);
        }
      } catch (error) {
        console.log("Lỗi lấy tỷ giá:", error);
        setRate(0);
      } finally {
        setLoading(false);
      }
    };

    getRate();
  }, [from, to]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawValue = e.target.value;
    const formatted = formatInputByCurrency(rawValue, from);
    setInputAmount(formatted);
  };

  const convertedResult = useMemo(() => {
    const num = parseInputToNumber(inputAmount, from);

    if (!num || !rate) return 0;

    return num * rate;
  }, [inputAmount, rate, from]);

  const handleConfirm = async () => {
    if (loading || isSubmitting || !rate) return;

    setIsSubmitting(true);

    try {
      onDone(convertedResult);
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <ModalPortal onClose={onClose}>
      <div className="absolute inset-0 z-[1100] flex items-center justify-center p-4">
        <div
          className="absolute inset-0 bg-scrim duration-300 h-full w-full"
          onClick={onClose}
        />

        <div
          className="relative w-full max-w-2xl overflow-hidden rounded-xl bg-surface border border-line shadow-overlay p-4 duration-200"
        >

          <div className="relative z-10">
            {/* Header */}
            <div className="flex justify-between items-start gap-4 p-2">
              <div className="flex items-center">
                <h3 className="text-base font-semibold text-ink">
                  {t.rate.convertCurrency}
                </h3>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="h-10 w-10 rounded-lg text-ink transition-all flex items-center justify-center"
              >
                <X size={24} />
              </button>
            </div>

            {/* Rate */}
            <div
              className="mb-5 rounded-xl bg-subtle border border-line p-4 text-center"
            >
              <div className="mx-auto mb-2 h-10 w-10 rounded-lg bg-subtle text-muted flex items-center justify-center">
                <CircleDollarSign size={20} />
              </div>

              <p className="text-sm font-medium text-muted">
                {t.rate.currentRate}
              </p>

              <p className="mt-1 text-sm font-semibold text-ink">
                {loading
                  ? t.rate.updating
                  : rate
                    ? `1 ${from} = ${(rate ?? 0).toLocaleString("en-US", {
                        maximumFractionDigits: 8,
                      })} ${to}`
                    : t.rate.couldNotGetTheRate}
              </p>
            </div>

            {/* Amount boxes */}
            <div className="space-y-4 mb-7">
              <div
                className="rounded-xl bg-surface border border-line p-4"
              >
                <label className="text-sm font-medium text-muted ml-2">
                  {t.rate.amountToConvert}{from})
                </label>

                <input
                  value={inputAmount}
                  onChange={handleInputChange}
                  className="w-full bg-transparent p-2 font-semibold outline-none text-ink text-xl placeholder:text-muted"
                  placeholder="0"
                />
              </div>

              <div className="flex justify-center -my-2 relative z-10">
                <div
                  className="bg-primary text-on-primary p-2.5 rounded-full border border-line"
                >
                  <ArrowRightLeft size={16} />
                </div>
              </div>

              <div
                className="rounded-xl bg-subtle border border-line p-4"
              >
                <label className="text-sm font-medium text-muted ml-2">
                  {t.rate.amountYouReceive}{to})
                </label>

                <div className="w-full p-2 font-semibold text-muted text-xl">
                  {new Intl.NumberFormat("en-US", {
                    maximumFractionDigits: to === "VND" ? 0 : 6,
                    minimumFractionDigits: to === "VND" ? 0 : 2,
                  }).format(convertedResult)}
                </div>
              </div>
            </div>

            {/* Buttons */}
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={onClose}
                className="py-4 rounded-lg bg-subtle hover:bg-subtle border border-line text-muted font-semibold text-xs transition-all"
              >
                {t.common.cancel}
              </button>

              <button
                type="button"
                onClick={handleConfirm}
                disabled={loading || isSubmitting || !rate}
                className="py-4 rounded-lg bg-primary hover:bg-primary-strong disabled:opacity-50 disabled:cursor-not-allowed text-on-primary font-semibold text-xs transition-all"
              >
                {isSubmitting ? t.common.processing : t.rate.convertNow}
              </button>
            </div>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}
