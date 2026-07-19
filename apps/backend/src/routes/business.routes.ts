import { Router } from 'express';
import { getCategories, getCategoryById, upsertBusinessProfile } from '../controllers/business.controller';
import { authenticate } from '../middleware/auth';

const router = Router();

router.get('/categories', getCategories);
router.get('/categories/:id', getCategoryById);
router.put('/profile', authenticate, upsertBusinessProfile);

export default router;
