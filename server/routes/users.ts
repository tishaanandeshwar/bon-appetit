import { Router, type Response } from 'express';
import { getDb } from '../db.ts';
import { generateId } from '../seed.ts';
import { authenticate, type AuthRequest } from '../middleware/auth.ts';
import { sanitizeImageUrl } from '../utils/security.ts';

const router = Router();
router.use(authenticate);

// Get full customer/user profile + saved addresses + reviews count
router.get('/profile', (req: AuthRequest, res: Response) => {
  const db = getDb();
  const userId = req.user!.id;

  const addresses = db
    .prepare('SELECT * FROM addresses WHERE userId = ? ORDER BY isDefault DESC, createdAt DESC')
    .all(userId);

  const reviews = db
    .prepare(
      `SELECT r.*, res.name as restaurantName
       FROM reviews r
       JOIN restaurants res ON res.id = r.restaurantId
       WHERE r.userId = ?
       ORDER BY r.createdAt DESC`
    )
    .all(userId);

  res.json({
    success: true,
    data: {
      user: req.user,
      addresses,
      reviews,
    },
  });
});

// Update user profile
router.put('/profile', (req: AuthRequest, res: Response) => {
  const { name, phone, profileImage } = req.body || {};
  const userId = req.user!.id;

  if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 80) {
    res.status(400).json({ success: false, message: 'Name must be between 2 and 80 characters' });
    return;
  }

  const cleanPhone = typeof phone === 'string' ? phone.trim().slice(0, 20) : req.user!.phone;
  const cleanAvatar = profileImage !== undefined ? sanitizeImageUrl(profileImage) : req.user!.profileImage;
  const now = new Date().toISOString();

  const db = getDb();
  db.prepare('UPDATE users SET name = ?, phone = ?, profileImage = ?, updatedAt = ? WHERE id = ?').run(
    name.trim(),
    cleanPhone,
    cleanAvatar,
    now,
    userId
  );

  res.json({
    success: true,
    data: {
      user: {
        ...req.user!,
        name: name.trim(),
        phone: cleanPhone,
        profileImage: cleanAvatar,
      },
    },
  });
});

// Get user order history & payment details
router.get('/orders', (req: AuthRequest, res: Response) => {
  const db = getDb();
  const userId = req.user!.id;

  const rows = db
    .prepare(
      `SELECT o.*, r.name as restaurantName, r.address as restaurantAddress, r.city as restaurantCity,
              p.provider as paymentProvider, p.transactionId, p.paidAt
       FROM orders o
       JOIN restaurants r ON r.id = o.restaurantId
       LEFT JOIN payments p ON p.orderId = o.id
       WHERE o.userId = ?
       ORDER BY o.createdAt DESC`
    )
    .all(userId) as Array<Record<string, unknown>>;

  const orders = rows.map((row) => ({
    ...row,
    items: JSON.parse(String(row.items || '[]')),
    deliveryAddress: JSON.parse(String(row.deliveryAddress || '{}')),
  }));

  res.json({ success: true, data: { orders } });
});

// Saved addresses CRUD
router.get('/addresses', (req: AuthRequest, res: Response) => {
  const db = getDb();
  const addresses = db
    .prepare('SELECT * FROM addresses WHERE userId = ? ORDER BY isDefault DESC, createdAt DESC')
    .all(req.user!.id);
  res.json({ success: true, data: { addresses } });
});

router.post('/addresses', (req: AuthRequest, res: Response) => {
  const { addressLabel, fullAddress, city, state, postalCode, isDefault } = req.body || {};

  if (
    typeof addressLabel !== 'string' ||
    !addressLabel.trim() ||
    typeof fullAddress !== 'string' ||
    !fullAddress.trim() ||
    typeof city !== 'string' ||
    !city.trim() ||
    typeof state !== 'string' ||
    !state.trim() ||
    typeof postalCode !== 'string' ||
    !postalCode.trim()
  ) {
    res.status(400).json({ success: false, message: 'All address fields are required' });
    return;
  }

  const db = getDb();
  const userId = req.user!.id;
  const id = generateId('addr');
  const now = new Date().toISOString();
  const makeDefault = Boolean(isDefault);

  if (makeDefault) {
    db.prepare('UPDATE addresses SET isDefault = 0 WHERE userId = ?').run(userId);
  }

  db.prepare(`
    INSERT INTO addresses (id, userId, addressLabel, fullAddress, city, state, postalCode, isDefault, createdAt)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    userId,
    addressLabel.trim().slice(0, 40),
    fullAddress.trim().slice(0, 250),
    city.trim().slice(0, 80),
    state.trim().slice(0, 80),
    postalCode.trim().slice(0, 20),
    makeDefault ? 1 : 0,
    now
  );

  const created = db.prepare('SELECT * FROM addresses WHERE id = ?').get(id);
  res.status(201).json({ success: true, data: { address: created } });
});

router.delete('/addresses/:id', (req: AuthRequest, res: Response) => {
  const db = getDb();
  const info = db
    .prepare('DELETE FROM addresses WHERE id = ? AND userId = ?')
    .run(req.params.id, req.user!.id);

  if (info.changes === 0) {
    res.status(404).json({ success: false, message: 'Address not found' });
    return;
  }
  res.json({ success: true, message: 'Address deleted' });
});

// User notifications
router.get('/notifications', (req: AuthRequest, res: Response) => {
  const db = getDb();
  const notifications = db
    .prepare('SELECT * FROM notifications WHERE userId = ? ORDER BY createdAt DESC LIMIT 30')
    .all(req.user!.id);
  res.json({ success: true, data: { notifications } });
});

router.patch('/notifications/:id/read', (req: AuthRequest, res: Response) => {
  const db = getDb();
  db.prepare('UPDATE notifications SET isRead = 1 WHERE id = ? AND userId = ?').run(
    req.params.id,
    req.user!.id
  );
  res.json({ success: true });
});

export default router;
