import fs from 'fs/promises';
import path from 'path';

const FONT_DIR = path.join(__dirname, '../../../assets/fonts');

const MIME_BY_EXT: Record<string, string> = {
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
};

/**
 * Weight suffixes recognised in font filenames, longest first so `SemiBold`
 * wins over `Bold`.
 */
const WEIGHTS: Array<[string, number]> = [
  ['extralight', 200], ['extrabold', 800], ['semibold', 600],
  ['thin', 100], ['light', 300], ['regular', 400], ['medium', 500],
  ['bold', 700], ['black', 900],
];

let cachedCss: string | undefined;

/**
 * Builds `@font-face` rules for every font in `assets/fonts`, embedded as data
 * URIs.
 *
 * Self-hosting matters here: rendering runs in a container with no network
 * access to Google Fonts, and a silently substituted fallback font would shift
 * every poster's typography without failing the render.
 *
 * Filenames drive the family and weight: `Poppins-SemiBold.woff2` becomes
 * family "Poppins" at weight 600. Italic is detected from an `Italic` suffix.
 */
export async function getFontFaceCss(): Promise<string> {
  if (cachedCss !== undefined) return cachedCss;

  let entries: string[];
  try {
    entries = await fs.readdir(FONT_DIR);
  } catch {
    console.warn(
      `⚠️  No font directory at ${FONT_DIR} — posters will fall back to system fonts. ` +
        'Drop .woff2 files there (e.g. Poppins-Bold.woff2) for consistent typography.',
    );
    cachedCss = '';
    return cachedCss;
  }

  const faces: string[] = [];

  for (const entry of entries) {
    const ext = path.extname(entry).toLowerCase();
    const mime = MIME_BY_EXT[ext];
    if (!mime) continue;

    const stem = path.basename(entry, ext);
    const [rawFamily, rawStyle = ''] = stem.split('-');
    const style = rawStyle.toLowerCase();

    const family = rawFamily.replace(/([a-z])([A-Z])/g, '$1 $2');
    const weight = WEIGHTS.find(([name]) => style.includes(name))?.[1] ?? 400;
    const italic = style.includes('italic');

    const data = await fs.readFile(path.join(FONT_DIR, entry));
    faces.push(
      `@font-face{font-family:"${family}";font-weight:${weight};` +
        `font-style:${italic ? 'italic' : 'normal'};font-display:block;` +
        `src:url(data:${mime};base64,${data.toString('base64')}) format("${ext.slice(1)}")}`,
    );
  }

  cachedCss = faces.join('\n');
  return cachedCss;
}

/** Test hook — clears the memoised CSS after fonts change on disk. */
export function clearFontCache(): void {
  cachedCss = undefined;
}
