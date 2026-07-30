/** An image handed to a provider as visual context, not as output. */
export interface ReferenceImage {
  buffer: Buffer;
  mimeType: string;
  /**
   * What this image is for, so providers can weight it in the prompt:
   * - `template` — the layout/style the poster should imitate
   * - `product`  — the user's photo; its subject must be preserved faithfully
   * - `logo`     — brand mark to place, reproduce exactly
   */
  role: 'template' | 'product' | 'logo';
}

export interface GenerateImageRequest {
  prompt: string;
  /** Width:height, e.g. `4:5` for feed posts or `9:16` for stories. */
  aspectRatio: string;
  references: ReferenceImage[];
  /**
   * Layout, values and assets for COMPOSITE templates. Ignored by the
   * generative providers, required by the composite renderer.
   */
  composite?: import('../render/composite.provider').CompositeJob;
}

export interface GenerateImageResult {
  buffer: Buffer;
  mimeType: string;
  /** Model actually used, recorded per generation for cost attribution. */
  model: string;
  /** Approximate spend in cents, when the provider gives us usage data. */
  costCents?: number;
}

export interface ImageProvider {
  readonly name: string;
  generate(req: GenerateImageRequest): Promise<GenerateImageResult>;
}

/** Thrown for provider failures that a retry could plausibly fix. */
export class TransientProviderError extends Error {
  readonly retryable = true;
  constructor(message: string, readonly cause?: unknown) {
    super(message);
    this.name = 'TransientProviderError';
  }
}

/** Thrown when retrying is pointless — bad key, blocked prompt, bad request. */
export class PermanentProviderError extends Error {
  readonly retryable = false;
  constructor(message: string, readonly cause?: unknown) {
    super(message);
    this.name = 'PermanentProviderError';
  }
}
