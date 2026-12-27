import { useSettings } from "../context/SettingsContext";

// Bản hex của token trong index.css, vì Chart.js không đọc được biến CSS.
const light = {
  primary: "#56488f",
  primaryFill: "rgba(86,72,143,0.10)",
  secondary: "#a49bc9",
  danger: "#ab3a44",
  surface: "#ffffff",
  ink: "#2a2540",
  muted: "#625d7a",
  line: "#dcdae6",
  series: ["#56488f", "#8f84bd", "#c1badb", "#6b6780", "#a5a2b4", "#392e68"],
};

const dark: typeof light = {
  primary: "#aca0de",
  primaryFill: "rgba(172,160,222,0.14)",
  secondary: "#6f639f",
  danger: "#e89297",
  surface: "#221f2f",
  ink: "#e8e5f2",
  muted: "#aaa4c1",
  line: "#3c384e",
  series: ["#aca0de", "#7d70b3", "#dcd6f3", "#8d88a3", "#5d5876", "#c9c5d8"],
};

export const useChartTheme = () => {
  const { theme } = useSettings();
  return theme === "dark" ? dark : light;
};

export type ChartTheme = typeof light;

export const chartFont = { family: '"Lexend Variable", sans-serif', size: 12 };

export const tooltipStyle = (theme: ChartTheme) => ({
  backgroundColor: theme.surface,
  titleColor: theme.ink,
  bodyColor: theme.ink,
  borderColor: theme.line,
  borderWidth: 1,
  padding: 10,
  cornerRadius: 8,
  titleFont: chartFont,
  bodyFont: chartFont,
});

/** 1.250.000 → "1,3 tr" (tiếng Anh: "1.3M"), dùng cho trục và nhãn biểu đồ. */
export const formatCompact = (value: number, language = "vi") => {
  if (language !== "vi") {
    return value.toLocaleString("en-US", {
      notation: "compact",
      maximumFractionDigits: 1,
    });
  }

  const abs = Math.abs(value);
  const short = (n: number) =>
    n.toLocaleString("vi-VN", { maximumFractionDigits: 1 });

  if (abs >= 1_000_000_000) return `${short(value / 1_000_000_000)} tỷ`;
  if (abs >= 1_000_000) return `${short(value / 1_000_000)} tr`;
  if (abs >= 1_000) return `${short(value / 1_000)} k`;
  return short(value);
};
