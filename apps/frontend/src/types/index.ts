export interface User {
  id: string;
  name: string;
  email: string;
  role: 'USER' | 'ADMIN';
  createdAt: string;
  businessProfile?: BusinessProfile | null;
}

export interface BusinessCategory {
  id: string;
  name: string;
  slug: string;
  description?: string;
  iconUrl?: string;
  _count?: { templates: number };
}

export interface BusinessProfile {
  id: string;
  userId: string;
  businessName: string;
  categoryId: string;
  logoUrl?: string;
  primaryColor?: string;
  secondaryColor?: string;
  tagline?: string;
  contactEmail?: string;
  contactPhone?: string;
  website?: string;
  address?: string;
}

export interface ConfigurableField {
  key: string;
  label: string;
  type: 'text' | 'textarea' | 'color' | 'image' | 'select';
  required: boolean;
  placeholder?: string;
  options?: string[];
}

export type RenderMode = 'COMPOSITE' | 'GENERATIVE';
export type ProductImageMode = 'REQUIRED' | 'OPTIONAL' | 'NONE';

export interface PosterTemplate {
  id: string;
  categoryId: string;
  name: string;
  description?: string;
  thumbnailUrl?: string;
  basePrompt: string;
  styleGuide?: string;
  configurableFields: { fields: ConfigurableField[] };
  defaultValues?: Record<string, string>;
  tags: string[];
  isActive: boolean;
  renderMode: RenderMode;
  productImageMode: ProductImageMode;
  aspectRatio: string;
  category?: Pick<BusinessCategory, 'id' | 'name' | 'slug'>;
}

export type GenerationStatus = 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';

export interface Generation {
  id: string;
  userId: string;
  templateId: string;
  fieldValues: Record<string, string>;
  resolvedPrompt?: string;
  uploadedImageUrl?: string;
  resultImageUrl?: string;
  status: GenerationStatus;
  errorMessage?: string;
  aiProvider?: string;
  aiModel?: string;
  costCents?: number;
  attempts: number;
  completedAt?: string;
  createdAt: string;
  template?: Pick<PosterTemplate, 'id' | 'name' | 'thumbnailUrl'>;
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  message?: string;
}

export type Theme = 'light' | 'dark' | 'system';
