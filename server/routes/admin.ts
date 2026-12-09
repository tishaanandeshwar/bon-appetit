import { Router, type Response } from 'express';
import { getDb } from '../db.ts';
import { generateId } from '../seed.ts';
import { authenticate, requireRole, type AuthRequest } from '../middleware/auth.ts';

const router = Router();
router.use(authenticate, requireRole('admin'));

// Admin dashboard KPIs and analytics charts
router.get('/dashboard', (_req: AuthRequest, res: Response) => {
  const db = getDb();

  const totalCustomers = (
    db.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'customer'").get() as { c: number }
  ).c;
  const totalOwners = (
    db.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'owner'").get() as { c: number }
  ).c;
  const totalRestaurants = (db.prepare('SELECT COUNT(*) as c FROM restaurants').get() as { c: number }).c;
  const pendingApprovals = (
    db.prepare("SELECT COUNT(*) as c FROM restaurants WHERE approvalStatus = 'pending'").get() as { c: number }
  ).c;

  const orders = db
    .prepare(
      `SELECT o.*, r.name as restaurantName
       FROM orders o
       JOIN restaurants r ON r.id = o.restaurantId`
    )
    .all() as Array<Record<string, unknown>>;

  let completedOrders = 0;
  let cancelledOrders = 0;
  let totalRevenue = 0;
  const dailyMap = new Map<string, { date: string; revenue: number; orders: number }>();
  const restaurantRevMap = new Map<string, { name: string; revenue: number; orders: number }>();
  const paymentMap = new Map<string, { method: string; count: number; amount: number }>();

  for (const o of orders) {
    const status = String(o.orderStatus);
    if (status === 'Delivered') completedOrders += 1;
    if (status === 'Cancelled' || status === 'Rejected') cancelledOrders += 1;

    const amt = Number(o.totalAmount || 0);
    if (!['Cancelled', 'Rejected'].includes(status)) {
      totalRevenue += amt;
      const day = String(o.createdAt).slice(0, 10);
      const d = dailyMap.get(day) || { date: day, revenue: 0, orders: 0 };
      d.revenue = Math.round((d.revenue + amt) * 100) / 100;
      d.orders += 1;
      dailyMap.set(day, d);

      const rName = String(o.restaurantName);
      const rStat = restaurantRevMap.get(rName) || { name: rName, revenue: 0, orders: 0 };
      rStat.revenue = Math.round((rStat.revenue + amt) * 100) / 100;
      rStat.orders += 1;
      restaurantRevMap.set(rName, rStat);
    }

    const method = String(o.paymentMethod).toUpperCase();
    const pStat = paymentMap.get(method) || { method, count: 0, amount: 0 };
    pStat.count += 1;
    pStat.amount = Math.round((pStat.amount + amt) * 100) / 100;
    paymentMap.set(method, pStat);
  }

  res.json({
    success: true,
    data: {
      stats: {
        totalCustomers,
        totalOwners,
        totalRestaurants,
        pendingApprovals,
        totalOrders: orders.length,
        completedOrders,
        cancelledOrders,
        totalRevenue: Math.round(totalRevenue * 100) / 100,
      },
      charts: {
        dailySeries: Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date)).slice(-14),
        restaurantPerformance: Array.from(restaurantRevMap.values())
          .sort((a, b) => b.revenue - a.revenue)
          .slice(0, 6),
        paymentBreakdown: Array.from(paymentMap.values()),
      },
    },
  });
});

// User management
router.get('/users', (req: AuthRequest, res: Response) => {
  const db = getDb();
  const { search, role } = req.query;

  let sql =
    'SELECT id, name, email, phone, role, isActive, createdAt FROM users WHERE 1=1';
  const params: string[] = [];

  if (typeof search === 'string' && search.trim()) {
    const q = `%${search.trim()}%`;
    sql += ' AND (name LIKE ? OR email LIKE ?)';
    params.push(q, q);
  }
  if (typeof role === 'string' && role.trim() && role !== 'all') {
    sql += ' AND role = ?';
    params.push(role.trim());
  }

  sql += ' ORDER BY createdAt DESC LIMIT 200';
  const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;

  res.json({
    success: true,
    data: { users: rows.map((u) => ({ ...u, isActive: Boolean(u.isActive) })) },
  });
});

router.patch('/users/:id/status', (req: AuthRequest, res: Response) => {
  const { isActive } = req.body || {};
  if (req.params.id === req.user!.id) {
    res.status(400).json({ success: false, message: 'Administrators cannot deactivate their own account' });
    return;
  }

  const db = getDb();
  const info = db
    .prepare('UPDATE users SET isActive = ?, updatedAt = ? WHERE id = ?')
    .run(isActive ? 1 : 0, new Date().toISOString(), req.params.id);

  if (info.changes === 0) {
    res.status(404).json({ success: false, message: 'User not found' });
    return;
  }
  res.json({ success: true });
});

// Restaurant management & approvals
router.get('/restaurants', (req: AuthRequest, res: Response) => {
  const db = getDb();
  const { status } = req.query;
  let sql = `
    SELECT r.*, u.name as ownerName, u.email as ownerEmail
    FROM restaurants r
    JOIN users u ON u.id = r.ownerId
    WHERE 1=1
  `;
  const params: string[] = [];
  if (typeof status === 'string' && status.trim() && status !== 'all') {
    sql += ' AND r.approvalStatus = ?';
    params.push(status.trim());
  }
  sql += ' ORDER BY r.createdAt DESC';
  const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
  res.json({
    success: true,
    data: {
      restaurants: rows.map((r) => ({
        ...r,
        cuisines: JSON.parse(String(r.cuisines || '[]')),
        isOpen: Boolean(r.isOpen),
      })),
    },
  });
});

router.patch('/restaurants/:id/approval', (req: AuthRequest, res: Response) => {
  const { approvalStatus } = req.body || {};
  if (!['approved', 'rejected', 'suspended', 'pending'].includes(approvalStatus)) {
    res.status(400).json({ success: false, message: 'Invalid approvalStatus' });
    return;
  }

  const db = getDb();
  const restaurant = db
    .prepare('SELECT id, name, ownerId FROM restaurants WHERE id = ?')
    .get(req.params.id) as { id: string; name: string; ownerId: string } | undefined;

  if (!restaurant) {
    res.status(404).json({ success: false, message: 'Restaurant not found' });
    return;
  }

  const now = new Date().toISOString();
  db.prepare('UPDATE restaurants SET approvalStatus = ?, updatedAt = ? WHERE id = ?').run(
    approvalStatus,
    now,
    req.params.id
  );

  db.prepare(`
    INSERT INTO notifications (id, userId, title, message, type, isRead, createdAt)
    VALUES (?, ?, ?, ?, 'system', 0, ?)
  `).run(
    generateId('ntf'),
    restaurant.ownerId,
    `Restaurant ${approvalStatus}`,
    `Your restaurant ${restaurant.name} status is now ${approvalStatus}.`,
    now
  );

  res.json({ success: true, message: `Restaurant status updated to ${approvalStatus}` });
});

// Orders & Payments management
router.get('/orders', (req: AuthRequest, res: Response) => {
  const db = getDb();
  const { status, search } = req.query;
  let sql = `
    SELECT o.*, r.name as restaurantName, u.name as customerName, u.email as customerEmail,
           p.provider as paymentProvider, p.transactionId, p.paidAt
    FROM orders o
    JOIN restaurants r ON r.id = o.restaurantId
    JOIN users u ON u.id = o.userId
    LEFT JOIN payments p ON p.orderId = o.id
    WHERE 1=1
  `;
  const params: string[] = [];

  if (typeof status === 'string' && status.trim() && status !== 'all') {
    sql += ' AND o.orderStatus = ?';
    params.push(status.trim());
  }
  if (typeof search === 'string' && search.trim()) {
    const q = `%${search.trim()}%`;
    sql += ' AND (o.orderNumber LIKE ? OR u.name LIKE ? OR r.name LIKE ?)';
    params.push(q, q, q);
  }

  sql += ' ORDER BY o.createdAt DESC LIMIT 200';
  const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;

  res.json({
    success: true,
    data: {
      orders: rows.map((o) => ({
        ...o,
        items: JSON.parse(String(o.items || '[]')),
        deliveryAddress: JSON.parse(String(o.deliveryAddress || '{}')),
      })),
    },
  });
});

router.get('/payments', (_req: AuthRequest, res: Response) => {
  const db = getDb();
  const payments = db
    .prepare(
      `SELECT p.*, o.orderNumber, o.orderStatus, u.name as customerName, u.email as customerEmail, r.name as restaurantName
       FROM payments p
       JOIN orders o ON o.id = p.orderId
       JOIN users u ON u.id = p.userId
       JOIN restaurants r ON r.id = o.restaurantId
       ORDER BY p.createdAt DESC LIMIT 200`
    )
    .all();

  res.json({ success: true, data: { payments } });
});

// Review moderation
router.get('/reviews', (_req: AuthRequest, res: Response) => {
  const db = getDb();
  const reviews = db
    .prepare(
      `SELECT rv.*, u.name as customerName, r.name as restaurantName
       FROM reviews rv
       JOIN users u ON u.id = rv.userId
       JOIN restaurants r ON r.id = rv.restaurantId
       ORDER BY rv.createdAt DESC LIMIT 200`
    )
    .all() as Array<Record<string, unknown>>;

  res.json({
    success: true,
    data: { reviews: reviews.map((rv) => ({ ...rv, isHidden: Boolean(rv.isHidden) })) },
  });
});

router.patch('/reviews/:id', (req: AuthRequest, res: Response) => {
  const { isHidden, complaintNote } = req.body || {};
  const db = getDb();
  const review = db.prepare('SELECT id, restaurantId FROM reviews WHERE id = ?').get(req.params.id) as
    | { id: string; restaurantId: string }
    | undefined;

  if (!review) {
    res.status(404).json({ success: false, message: 'Review not found' });
    return;
  }

  db.prepare('UPDATE reviews SET isHidden = ?, complaintNote = ? WHERE id = ?').run(
    isHidden ? 1 : 0,
    typeof complaintNote === 'string' ? complaintNote.trim().slice(0, 250) : null,
    review.id
  );

  const stats = db
    .prepare('SELECT AVG(rating) as avgRating, COUNT(*) as total FROM reviews WHERE restaurantId = ? AND isHidden = 0')
    .get(review.restaurantId) as { avgRating: number | null; total: number };

  db.prepare('UPDATE restaurants SET ratingAvg = ?, ratingCount = ? WHERE id = ?').run(
    Math.round((stats.avgRating || 0) * 10) / 10,
    stats.total || 0,
    review.restaurantId
  );

  res.json({ success: true });
});

// Reports export (JSON or CSV)
router.get('/reports', (req: AuthRequest, res: Response) => {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT o.orderNumber, o.createdAt, r.name as restaurantName, u.name as customerName,
              o.subtotal, o.tax, o.deliveryFee, o.discount, o.totalAmount,
              o.paymentMethod, o.paymentStatus, o.orderStatus
       FROM orders o
       JOIN restaurants r ON r.id = o.restaurantId
       JOIN users u ON u.id = o.userId
       ORDER BY o.createdAt DESC`
    )
    .all() as Array<Record<string, unknown>>;

  if (req.query.format === 'csv') {
    const headers = [
      'OrderNumber',
      'Date',
      'Restaurant',
      'Customer',
      'Subtotal',
      'Tax',
      'DeliveryFee',
      'Discount',
      'TotalAmount',
      'PaymentMethod',
      'PaymentStatus',
      'OrderStatus',
    ];
    const escapeCsv = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const lines = [
      headers.join(','),
      ...rows.map((r) =>
        [
          r.orderNumber,
          r.createdAt,
          r.restaurantName,
          r.customerName,
          r.subtotal,
          r.tax,
          r.deliveryFee,
          r.discount,
          r.totalAmount,
          r.paymentMethod,
          r.paymentStatus,
          r.orderStatus,
        ]
          .map(escapeCsv)
          .join(',')
      ),
    ];
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="foodiehub-orders-report.csv"');
    res.send(lines.join('\n'));
    return;
  }

  res.json({ success: true, data: { reportRows: rows } });
});

export default router;
