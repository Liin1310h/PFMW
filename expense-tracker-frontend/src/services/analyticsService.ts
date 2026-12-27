import API from "./api";

export const getChart = async (currency: string, range: string) => {
  const res = await API.get(
    `/analytics/chart?currency=${currency}&range=${range}`,
  );
  return res.data;
};

export type MonthOutlook = {
  spentAmount: number;
  variableAmount: number;
  plannedAmount: number;
  estimatedTotal: number;
};

/** Ước tính tổng chi của tháng hiện tại, gồm cả khoản sắp phải trả. */
export const getMonthOutlook = async (
  currency: string,
): Promise<MonthOutlook> => {
  const res = await API.get(`/analytics/month-outlook?currency=${currency}`);
  return res.data;
};

export const getCategoriesInPeriod = async (
  currency: string,
  fromDate: Date,
  toDate: Date,
) => {
  const res = await API.get("/analytics/chart/category", {
    params: {
      currency,
      fromDate: fromDate.toISOString(),
      toDate: toDate.toISOString(),
    },
  });
  return res.data;
};

export const getCategoriesChart = async (currency: string, range: string) => {
  const res = await API.get(
    `/analytics/chart/category?currency=${currency}&range=${range}`,
  );
  return res.data;
};

export const getDailySummary = async (
  currency: string,
  fromDate: Date,
  toDate: Date,
) => {
  const res = await API.get(
    `/analytics/daily-summary?currency=${currency}&fromDate=${fromDate.toISOString()}&toDate=${toDate.toISOString()}`,
  );
  return res.data;
};
