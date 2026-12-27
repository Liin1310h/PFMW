import { useState } from "react";
import { Banknote, Landmark } from "lucide-react";

import { useTranslation } from "../../hook/useTranslation";
import type { Account } from "../../types/account";
import SearchableSelect from "../Base/SearchableSelect";
import { formatMoney } from "../../utils/formatMoney";

interface Props {
  accounts: Account[];
  value?: Account;
  onChange: (account: Account) => void;
  searchValue: string;
  setSearchValue: (value: string) => void;
  onAdd: () => void;
}

export default function AccountSelectField({
  accounts,
  value,
  onChange,
  searchValue,
  setSearchValue,
  onAdd,
}: Props) {
  const { t } = useTranslation();

  const [isFocused, setIsFocused] = useState(false);
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div className="space-y-2">
      <label className="text-sm font-medium flex items-center gap-2 ml-2 text-muted">
        <Landmark size={12} />
        {t.common.accounts}
      </label>

      <SearchableSelect
        items={accounts}
        value={value || null}
        placeholder={t.common.select}
        onChange={onChange}
        getLabel={(acc) => acc.name}
        getKey={(acc) => acc.id}
        searchValue={searchValue}
        setSearchValue={setSearchValue}
        isFocused={isFocused}
        setIsFocused={setIsFocused}
        isOpen={isOpen}
        setIsOpen={setIsOpen}
        onAdd={onAdd}
        renderIcon={(acc) =>
          acc?.type === "Bank" ? (
            acc.logo ? (
              <img
                src={acc.logo}
                alt={acc.name}
                className="w-5 h-auto object-contain"
              />
            ) : (
              <Landmark size={20} className="text-muted" />
            )
          ) : (
            <Banknote size={20} className="text-muted" />
          )
        }
        renderItem={(acc, selected) => (
          <div className="flex items-center gap-3">
            <div
              className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                acc.type === "Bank"
                  ? "bg-primary-soft"
                  : "bg-primary-soft"
              }`}
            >
              {acc.type === "Bank" ? (
                acc.logo ? (
                  <img
                    src={acc.logo}
                    alt={acc.name}
                    className="w-5 h-auto object-contain"
                  />
                ) : (
                  <Landmark size={16} className="text-muted" />
                )
              ) : (
                <Banknote size={16} className="text-muted" />
              )}
            </div>

            <div className="flex flex-col items-start">
              <span className="text-sm font-semibold">{acc.name}</span>

              <span className="text-sm font-medium">
                {formatMoney(acc.balance, acc.currency)}
              </span>
            </div>

            {selected && (
              <div className="ml-auto w-2 h-2 bg-primary rounded-full" />
            )}
          </div>
        )}
      />
    </div>
  );
}
