import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { prisma } from '../db/prisma';
import { ApiResponse } from '../types';

const signToken = (userId: string, email: string, role: string) =>
  jwt.sign({ userId, email, role }, process.env.JWT_SECRET!, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  } as jwt.SignOptions);

export const register = async (req: Request, res: Response) => {
  const { name, email, password } = req.body;

  if (!name || !email || !password) {
    return res.status(400).json<ApiResponse>({ success: false, message: 'Name, email and password are required' });
  }

  if (password.length < 8) {
    return res.status(400).json<ApiResponse>({ success: false, message: 'Password must be at least 8 characters' });
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return res.status(409).json<ApiResponse>({ success: false, message: 'Email already registered' });
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const user = await prisma.user.create({
    data: { name, email, passwordHash },
    select: { id: true, name: true, email: true, role: true, createdAt: true },
  });

  const token = signToken(user.id, user.email, user.role);

  return res.status(201).json<ApiResponse>({ success: true, data: { user, token } });
};

export const login = async (req: Request, res: Response) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json<ApiResponse>({ success: false, message: 'Email and password are required' });
  }

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    return res.status(401).json<ApiResponse>({ success: false, message: 'Invalid credentials' });
  }

  const isValid = await bcrypt.compare(password, user.passwordHash);
  if (!isValid) {
    return res.status(401).json<ApiResponse>({ success: false, message: 'Invalid credentials' });
  }

  const token = signToken(user.id, user.email, user.role);
  const { passwordHash: _, ...safeUser } = user;

  return res.json<ApiResponse>({ success: true, data: { user: safeUser, token } });
};

export const getMe = async (req: Request & { user?: any }, res: Response) => {
  const user = await prisma.user.findUnique({
    where: { id: req.user!.userId },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      createdAt: true,
      businessProfile: {
        include: { user: false },
      },
    },
  });

  if (!user) {
    return res.status(404).json<ApiResponse>({ success: false, message: 'User not found' });
  }

  return res.json<ApiResponse>({ success: true, data: user });
};
