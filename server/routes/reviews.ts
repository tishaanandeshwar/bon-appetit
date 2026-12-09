import { Router, type Response } from 'express';
import { getDb } from '../db.ts';
import { generateId } from '../seed.ts';
import { authenticate, type AuthRequest } from '../middleware/auth.ts';
import { parsePositiveInt } from '../utils/security.ts';

const router = Router();

router.post('/', authenticate, (req: AuthRequest, res: Response) => {
  const { orderId, rating, comment } = req.body || {};

  if (typeof orderId !== 'string' || !orderId.trim()) {
    res.status(400).json({ success: false, message: 'orderId is required' });
    return;
  }

  const numericRating = parsePositiveInt(rating, 0, 5);
  if (numericRating < 1 || numericRating > 5) {
    res.status(400).json({ success: false, message: 'Rating must be between 1 and 5' });
    return;
  }

  if (typeof comment !== 'string' || comment.trim().length < 3) {
    res.status(400).json({ success: false, message: 'Please write a brief review comment' });
    return;
  }

  const db = getDb();
  const order = db
    .prepare('SELECT id, userId, restaurantId, orderStatus FROM orders WHERE id = ?')
    .get(orderId.trim()) as
    | { id: string; userId: string; restaurantId: string; orderStatus: string }
    | undefined;

  if (!order) {
    res.status(404).json({ success: false, message: 'Order not found' });
    return;
  }

  if (order.userId !== req.user!.id) {
    res.status(403).json({ success: false, message: 'You can only review your own orders' });
    return;
  }

  if (order.orderStatus !== 'Delivered') {
    res.status(400).json({ success: false, message: 'Only delivered orders can be reviewed' });
    return;
  }

  const existing = db.prepare('SELECT id FROM reviews WHERE orderId = ?').get(order.id);
  if (existing) {
    res.status(409).json({ success: false, message: 'You have already reviewed this order' });
    return;
  }

  const id = generateId('rev');
  const now = new Date().toISOString();

  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(`
      INSERT INTO reviews (id, userId, restaurantId, orderId, rating, comment, isHidden, createdAt)
      VALUES (?, ?, ?, ?, ?, ?, 0, ?)
    `).run(id, req.user!.id, order.restaurantId, order.id, numericRating, comment.trim().slice(0, 600), now);

    const stats = db
      .prepare('SELECT AVG(rating) as avgRating, COUNT(*) as total FROM reviews WHERE restaurantId = ? AND isHidden = 0')
      .get(order.restaurantId) as { avgRating: number; total: number };

    db.prepare('UPDATE restaurants SET ratingAvg = ?, ratingCount = ? WHERE id = ?').run(
      Math.round((stats.avgRating || 0) * 10) / 10,
      stats.total || 0,
      order.restaurantId
    );

    db.exec('COMMIT');
  } catch {
    db.exec('ROLLBACK');
    res.status(500).json({ success: false, message: 'Failed to submit review' });
    return;
  }

  const created = db.prepare('SELECT * FROM reviews WHERE id = ?').get(id);
  res.status(201).json({ success: true, data: { review: created } });
});

export default router;
