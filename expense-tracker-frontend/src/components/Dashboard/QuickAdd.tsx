import { getT } from "../../utils/i18n";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";

import { CURRENCIES } from "../../constants/currencies";
import { useTranslation } from "../../hook/useTranslation";
import { getAccounts } from "../../services/accountsService";
import { getCategories } from "../../services/categoriesService";
import { createTransaction } from "../../services/transactionsService";
import type { Account } from "../../types/account";
import type { Category } from "../../types/category";
import { TransactionType } from "../../types/enum";
import {
  formatInputByCurrency,
  parseInputToNumber,
} from "../../utils/currencyFormatter";
import { pickDefaultAccount, rememberAccount } from "../../utils/defaultAccount";
import { getErrorMessage } from "../../utils/getErrorMessage";
import SegmentedControl from "../Base/SegmentedControl";
import StarterPanel from "./StarterPanel";
import { setupStarter } from "../../services/starterService";

const VISIBLE_CATEGORIES = 7;

interface Props {
  /** Tên danh mục của các giao dịch gần đây, dùng để xếp chip hay dùng lên trước. */
  recentCategoryNames: string[];
  onSaved: () => void;
}

export default function QuickAdd({ recentCategoryNames, onSaved }: Props) {
  const { t } = useTranslation();
  const amountRef = useRef<HTMLInputElement>(null);

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loaded, setLoaded] = useState(false);

  const [type, setType] = useState<1 | 2>(1);
  const [amount, setAmount] = useState("");
  const [accountId, setAccountId] = useState<number | null>(null);
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const loadMeta = useCallback(async () => {
    try {
      const [accountData, categoryData] = await Promise.all([
        getAccounts(),
        getCategories(),
      ]);
      const active = (accountData?.accounts ?? []).filter(
        (item: Account) => !item.isArchived,
      );

      setAccounts(active);
      setCategories(Array.isArray(categoryData) ? categoryData : []);
      setAccountId(
        (current) => current ?? pickDefaultAccount(active)?.id ?? null,
      );
    } catch (loadError) {
      console.error("Quick add load error:", loadError);
      setError(getErrorMessage(loadError, getT().common.couldNotLoadAccountsAndCategories));
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    void loadMeta();
  }, [loadMeta]);

  const account = accounts.find((item) => item.id === accountId);
  const currency = account?.currency ?? "VND";
  const symbol =
    CURRENCIES.find((item) => item.code === currency)?.symbol ?? currency;

  const chips = useMemo(() => {
    const parents = new Set(categories.map((item) => item.parentCategoryId));
    const uses = (item: Category) =>
      recentCategoryNames.filter((name) => name === item.name).length;

    return categories
      .filter(
        (item) =>
          item.type === type && !item.isArchived && !parents.has(item.id),
      )
      .sort((a, b) => uses(b) - uses(a));
  }, [categories, recentCategoryNames, type]);

  const visibleChips = showAll ? chips : chips.slice(0, VISIBLE_CATEGORIES);

  const addReadyCategories = async () => {
    setSaving(true);
    setError("");

    try {
      // Đã có tài khoản nên số dư gửi lên không được dùng tới.
      await setupStarter(0, currency);
      await loadMeta();
    } catch (setupError) {
      console.error("Ready categories error:", setupError);
      setError(getErrorMessage(setupError, t.common.error));
    } finally {
      setSaving(false);
    }
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();

    const value = parseInputToNumber(amount, currency);

    if (value <= 0) {
      setError(t.quick.needAmount);
      amountRef.current?.focus();
      return;
    }
    if (!categoryId) {
      setError(t.quick.needCategory);
      return;
    }
    if (!accountId) return;

    setSaving(true);
    setError("");

    try {
      await createTransaction({
        accountId,
        amount: value,
        currency,
        type: type === 1 ? TransactionType.Expense : TransactionType.Income,
        note: note.trim() || null,
        transactionDate: new Date().toISOString(),
        userCategoryId: categoryId,
        imageUrls: [],
      });

      rememberAccount(accountId);
      toast.success(t.record.addSuccess);
      setAmount("");
      setNote("");
      setCategoryId(null);
      setShowAll(false);
      void loadMeta();
      onSaved();
    } catch (saveError) {
      console.error("Quick add save error:", saveError);
      setError(getErrorMessage(saveError, t.common.error));
    } finally {
      setSaving(false);
    }
  };

  if (loaded && accounts.length === 0 && !error) {
    return (
      <StarterPanel
        onReady={() => {
          void loadMeta();
          onSaved();
        }}
      />
    );
  }

  return (
    <form onSubmit={save} className="panel p-4 sm:p-5" noValidate>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">{t.quick.title}</h2>
        <SegmentedControl
          label={t.quick.title}
          value={type}
          options={[
            { value: 1, label: t.common.expense },
            { value: 2, label: t.common.income },
          ]}
          onChange={(next) => {
            setType(next);
            setCategoryId(null);
            setShowAll(false);
          }}
        />
      </div>

      <div className="mt-4 flex items-baseline gap-2 border-b-2 border-line pb-1 transition-colors focus-within:border-primary">
        <input
          ref={amountRef}
          value={amount}
          onChange={(event) => {
            setAmount(formatInputByCurrency(event.target.value, currency));
            setError("");
          }}
          aria-label={t.quick.amount}
          inputMode="decimal"
          autoComplete="off"
          placeholder="0"
          className="w-full min-w-0 bg-transparent text-5xl font-semibold tracking-tight outline-none"
        />
        <span className="shrink-0 text-2xl text-muted">{symbol}</span>
        {currency === "VND" && (
          <button
            type="button"
            disabled={!amount}
            onClick={() => {
              setAmount(formatInputByCurrency(`${amount}000`, currency));
              amountRef.current?.focus();
            }}
            className="min-h-11 shrink-0 self-center rounded-lg bg-subtle px-3 text-base font-medium hover:bg-line disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-subtle"
          >
            000
          </button>
        )}
      </div>

      <fieldset className="mt-4">
        <legend className="sr-only">{t.quick.category}</legend>
        <div className="flex flex-wrap gap-2">
          {!loaded &&
            [20, 24, 16, 20].map((width, index) => (
              <span
                key={index}
                className="h-11 animate-pulse rounded-lg bg-subtle"
                style={{ width: width * 4 }}
              />
            ))}

          {visibleChips.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={categoryId === item.id}
              onClick={() => {
                setCategoryId(item.id);
                setError("");
              }}
              className={`min-h-11 max-w-full truncate rounded-lg border px-3.5 text-sm transition-colors ${
                categoryId === item.id
                  ? "border-primary bg-primary-soft font-medium text-primary"
                  : "border-line hover:bg-subtle"
              }`}
            >
              {item.name}
            </button>
          ))}

          {loaded && chips.length === 0 && (
            <div className="flex w-full flex-wrap items-center gap-x-4 text-sm text-muted">
              <p className="w-full">{t.quick.noCategory}</p>
              <button
                type="button"
                disabled={saving}
                onClick={addReadyCategories}
                className="inline-flex min-h-11 items-center font-medium text-primary hover:underline"
              >
                {t.quick.readyCategories}
              </button>
              <Link
                to="/categoryManager"
                className="inline-flex min-h-11 items-center text-primary hover:underline"
              >
                {t.quick.addCategory}
              </Link>
            </div>
          )}

          {chips.length > visibleChips.length && (
            <button
              type="button"
              onClick={() => setShowAll(true)}
              className="inline-flex min-h-11 items-center px-3 text-sm text-primary hover:underline"
            >
              {t.quick.more}
            </button>
          )}
        </div>
      </fieldset>

      <div className="mt-3 grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-2">
        <select
          aria-label={t.quick.account}
          value={accountId ?? ""}
          onChange={(event) => {
            const nextId = Number(event.target.value);
            const nextCurrency = accounts.find((a) => a.id === nextId)?.currency;

            // Ô này không chọn được tiền tệ: 50.000 ₫ không được thành 50.000 $.
            if (nextCurrency !== currency) setAmount("");
            setAccountId(nextId);
          }}
          className="field"
        >
          {accounts.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
        <input
          aria-label={t.quick.note}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder={t.common.note}
          className="field"
        />
      </div>

      {error && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={saving || !loaded}
        className="btn-primary mt-3 min-h-12 w-full text-base"
      >
        {saving
          ? t.quick.saving
          : type === 1
            ? t.quick.saveExpense
            : t.quick.saveIncome}
      </button>
    </form>
  );
}
