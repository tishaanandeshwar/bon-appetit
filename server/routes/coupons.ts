import { Router, type Request, type Response } from 'express';
import { getDb } from '../db.ts';
import { generateId } from '../seed.ts';
import { authenticate, optionalAuth, requireRole, type AuthRequest } from '../middleware/auth.ts';
import { parsePositiveFloat, parsePositiveInt } from '../utils/security.ts';

const router = Router();

export function calculateCouponDiscount(
  code: string,
  subtotal: number
): { valid: boolean; discount: number; message: string; couponId?: string } {
  const db = getDb();
  const coupon = db
    .prepare('SELECT * FROM coupons WHERE UPPER(code) = UPPER(?) AND isActive = 1')
    .get(code.trim()) as
    | {
        id: string;
        code: string;
        discountType: 'percent' | 'flat';
        discountValue: number;
        minimumOrderAmount: number;
        maximumDiscount: number;
        expiryDate: string;
        usageLimit: number;
        usedCount: number;
      }
    | undefined;

  if (!coupon) {
    return { valid: false, discount: 0, message: 'Coupon code is invalid or inactive' };
  }
  if (new Date(coupon.expiryDate).getTime() < Date.now()) {
    return { valid: false, discount: 0, message: 'This coupon has expired' };
  }
  if (coupon.usedCount >= coupon.usageLimit) {
    return { valid: false, discount: 0, message: 'Coupon usage limit reached' };
  }
  if (subtotal < coupon.minimumOrderAmount) {
    return {
      valid: false,
      discount: 0,
      message: `Minimum order of ₹${coupon.minimumOrderAmount} required for ${coupon.code}`,
    };
  }

  let discount =
    coupon.discountType === 'percent'
      ? (subtotal * coupon.discountValue) / 100
      : coupon.discountValue;

  if (coupon.maximumDiscount > 0) {
    discount = Math.min(discount, coupon.maximumDiscount);
  }
  discount = Math.min(subtotal, Math.round(discount * 100) / 100);

  return { valid: true, discount, message: `Coupon ${coupon.code} applied`, couponId: coupon.id };
}

router.get('/', optionalAuth, (req: AuthRequest, res: Response) => {
  const db = getDb();
  const showAll = req.query.includeInactive === '1' && req.user?.role === 'admin';
  const coupons = db
    .prepare(
      showAll
        ? 'SELECT * FROM coupons ORDER BY createdAt DESC'
        : 'SELECT * FROM coupons WHERE isActive = 1 ORDER BY createdAt DESC'
    )
    .all();
  res.json({ success: true, data: { coupons } });
});

router.post('/validate', authenticate, (req: Request, res: Response) => {
  const { code, subtotal } = req.body || {};
  if (typeof code !== 'string' || !code.trim()) {
    res.status(400).json({ success: false, message: 'Coupon code is required' });
    return;
  }
  const amount = parsePositiveFloat(subtotal, 0);
  const result = calculateCouponDiscount(code, amount);
  if (!result.valid) {
    res.status(400).json({ success: false, message: result.message });
    return;
  }
  res.json({ success: true, data: { discount: result.discount, message: result.message } });
});

router.post('/', authenticate, requireRole('admin'), (req: Request, res: Response) => {
  const { code, discountType, discountValue, minimumOrderAmount, maximumDiscount, expiryDate, usageLimit } =
    req.body || {};

  if (typeof code !== 'string' || code.trim().length < 3) {
    res.status(400).json({ success: false, message: 'Coupon code must be at least 3 characters' });
    return;
  }

  const normalizedCode = code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  const type = discountType === 'flat' ? 'flat' : 'percent';
  const value = parsePositiveFloat(discountValue, 0, 10000);
  if (value <= 0 || (type === 'percent' && value > 90)) {
    res.status(400).json({ success: false, message: 'Invalid discount value' });
    return;
  }

  const db = getDb();
  const exists = db.prepare('SELECT id FROM coupons WHERE code = ?').get(normalizedCode);
  if (exists) {
    res.status(409).json({ success: false, message: 'Coupon code already exists' });
    return;
  }

  const id = generateId('coup');
  const now = new Date().toISOString();
  const defaultExpiry = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString();

  db.prepare(`
    INSERT INTO coupons (
      id, code, discountType, discountValue, minimumOrderAmount,
      maximumDiscount, expiryDate, usageLimit, usedCount, isActive, createdAt
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 1, ?)
  `).run(
    id,
    normalizedCode,
    type,
    value,
    parsePositiveFloat(minimumOrderAmount, 0),
    parsePositiveFloat(maximumDiscount, 0),
    typeof expiryDate === 'string' && expiryDate ? expiryDate : defaultExpiry,
    Math.max(1, parsePositiveInt(usageLimit, 100, 100000)),
    now
  );

  const created = db.prepare('SELECT * FROM coupons WHERE id = ?').get(id);
  res.status(201).json({ success: true, data: { coupon: created } });
});

router.patch('/:id', authenticate, requireRole('admin'), (req: Request, res: Response) => {
  const { isActive } = req.body || {};
  const db = getDb();
  const info = db
    .prepare('UPDATE coupons SET isActive = ? WHERE id = ?')
    .run(isActive ? 1 : 0, req.params.id);

  if (info.changes === 0) {
    res.status(404).json({ success: false, message: 'Coupon not found' });
    return;
  }
  res.json({ success: true });
});

router.delete('/:id', authenticate, requireRole('admin'), (req: Request, res: Response) => {
  const db = getDb();
  const info = db.prepare('DELETE FROM coupons WHERE id = ?').run(req.params.id);
  if (info.changes === 0) {
    res.status(404).json({ success: false, message: 'Coupon not found' });
    return;
  }
  res.json({ success: true });
});

export default router;
