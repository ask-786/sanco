import { Request, Response } from 'express';
import { prisma } from '../db/prisma';
import { ApiResponse, ConfigurableField } from '../types';
import { enqueueGeneration } from '../queue/generation.queue';
import { buildPrompt } from '../services/generation.service';

export const createGeneration = async (
  req: Request & { user?: any; file?: Express.Multer.File },
  res: Response<ApiResponse>,
) => {
  const { templateId, fieldValues } = req.body;

  if (!templateId || !fieldValues) {
    return res.status(400).json({ success: false, message: 'templateId and fieldValues are required' });
  }

  const template = await prisma.posterTemplate.findUnique({ where: { id: templateId } });
  if (!template || !template.isActive) {
    return res.status(404).json({ success: false, message: 'Template not found' });
  }

  let parsedFields: Record<string, string>;
  try {
    parsedFields = typeof fieldValues === 'string' ? JSON.parse(fieldValues) : fieldValues;
  } catch {
    return res.status(400).json({ success: false, message: 'fieldValues must be valid JSON' });
  }

  const uploadedImageUrl = req.file ? `/uploads/${req.file.filename}` : undefined;
  if (uploadedImageUrl) parsedFields['userImage'] = uploadedImageUrl;

  const validationError = validateFields(template, parsedFields, Boolean(uploadedImageUrl));
  if (validationError) {
    return res.status(400).json({ success: false, message: validationError });
  }

  const generation = await prisma.generation.create({
    data: {
      userId: req.user!.userId,
      templateId,
      fieldValues: parsedFields,
      resolvedPrompt: buildPrompt(template.basePrompt, template.styleGuide, parsedFields),
      uploadedImageUrl,
      status: 'PENDING',
    },
  });

  // Generation takes seconds to tens of seconds, so it runs off the request
  // path. The client polls GET /api/generations/:id for the result.
  await enqueueGeneration(generation.id);

  return res.status(202).json({ success: true, data: generation });
};

/**
 * Checks required fields before spending money on a provider call, so a
 * missing value fails instantly with a clear message rather than after a
 * 30-second round trip.
 */
function validateFields(
  template: { configurableFields: unknown; productImageMode: string },
  values: Record<string, string>,
  hasImage: boolean,
): string | null {
  if (template.productImageMode === 'REQUIRED' && !hasImage) {
    return 'This template requires a product photo.';
  }

  const fields = (template.configurableFields as { fields?: ConfigurableField[] })?.fields ?? [];
  const missing = fields
    .filter((f) => f.required && f.type !== 'image' && !values[f.key]?.trim())
    .map((f) => f.label);

  return missing.length > 0 ? `Missing required fields: ${missing.join(', ')}` : null;
}

export const getMyGenerations = async (req: Request & { user?: any }, res: Response<ApiResponse>) => {
  const { page = '1', limit = '10' } = req.query as Record<string, string>;

  // Clamped so a hand-crafted ?limit=100000 can't scan the whole table.
  const take = Math.min(Math.max(Number(limit) || 10, 1), 50);
  const currentPage = Math.max(Number(page) || 1, 1);

  const [generations, total] = await Promise.all([
    prisma.generation.findMany({
      where: { userId: req.user!.userId },
      include: { template: { select: { id: true, name: true, thumbnailUrl: true } } },
      orderBy: { createdAt: 'desc' },
      skip: (currentPage - 1) * take,
      take,
    }),
    prisma.generation.count({ where: { userId: req.user!.userId } }),
  ]);

  return res.json({
    success: true,
    data: {
      generations,
      pagination: { page: currentPage, limit: take, total, totalPages: Math.ceil(total / take) },
    },
  });
};

export const getGenerationById = async (req: Request & { user?: any }, res: Response<ApiResponse>) => {
  const { id } = req.params;

  const generation = await prisma.generation.findFirst({
    where: { id, userId: req.user!.userId },
    include: { template: true },
  });

  if (!generation) {
    return res.status(404).json({ success: false, message: 'Generation not found' });
  }

  return res.json({ success: true, data: generation });
};

/** Re-queues a failed generation without making the customer refill the form. */
export const retryGeneration = async (req: Request & { user?: any }, res: Response<ApiResponse>) => {
  const { id } = req.params;

  const generation = await prisma.generation.findFirst({ where: { id, userId: req.user!.userId } });
  if (!generation) {
    return res.status(404).json({ success: false, message: 'Generation not found' });
  }
  if (generation.status !== 'FAILED') {
    return res.status(400).json({ success: false, message: 'Only failed generations can be retried' });
  }

  const reset = await prisma.generation.update({
    where: { id },
    data: { status: 'PENDING', errorMessage: null, completedAt: null },
  });

  await enqueueGeneration(id);
  return res.status(202).json({ success: true, data: reset });
};
