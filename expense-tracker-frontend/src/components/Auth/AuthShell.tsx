import { useTranslation } from "../../hook/useTranslation";
import type { ReactNode } from "react";

import ForecastChart from "../Dashboard/ForecastChart";
import Logo from "../Base/Logo";

// Số liệu minh họa cho trang đăng nhập, không phải dữ liệu của người dùng nào.
const sampleDays = [85, 60, 140, 95, 210, 260, 180].map((value, index) => ({
  date: `2026-01-${String(5 + index).padStart(2, "0")}`,
  total: value * 1000,
  planned: index === 2 ? 60_000 : 0,
  lower: value * 700,
  upper: value * 1300,
}));

interface Props {
  title: string;
  error: string;
  submitLabel: string;
  submitting: boolean;
  onSubmit: () => void;
  children: ReactNode;
  footer: ReactNode;
}

export default function AuthShell({
  title,
  error,
  submitLabel,
  submitting,
  onSubmit,
  children,
  footer,
}: Props) {
  const { t } = useTranslation();
  return (
    <div className="grid min-h-dvh bg-paper lg:grid-cols-2">
      <section className="hidden flex-col justify-between border-r border-line bg-primary-soft p-12 lg:flex">
        <p className="flex items-center gap-3 text-xl font-semibold">
          <Logo size={36} /> Expensy
        </p>
        <div>
          <h1 className="max-w-md text-balance text-4xl font-semibold leading-tight tracking-tight">
            {t.authPage.title1}
          </h1>
          <p className="mt-3 max-w-md text-ink/80">
            {t.authPage.intro}
          </p>
          <div className="mt-8 max-w-lg rounded-xl bg-surface p-5">
            <ForecastChart days={sampleDays} currency="VND" />
            <p className="mt-3 text-sm text-muted">{t.authPage.sample}</p>
          </div>
        </div>
        <span />
      </section>

      <main className="flex items-center justify-center px-5 py-10">
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            onSubmit();
          }}
          className="w-full max-w-sm"
        >
          <p className="mb-8 flex items-center gap-3 text-xl font-semibold lg:hidden">
            <Logo size={36} /> Expensy
          </p>
          <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>

          <div className="mt-6 space-y-4">{children}</div>

          {error && (
            <p role="alert" className="mt-4 text-sm text-danger">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="btn-primary mt-6 min-h-12 w-full text-base"
          >
            {submitLabel}
          </button>

          <p className="mt-5 text-sm text-muted">{footer}</p>
        </form>
      </main>
    </div>
  );
}
