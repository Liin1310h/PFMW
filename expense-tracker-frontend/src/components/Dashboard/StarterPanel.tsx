import { useState } from "react";
import { Link } from "react-router-dom";

import { CURRENCIES } from "../../constants/currencies";
import { useSettings } from "../../context/SettingsContext";
import { useTranslation } from "../../hook/useTranslation";
import { setupStarter } from "../../services/starterService";
import {
  formatInputByCurrency,
  parseInputToNumber,
} from "../../utils/currencyFormatter";
import { getErrorMessage } from "../../utils/getErrorMessage";

/** Người mới chưa có tài khoản: hỏi số tiền đang có rồi tạo sẵn mọi thứ cần để ghi. */
export default function StarterPanel({ onReady }: { onReady: () => void }) {
  const { t } = useTranslation();
  const { currency } = useSettings();
  const [balance, setBalance] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const symbol =
    CURRENCIES.find((item) => item.code === currency)?.symbol ?? currency;

  const start = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError("");

    try {
      await setupStarter(parseInputToNumber(balance, currency), currency);
      onReady();
    } catch (startError) {
      console.error("Starter setup error:", startError);
      setError(getErrorMessage(startError, t.common.error));
      setSaving(false);
    }
  };

  return (
    <form onSubmit={start} noValidate className="panel p-4 sm:p-5">
      <h2 className="text-lg font-semibold">{t.starter.title}</h2>
      <p className="mt-1 text-sm text-muted">{t.starter.intro}</p>

      <label className="mt-4 block text-sm font-medium" htmlFor="opening-balance">
        {t.starter.question}
      </label>
      <div className="mt-1 flex items-baseline gap-2 border-b-2 border-line pb-1 transition-colors focus-within:border-primary">
        <input
          id="opening-balance"
          value={balance}
          onChange={(event) =>
            setBalance(formatInputByCurrency(event.target.value, currency))
          }
          inputMode="decimal"
          autoComplete="off"
          placeholder="0"
          className="w-full min-w-0 bg-transparent text-4xl font-semibold tracking-tight outline-none"
        />
        <span className="shrink-0 text-2xl text-muted">{symbol}</span>
      </div>
      <p className="mt-2 text-sm text-muted">{t.starter.hint}</p>

      {error && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={saving}
        className="btn-primary mt-4 min-h-12 w-full text-base"
      >
        {saving ? t.quick.saving : t.starter.start}
      </button>
      <Link
        to="/accountManager"
        className="mt-1 flex min-h-11 items-center justify-center text-sm text-primary hover:underline"
      >
        {t.starter.other}
      </Link>
    </form>
  );
}
