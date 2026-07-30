import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import {
  createTemplate,
  deactivateTemplate,
  listTemplates,
  previewTemplate,
  updateTemplate,
  uploadPlate,
} from '../controllers/admin.controller';
import { authenticate, requireAdmin } from '../middleware/auth';

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, path.join(__dirname, '../../uploads')),
  filename: (_req, file, cb) => {
    const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, `${unique}${path.extname(file.originalname)}`);
  },
});

const upload = multer({
  storage,
  // Plates are print-resolution artwork, so they need more headroom than a
  // customer's phone snapshot.
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = ['image/png', 'image/jpeg', 'image/webp'];
    if (allowed.includes(file.mimetype)) cb(null, true);
    else cb(new Error('Plates must be PNG, JPEG or WebP'));
  },
});

const router = Router();

router.use(authenticate, requireAdmin);

router.post('/plates', upload.single('plate'), uploadPlate);

router.get('/templates', listTemplates);
router.post('/templates', createTemplate);
router.put('/templates/:id', updateTemplate);
router.delete('/templates/:id', deactivateTemplate);

// Renders a spec without persisting it — powers the live preview in the editor.
router.post('/templates/preview', previewTemplate);

export default router;
