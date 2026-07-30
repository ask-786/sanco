import { chromium, Browser } from 'playwright';
import { env } from '../../config/env';

let browserPromise: Promise<Browser> | undefined;

/**
 * A single shared Chromium instance. Launching a browser costs ~300ms, which
 * would dominate render time if paid per poster, so it is started once and
 * reused; each render gets its own isolated context.
 */
export async function getBrowser(): Promise<Browser> {
  if (!browserPromise) {
    browserPromise = chromium.launch({
      executablePath: env.CHROMIUM_EXECUTABLE_PATH || undefined,
      args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none'],
    });

    // A crashed browser must not poison every later render.
    browserPromise.then(
      (browser) => browser.on('disconnected', () => { browserPromise = undefined; }),
      () => { browserPromise = undefined; },
    );
  }
  return browserPromise;
}

export async function closeBrowser(): Promise<void> {
  const pending = browserPromise;
  browserPromise = undefined;
  if (pending) {
    const browser = await pending.catch(() => undefined);
    await browser?.close().catch(() => undefined);
  }
}

/**
 * Screenshots `html` at exactly `width` × `height`.
 *
 * `deviceScaleFactor` renders above the nominal canvas size for print output
 * without the layout spec having to know about it.
 */
export async function renderHtmlToPng(
  html: string,
  { width, height, scale = 1 }: { width: number; height: number; scale?: number },
): Promise<Buffer> {
  const browser = await getBrowser();
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: scale,
  });

  try {
    const page = await context.newPage();
    // The document is fully self-contained (fonts and images are data URIs),
    // so nothing should hit the network; `load` is enough and can't hang.
    await page.setContent(html, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    // Give the auto-fit pass, which runs on load, a frame to settle.
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => resolve(null))));

    return await page.screenshot({ type: 'png', clip: { x: 0, y: 0, width, height } });
  } finally {
    await context.close();
  }
}
