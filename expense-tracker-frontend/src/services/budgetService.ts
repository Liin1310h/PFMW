import API from "./api";

import type { BudgetDto, UpsertBudgetRequest } from "../types/budget";

export async function getBudgets(month: string): Promise<BudgetDto[]> {
  const response = await API.get<BudgetDto[]>("/budgets", {
    params: {
      month,
    },
  });

  return response.data;
}

export async function upsertBudget(
  payload: UpsertBudgetRequest,
): Promise<void> {
  await API.post<void>("/budgets", payload);
}

export async function deleteBudget(id: number): Promise<void> {
  await API.delete<void>(`/budgets/${id}`);
}
