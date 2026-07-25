import api from "../api";

import type {
  AdminCategoryTemplate,
  CreateCategoryTemplatePayload,
  UpdateCategoryTemplatePayload,
} from "../../types/admin";

const ADMIN_CATEGORY_TEMPLATE_URL = "/admin/categories";

/**
 * Lấy danh sách CategoryTemplate dạng cây.
 */
export async function getAdminCategoryTemplates(
  search?: string,
  includeInactive = true,
): Promise<AdminCategoryTemplate[]> {
  const response = await api.get<AdminCategoryTemplate[]>(
    ADMIN_CATEGORY_TEMPLATE_URL,
    {
      params: {
        ...(search ? { search } : {}),
        includeInactive,
      },
    },
  );

  return response.data;
}

/**
 * Lấy chi tiết một CategoryTemplate.
 */
export async function getAdminCategoryTemplateById(
  id: number,
): Promise<AdminCategoryTemplate> {
  const response = await api.get<AdminCategoryTemplate>(
    `${ADMIN_CATEGORY_TEMPLATE_URL}/${id}`,
  );

  return response.data;
}

/**
 * Tạo CategoryTemplate gốc hoặc con.
 */
export async function createAdminCategoryTemplate(
  payload: CreateCategoryTemplatePayload,
): Promise<AdminCategoryTemplate> {
  const response = await api.post<AdminCategoryTemplate>(
    ADMIN_CATEGORY_TEMPLATE_URL,
    payload,
  );

  return response.data;
}

/**
 * Cập nhật thông tin hiển thị CategoryTemplate.
 */
export async function updateAdminCategoryTemplate(
  id: number,
  payload: UpdateCategoryTemplatePayload,
): Promise<AdminCategoryTemplate> {
  const response = await api.put<AdminCategoryTemplate>(
    `${ADMIN_CATEGORY_TEMPLATE_URL}/${id}`,
    payload,
  );

  return response.data;
}

/**
 * Ngừng đề xuất CategoryTemplate.
 */
export async function deactivateAdminCategoryTemplate(
  id: number,
): Promise<void> {
  await api.patch(`${ADMIN_CATEGORY_TEMPLATE_URL}/${id}/deactivate`);
}

/**
 * Khôi phục CategoryTemplate.
 */
export async function restoreAdminCategoryTemplate(id: number): Promise<void> {
  await api.patch(`${ADMIN_CATEGORY_TEMPLATE_URL}/${id}/restore`);
}

/**
 * Xóa cứng CategoryTemplate.
 *
 * Backend chỉ cho xóa sau khi template đã ngừng hoạt động.
 */
export async function deleteAdminCategoryTemplate(id: number): Promise<void> {
  await api.delete(`${ADMIN_CATEGORY_TEMPLATE_URL}/${id}`);
}
