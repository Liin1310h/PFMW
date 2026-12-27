import type { Account } from "../types/account";

const LAST_ACCOUNT_KEY = "quickAddAccountId";

/** Tài khoản dùng lần trước, không có thì lấy tài khoản đang hoạt động đầu tiên. */
export const pickDefaultAccount = (accounts: Account[]) => {
  const active = accounts.filter((item) => !item.isArchived);
  const lastId = Number(localStorage.getItem(LAST_ACCOUNT_KEY));

  return active.find((item) => item.id === lastId) ?? active[0];
};

export const rememberAccount = (accountId: number) =>
  localStorage.setItem(LAST_ACCOUNT_KEY, String(accountId));
