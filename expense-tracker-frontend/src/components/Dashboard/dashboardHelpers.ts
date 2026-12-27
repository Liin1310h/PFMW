export type ChartRange = "week" | "month";

export const rangeOptions = ["week", "month"] as const;

export const formatDate = (value?: string) => {
  if (!value) return "";

  const date = new Date(`${value}T00:00:00`);

  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleDateString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
  });
};

export const formatFullDate = (value?: string) => {
  if (!value) return "";

  const date = new Date(`${value}T00:00:00`);

  if (Number.isNaN(date.getTime())) return value;

  const locale = localStorage.getItem("language") === "en" ? "en-GB" : "vi-VN";

  return date.toLocaleDateString(locale, {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
  });
};

