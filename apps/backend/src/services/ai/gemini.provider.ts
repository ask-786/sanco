import { GoogleGenAI } from '@google/genai';
import { env } from '../../config/env';
import {
  GenerateImageRequest,
  GenerateImageResult,
  ImageProvider,
  PermanentProviderError,
  ReferenceImage,
  TransientProviderError,
} from './types';

/** Per-image list price for Nano Banana Pro at 1K/2K, in cents. */
const COST_CENTS_PER_IMAGE = 13.4;

const ROLE_INSTRUCTIONS: Record<ReferenceImage['role'], string> = {
  template:
    'Reference image {n} is the LAYOUT TEMPLATE. Reproduce its composition, ' +
    'colour balance, typographic hierarchy and overall design language.',
  product:
    'Reference image {n} is the CUSTOMER PRODUCT PHOTO. The product must appear ' +
    'in the poster with its shape, colour, packaging and labelling preserved exactly. ' +
    'Relight and cut it into the scene, but never redesign it.',
  logo:
    'Reference image {n} is the BRAND LOGO. Reproduce it exactly, without ' +
    'redrawing, restyling or altering its wordmark.',
};

/**
 * Google Gemini 3 Pro Image ("Nano Banana Pro").
 *
 * Chosen as the default because it is the only current model that reliably
 * blends several reference images while preserving subject identity — which is
 * exactly the "template + customer's product photo" flow this product needs.
 */
export class GeminiImageProvider implements ImageProvider {
  readonly name = 'gemini';
  private client: GoogleGenAI;

  constructor(apiKey: string) {
    this.client = new GoogleGenAI({ apiKey });
  }

  async generate(req: GenerateImageRequest): Promise<GenerateImageResult> {
    const parts: Array<Record<string, unknown>> = [{ text: this.buildPrompt(req) }];

    for (const ref of req.references) {
      parts.push({
        inlineData: { mimeType: ref.mimeType, data: ref.buffer.toString('base64') },
      });
    }

    let response;
    try {
      response = await this.client.models.generateContent({
        model: env.GEMINI_IMAGE_MODEL,
        contents: [{ role: 'user', parts }],
        config: {
          responseModalities: ['IMAGE'],
          imageConfig: { aspectRatio: req.aspectRatio },
        },
      });
    } catch (err) {
      throw classifyGeminiError(err);
    }

    const candidate = response.candidates?.[0];
    const imagePart = candidate?.content?.parts?.find((p: any) => p.inlineData?.data);

    if (!imagePart?.inlineData?.data) {
      // Safety blocks and recitation stops surface here rather than as throws.
      const reason = candidate?.finishReason ?? 'unknown';
      throw new PermanentProviderError(
        `Gemini returned no image (finishReason: ${reason}). The prompt may have been blocked.`,
      );
    }

    return {
      buffer: Buffer.from(imagePart.inlineData.data, 'base64'),
      mimeType: imagePart.inlineData.mimeType ?? 'image/png',
      model: env.GEMINI_IMAGE_MODEL,
      costCents: COST_CENTS_PER_IMAGE,
    };
  }

  /**
   * Reference images arrive as anonymous blobs, so the prompt has to say what
   * each one is and in which order they were attached.
   */
  private buildPrompt(req: GenerateImageRequest): string {
    const lines = [req.prompt.trim()];

    if (req.references.length > 0) {
      lines.push('', 'REFERENCE IMAGES (in attachment order):');
      req.references.forEach((ref, i) => {
        lines.push(ROLE_INSTRUCTIONS[ref.role].replace('{n}', String(i + 1)));
      });
    }

    lines.push(
      '',
      'OUTPUT REQUIREMENTS:',
      `- Aspect ratio ${req.aspectRatio}, print-quality, no borders or mockup frames.`,
      '- Every piece of text must be spelled exactly as given, with no invented words, ' +
        'placeholder text (no "lorem ipsum"), duplicated lines or cut-off characters.',
      '- Prices, dates and phone numbers must match the supplied values digit for digit.',
      '- Leave no watermark, signature or stock-photo artefact.',
    );

    return lines.join('\n');
  }
}

function classifyGeminiError(err: unknown): Error {
  const status = (err as { status?: number })?.status;
  const message = err instanceof Error ? err.message : String(err);

  if (status === 429 || (status !== undefined && status >= 500)) {
    return new TransientProviderError(`Gemini request failed (${status}): ${message}`, err);
  }
  if (status === 401 || status === 403) {
    return new PermanentProviderError(`Gemini rejected the API key (${status}): ${message}`, err);
  }
  if (status !== undefined && status >= 400) {
    return new PermanentProviderError(`Gemini rejected the request (${status}): ${message}`, err);
  }
  // Network-level failures have no status and are worth retrying.
  return new TransientProviderError(`Gemini request failed: ${message}`, err);
}
