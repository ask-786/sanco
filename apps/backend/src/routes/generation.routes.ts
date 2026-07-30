import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import { createGeneration, getMyGenerations, getGenerationById, retryGeneration } from '../controllers/generation.controller';
import { authenticate } from '../middleware/auth';

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, path.join(__dirname, '../../uploads')),
  filename: (_req, file, cb) => {
    const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, `${unique}${path.extname(file.originalname)}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
  fileFilter: (_req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    if (allowed.includes(file.mimetype)) cb(null, true);
    else cb(new Error('Only JPEG, PNG, and WebP images are allowed'));
  },
});

const router = Router();

router.post('/', authenticate, upload.single('userImage'), createGeneration);
router.get('/', authenticate, getMyGenerations);
router.get('/:id', authenticate, getGenerationById);
router.post('/:id/retry', authenticate, retryGeneration);

export default router;
