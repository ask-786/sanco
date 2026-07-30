import api from '@/lib/api';
import type { ApiResponse, Generation, Pagination } from '@/types';

export const generationApi = {
  create: (formData: FormData) =>
    api
      .post<ApiResponse<Generation>>('/generations', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((r) => r.data),

  getAll: (params?: { page?: number; limit?: number }) =>
    api
      .get<ApiResponse<{ generations: Generation[]; pagination: Pagination }>>('/generations', { params })
      .then((r) => r.data),

  getById: (id: string) =>
    api.get<ApiResponse<Generation>>(`/generations/${id}`).then((r) => r.data),

  retry: (id: string) =>
    api.post<ApiResponse<Generation>>(`/generations/${id}/retry`).then((r) => r.data),
};
