import { Router, type Request, type Response } from 'express';
import { getDb } from '../db.ts';
import { generateId } from '../seed.ts';
import { authenticate, requireRole } from '../middleware/auth.ts';
import { sanitizeImageUrl } from '../utils/security.ts';

const router = Router();

router.get('/', (_req: Request, res: Response) => {
  const db = getDb();
  const categories = db
    .prepare('SELECT * FROM categories WHERE isActive = 1 ORDER BY name ASC')
    .all();
  res.json({ success: true, data: { categories } });
});

router.post('/', authenticate, requireRole('admin', 'owner'), (req: Request, res: Response) => {
  const { name, description, image } = req.body || {};
  if (typeof name !== 'string' || name.trim().length < 2) {
    res.status(400).json({ success: false, message: 'Category name is required' });
    return;
  }

  const db = getDb();
  const existing = db.prepare('SELECT id FROM categories WHERE LOWER(name) = LOWER(?)').get(name.trim());
  if (existing) {
    res.status(409).json({ success: false, message: 'Category already exists' });
    return;
  }

  const id = generateId('cat');
  const now = new Date().toISOString();
  db.prepare('INSERT INTO categories (id, name, description, image, isActive, createdAt) VALUES (?, ?, ?, ?, 1, ?)').run(
    id,
    name.trim().slice(0, 60),
    typeof description === 'string' ? description.trim().slice(0, 200) : '',
    sanitizeImageUrl(image),
    now
  );

  const created = db.prepare('SELECT * FROM categories WHERE id = ?').get(id);
  res.status(201).json({ success: true, data: { category: created } });
});

router.put('/:id', authenticate, requireRole('admin'), (req: Request, res: Response) => {
  const { name, description, image, isActive } = req.body || {};
  const db = getDb();
  const existing = db.prepare('SELECT * FROM categories WHERE id = ?').get(req.params.id) as
    | Record<string, unknown>
    | undefined;

  if (!existing) {
    res.status(404).json({ success: false, message: 'Category not found' });
    return;
  }

  db.prepare('UPDATE categories SET name = ?, description = ?, image = ?, isActive = ? WHERE id = ?').run(
    typeof name === 'string' && name.trim() ? name.trim().slice(0, 60) : String(existing.name),
    typeof description === 'string' ? description.trim().slice(0, 200) : String(existing.description),
    image !== undefined ? sanitizeImageUrl(image) : String(existing.image),
    isActive !== undefined ? (isActive ? 1 : 0) : Number(existing.isActive),
    req.params.id
  );

  const updated = db.prepare('SELECT * FROM categories WHERE id = ?').get(req.params.id);
  res.json({ success: true, data: { category: updated } });
});

router.delete('/:id', authenticate, requireRole('admin'), (req: Request, res: Response) => {
  const db = getDb();
  const info = db.prepare('DELETE FROM categories WHERE id = ?').run(req.params.id);
  if (info.changes === 0) {
    res.status(404).json({ success: false, message: 'Category not found' });
    return;
  }
  res.json({ success: true, message: 'Category deleted' });
});

export default router;
