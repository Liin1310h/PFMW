// Khảo sát chỉ giúp dự báo sát hơn, nên người dùng được để sau.
const KEY = "forecastSurveySkipped";

export const isSurveySkipped = () => localStorage.getItem(KEY) === "1";

export const skipSurvey = () => localStorage.setItem(KEY, "1");

/** Gọi khi đã làm khảo sát hoặc đăng xuất, để người sau dùng chung máy vẫn được hỏi. */
export const clearSurveySkip = () => localStorage.removeItem(KEY);
