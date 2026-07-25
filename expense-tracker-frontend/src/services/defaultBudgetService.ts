import API from "./api";

import type {
  CreateDefaultBudgetRequest,
  DefaultBudgetDto,
  UpdateDefaultBudgetRequest,
} from "../types/budget";

export async function getDefaultBudgets(): Promise<DefaultBudgetDto[]> {
  const response = await API.get<DefaultBudgetDto[]>("/default-budgets");

  return response.data;
}

export async function createDefaultBudget(
  payload: CreateDefaultBudgetRequest,
): Promise<DefaultBudgetDto> {
  const response = await API.post<DefaultBudgetDto>(
    "/default-budgets",
    payload,
  );

  return response.data;
}

export async function updateDefaultBudget(
  id: number,
  payload: UpdateDefaultBudgetRequest,
): Promise<DefaultBudgetDto> {
  const response = await API.put<DefaultBudgetDto>(
    `/default-budgets/${id}`,
    payload,
  );

  return response.data;
}

export async function deleteDefaultBudget(id: number): Promise<void> {
  await API.delete<void>(`/default-budgets/${id}`);
}
