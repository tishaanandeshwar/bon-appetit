import { Router, type Request, type Response } from 'express';
import { getDb } from '../db.ts';
import { generateId } from '../seed.ts';
import { authenticate, optionalAuth, requireRole, type AuthRequest } from '../middleware/auth.ts';
import { parsePositiveInt, sanitizeImageUrl } from '../utils/security.ts';

const router = Router();

function formatRestaurant<T extends Record<string, unknown>>(row: T) {
  return {
    ...row,
    cuisines: JSON.parse(String(row.cuisines || '[]')) as string[],
    isOpen: Boolean(row.isOpen),
  };
}

// Public restaurant discovery with search, city, cuisine, rating, price, and sorting
router.get('/', optionalAuth, (req: Request, res: Response) => {
  const db = getDb();
  const { search, city, cuisine, minRating, maxPrice, sort, page, limit } = req.query;

  const pageNum = Math.max(1, parsePositiveInt(page, 1, 1000));
  const limitNum = Math.min(50, Math.max(1, parsePositiveInt(limit, 24, 50)));
  const offset = (pageNum - 1) * limitNum;

  const where: string[] = ["approvalStatus = 'approved'"];
  const params: Array<string | number> = [];

  if (typeof search === 'string' && search.trim()) {
    const q = `%${search.trim()}%`;
    where.push(
      `(name LIKE ? OR description LIKE ? OR cuisines LIKE ? OR EXISTS (SELECT 1 FROM menu_items m WHERE m.restaurantId = restaurants.id AND m.name LIKE ?))`
    );
    params.push(q, q, q, q);
  }

  if (typeof city === 'string' && city.trim() && city.trim().toLowerCase() !== 'all') {
    where.push('LOWER(city) = LOWER(?)');
    params.push(city.trim());
  }

  if (typeof cuisine === 'string' && cuisine.trim() && cuisine.trim().toLowerCase() !== 'all') {
    where.push('LOWER(cuisines) LIKE LOWER(?)');
    params.push(`%${cuisine.trim()}%`);
  }

  if (minRating !== undefined && String(minRating).trim() !== '') {
    const minR = Number(minRating);
    if (Number.isFinite(minR) && minR > 0) {
      where.push('ratingAvg >= ?');
      params.push(minR);
    }
  }

  if (maxPrice !== undefined && String(maxPrice).trim() !== '') {
    const maxP = Number(maxPrice);
    if (Number.isFinite(maxP) && maxP > 0) {
      where.push('priceForTwo <= ?');
      params.push(maxP);
    }
  }

  let orderBy = 'ratingAvg DESC, ratingCount DESC';
  if (sort === 'deliveryTime') orderBy = 'deliveryTimeMinutes ASC';
  else if (sort === 'priceLow') orderBy = 'priceForTwo ASC';
  else if (sort === 'priceHigh') orderBy = 'priceForTwo DESC';
  else if (sort === 'newest') orderBy = 'createdAt DESC';

  const whereClause = where.join(' AND ');
  const totalRow = db
    .prepare(`SELECT COUNT(*) as total FROM restaurants WHERE ${whereClause}`)
    .get(...params) as { total: number };

  const rows = db
    .prepare(
      `SELECT * FROM restaurants WHERE ${whereClause} ORDER BY isOpen DESC, ${orderBy} LIMIT ? OFFSET ?`
    )
    .all(...params, limitNum, offset) as Array<Record<string, unknown>>;

  const cities = db
    .prepare("SELECT DISTINCT city FROM restaurants WHERE approvalStatus = 'approved' ORDER BY city ASC")
    .all() as Array<{ city: string }>;

  res.json({
    success: true,
    data: {
      restaurants: rows.map(formatRestaurant),
      cities: cities.map((c) => c.city),
      pagination: {
        page: pageNum,
        limit: limitNum,
        total: totalRow.total,
        totalPages: Math.ceil(totalRow.total / limitNum),
      },
    },
  });
});

// Owner's own restaurants + dashboard metrics
router.get('/owner/my', authenticate, requireRole('owner', 'admin'), (req: AuthRequest, res: Response) => {
  const db = getDb();
  const restaurants = db
    .prepare('SELECT * FROM restaurants WHERE ownerId = ? ORDER BY createdAt DESC')
    .all(req.user!.id) as Array<Record<string, unknown>>;

  const formatted = restaurants.map(formatRestaurant);
  const restaurantIds = formatted.map((r) => String(r.id));

  if (restaurantIds.length === 0) {
    res.json({
      success: true,
      data: {
        restaurants: [],
        analytics: {
          totalOrders: 0,
          pendingOrders: 0,
          completedOrders: 0,
          totalRevenue: 0,
          averageOrderValue: 0,
          dailyRevenue: [],
          popularDishes: [],
          statusDistribution: [],
        },
      },
    });
    return;
  }

  const placeholders = restaurantIds.map(() => '?').join(',');
  const orders = db
    .prepare(`SELECT * FROM orders WHERE restaurantId IN (${placeholders})`)
    .all(...restaurantIds) as Array<Record<string, unknown>>;

  let totalRevenue = 0;
  let pendingOrders = 0;
  let completedOrders = 0;
  const statusMap = new Map<string, number>();
  const dayMap = new Map<string, { date: string; revenue: number; orders: number }>();
  const dishCounts = new Map<string, { name: string; count: number; revenue: number }>();

  for (const o of orders) {
    const status = String(o.orderStatus);
    statusMap.set(status, (statusMap.get(status) || 0) + 1);

    if (['Pending', 'Confirmed', 'Preparing', 'Ready for Pickup', 'Out for Delivery'].includes(status)) {
      pendingOrders += 1;
    }
    if (status === 'Delivered') {
      completedOrders += 1;
    }
    if (!['Cancelled', 'Rejected'].includes(status)) {
      const amt = Number(o.totalAmount || 0);
      totalRevenue += amt;
      const dayKey = String(o.createdAt).slice(0, 10);
      const prev = dayMap.get(dayKey) || { date: dayKey, revenue: 0, orders: 0 };
      prev.revenue = Math.round((prev.revenue + amt) * 100) / 100;
      prev.orders += 1;
      dayMap.set(dayKey, prev);

      const items = JSON.parse(String(o.items || '[]')) as Array<{
        name: string;
        quantity: number;
        price: number;
      }>;
      for (const item of items) {
        const d = dishCounts.get(item.name) || { name: item.name, count: 0, revenue: 0 };
        d.count += item.quantity;
        d.revenue += item.price * item.quantity;
        dishCounts.set(item.name, d);
      }
    }
  }

  const validOrdersCount = orders.filter((o) => !['Cancelled', 'Rejected'].includes(String(o.orderStatus))).length;

  res.json({
    success: true,
    data: {
      restaurants: formatted,
      analytics: {
        totalOrders: orders.length,
        pendingOrders,
        completedOrders,
        totalRevenue: Math.round(totalRevenue * 100) / 100,
        averageOrderValue: validOrdersCount > 0 ? Math.round((totalRevenue / validOrdersCount) * 100) / 100 : 0,
        dailyRevenue: Array.from(dayMap.values()).sort((a, b) => a.date.localeCompare(b.date)).slice(-14),
        popularDishes: Array.from(dishCounts.values()).sort((a, b) => b.count - a.count).slice(0, 5),
        statusDistribution: Array.from(statusMap.entries()).map(([status, count]) => ({ status, count })),
      },
    },
  });
});

// Get single restaurant details + menu + reviews
router.get('/:id', optionalAuth, (req: AuthRequest, res: Response) => {
  const db = getDb();
  const restaurantRow = db
    .prepare('SELECT * FROM restaurants WHERE id = ?')
    .get(req.params.id) as Record<string, unknown> | undefined;

  if (!restaurantRow) {
    res.status(404).json({ success: false, message: 'Restaurant not found' });
    return;
  }

  const isOwnerOrAdmin =
    req.user && (req.user.role === 'admin' || req.user.id === String(restaurantRow.ownerId));
  if (restaurantRow.approvalStatus !== 'approved' && !isOwnerOrAdmin) {
    res.status(404).json({ success: false, message: 'Restaurant is not currently listed' });
    return;
  }

  const menu = db
    .prepare(
      `SELECT m.*, c.name as categoryName
       FROM menu_items m
       LEFT JOIN categories c ON c.id = m.categoryId
       WHERE m.restaurantId = ?
       ORDER BY m.isPopular DESC, m.name ASC`
    )
    .all(req.params.id) as Array<Record<string, unknown>>;

  const reviews = db
    .prepare(
      `SELECT r.*, u.name as customerName
       FROM reviews r
       JOIN users u ON u.id = r.userId
       WHERE r.restaurantId = ? AND r.isHidden = 0
       ORDER BY r.createdAt DESC`
    )
    .all(req.params.id);

  res.json({
    success: true,
    data: {
      restaurant: formatRestaurant(restaurantRow),
      menu: menu.map((m) => ({
        ...m,
        isAvailable: Boolean(m.isAvailable),
        isPopular: Boolean(m.isPopular),
      })),
      reviews,
    },
  });
});

// Get reviews for a restaurant
router.get('/:id/reviews', (req: Request, res: Response) => {
  const db = getDb();
  const reviews = db
    .prepare(
      `SELECT r.*, u.name as customerName
       FROM reviews r
       JOIN users u ON u.id = r.userId
       WHERE r.restaurantId = ? AND r.isHidden = 0
       ORDER BY r.createdAt DESC`
    )
    .all(req.params.id);

  res.json({ success: true, data: { reviews } });
});

// Create restaurant (Owner -> pending admin approval)
router.post('/', authenticate, requireRole('owner', 'admin'), (req: AuthRequest, res: Response) => {
  const {
    name,
    description,
    address,
    city,
    contactNumber,
    cuisines,
    coverImage,
    logo,
    openingHours,
    deliveryFee,
    deliveryTimeMinutes,
    minOrderAmount,
    priceForTwo,
  } = req.body || {};

  if (
    typeof name !== 'string' ||
    name.trim().length < 2 ||
    typeof description !== 'string' ||
    description.trim().length < 10 ||
    typeof address !== 'string' ||
    !address.trim() ||
    typeof city !== 'string' ||
    !city.trim() ||
    typeof contactNumber !== 'string' ||
    !contactNumber.trim()
  ) {
    res.status(400).json({
      success: false,
      message: 'Name, description (min 10 chars), address, city, and contact number are required',
    });
    return;
  }

  const cuisineArray = Array.isArray(cuisines)
    ? cuisines.filter((c): c is string => typeof c === 'string' && c.trim().length > 0).map((c) => c.trim())
    : typeof cuisines === 'string'
      ? cuisines
          .split(',')
          .map((c) => c.trim())
          .filter(Boolean)
      : ['Contemporary'];

  const db = getDb();
  const id = generateId('rest');
  const now = new Date().toISOString();
  const status = req.user!.role === 'admin' ? 'approved' : 'pending';

  db.prepare(`
    INSERT INTO restaurants (
      id, ownerId, name, description, address, city, contactNumber, cuisines,
      logo, coverImage, openingHours, deliveryFee, deliveryTimeMinutes,
      minOrderAmount, priceForTwo, approvalStatus, isOpen, ratingAvg, ratingCount,
      createdAt, updatedAt
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, 0, ?, ?)
  `).run(
    id,
    req.user!.id,
    name.trim().slice(0, 100),
    description.trim().slice(0, 500),
    address.trim().slice(0, 200),
    city.trim().slice(0, 60),
    contactNumber.trim().slice(0, 25),
    JSON.stringify(cuisineArray),
    sanitizeImageUrl(logo),
    sanitizeImageUrl(coverImage) || '/src/assets/images/restaurant_nordic_kitchen_1796727906547.jpg',
    typeof openingHours === 'string' && openingHours.trim() ? openingHours.trim() : '10:00 AM - 11:00 PM',
    parsePositiveInt(deliveryFee, 30, 500),
    Math.max(10, parsePositiveInt(deliveryTimeMinutes, 30, 180)),
    parsePositiveInt(minOrderAmount, 149, 5000),
    Math.max(100, parsePositiveInt(priceForTwo, 600, 10000)),
    status,
    now,
    now
  );

  const created = db.prepare('SELECT * FROM restaurants WHERE id = ?').get(id) as Record<string, unknown>;
  res.status(201).json({ success: true, data: { restaurant: formatRestaurant(created) } });
});

// Update restaurant (strict ownership check unless admin)
router.put('/:id', authenticate, requireRole('owner', 'admin'), (req: AuthRequest, res: Response) => {
  const db = getDb();
  const existing = db
    .prepare('SELECT * FROM restaurants WHERE id = ?')
    .get(req.params.id) as Record<string, unknown> | undefined;

  if (!existing) {
    res.status(404).json({ success: false, message: 'Restaurant not found' });
    return;
  }

  if (req.user!.role !== 'admin' && existing.ownerId !== req.user!.id) {
    res.status(403).json({ success: false, message: 'You can only manage your own restaurants' });
    return;
  }

  const body = req.body || {};
  const nextName = typeof body.name === 'string' && body.name.trim() ? body.name.trim() : String(existing.name);
  const nextDesc =
    typeof body.description === 'string' && body.description.trim()
      ? body.description.trim()
      : String(existing.description);
  const nextAddr =
    typeof body.address === 'string' && body.address.trim() ? body.address.trim() : String(existing.address);
  const nextCity = typeof body.city === 'string' && body.city.trim() ? body.city.trim() : String(existing.city);
  const nextContact =
    typeof body.contactNumber === 'string' && body.contactNumber.trim()
      ? body.contactNumber.trim()
      : String(existing.contactNumber);
  const nextHours =
    typeof body.openingHours === 'string' && body.openingHours.trim()
      ? body.openingHours.trim()
      : String(existing.openingHours);

  const nextCuisines =
    body.cuisines !== undefined
      ? JSON.stringify(
          Array.isArray(body.cuisines)
            ? body.cuisines.map((c: unknown) => String(c).trim()).filter(Boolean)
            : String(body.cuisines)
                .split(',')
                .map((c) => c.trim())
                .filter(Boolean)
        )
      : String(existing.cuisines);

  const nextLogo = body.logo !== undefined ? sanitizeImageUrl(body.logo) : String(existing.logo);
  const nextCover =
    body.coverImage !== undefined
      ? sanitizeImageUrl(body.coverImage) || String(existing.coverImage)
      : String(existing.coverImage);
  const nextOpen = body.isOpen !== undefined ? (body.isOpen ? 1 : 0) : Number(existing.isOpen);

  db.prepare(`
    UPDATE restaurants
    SET name = ?, description = ?, address = ?, city = ?, contactNumber = ?,
        cuisines = ?, logo = ?, coverImage = ?, openingHours = ?,
        deliveryFee = ?, deliveryTimeMinutes = ?, minOrderAmount = ?,
        priceForTwo = ?, isOpen = ?, updatedAt = ?
    WHERE id = ?
  `).run(
    nextName,
    nextDesc,
    nextAddr,
    nextCity,
    nextContact,
    nextCuisines,
    nextLogo,
    nextCover,
    nextHours,
    body.deliveryFee !== undefined ? parsePositiveInt(body.deliveryFee, 30, 500) : Number(existing.deliveryFee),
    body.deliveryTimeMinutes !== undefined
      ? Math.max(10, parsePositiveInt(body.deliveryTimeMinutes, 30, 180))
      : Number(existing.deliveryTimeMinutes),
    body.minOrderAmount !== undefined
      ? parsePositiveInt(body.minOrderAmount, 149, 5000)
      : Number(existing.minOrderAmount),
    body.priceForTwo !== undefined
      ? Math.max(100, parsePositiveInt(body.priceForTwo, 500, 10000))
      : Number(existing.priceForTwo),
    nextOpen,
    new Date().toISOString(),
    req.params.id
  );

  const updated = db.prepare('SELECT * FROM restaurants WHERE id = ?').get(req.params.id) as Record<
    string,
    unknown
  >;
  res.json({ success: true, data: { restaurant: formatRestaurant(updated) } });
});

// Delete restaurant
router.delete('/:id', authenticate, requireRole('owner', 'admin'), (req: AuthRequest, res: Response) => {
  const db = getDb();
  const existing = db
    .prepare('SELECT ownerId FROM restaurants WHERE id = ?')
    .get(req.params.id) as { ownerId: string } | undefined;

  if (!existing) {
    res.status(404).json({ success: false, message: 'Restaurant not found' });
    return;
  }
  if (req.user!.role !== 'admin' && existing.ownerId !== req.user!.id) {
    res.status(403).json({ success: false, message: 'Unauthorized to delete this restaurant' });
    return;
  }

  db.prepare('DELETE FROM restaurants WHERE id = ?').run(req.params.id);
  res.json({ success: true, message: 'Restaurant removed' });
});

export default router;
