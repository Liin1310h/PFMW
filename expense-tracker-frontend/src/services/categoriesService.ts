import API from "./api";

import type {
  Category,
  CategoryTemplate,
  CreateCategoryRequest,
  UpdateCategoryRequest,
  InitializeCategoriesRequest,
  AddCategoryChildrenRequest,
} from "../types/category";

export async function getCategories(
  includeArchived = false,
): Promise<Category[]> {
  const response = await API.get<Category[]>("/categories", {
    params: {
      includeArchived,
    },
  });

  return Array.isArray(response.data) ? response.data : [];
}
export async function getCategoryTemplates(): Promise<CategoryTemplate[]> {
  const response = await API.get<CategoryTemplate[]>("/category-templates");

  return response.data;
}

export async function createCategory(
  payload: CreateCategoryRequest,
): Promise<Category> {
  const response = await API.post<Category>("/categories", payload);

  return response.data;
}

export async function changeCategory(
  id: number,
  payload: UpdateCategoryRequest,
): Promise<Category> {
  const response = await API.put<Category>(`/categories/${id}`, payload);

  return response.data;
}

export const archiveCategory = async (id: number): Promise<void> => {
  await API.patch(`/categories/${id}/archive`);
};

export const restoreCategory = async (id: number): Promise<void> => {
  await API.patch(`/categories/${id}/restore`);
};

export async function deleteCategory(id: number): Promise<void> {
  await API.delete(`/categories/${id}`);
}

export async function initializeCategoriesFromTemplates(
  payload: InitializeCategoriesRequest,
): Promise<Category[]> {
  const response = await API.post<Category[]>(
    "/categories/initialize-from-templates",
    payload,
  );

  return response.data;
}

export const addCategoryChildren = async (
  parentCategoryId: number,
  payload: AddCategoryChildrenRequest,
): Promise<Category[]> => {
  const response = await API.post(
    `/categories/${parentCategoryId}/children`,
    payload,
  );

  return Array.isArray(response.data) ? response.data : [];
};
