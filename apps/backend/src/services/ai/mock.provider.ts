import sharp, { type OverlayOptions } from 'sharp';
import {
  GenerateImageRequest,
  GenerateImageResult,
  ImageProvider,
} from './types';

/**
 * Renders a real poster-shaped PNG locally, with no API key and no cost, so
 * the full pipeline (upload → queue → storage → download) can be exercised in
 * development and CI. It composites the product photo and draws the prompt
 * text with sharp, so a broken layout is visible rather than silently mocked.
 */
export class MockImageProvider implements ImageProvider {
  readonly name = 'mock';

  async generate(req: GenerateImageRequest): Promise<GenerateImageResult> {
    const { width, height } = dimensionsFor(req.aspectRatio);
    const product = req.references.find((r) => r.role === 'product');

    const base = sharp({
      create: {
        width,
        height,
        channels: 4,
        background: { r: 24, g: 24, b: 37, alpha: 1 },
      },
    });

    const layers: OverlayOptions[] = [];

    if (product) {
      // Sit the product photo in the upper two-thirds, like a real poster hero.
      const heroHeight = Math.round(height * 0.6);
      const hero = await sharp(product.buffer)
        .resize(width, heroHeight, { fit: 'cover' })
        .toBuffer();
      layers.push({ input: hero, top: 0, left: 0 });
    }

    layers.push({ input: Buffer.from(textOverlaySvg(req, width, height)), top: 0, left: 0 });

    const buffer = await base.composite(layers).png().toBuffer();

    return { buffer, mimeType: 'image/png', model: 'mock-renderer', costCents: 0 };
  }
}

function dimensionsFor(aspectRatio: string): { width: number; height: number } {
  const [w, h] = aspectRatio.split(':').map(Number);
  if (!w || !h) return { width: 1024, height: 1024 };
  const scale = 1024 / Math.max(w, h);
  return { width: Math.round(w * scale), height: Math.round(h * scale) };
}

function escapeXml(value: string): string {
  return value.replace(/[<>&'"]/g, (c) =>
    ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c]!,
  );
}

/** Wraps text to a rough character budget so long prompts stay on the canvas. */
function wrap(text: string, charsPerLine: number, maxLines: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    if ((current + ' ' + word).trim().length > charsPerLine) {
      lines.push(current.trim());
      current = word;
      if (lines.length === maxLines) break;
    } else {
      current = `${current} ${word}`;
    }
  }
  if (lines.length < maxLines && current.trim()) lines.push(current.trim());
  return lines;
}

function textOverlaySvg(req: GenerateImageRequest, width: number, height: number): string {
  const bodyTop = Math.round(height * 0.62);
  const lines = wrap(req.prompt.replace(/\s+/g, ' '), 52, 8);

  const body = lines
    .map((line, i) => `<text x="56" y="${bodyTop + 60 + i * 34}" class="body">${escapeXml(line)}</text>`)
    .join('\n    ');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
    <style>
      .badge { font: 600 22px sans-serif; fill: #a5b4fc; letter-spacing: 3px; }
      .title { font: 700 44px sans-serif; fill: #ffffff; }
      .body  { font: 400 22px sans-serif; fill: #cbd5e1; }
      .foot  { font: 500 20px sans-serif; fill: #818cf8; }
    </style>
    <rect x="0" y="${bodyTop - 40}" width="${width}" height="${height - bodyTop + 40}" fill="#181825"/>
    <rect x="0" y="${bodyTop - 44}" width="${width}" height="4" fill="#6366f1"/>
    <text x="56" y="${bodyTop}" class="badge">MOCK PREVIEW</text>
    <text x="56" y="${bodyTop + 44}" class="title">Poster preview</text>
    ${body}
    <text x="56" y="${height - 40}" class="foot">Set IMAGE_PROVIDER=gemini or openai to generate for real</text>
  </svg>`;
}
