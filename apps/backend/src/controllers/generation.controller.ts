import { Request, Response } from 'express';
import { prisma } from '../db/prisma';
import { ApiResponse } from '../types';
import path from 'path';
import fs from 'fs';

/**
 * Builds the final prompt by substituting {{key}} placeholders
 * in the template's basePrompt with user-supplied values.
 */
function resolvePrompt(basePrompt: string, fieldValues: Record<string, string>): string {
  return basePrompt.replace(/\{\{(\w+)\}\}/g, (_, key) => fieldValues[key] || `[${key}]`);
}

export const createGeneration = async (req: Request & { user?: any; file?: Express.Multer.File }, res: Response) => {
  const { templateId, fieldValues } = req.body;

  if (!templateId || !fieldValues) {
    return res.status(400).json<ApiResponse>({ success: false, message: 'templateId and fieldValues are required' });
  }

  const template = await prisma.posterTemplate.findUnique({ where: { id: templateId } });
  if (!template) {
    return res.status(404).json<ApiResponse>({ success: false, message: 'Template not found' });
  }

  const parsedFields: Record<string, string> = typeof fieldValues === 'string'
    ? JSON.parse(fieldValues)
    : fieldValues;

  let uploadedImageUrl: string | undefined;
  if (req.file) {
    uploadedImageUrl = `/uploads/${req.file.filename}`;
    parsedFields['userImage'] = uploadedImageUrl;
  }

  const resolvedPrompt = resolvePrompt(template.basePrompt, parsedFields);

  const generation = await prisma.generation.create({
    data: {
      userId: req.user!.userId,
      templateId,
      fieldValues: parsedFields,
      resolvedPrompt,
      uploadedImageUrl,
      status: 'PENDING',
    },
  });

  // TODO: Enqueue to image generation worker (e.g. BullMQ)
  // For now, mock a completed response after a short delay
  await simulateGeneration(generation.id);

  const updated = await prisma.generation.findUnique({ where: { id: generation.id } });
  return res.status(201).json<ApiResponse>({ success: true, data: updated });
};

/** Placeholder for actual AI image generation integration */
async function simulateGeneration(generationId: string) {
  await prisma.generation.update({
    where: { id: generationId },
    data: {
      status: 'COMPLETED',
      resultImageUrl: null, // Will be replaced by actual AI result URL
      aiProvider: 'mock',
    },
  });
}

export const getMyGenerations = async (req: Request & { user?: any }, res: Response) => {
  const { page = '1', limit = '10' } = req.query as Record<string, string>;

  const [generations, total] = await Promise.all([
    prisma.generation.findMany({
      where: { userId: req.user!.userId },
      include: { template: { select: { id: true, name: true, thumbnailUrl: true } } },
      orderBy: { createdAt: 'desc' },
      skip: (Number(page) - 1) * Number(limit),
      take: Number(limit),
    }),
    prisma.generation.count({ where: { userId: req.user!.userId } }),
  ]);

  return res.json<ApiResponse>({
    success: true,
    data: {
      generations,
      pagination: { page: Number(page), limit: Number(limit), total, totalPages: Math.ceil(total / Number(limit)) },
    },
  });
};

export const getGenerationById = async (req: Request & { user?: any }, res: Response) => {
  const { id } = req.params;

  const generation = await prisma.generation.findFirst({
    where: { id, userId: req.user!.userId },
    include: { template: true },
  });

  if (!generation) {
    return res.status(404).json<ApiResponse>({ success: false, message: 'Generation not found' });
  }

  return res.json<ApiResponse>({ success: true, data: generation });
};
