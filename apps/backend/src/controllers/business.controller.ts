import { Request, Response } from 'express';
import { prisma } from '../db/prisma';
import { ApiResponse } from '../types';

export const getCategories = async (_req: Request, res: Response) => {
  const categories = await prisma.businessCategory.findMany({
    orderBy: { name: 'asc' },
    include: {
      _count: { select: { templates: true } },
    },
  });

  return res.json<ApiResponse>({ success: true, data: categories });
};

export const getCategoryById = async (req: Request, res: Response) => {
  const { id } = req.params;
  const category = await prisma.businessCategory.findUnique({
    where: { id },
    include: {
      templates: {
        where: { isActive: true },
        orderBy: { sortOrder: 'asc' },
      },
    },
  });

  if (!category) {
    return res.status(404).json<ApiResponse>({ success: false, message: 'Category not found' });
  }

  return res.json<ApiResponse>({ success: true, data: category });
};

export const upsertBusinessProfile = async (req: Request & { user?: any }, res: Response) => {
  const {
    businessName,
    categoryId,
    logoUrl,
    primaryColor,
    secondaryColor,
    tagline,
    contactEmail,
    contactPhone,
    website,
    address,
  } = req.body;

  if (!businessName || !categoryId) {
    return res.status(400).json<ApiResponse>({ success: false, message: 'Business name and category are required' });
  }

  const category = await prisma.businessCategory.findUnique({ where: { id: categoryId } });
  if (!category) {
    return res.status(404).json<ApiResponse>({ success: false, message: 'Category not found' });
  }

  const profile = await prisma.businessProfile.upsert({
    where: { userId: req.user!.userId },
    update: { businessName, categoryId, logoUrl, primaryColor, secondaryColor, tagline, contactEmail, contactPhone, website, address },
    create: { userId: req.user!.userId, businessName, categoryId, logoUrl, primaryColor, secondaryColor, tagline, contactEmail, contactPhone, website, address },
  });

  return res.json<ApiResponse>({ success: true, data: profile });
};
