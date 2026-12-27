import messages from "../locales/serverMessages.en.json";

const exact = new Map(Object.entries(messages));

const patterns = Object.entries(messages)
  .filter(([source]) => /\{\d+\}/.test(source))
  .map(([source, target]) => ({
    regex: new RegExp(
      `^${source
        .split(/\{\d+\}/)
        .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
        .join("(.+?)")}$`,
    ),
    target,
  }));

/**
 * API luôn trả câu tiếng Việt. Ở chế độ tiếng Anh thì đổi sang bản dịch trong
 * `serverMessages.en.json`; câu chưa có bản dịch được giữ nguyên.
 */
export const translateServerText = (text: string): string => {
  if (localStorage.getItem("language") !== "en") return text;

  const found = exact.get(text);
  if (found) return found;

  for (const { regex, target } of patterns) {
    const match = regex.exec(text);
    if (match) {
      return target.replace(/\{(\d+)\}/g, (_, i) => match[Number(i) + 1] ?? "");
    }
  }

  return text;
};
