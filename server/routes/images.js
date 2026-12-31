const express = require('express');
const multer = require('multer');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith('image/')) cb(null, true);
    else cb(new Error('Only image files are allowed'));
  },
});

// GET /api/images — public (used by the main-site login hero)
router.get('/', async (req, res, next) => {
  try {
    const images = await req.app.locals.repo.listImages();
    res.json({ images });
  } catch (err) {
    return next(err);
  }
});

// POST /api/images — JSON { url } or multipart/form-data file
router.post('/', requireAuth, requireRole('admin'), (req, res, next) => {
  if (req.is('multipart/form-data')) return upload.single('file')(req, res, next);
  return next();
}, async (req, res, next) => {
  try {
    const repo = req.app.locals.repo;
    const title = String(req.body.title || '').trim();
    const category = ['hero', 'banner', 'gallery'].includes(req.body.category) ? req.body.category : 'gallery';
    let url = String(req.body.url || '').trim();

    if (req.file) {
      url = `data:${req.file.mimetype};base64,${req.file.buffer.toString('base64')}`;
    }
    if (!title || !url) return res.status(400).json({ error: 'Title and an image URL or upload are required' });

    const image = await repo.createImage({
      title,
      url,
      category,
      description: String(req.body.description || ''),
      uploadedBy: req.user.id,
    });
    res.status(201).json({ image });
  } catch (err) {
    return next(err);
  }
});

router.put('/:id', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const repo = req.app.locals.repo;
    const existing = await repo.getImageById(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Image not found' });
    const patch = {};
    for (const f of ['title', 'url', 'category', 'description']) {
      if (req.body[f] !== undefined) patch[f] = req.body[f];
    }
    const image = await repo.updateImage(existing.id, patch);
    res.json({ image });
  } catch (err) {
    return next(err);
  }
});

router.delete('/:id', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const repo = req.app.locals.repo;
    const deleted = await repo.deleteImage(req.params.id);
    if (!deleted) return res.status(404).json({ error: 'Image not found' });
    res.json({ message: 'Image removed' });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
