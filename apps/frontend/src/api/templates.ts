import api from '@/lib/api';
import type { ApiResponse, PosterTemplate, Pagination } from '@/types';

export const templateApi = {
  getAll: (params?: { categoryId?: string; page?: number; limit?: number }) =>
    api
      .get<ApiResponse<{ templates: PosterTemplate[]; pagination: Pagination }>>('/templates', { params })
      .then((r) => r.data),

  getById: (id: string) =>
    api.get<ApiResponse<PosterTemplate>>(`/templates/${id}`).then((r) => r.data),
};
