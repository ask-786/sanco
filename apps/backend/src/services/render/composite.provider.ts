import sharp from 'sharp';
import { env } from '../../config/env';
import {
  GenerateImageRequest,
  GenerateImageResult,
  ImageProvider,
  PermanentProviderError,
  TransientProviderError,
} from '../ai/types';
import { storage } from '../storage';
import { getBackgroundRemover } from './background-removal';
import { renderHtmlToPng } from './browser';
import { compileHtml } from './html';
import {
  ImageSlot,
  LayoutSpec,
  parseLayoutSpec,
  selectPlates,
  Slot,
  visibleSlots,
} from './layout';

/** Everything a composite render needs beyond a prompt. */
export interface CompositeJob {
  layoutSpec: unknown;
  /** Text values keyed by slot key. */
  values: Record<string, string>;
  /** Storage URL of the customer's product photo, when they supplied one. */
  productImageUrl?: string | null;
  logoUrl?: string | null;
  brand: { primary?: string | null; secondary?: string | null };
}

/** Normalises any source image to PNG and caps its size for the renderer. */
async function toPng(buffer: Buffer, maxEdge = 2048): Promise<{ buffer: Buffer; mimeType: string }> {
  const out = await sharp(buffer)
    .rotate()
    .resize(maxEdge, maxEdge, { fit: 'inside', withoutEnlargement: true })
    .png()
    .toBuffer();
  return { buffer: out, mimeType: 'image/png' };
}

async function loadPlate(url: string): Promise<{ buffer: Buffer; mimeType: string }> {
  try {
    return await toPng(await storage.readByUrl(url), 4096);
  } catch (err) {
    throw new PermanentProviderError(
      `Template plate "${url}" could not be loaded. Re-upload it in the admin template editor.`,
      err,
    );
  }
}

/**
 * Renders a poster by compositing the customer's data onto the designer's
 * plates.
 *
 * Unlike the generative providers, text here is drawn by a real layout engine,
 * so prices, dates and phone numbers are exact by construction rather than
 * accurate ~94% of the time. Cost per poster is effectively zero.
 */
export class CompositeProvider implements ImageProvider {
  readonly name = 'composite';

  async generate(req: GenerateImageRequest): Promise<GenerateImageResult> {
    if (!req.composite) {
      throw new PermanentProviderError(
        'This template is set to COMPOSITE rendering but has no layout spec attached.',
      );
    }

    const job = req.composite;
    let spec: LayoutSpec;
    try {
      spec = parseLayoutSpec(job.layoutSpec);
    } catch (err) {
      throw new PermanentProviderError(
        `Template layout spec is invalid: ${err instanceof Error ? err.message : String(err)}`,
        err,
      );
    }

    const hasProduct = Boolean(job.productImageUrl);
    const plateSet = selectPlates(spec, hasProduct);
    const slots = visibleSlots(spec, hasProduct);

    const [background, foreground] = await Promise.all([
      loadPlate(plateSet.background),
      plateSet.foreground ? loadPlate(plateSet.foreground) : Promise.resolve(undefined),
    ]);

    const images = await this.loadSlotImages(slots, job);

    const html = await compileHtml({
      spec,
      slots,
      values: job.values,
      images,
      plates: { background, foreground },
      brand: job.brand,
    });

    let buffer: Buffer;
    try {
      buffer = await renderHtmlToPng(html, {
        width: spec.canvas.width,
        height: spec.canvas.height,
        scale: env.RENDER_SCALE,
      });
    } catch (err) {
      // Browser crashes and timeouts are worth another attempt.
      throw new TransientProviderError(
        `Poster render failed: ${err instanceof Error ? err.message : String(err)}`,
        err,
      );
    }

    return { buffer, mimeType: 'image/png', model: 'composite-renderer', costCents: 0 };
  }

  /** Resolves image and logo slots to bytes, applying cutouts where asked. */
  private async loadSlotImages(
    slots: Slot[],
    job: CompositeJob,
  ): Promise<Map<string, { buffer: Buffer; mimeType: string }>> {
    const images = new Map<string, { buffer: Buffer; mimeType: string }>();

    await Promise.all(
      slots.map(async (slot) => {
        const url = slot.kind === 'logo' ? job.logoUrl : slot.kind === 'image' ? job.productImageUrl : null;
        if (!url) return;

        try {
          let raw = await storage.readByUrl(url);

          if (slot.kind === 'image' && (slot as ImageSlot).removeBackground) {
            const cutout = await getBackgroundRemover().remove(raw, 'image/png');
            raw = cutout.buffer;
          }

          images.set(slot.key, await toPng(raw));
        } catch (err) {
          // A missing logo shouldn't sink the poster; the slot renders empty.
          console.warn(
            `Slot "${slot.key}" image could not be loaded:`,
            err instanceof Error ? err.message : err,
          );
        }
      }),
    );

    return images;
  }
}
