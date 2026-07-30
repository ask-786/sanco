import { z } from 'zod';

/**
 * A template's layout specification: the geometry that turns an uploaded
 * design plate into a fillable poster.
 *
 * Slots are the single source of truth — the same definition drives the
 * customer-facing form and the renderer, so the two can never drift apart.
 */

/** Position and size as fractions of the canvas (0–1), so one spec renders at any output size. */
const boxSchema = z.object({
  x: z.number().min(-0.5).max(1.5),
  y: z.number().min(-0.5).max(1.5),
  w: z.number().min(0).max(2),
  h: z.number().min(0).max(2),
});

export type Box = z.infer<typeof boxSchema>;

/**
 * Colours may be literal (`#E74C3C`) or bound to the customer's brand kit
 * (`@brand.primary`), so one template restyles itself per business.
 */
const colorSchema = z.string().regex(
  /^(#[0-9a-fA-F]{3,8}|@brand\.(primary|secondary)|transparent|rgba?\([\d\s.,%]+\))$/,
  'Expected a hex colour, rgb()/rgba(), "transparent", or @brand.primary / @brand.secondary',
);

const textStyleSchema = z.object({
  fontFamily: z.string().default('Inter'),
  weight: z.number().int().min(100).max(900).default(600),
  /** Starting size in canvas pixels; shrinks toward minSize until the text fits. */
  size: z.number().positive().default(48),
  minSize: z.number().positive().optional(),
  lineHeight: z.number().positive().default(1.15),
  letterSpacing: z.number().default(0),
  color: colorSchema.default('#FFFFFF'),
  align: z.enum(['left', 'center', 'right']).default('left'),
  valign: z.enum(['top', 'middle', 'bottom']).default('top'),
  maxLines: z.number().int().positive().default(3),
  uppercase: z.boolean().default(false),
  italic: z.boolean().default(false),
  /** Outline, for text that has to stay legible over busy photography. */
  stroke: z.object({ color: colorSchema, width: z.number().positive() }).optional(),
  shadow: z.boolean().default(false),
});

export type TextStyle = z.infer<typeof textStyleSchema>;

const baseSlot = {
  key: z.string().regex(/^\w+$/, 'Slot keys must be alphanumeric/underscore'),
  label: z.string(),
  required: z.boolean().default(false),
  placeholder: z.string().optional(),
  box: boxSchema,
  /** Higher renders on top. Text defaults above imagery. */
  zIndex: z.number().int().optional(),
  rotation: z.number().default(0),
};

const textSlotSchema = z.object({
  ...baseSlot,
  kind: z.literal('text'),
  multiline: z.boolean().default(false),
  style: textStyleSchema.default({}),
});

const imageSlotSchema = z.object({
  ...baseSlot,
  kind: z.literal('image'),
  fit: z.enum(['cover', 'contain']).default('cover'),
  mask: z.enum(['none', 'circle', 'rounded', 'squircle']).default('none'),
  cornerRadius: z.number().min(0).default(24),
  /** Cut the subject out of its background before placing it. */
  removeBackground: z.boolean().default(false),
  shadow: z.boolean().default(false),
  /** Ring around the image, in canvas pixels. */
  border: z.object({ color: colorSchema, width: z.number().positive() }).optional(),
});

const logoSlotSchema = z.object({
  ...baseSlot,
  kind: z.literal('logo'),
  fit: z.enum(['cover', 'contain']).default('contain'),
});

const shapeSlotSchema = z.object({
  ...baseSlot,
  kind: z.literal('shape'),
  fill: colorSchema.default('@brand.primary'),
  cornerRadius: z.number().min(0).default(0),
  opacity: z.number().min(0).max(1).default(1),
});

export const slotSchema = z.discriminatedUnion('kind', [
  textSlotSchema,
  imageSlotSchema,
  logoSlotSchema,
  shapeSlotSchema,
]);

export type Slot = z.infer<typeof slotSchema>;
export type TextSlot = z.infer<typeof textSlotSchema>;
export type ImageSlot = z.infer<typeof imageSlotSchema>;
export type LogoSlot = z.infer<typeof logoSlotSchema>;
export type ShapeSlot = z.infer<typeof shapeSlotSchema>;

/**
 * A pair of design plates. `background` sits behind the slots and
 * `foreground` in front of imagery, so a product photo can be composited
 * *inside* the design rather than pasted flat on top of it.
 */
const plateSetSchema = z.object({
  background: z.string().min(1),
  foreground: z.string().optional(),
});

export type PlateSet = z.infer<typeof plateSetSchema>;

export const layoutSpecSchema = z.object({
  canvas: z.object({
    width: z.number().int().positive().default(1080),
    height: z.number().int().positive().default(1350),
  }),
  /**
   * Alternate plates for the optional-product-photo case. When the customer
   * supplies no photo, `withoutProduct` is used and image slots are dropped —
   * the designer controls exactly how that version looks.
   */
  plates: z.object({
    withProduct: plateSetSchema,
    withoutProduct: plateSetSchema.optional(),
  }),
  slots: z.array(slotSchema),
  /**
   * Slots to omit when rendering the no-photo variant, typically the image
   * slot plus anything the alternate plate already draws.
   */
  slotsHiddenWithoutProduct: z.array(z.string()).default([]),
  /** Fallback for text colours that resolve to a brand colour the customer hasn't set. */
  brandFallback: z
    .object({ primary: z.string().default('#6366F1'), secondary: z.string().default('#F59E0B') })
    .default({}),
});

export type LayoutSpec = z.infer<typeof layoutSpecSchema>;

/** Parses and validates a layout spec loaded from the database. */
export function parseLayoutSpec(raw: unknown): LayoutSpec {
  return layoutSpecSchema.parse(raw);
}

/**
 * Derives the customer-facing form fields from the slots, so the admin only
 * ever authors the layout and the form follows automatically.
 */
export function slotsToConfigurableFields(spec: LayoutSpec) {
  return {
    fields: spec.slots
      .filter((slot) => slot.kind !== 'shape')
      .map((slot) => ({
        key: slot.key,
        label: slot.label,
        type: slot.kind === 'text'
          ? ((slot as TextSlot).multiline ? 'textarea' : 'text')
          : 'image',
        required: slot.required,
        placeholder: slot.placeholder,
      })),
  };
}

/**
 * Picks the plate set for this render. Falls back to the with-product plates
 * when the designer hasn't supplied an alternate, so a half-configured
 * template still renders instead of throwing.
 */
export function selectPlates(spec: LayoutSpec, hasProductImage: boolean): PlateSet {
  if (hasProductImage) return spec.plates.withProduct;
  return spec.plates.withoutProduct ?? spec.plates.withProduct;
}

/** The slots that should actually be drawn for this render. */
export function visibleSlots(spec: LayoutSpec, hasProductImage: boolean): Slot[] {
  if (hasProductImage) return spec.slots;
  const hidden = new Set(spec.slotsHiddenWithoutProduct);
  return spec.slots.filter((slot) => {
    if (hidden.has(slot.key)) return false;
    // An image slot with nothing to show would render as an empty hole.
    return slot.kind !== 'image';
  });
}

/** Resolves `@brand.*` references against the customer's brand kit. */
export function resolveColor(
  color: string,
  brand: { primary?: string | null; secondary?: string | null },
  fallback: { primary: string; secondary: string },
): string {
  if (color === '@brand.primary') return brand.primary || fallback.primary;
  if (color === '@brand.secondary') return brand.secondary || fallback.secondary;
  return color;
}
