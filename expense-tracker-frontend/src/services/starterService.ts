import API from "./api";

/** Tạo tài khoản "Tiền mặt" và danh mục phổ biến. Phần đã có thì giữ nguyên. */
export const setupStarter = async (openingBalance: number, currency: string) => {
  await API.post("/starter", {
    openingBalance,
    currency,
    language: localStorage.getItem("language") ?? "vi",
  });
};
