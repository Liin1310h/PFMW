import { ChevronDown } from "lucide-react";

import { CURRENCIES } from "../../constants/currencies";
import { useTranslation } from "../../hook/useTranslation";
import {
  formatInputByCurrency,
  formatNumberForInput,
  parseInputToNumber,
} from "../../utils/currencyFormatter";

interface Props {
  amount: string;
  setAmount: (value: string) => void;
  selectedCurrency: string;
  setSelectedCurrency: (value: string) => void;
  accountCurrency?: string;
  rate: number;
  rateLoading: boolean;
}

export default function AmountCard({
  amount,
  setAmount,
  selectedCurrency,
  setSelectedCurrency,
  accountCurrency,
  rate,
  rateLoading,
}: Props) {
  const { t } = useTranslation();

  return (
    <div className="group relative overflow-hidden rounded-xl bg-surface border border-line p-2 mb-5">
      <div className="relative z-10 flex items-center gap-3 py-2">
        <input
          type="text"
          value={amount}
          onChange={(e) => {
            const formatted = formatInputByCurrency(
              e.target.value,
              selectedCurrency,
            );
            setAmount(formatted);
          }}
          placeholder="0"
          inputMode="decimal"
          className="w-full min-w-0 px-2 text-4xl sm:text-5xl font-semibold bg-transparent outline-none text-ink placeholder:text-muted transition-all"
          autoFocus
        />

        <div className="relative group/curr shrink-0">
          <select
            value={selectedCurrency}
            onChange={(e) => {
              const newCurr = e.target.value;
              const rawValue = parseInputToNumber(amount, selectedCurrency);

              setSelectedCurrency(newCurr);

              setAmount(
                formatNumberForInput(rawValue, newCurr),
              );
            }}
            className="appearance-none pl-3 pr-8 py-2.5 rounded-lg bg-subtle text-primary font-semibold text-sm hover:bg-subtle transition-all cursor-pointer outline-none border border-line"
          >
            {CURRENCIES.map((curr) => (
              <option
                key={curr.code}
                value={curr.code}
                className="bg-surface text-ink"
              >
                {curr.code} ({curr.symbol})
              </option>
            ))}
          </select>

          <ChevronDown
            size={14}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-primary pointer-events-none group-hover/curr:translate-y-[-40%] transition-transform"
          />
        </div>
      </div>

      {!rateLoading &&
        accountCurrency &&
        selectedCurrency !== accountCurrency &&
        parseInputToNumber(amount, selectedCurrency) > 0 && (
          <div className="relative z-10 text-xs text-muted mt-2 text-center font-normal">
            {t.rate.equivalent}{" "}
            <span className="font-semibold text-primary">
              {new Intl.NumberFormat().format(
                parseInputToNumber(amount, selectedCurrency) * rate,
              )}{" "}
              {accountCurrency}
            </span>{" "}
            ({t.rate.rate} 1 {selectedCurrency} = {rate})
          </div>
        )}

      {rateLoading && (
        <div className="relative z-10 text-xs text-center mt-2 text-muted font-medium">
          {t.rate.rating}
        </div>
      )}
    </div>
  );
}
