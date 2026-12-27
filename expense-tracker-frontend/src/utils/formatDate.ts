type DateInput = string | Date;

const format = (value: DateInput, options: Intl.DateTimeFormatOptions) => {
  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? "--"
    : date.toLocaleDateString("vi-VN", options);
};

/** 27/12/2026 */
export const formatDay = (value: DateInput) =>
  format(value, { day: "2-digit", month: "2-digit", year: "numeric" });

/** 27/12 */
export const formatDayMonth = (value: DateInput) =>
  // vi-VN tự viết "27-12" khi thiếu năm, nên đổi lại cho khớp các ngày khác.
  format(value, { day: "2-digit", month: "2-digit" }).replace("-", "/");

/** 27/12/2026 17:04 */
export const formatDayTime = (value: DateInput) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "--";

  const time = date.toLocaleTimeString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  return `${formatDay(date)} ${time}`;
};
