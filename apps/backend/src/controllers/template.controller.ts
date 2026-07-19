import { Request, Response } from 'express';
import { prisma } from '../db/prisma';
import { ApiResponse } from '../types';

export const getTemplates = async (req: Request, res: Response) => {
  const { categoryId, page = '1', limit = '12' } = req.query as Record<string, string>;

  const where = {
    isActive: true,
    ...(categoryId ? { categoryId } : {}),
  };

  const [templates, total] = await Promise.all([
    prisma.posterTemplate.findMany({
      where,
      orderBy: { sortOrder: 'asc' },
      skip: (Number(page) - 1) * Number(limit),
      take: Number(limit),
      include: {
        category: { select: { id: true, name: true, slug: true } },
      },
    }),
    prisma.posterTemplate.count({ where }),
  ]);

  return res.json<ApiResponse>({
    success: true,
    data: {
      templates,
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total,
        totalPages: Math.ceil(total / Number(limit)),
      },
    },
  });
};

export const getTemplateById = async (req: Request, res: Response) => {
  const { id } = req.params;

  const template = await prisma.posterTemplate.findUnique({
    where: { id },
    include: {
      category: { select: { id: true, name: true, slug: true } },
    },
  });

  if (!template) {
    return res.status(404).json<ApiResponse>({ success: false, message: 'Template not found' });
  }

  return res.json<ApiResponse>({ success: true, data: template });
};
