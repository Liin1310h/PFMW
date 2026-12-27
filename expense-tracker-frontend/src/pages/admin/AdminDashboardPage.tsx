import { getT } from "../../utils/i18n";
import { useTranslation } from "../../hook/useTranslation";
import { useEffect, useState } from "react";
import toast from "react-hot-toast";

import SummaryStrip from "../../components/Base/SummaryStrip";
import Layout from "../Layout";
import type {
  AdminDashboardDto,
  MonthlyStatDto,
  TopUserDto,
} from "../../types/admin";
import { getAdminDashboard } from "../../services/admin/adminDashboardService";
import LayoutSkeleton from "../LayoutSkeleton";

function formatNumber(value?: number) {
  return Number(value || 0).toLocaleString("vi-VN");
}

function MonthlyBars({ title, data }: { title: string; data: MonthlyStatDto[] }) {
  const { t } = useTranslation();
  const maxValue = Math.max(...data.map((item) => item.value), 1);

  return (
    <section className="panel p-4 sm:p-5">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="text-sm text-muted">{t.admin.last6Months}</p>

      {data.length > 0 ? (
        <ul className="mt-4 flex h-44 gap-2 sm:gap-4">
          {data.map((item) => (
            <li
              key={item.label}
              className="flex min-w-0 flex-1 flex-col text-center text-sm"
            >
              <div className="flex min-h-0 flex-1 flex-col justify-end border-b border-line">
                <span className="font-medium">{formatNumber(item.value)}</span>
                <div
                  className="bg-primary/70"
                  style={{ height: `${(item.value / maxValue) * 80}%` }}
                />
              </div>
              <span className="mt-1.5 text-muted">
                {item.label.replace(/\/\d{4}$/, "")}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-sm text-muted">{t.admin.noDataYet}</p>
      )}
    </section>
  );
}

function TopUsers({ users }: { users: TopUserDto[] }) {
  const { t } = useTranslation();
  return (
    <section className="panel p-4 sm:p-5">
      <h2 className="text-lg font-semibold">{t.admin.mostActiveUsers}</h2>

      {users.length > 0 ? (
        <ol className="mt-2 divide-y divide-line">
          {users.slice(0, 5).map((user) => (
            <li
              key={user.id}
              className="flex items-baseline justify-between gap-4 py-3 last:pb-0"
            >
              <div className="min-w-0">
                <p className="truncate font-medium">{user.fullName}</p>
                <p className="truncate text-sm text-muted">{user.email}</p>
                <p className="text-sm text-muted">
                  {formatNumber(user.accountCount)} {t.admin.accounts}{" "}
                  {formatNumber(user.budgetCount)} {t.admin.budgets2}{" "}
                  {formatNumber(user.loanCount)} {t.admin.loans}
                </p>
              </div>
              <p className="shrink-0 font-semibold">
                {formatNumber(user.transactionCount)}{" "}
                <span className="text-sm font-normal text-muted">
                  {t.admin.transactions}
                </span>
              </p>
            </li>
          ))}
        </ol>
      ) : (
        <p className="mt-2 text-sm text-muted">{t.history.empty}</p>
      )}
    </section>
  );
}

export default function AdminDashboardPage() {
  const { t } = useTranslation();
  const [data, setData] = useState<AdminDashboardDto | null>(null);
  const [loading, setLoading] = useState(false);

  const fetchDashboard = async () => {
    setLoading(true);

    try {
      const res = await getAdminDashboard();
      setData(res);
    } catch (error) {
      console.error(error);
      toast.error(getT().admin.couldNotLoadTheDashboard);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboard();
  }, []);

  if (loading || !data) {
    return (
      <Layout mode="admin">
        <LayoutSkeleton bare />
      </Layout>
    );
  }

  const details = [
    { label: t.admin.newThisMonth, value: data.newUsersThisMonth },
    { label: t.admin.locked2, value: data.inactiveUsers },
    { label: t.admin.budgetsCreated, value: data.totalBudgets },
    { label: t.admin.templateCategories, value: data.categoryTemplates },
    { label: t.admin.userCategories, value: data.userCategories },
  ];

  return (
    <Layout mode="admin">
      <div className="h-full overflow-y-auto pb-6">
        <div className="space-y-5">
          <SummaryStrip
            items={[
              { label: t.admin.users, value: formatNumber(data.totalUsers) },
              { label: t.common.active, value: formatNumber(data.activeUsers) },
              { label: t.common.transactions, value: formatNumber(data.totalTransactions) },
              { label: t.admin.openLoans, value: formatNumber(data.activeLoans) },
            ]}
          />

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <MonthlyBars
              title={t.admin.newUsers}
              data={data.monthlyUsers || []}
            />
            <MonthlyBars
              title={t.common.transactions2}
              data={data.monthlyTransactions || []}
            />
          </div>

          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <TopUsers users={data.topUsers || []} />

            <section className="panel p-4 sm:p-5">
              <h2 className="text-lg font-semibold">{t.admin.systemDetails}</h2>
              <dl className="mt-2 divide-y divide-line">
                {details.map((item) => (
                  <div
                    key={item.label}
                    className="flex justify-between gap-4 py-2.5 last:pb-0"
                  >
                    <dt className="text-muted">{item.label}</dt>
                    <dd className="font-medium">{formatNumber(item.value)}</dd>
                  </div>
                ))}
              </dl>
            </section>
          </div>
        </div>
      </div>
    </Layout>
  );
}
