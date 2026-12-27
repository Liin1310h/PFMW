import { fillText, getT } from "../utils/i18n";
import API from "./api";
import type { Account } from "../types/account";

export interface AccountsResponse {
  accounts: Account[];
  totalBalance: number;
  currency: string;
}

export interface AccountDetail extends Account {
  transactionCount: number;
  createdAt: string;
  updatedAt?: string | null;
}

export interface CreateAccountRequest {
  name: string;
  type: string;
  currency: string;
  balance: number;

  color?: string | null;
  bankCode?: string | null;
  bankName?: string | null;
  logo?: string | null;
}

export interface UpdateAccountRequest {
  name: string;
  type: string;

  color?: string | null;
  bankCode?: string | null;
  bankName?: string | null;
  logo?: string | null;

  /*
   * Backend sẽ quyết định có cho sửa hay không.
   * Khi tài khoản đã có giao dịch thì không được đổi
   * balance và currency.
   */
  balance?: number;
  currency?: string;
}

/**
 * Lấy danh sách tài khoản.
 *
 * includeArchived = false:
 * Chỉ lấy tài khoản đang hoạt động.
 *
 * includeArchived = true:
 * Lấy cả tài khoản đang hoạt động và đã lưu trữ.
 */
export async function getAccounts(
  currency = "VND",
  includeArchived = false,
): Promise<AccountsResponse> {
  const normalizedCurrency = currency.trim().toUpperCase();

  const response = await API.get<AccountsResponse>("/accounts", {
    params: {
      currency: normalizedCurrency,
      includeArchived,
    },
  });

  return {
    accounts: Array.isArray(response.data.accounts)
      ? response.data.accounts
      : [],
    totalBalance: Number(response.data.totalBalance ?? 0),
    currency: response.data.currency ?? normalizedCurrency,
  };
}

/**
 * Lấy chi tiết tài khoản.
 *
 * API chi tiết vẫn có thể trả tài khoản đã lưu trữ
 * để phục vụ lịch sử giao dịch.
 */
export async function getAccountDetail(id: number): Promise<AccountDetail> {
  validateAccountId(id);

  const response = await API.get<AccountDetail>(`/accounts/${id}`);

  return response.data;
}

/**
 * Tạo tài khoản.
 */
export async function createAccount(
  data: CreateAccountRequest,
): Promise<Account> {
  const response = await API.post<Account>("/accounts", {
    ...data,
    name: data.name.trim(),
    currency: data.currency.trim().toUpperCase(),
  });

  return response.data;
}

/**
 * Cập nhật tài khoản.
 */
export async function updateAccount(
  id: number,
  data: UpdateAccountRequest,
): Promise<Account> {
  validateAccountId(id);

  const payload: UpdateAccountRequest = {
    ...data,
    name: data.name.trim(),
    currency: data.currency?.trim().toUpperCase(),
  };

  const response = await API.put<Account>(`/accounts/${id}`, payload);

  return response.data;
}

/**
 * Lưu trữ tài khoản.
 *
 * Tài khoản lưu trữ không xuất hiện trong danh sách tạo
 * giao dịch mới nhưng vẫn được giữ lại trong lịch sử.
 */
export async function archiveAccount(id: number): Promise<void> {
  validateAccountId(id);

  await API.patch(`/accounts/${id}/archive`);
}

/**
 * Khôi phục tài khoản đã lưu trữ.
 */
export async function restoreAccount(id: number): Promise<void> {
  validateAccountId(id);

  await API.patch(`/accounts/${id}/restore`);
}

/**
 * Xóa cứng tài khoản.
 *
 * Backend chỉ cho phép khi tài khoản chưa có Transaction
 * hoặc dữ liệu phụ thuộc.
 */
export async function deleteAccount(id: number): Promise<void> {
  validateAccountId(id);

  await API.delete(`/accounts/${id}`);
}

function validateAccountId(id: number): void {
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error(getT().account.theAccountIdIsNotValid);
  }
}

/**
 * Thông tin ngân hàng từ VietQR.
 */
export interface Bank {
  id: number;
  name: string;
  code: string;
  bin: string;
  shortName: string;
  logo: string;
  transferSupported: number;
  lookupSupported: number;
}

interface VietQrBanksResponse {
  code: string;
  desc?: string;
  data?: Bank[];
}

/**
 * Lấy danh sách ngân hàng Việt Nam.
 */
export async function getBanks(): Promise<Bank[]> {
  try {
    const response = await fetch("https://api.vietqr.io/v2/banks", {
      method: "GET",
      headers: {
        Accept: "application/json",
      },
    });

    if (!response.ok) {
      throw new Error(fillText(getT().account.vietqrReturnedHttp, response.status));
    }

    const result = (await response.json()) as VietQrBanksResponse;

    if (result.code !== "00" || !Array.isArray(result.data)) {
      throw new Error(result.desc || getT().account.couldNotGetTheListOf);
    }

    return result.data;
  } catch (error) {
    console.error("Lỗi lấy danh sách ngân hàng VietQR:", error);

    return [];
  }
}
