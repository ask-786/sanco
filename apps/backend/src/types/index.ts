export interface JwtPayload {
  userId: string;
  email: string;
  role: string;
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  message?: string;
  errors?: Record<string, string[]>;
}

export interface PaginationQuery {
  page?: number;
  limit?: number;
}

export interface ConfigurableField {
  key: string;
  label: string;
  type: 'text' | 'textarea' | 'color' | 'image' | 'select';
  required: boolean;
  placeholder?: string;
  options?: string[]; // for select type
}

export interface TemplateFields {
  fields: ConfigurableField[];
}
