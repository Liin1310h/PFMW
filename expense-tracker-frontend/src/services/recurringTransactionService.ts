import { getT } from "../utils/i18n";
import API from "./api";

import type {
  RecurringTransaction,
  RecurringTransactionWritePayload,
  SetRecurringTransactionActivePayload,
} from "../types/recurringTransaction";

export async function getRecurringTransactions(
  includeInactive = false,
): Promise<RecurringTransaction[]> {
  const response = await API.get<RecurringTransaction[]>(
    "/recurring-transactions",
    {
      params: {
        includeInactive,
      },
    },
  );

  return Array.isArray(response.data) ? response.data : [];
}

export async function getRecurringTransaction(
  id: number,
): Promise<RecurringTransaction> {
  validateId(id);

  const response = await API.get<RecurringTransaction>(
    `/recurring-transactions/${id}`,
  );

  return response.data;
}

export async function createRecurringTransaction(
  payload: RecurringTransactionWritePayload,
): Promise<RecurringTransaction> {
  const response = await API.post<RecurringTransaction>(
    "/recurring-transactions",
    normalizePayload(payload),
  );

  return response.data;
}

export async function updateRecurringTransaction(
  id: number,
  payload: RecurringTransactionWritePayload,
): Promise<RecurringTransaction> {
  validateId(id);

  const response = await API.put<RecurringTransaction>(
    `/recurring-transactions/${id}`,
    normalizePayload(payload),
  );

  return response.data;
}

export async function setRecurringTransactionActive(
  id: number,
  isActive: boolean,
): Promise<void> {
  validateId(id);

  const payload: SetRecurringTransactionActivePayload = {
    isActive,
  };

  await API.patch(`/recurring-transactions/${id}/active`, payload);
}

export async function deleteRecurringTransaction(id: number): Promise<void> {
  validateId(id);

  await API.delete(`/recurring-transactions/${id}`);
}

function normalizePayload(
  payload: RecurringTransactionWritePayload,
): RecurringTransactionWritePayload {
  return {
    ...payload,
    name: payload.name.trim(),
    currency: payload.currency.trim().toUpperCase(),
    note: payload.note?.trim() || null,
    endDate: payload.endDate || null,
  };
}

function validateId(id: number): void {
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error(getT().recurring.theRecurringPaymentIdIsNot);
  }
}
