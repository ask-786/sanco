import api from '@/lib/api';
import type { ApiResponse, BusinessCategory, BusinessProfile } from '@/types';

export const businessApi = {
  getCategories: () =>
    api.get<ApiResponse<BusinessCategory[]>>('/business/categories').then((r) => r.data),

  getCategoryById: (id: string) =>
    api.get<ApiResponse<BusinessCategory>>(`/business/categories/${id}`).then((r) => r.data),

  upsertProfile: (data: Partial<BusinessProfile>) =>
    api.put<ApiResponse<BusinessProfile>>('/business/profile', data).then((r) => r.data),
};
