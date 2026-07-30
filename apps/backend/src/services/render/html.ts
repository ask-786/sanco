import { getFontFaceCss } from './fonts';
import {
  ImageSlot,
  LayoutSpec,
  LogoSlot,
  resolveColor,
  ShapeSlot,
  Slot,
  TextSlot,
} from './layout';

export interface RenderInputs {
  spec: LayoutSpec;
  slots: Slot[];
  /** Text values keyed by slot key. */
  values: Record<string, string>;
  /** Decoded image bytes keyed by slot key. */
  images: Map<string, { buffer: Buffer; mimeType: string }>;
  plates: { background: { buffer: Buffer; mimeType: string }; foreground?: { buffer: Buffer; mimeType: string } };
  brand: { primary?: string | null; secondary?: string | null };
}

function dataUri(image: { buffer: Buffer; mimeType: string }): string {
  return `data:${image.mimeType};base64,${image.buffer.toString('base64')}`;
}

function escapeHtml(value: string): string {
  return value.replace(/[<>&"']/g, (c) =>
    ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' })[c]!,
  );
}

/**
 * Quotes a font family for use inside a `style="..."` attribute.
 *
 * Single quotes are mandatory here: a double-quoted family name would close
 * the style attribute early and silently drop every declaration after it.
 */
function cssFontFamily(family: string): string {
  return `'${family.replace(/['"\\;{}]/g, '')}'`;
}

/** Percentage geometry, so the document scales with the viewport. */
function boxCss(slot: Slot): string {
  const { x, y, w, h } = slot.box;
  const rotate = slot.rotation ? `transform:rotate(${slot.rotation}deg);` : '';
  return (
    `position:absolute;left:${x * 100}%;top:${y * 100}%;` +
    `width:${w * 100}%;height:${h * 100}%;${rotate}`
  );
}

function maskCss(slot: ImageSlot): string {
  switch (slot.mask) {
    case 'circle':
      return 'border-radius:50%;';
    case 'rounded':
      return `border-radius:${slot.cornerRadius}px;`;
    case 'squircle':
      return 'border-radius:30%;';
    default:
      return '';
  }
}

function renderTextSlot(slot: TextSlot, inputs: RenderInputs): string {
  const raw = inputs.values[slot.key];
  if (!raw?.trim()) return '';

  const s = slot.style;
  const text = s.uppercase ? raw.toUpperCase() : raw;
  const color = resolveColor(s.color, inputs.brand, inputs.spec.brandFallback);
  const justify = { left: 'flex-start', center: 'center', right: 'flex-end' }[s.align];
  const alignItems = { top: 'flex-start', middle: 'center', bottom: 'flex-end' }[s.valign];

  const stroke = s.stroke
    ? `-webkit-text-stroke:${s.stroke.width}px ${resolveColor(s.stroke.color, inputs.brand, inputs.spec.brandFallback)};` +
      'paint-order:stroke fill;'
    : '';
  const shadow = s.shadow ? 'text-shadow:0 2px 12px rgba(0,0,0,.45);' : '';

  const inner =
    `font-family:${cssFontFamily(s.fontFamily)},system-ui,sans-serif;font-weight:${s.weight};` +
    `font-style:${s.italic ? 'italic' : 'normal'};font-size:${s.size}px;` +
    `line-height:${s.lineHeight};letter-spacing:${s.letterSpacing}px;color:${color};` +
    `text-align:${s.align};width:100%;overflow:hidden;display:-webkit-box;` +
    `-webkit-box-orient:vertical;-webkit-line-clamp:${s.maxLines};` +
    `overflow-wrap:break-word;${stroke}${shadow}`;

  return (
    `<div style="${boxCss(slot)}display:flex;justify-content:${justify};align-items:${alignItems};` +
    `z-index:${slot.zIndex ?? 30};">` +
    `<div class="fit" data-max="${s.size}" data-min="${s.minSize ?? Math.round(s.size * 0.5)}" ` +
    `data-lines="${s.maxLines}" data-lh="${s.lineHeight}" ` +
    `style="${inner}">${escapeHtml(text)}</div>` +
    '</div>'
  );
}

function renderImageSlot(slot: ImageSlot | LogoSlot, inputs: RenderInputs): string {
  const image = inputs.images.get(slot.key);
  if (!image) return '';

  const isProduct = slot.kind === 'image';
  const mask = isProduct ? maskCss(slot as ImageSlot) : '';
  const shadow = isProduct && (slot as ImageSlot).shadow
    ? 'filter:drop-shadow(0 18px 34px rgba(0,0,0,.42));'
    : '';
  const border = isProduct && (slot as ImageSlot).border
    ? `border:${(slot as ImageSlot).border!.width}px solid ` +
      `${resolveColor((slot as ImageSlot).border!.color, inputs.brand, inputs.spec.brandFallback)};`
    : '';

  return (
    `<div style="${boxCss(slot)}z-index:${slot.zIndex ?? 10};${shadow}">` +
    `<img src="${dataUri(image)}" style="width:100%;height:100%;object-fit:${slot.fit};` +
    `${mask}${border}display:block;" />` +
    '</div>'
  );
}

function renderShapeSlot(slot: ShapeSlot, inputs: RenderInputs): string {
  const fill = resolveColor(slot.fill, inputs.brand, inputs.spec.brandFallback);
  return (
    `<div style="${boxCss(slot)}background:${fill};border-radius:${slot.cornerRadius}px;` +
    `opacity:${slot.opacity};z-index:${slot.zIndex ?? 5};"></div>`
  );
}

/**
 * Shrinks text to fit its box.
 *
 * Business names vary wildly in length — "Joe's" and "Sri Lakshmi Vegetarian
 * Family Restaurant" go in the same slot — so a fixed font size would either
 * overflow or waste the box. Binary search finds the largest size that fits,
 * in ~9 layout passes per slot.
 *
 * Fitting is judged against `maxLines` as well as the box: a slot declared as
 * one line must actually render on one line. Measuring against box height
 * alone lets a two-line result squeak through whenever the box happens to be
 * tall enough, and the line clamp then silently ellipsizes it.
 */
const AUTOFIT_SCRIPT = `
document.querySelectorAll('.fit').forEach(function (el) {
  var max = parseFloat(el.dataset.max);
  var min = parseFloat(el.dataset.min);
  var lines = parseFloat(el.dataset.lines);
  var lh = parseFloat(el.dataset.lh);
  var parent = el.parentElement;

  // Measuring requires the clamp lifted: a clamped element reports its
  // clipped height, so wrapping would never register as overflow.
  var clamp = el.style.webkitLineClamp;
  el.style.webkitLineClamp = 'unset';

  function fits(size) {
    el.style.fontSize = size + 'px';
    // +1 absorbs the browser's sub-pixel rounding of line-box heights.
    var lineBudget = Math.ceil(lines * lh * size) + 1;
    var budget = Math.min(parent.clientHeight, lineBudget);
    return el.scrollHeight <= budget && el.scrollWidth <= parent.clientWidth + 1;
  }

  if (!fits(max)) {
    var lo = min, hi = max;
    for (var i = 0; i < 9; i++) {
      var mid = (lo + hi) / 2;
      if (fits(mid)) lo = mid; else hi = mid;
    }
    // Text that still overflows at minSize keeps the clamp, so it ellipsizes
    // rather than spilling out of the design.
    el.style.fontSize = lo + 'px';
  }

  el.style.webkitLineClamp = clamp;
});
`;

/**
 * Compiles a layout spec plus customer data into a self-contained HTML
 * document. Fonts and images are inlined as data URIs so the render never
 * touches the network.
 */
export async function compileHtml(inputs: RenderInputs): Promise<string> {
  const { spec, slots, plates } = inputs;
  const fontCss = await getFontFaceCss();

  const body = slots
    .map((slot) => {
      switch (slot.kind) {
        case 'text':
          return renderTextSlot(slot, inputs);
        case 'image':
        case 'logo':
          return renderImageSlot(slot, inputs);
        case 'shape':
          return renderShapeSlot(slot, inputs);
      }
    })
    .join('\n');

  // The foreground plate sits above imagery but below text, so a product photo
  // tucks inside the design while headlines stay readable on top of it.
  const foreground = plates.foreground
    ? `<img src="${dataUri(plates.foreground)}" class="plate" style="z-index:20;" />`
    : '';

  return `<!doctype html>
<html><head><meta charset="utf-8"><style>
${fontCss}
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:${spec.canvas.width}px;height:${spec.canvas.height}px;overflow:hidden}
body{position:relative;background:#000;-webkit-font-smoothing:antialiased;text-rendering:geometricPrecision}
.plate{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block}
</style></head>
<body>
<img src="${dataUri(plates.background)}" class="plate" style="z-index:0;" />
${body}
${foreground}
<script>${AUTOFIT_SCRIPT}</script>
</body></html>`;
}
