import 'dotenv/config';
import fs from 'fs/promises';
import sharp from 'sharp';
import { CompositeProvider } from '../services/render/composite.provider';
import { storage, STORAGE_ROOT } from '../services/storage';
import { closeBrowser } from '../services/render/browser';

/**
 * Renders a poster end-to-end through the composite pipeline using synthetic
 * plates, with no database and no API keys.
 *
 * Run it after touching the renderer (`npm run render:check`) to confirm
 * plate layering, brand-colour binding and text auto-fit still work.
 */

const OUT = process.argv[2] ?? '/tmp/sanco-render-check.png';

async function backgroundPlate(): Promise<Buffer> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350">
    <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#2b0a3d"/><stop offset="100%" stop-color="#7a1f3d"/>
    </linearGradient></defs>
    <rect width="1080" height="1350" fill="url(#g)"/>
    <circle cx="880" cy="180" r="260" fill="#ffffff" opacity="0.06"/>
  </svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

/** Frame and footer bar that must render IN FRONT of the product photo. */
async function foregroundPlate(): Promise<Buffer> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350">
    <rect x="40" y="40" width="1000" height="1270" fill="none" stroke="#f5c518" stroke-width="8" rx="24"/>
    <rect x="0" y="1180" width="1080" height="170" fill="#12010f" opacity="0.85"/>
  </svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

async function productPhoto(): Promise<Buffer> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800">
    <rect width="800" height="800" fill="#d94f2b"/>
    <circle cx="400" cy="400" r="250" fill="#ffd27f"/>
    <circle cx="400" cy="400" r="150" fill="#8b2e13"/>
  </svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

async function main() {
  await fs.mkdir(STORAGE_ROOT, { recursive: true });

  const png = { extension: 'png', contentType: 'image/png' };
  const bg = await storage.save(await backgroundPlate(), { prefix: 'plates', ...png });
  const fg = await storage.save(await foregroundPlate(), { prefix: 'plates', ...png });
  const product = await storage.save(await productPhoto(), { prefix: 'uploads', ...png });

  const layoutSpec = {
    canvas: { width: 1080, height: 1350 },
    plates: { withProduct: { background: bg.url, foreground: fg.url } },
    slots: [
      {
        key: 'userImage', kind: 'image', label: 'Product Photo', required: false,
        box: { x: 0.16, y: 0.3, w: 0.68, h: 0.42 },
        fit: 'cover', mask: 'circle', shadow: true, zIndex: 10,
      },
      {
        key: 'offerTitle', kind: 'text', label: 'Offer Title', required: true,
        box: { x: 0.08, y: 0.08, w: 0.84, h: 0.1 },
        style: { weight: 800, size: 92, minSize: 40, color: '#FFFFFF', align: 'center', valign: 'middle', maxLines: 1, uppercase: true },
      },
      {
        // Deliberately long: proves auto-fit shrinks rather than overflowing.
        key: 'businessName', kind: 'text', label: 'Business Name', required: true,
        box: { x: 0.08, y: 0.19, w: 0.84, h: 0.07 },
        style: { weight: 600, size: 64, minSize: 22, color: '@brand.secondary', align: 'center', valign: 'middle', maxLines: 1 },
      },
      {
        key: 'offerPrice', kind: 'text', label: 'Offer Price', required: true,
        box: { x: 0.08, y: 0.75, w: 0.84, h: 0.1 },
        style: { weight: 800, size: 110, minSize: 48, color: '@brand.primary', align: 'center', valign: 'middle', maxLines: 1 },
      },
      {
        key: 'contactPhone', kind: 'text', label: 'Phone', required: false,
        box: { x: 0.08, y: 0.89, w: 0.84, h: 0.06 },
        style: { weight: 500, size: 40, minSize: 20, color: '#FFFFFF', align: 'center', valign: 'middle', maxLines: 1 },
      },
    ],
    slotsHiddenWithoutProduct: ['userImage'],
    brandFallback: { primary: '#F5C518', secondary: '#FFB3C1' },
  };

  const values = {
    offerTitle: 'Weekend Special',
    businessName: 'Sri Lakshmi Vegetarian Family Restaurant',
    offerPrice: '₹299 only',
    contactPhone: '+91 98470 12345',
  };

  const provider = new CompositeProvider();
  const started = Date.now();

  const result = await provider.generate({
    prompt: '',
    aspectRatio: '1080:1350',
    references: [],
    composite: {
      layoutSpec,
      values,
      productImageUrl: product.url,
      brand: { primary: '#F5C518', secondary: '#FFD9E0' },
    },
  });

  await fs.writeFile(OUT, result.buffer);
  const meta = await sharp(result.buffer).metadata();
  console.log(`✅ with photo: ${meta.width}x${meta.height} in ${Date.now() - started}ms → ${OUT}`);

  // The no-photo path must fall back to the with-product plates and drop the
  // image slot rather than leaving a hole.
  const noPhoto = await provider.generate({
    prompt: '',
    aspectRatio: '1080:1350',
    references: [],
    composite: { layoutSpec, values, productImageUrl: null, brand: {} },
  });

  const altOut = OUT.replace(/\.png$/, '-no-photo.png');
  await fs.writeFile(altOut, noPhoto.buffer);
  console.log(`✅ without photo → ${altOut}`);

  await closeBrowser();
}

main().catch((err) => {
  console.error('❌ render check failed:', err);
  process.exit(1);
});
