import { Response } from 'express';
import sharp from 'sharp';
import { prisma } from '../db/prisma';
import { AuthRequest } from '../middleware/auth';
import { ApiResponse } from '../types';
import { storage } from '../services/storage';
import { getCompositeProvider } from '../services/ai';
import {
  layoutSpecSchema,
  parseLayoutSpec,
  slotsToConfigurableFields,
} from '../services/render/layout';

/**
 * Accepts a design plate (background or foreground artwork) and returns its
 * URL plus dimensions, so the slot editor can size its canvas correctly.
 */
export const uploadPlate = async (
  req: AuthRequest & { file?: Express.Multer.File },
  res: Response<ApiResponse>,
) => {
  if (!req.file) {
    return res.status(400).json({ success: false, message: 'No file uploaded' });
  }

  const source = await storage.readByUrl(`/uploads/${req.file.filename}`);
  const meta = await sharp(source).metadata();

  // Plates are stored as PNG so foreground transparency always survives.
  const png = await sharp(source).rotate().png().toBuffer();
  const stored = await storage.save(png, {
    prefix: 'plates',
    extension: 'png',
    contentType: 'image/png',
  });

  return res.status(201).json({
    success: true,
    data: { url: stored.url, width: meta.width ?? null, height: meta.height ?? null },
  });
};

/**
 * Creates a composite template from a layout spec.
 *
 * `configurableFields` is derived from the spec's slots rather than accepted
 * from the client, which is what keeps the customer form and the renderer from
 * ever disagreeing about a template.
 */
export const createTemplate = async (req: AuthRequest, res: Response<ApiResponse>) => {
  const parsed = layoutSpecSchema.safeParse(req.body.layoutSpec);
  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      message: 'Invalid layout spec',
      errors: fieldErrors(parsed.error.issues),
    });
  }

  const spec = parsed.data;
  const { categoryId, name, description, thumbnailUrl, tags, productImageMode, sortOrder } = req.body;

  if (!categoryId || !name) {
    return res.status(400).json({ success: false, message: 'categoryId and name are required' });
  }

  const specError = validateSpecConsistency(spec, productImageMode ?? 'OPTIONAL');
  if (specError) {
    return res.status(400).json({ success: false, message: specError });
  }

  const template = await prisma.posterTemplate.create({
    data: {
      categoryId,
      name,
      description,
      thumbnailUrl,
      tags: Array.isArray(tags) ? tags : [],
      renderMode: 'COMPOSITE',
      productImageMode: productImageMode ?? 'OPTIONAL',
      layoutSpec: spec as object,
      configurableFields: slotsToConfigurableFields(spec),
      aspectRatio: `${spec.canvas.width}:${spec.canvas.height}`,
      // Composite templates don't call a model, but the column is required and
      // the text is a useful starting point if the template is later switched
      // to GENERATIVE.
      basePrompt: req.body.basePrompt ?? `Poster layout "${name}"`,
      sortOrder: sortOrder ?? 0,
    },
  });

  return res.status(201).json({ success: true, data: template });
};

export const updateTemplate = async (req: AuthRequest, res: Response<ApiResponse>) => {
  const { id } = req.params;

  const existing = await prisma.posterTemplate.findUnique({ where: { id } });
  if (!existing) {
    return res.status(404).json({ success: false, message: 'Template not found' });
  }

  const data: Record<string, unknown> = {};
  for (const key of ['name', 'description', 'thumbnailUrl', 'isActive', 'sortOrder', 'basePrompt', 'categoryId'] as const) {
    if (req.body[key] !== undefined) data[key] = req.body[key];
  }
  if (Array.isArray(req.body.tags)) data.tags = req.body.tags;
  if (req.body.productImageMode) data.productImageMode = req.body.productImageMode;

  if (req.body.layoutSpec !== undefined) {
    const parsed = layoutSpecSchema.safeParse(req.body.layoutSpec);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: 'Invalid layout spec',
        errors: fieldErrors(parsed.error.issues),
      });
    }

    const mode = (req.body.productImageMode ?? existing.productImageMode) as string;
    const specError = validateSpecConsistency(parsed.data, mode);
    if (specError) {
      return res.status(400).json({ success: false, message: specError });
    }

    data.layoutSpec = parsed.data as object;
    data.configurableFields = slotsToConfigurableFields(parsed.data);
    data.aspectRatio = `${parsed.data.canvas.width}:${parsed.data.canvas.height}`;
  }

  const template = await prisma.posterTemplate.update({ where: { id }, data });
  return res.json({ success: true, data: template });
};

export const listTemplates = async (_req: AuthRequest, res: Response<ApiResponse>) => {
  const templates = await prisma.posterTemplate.findMany({
    include: { category: { select: { id: true, name: true, slug: true } }, _count: { select: { generations: true } } },
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
  });
  return res.json({ success: true, data: templates });
};

/**
 * Soft-deletes by deactivating. Generations reference templates, and a
 * customer's poster history must not break because a template was retired.
 */
export const deactivateTemplate = async (req: AuthRequest, res: Response<ApiResponse>) => {
  const { id } = req.params;
  const existing = await prisma.posterTemplate.findUnique({ where: { id } });
  if (!existing) {
    return res.status(404).json({ success: false, message: 'Template not found' });
  }

  const template = await prisma.posterTemplate.update({ where: { id }, data: { isActive: false } });
  return res.json({ success: true, data: template });
};

/**
 * Renders a layout spec with sample values and streams back the PNG, without
 * saving anything.
 *
 * This is what makes the slot editor usable: the designer sees the real render
 * — real fonts, real auto-fit, real plate compositing — while dragging boxes,
 * instead of guessing from an approximation.
 */
export const previewTemplate = async (req: AuthRequest, res: Response) => {
  const parsed = layoutSpecSchema.safeParse(req.body.layoutSpec);
  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      message: 'Invalid layout spec',
      errors: fieldErrors(parsed.error.issues),
    });
  }

  const spec = parsed.data;
  const values: Record<string, string> = { ...(req.body.values ?? {}) };

  // Fall back to each slot's placeholder so an empty editor still previews.
  for (const slot of spec.slots) {
    if (slot.kind !== 'shape' && !values[slot.key]) {
      values[slot.key] = slot.placeholder ?? slot.label;
    }
  }

  try {
    const result = await getCompositeProvider().generate({
      prompt: '',
      aspectRatio: `${spec.canvas.width}:${spec.canvas.height}`,
      references: [],
      composite: {
        layoutSpec: spec,
        values,
        // Lets the editor preview both the with-photo and no-photo plates.
        productImageUrl: req.body.productImageUrl ?? null,
        logoUrl: req.body.logoUrl ?? null,
        brand: req.body.brand ?? {},
      },
    });

    res.setHeader('Content-Type', result.mimeType);
    res.setHeader('Cache-Control', 'no-store');
    return res.send(result.buffer);
  } catch (err) {
    return res.status(422).json({
      success: false,
      message: err instanceof Error ? err.message : 'Preview render failed',
    });
  }
};

/**
 * Catches spec/mode combinations that would render a broken poster, at author
 * time rather than in front of a paying customer.
 */
function validateSpecConsistency(
  spec: ReturnType<typeof parseLayoutSpec>,
  productImageMode: string,
): string | null {
  const imageSlots = spec.slots.filter((s) => s.kind === 'image');

  if (productImageMode === 'NONE' && imageSlots.length > 0) {
    return 'productImageMode is NONE but the layout has an image slot. Remove the slot or change the mode.';
  }
  if (productImageMode !== 'NONE' && imageSlots.length === 0) {
    return `productImageMode is ${productImageMode} but the layout has no image slot to place the photo in.`;
  }
  if (productImageMode === 'OPTIONAL' && !spec.plates.withoutProduct) {
    return 'productImageMode is OPTIONAL, so plates.withoutProduct is required — upload the alternate plate for the no-photo version.';
  }

  const keys = spec.slots.map((s) => s.key);
  const duplicate = keys.find((key, i) => keys.indexOf(key) !== i);
  if (duplicate) return `Duplicate slot key "${duplicate}".`;

  const unknown = spec.slotsHiddenWithoutProduct.filter((key) => !keys.includes(key));
  if (unknown.length > 0) {
    return `slotsHiddenWithoutProduct references unknown slot(s): ${unknown.join(', ')}.`;
  }

  return null;
}

function fieldErrors(issues: Array<{ path: (string | number)[]; message: string }>) {
  const errors: Record<string, string[]> = {};
  for (const issue of issues) {
    const key = issue.path.join('.') || '_';
    (errors[key] ??= []).push(issue.message);
  }
  return errors;
}
