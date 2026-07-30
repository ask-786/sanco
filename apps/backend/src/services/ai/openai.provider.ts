import OpenAI, { toFile } from 'openai';
import { env } from '../../config/env';
import {
  GenerateImageRequest,
  GenerateImageResult,
  ImageProvider,
  PermanentProviderError,
  TransientProviderError,
} from './types';

/**
 * Rough per-image list price in cents, keyed by quality, for a single
 * portrait/landscape image. Used for cost attribution only — OpenAI bills by
 * token, so treat these as estimates in reporting.
 */
const COST_CENTS_BY_QUALITY: Record<string, number> = {
  low: 0.6,
  medium: 5.3,
  high: 21.1,
};

/**
 * Supported output sizes. GPT Image only accepts a fixed set, so the
 * template's aspect ratio is snapped to the nearest one.
 */
const SIZES = [
  { size: '1024x1024' as const, ratio: 1 },
  { size: '1536x1024' as const, ratio: 1536 / 1024 },
  { size: '1024x1536' as const, ratio: 1024 / 1536 },
];

function sizeForAspectRatio(aspectRatio: string): '1024x1024' | '1536x1024' | '1024x1536' {
  const [w, h] = aspectRatio.split(':').map(Number);
  if (!w || !h) return '1024x1024';
  const target = w / h;
  return SIZES.reduce((best, s) =>
    Math.abs(s.ratio - target) < Math.abs(best.ratio - target) ? s : best,
  ).size;
}

/**
 * OpenAI GPT Image 2. Stronger than Gemini at complex scene composition, and
 * cheaper at the low/medium quality tiers — useful for draft previews.
 */
export class OpenAIImageProvider implements ImageProvider {
  readonly name = 'openai';
  private client: OpenAI;

  constructor(apiKey: string) {
    this.client = new OpenAI({ apiKey });
  }

  async generate(req: GenerateImageRequest): Promise<GenerateImageResult> {
    const size = sizeForAspectRatio(req.aspectRatio);
    const prompt = this.buildPrompt(req);

    let response;
    try {
      response = req.references.length > 0
        // The edits endpoint is what accepts reference images; it takes an
        // array so the template, product photo and logo can all go in.
        ? await this.client.images.edit({
            model: env.OPENAI_IMAGE_MODEL,
            image: await Promise.all(
              req.references.map((ref, i) =>
                toFile(ref.buffer, `reference-${i + 1}.png`, { type: ref.mimeType }),
              ),
            ),
            prompt,
            size,
            quality: env.OPENAI_IMAGE_QUALITY,
            n: 1,
          })
        : await this.client.images.generate({
            model: env.OPENAI_IMAGE_MODEL,
            prompt,
            size,
            quality: env.OPENAI_IMAGE_QUALITY,
            n: 1,
          });
    } catch (err) {
      throw classifyOpenAIError(err);
    }

    const b64 = response.data?.[0]?.b64_json;
    if (!b64) {
      throw new PermanentProviderError('OpenAI returned no image data.');
    }

    return {
      buffer: Buffer.from(b64, 'base64'),
      mimeType: 'image/png',
      model: env.OPENAI_IMAGE_MODEL,
      costCents: COST_CENTS_BY_QUALITY[env.OPENAI_IMAGE_QUALITY],
    };
  }

  private buildPrompt(req: GenerateImageRequest): string {
    const lines = [req.prompt.trim()];

    if (req.references.length > 0) {
      lines.push('', 'REFERENCE IMAGES (in attachment order):');
      req.references.forEach((ref, i) => {
        const n = i + 1;
        if (ref.role === 'template') {
          lines.push(`${n}. Layout template — copy its composition and design language.`);
        } else if (ref.role === 'product') {
          lines.push(`${n}. Customer product photo — keep the product identical; only relight it.`);
        } else {
          lines.push(`${n}. Brand logo — reproduce exactly, do not redraw.`);
        }
      });
    }

    lines.push(
      '',
      'Spell all text exactly as supplied. Prices, dates and phone numbers must match ' +
        'digit for digit. No placeholder text, no watermark, no mockup frame.',
    );

    return lines.join('\n');
  }
}

function classifyOpenAIError(err: unknown): Error {
  const status = (err as { status?: number })?.status;
  const message = err instanceof Error ? err.message : String(err);

  if (status === 429 || (status !== undefined && status >= 500)) {
    return new TransientProviderError(`OpenAI request failed (${status}): ${message}`, err);
  }
  if (status !== undefined && status >= 400) {
    return new PermanentProviderError(`OpenAI rejected the request (${status}): ${message}`, err);
  }
  return new TransientProviderError(`OpenAI request failed: ${message}`, err);
}
