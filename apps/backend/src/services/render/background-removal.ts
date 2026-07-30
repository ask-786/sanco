import { env } from '../../config/env';

export interface CutoutResult {
  buffer: Buffer;
  mimeType: string;
}

/**
 * Cuts the subject out of a customer's product photo.
 *
 * This is the single biggest quality lever in composite rendering: a raw phone
 * snapshot pasted into a designed poster reads as amateur, while the same
 * subject cut out and shadowed reads as designed.
 */
export interface BackgroundRemover {
  readonly name: string;
  remove(buffer: Buffer, mimeType: string): Promise<CutoutResult>;
}

/** Leaves the photo untouched — the default, so no key is required to render. */
class PassthroughRemover implements BackgroundRemover {
  readonly name = 'none';
  async remove(buffer: Buffer, mimeType: string): Promise<CutoutResult> {
    return { buffer, mimeType };
  }
}

/**
 * Photoroom's cutout API. Preserves packaging, labels and garment texture
 * better than general-purpose segmentation, which matters for retail and food.
 */
class PhotoroomRemover implements BackgroundRemover {
  readonly name = 'photoroom';
  constructor(private apiKey: string) {}

  async remove(buffer: Buffer, mimeType: string): Promise<CutoutResult> {
    const form = new FormData();
    form.append('image_file', new Blob([new Uint8Array(buffer)], { type: mimeType }), 'product.png');
    form.append('format', 'png');

    const res = await fetch('https://sdk.photoroom.com/v1/segment', {
      method: 'POST',
      headers: { 'x-api-key': this.apiKey },
      body: form,
    });

    if (!res.ok) {
      // A failed cutout should degrade to the original photo, not kill the
      // poster — the customer still gets something usable.
      const detail = await res.text().catch(() => '');
      console.warn(`Photoroom cutout failed (${res.status}): ${detail.slice(0, 200)}`);
      return { buffer, mimeType };
    }

    return { buffer: Buffer.from(await res.arrayBuffer()), mimeType: 'image/png' };
  }
}

let cached: BackgroundRemover | undefined;

export function getBackgroundRemover(): BackgroundRemover {
  if (cached) return cached;

  if (env.BACKGROUND_REMOVAL === 'photoroom') {
    if (!env.PHOTOROOM_API_KEY) {
      console.warn('⚠️  BACKGROUND_REMOVAL=photoroom but PHOTOROOM_API_KEY is unset — skipping cutouts.');
      cached = new PassthroughRemover();
    } else {
      cached = new PhotoroomRemover(env.PHOTOROOM_API_KEY);
    }
  } else {
    cached = new PassthroughRemover();
  }

  return cached;
}
