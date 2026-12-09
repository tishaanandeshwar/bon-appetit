import { Router, type Request, type Response } from 'express';
import { getDb } from '../db.ts';
import { generateId } from '../seed.ts';
import { authenticate, requireRole, type AuthRequest } from '../middleware/auth.ts';
import { parsePositiveFloat, parsePositiveInt, sanitizeImageUrl } from '../utils/security.ts';

const router = Router();

// Get popular available dishes (optionally filtered by city)
router.get('/popular', (req: Request, res: Response) => {
  const db = getDb();
  const city = typeof req.query.city === 'string' ? req.query.city.trim() : '';

  let sql = `
    SELECT m.*, r.name as restaurantName, r.city as restaurantCity, c.name as categoryName
    FROM menu_items m
    JOIN restaurants r ON r.id = m.restaurantId
    LEFT JOIN categories c ON c.id = m.categoryId
    WHERE r.approvalStatus = 'approved' AND r.isOpen = 1 AND m.isAvailable = 1 AND m.isPopular = 1
  `;
  const params: string[] = [];
  if (city && city.toLowerCase() !== 'all') {
    sql += ' AND LOWER(r.city) = LOWER(?)';
    params.push(city);
  }
  sql += ' ORDER BY r.ratingAvg DESC, m.name ASC LIMIT 6';

  const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
  res.json({
    success: true,
    data: {
      items: rows.map((r) => ({
        ...r,
        isAvailable: Boolean(r.isAvailable),
        isPopular: Boolean(r.isPopular),
      })),
    },
  });
});

// Get menu items for a restaurant
router.get('/:restaurantId', (req: Request, res: Response) => {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT m.*, c.name as categoryName
       FROM menu_items m
       LEFT JOIN categories c ON c.id = m.categoryId
       WHERE m.restaurantId = ?
       ORDER BY m.isPopular DESC, m.name ASC`
    )
    .all(req.params.restaurantId) as Array<Record<string, unknown>>;

  res.json({
    success: true,
    data: {
      items: rows.map((r) => ({
        ...r,
        isAvailable: Boolean(r.isAvailable),
        isPopular: Boolean(r.isPopular),
      })),
    },
  });
});

// Create menu item (Owner of restaurant or Admin)
router.post('/', authenticate, requireRole('owner', 'admin'), (req: AuthRequest, res: Response) => {
  const { restaurantId, categoryId, name, description, image, price, foodType, preparationTime, isAvailable, isPopular } =
    req.body || {};

  if (typeof restaurantId !== 'string' || !restaurantId.trim()) {
    res.status(400).json({ success: false, message: 'Restaurant ID is required' });
    return;
  }
  if (typeof name !== 'string' || name.trim().length < 2) {
    res.status(400).json({ success: false, message: 'Dish name must be at least 2 characters' });
    return;
  }
  const numericPrice = parsePositiveFloat(price, -1, 100000);
  if (numericPrice <= 0) {
    res.status(400).json({ success: false, message: 'Valid positive price is required' });
    return;
  }

  const db = getDb();
  const restaurant = db
    .prepare('SELECT id, ownerId FROM restaurants WHERE id = ?')
    .get(restaurantId.trim()) as { id: string; ownerId: string } | undefined;

  if (!restaurant) {
    res.status(404).json({ success: false, message: 'Restaurant not found' });
    return;
  }

  if (req.user!.role !== 'admin' && restaurant.ownerId !== req.user!.id) {
    res.status(403).json({ success: false, message: 'You can only add menu items to your own restaurant' });
    return;
  }

  const validFoodType = foodType === 'non-veg' || foodType === 'vegan' ? foodType : 'veg';
  const id = generateId('item');
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO menu_items (
      id, restaurantId, categoryId, name, description, image, price,
      foodType, preparationTime, isAvailable, isPopular, createdAt, updatedAt
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    restaurant.id,
    typeof categoryId === 'string' && categoryId.trim() ? categoryId.trim() : null,
    name.trim().slice(0, 100),
    typeof description === 'string' ? description.trim().slice(0, 400) : '',
    sanitizeImageUrl(image) || '/src/assets/images/hero_foodiehub_dining_1796727904953.jpg',
    numericPrice,
    validFoodType,
    Math.max(5, parsePositiveInt(preparationTime, 20, 180)),
    isAvailable === false ? 0 : 1,
    isPopular ? 1 : 0,
    now,
    now
  );

  const created = db.prepare('SELECT * FROM menu_items WHERE id = ?').get(id) as Record<string, unknown>;
  res.status(201).json({
    success: true,
    data: {
      item: { ...created, isAvailable: Boolean(created.isAvailable), isPopular: Boolean(created.isPopular) },
    },
  });
});

// Update menu item
router.put('/:id', authenticate, requireRole('owner', 'admin'), (req: AuthRequest, res: Response) => {
  const db = getDb();
  const existing = db
    .prepare(
      `SELECT m.*, r.ownerId
       FROM menu_items m
       JOIN restaurants r ON r.id = m.restaurantId
       WHERE m.id = ?`
    )
    .get(req.params.id) as Record<string, unknown> | undefined;

  if (!existing) {
    res.status(404).json({ success: false, message: 'Menu item not found' });
    return;
  }

  if (req.user!.role !== 'admin' && existing.ownerId !== req.user!.id) {
    res.status(403).json({ success: false, message: 'You can only modify menu items for your own restaurant' });
    return;
  }

  const body = req.body || {};
  const nextPrice =
    body.price !== undefined ? parsePositiveFloat(body.price, Number(existing.price), 100000) : Number(existing.price);
  if (nextPrice <= 0) {
    res.status(400).json({ success: false, message: 'Price must be greater than zero' });
    return;
  }

  const nextFoodType =
    body.foodType === 'veg' || body.foodType === 'non-veg' || body.foodType === 'vegan'
      ? body.foodType
      : String(existing.foodType);

  db.prepare(`
    UPDATE menu_items
    SET categoryId = ?, name = ?, description = ?, image = ?, price = ?,
        foodType = ?, preparationTime = ?, isAvailable = ?, isPopular = ?, updatedAt = ?
    WHERE id = ?
  `).run(
    body.categoryId !== undefined ? (body.categoryId || null) : existing.categoryId,
    typeof body.name === 'string' && body.name.trim() ? body.name.trim().slice(0, 100) : String(existing.name),
    typeof body.description === 'string' ? body.description.trim().slice(0, 400) : String(existing.description),
    body.image !== undefined ? sanitizeImageUrl(body.image) || String(existing.image) : String(existing.image),
    nextPrice,
    nextFoodType,
    body.preparationTime !== undefined
      ? Math.max(5, parsePositiveInt(body.preparationTime, 20, 180))
      : Number(existing.preparationTime),
    body.isAvailable !== undefined ? (body.isAvailable ? 1 : 0) : Number(existing.isAvailable),
    body.isPopular !== undefined ? (body.isPopular ? 1 : 0) : Number(existing.isPopular),
    new Date().toISOString(),
    req.params.id
  );

  const updated = db.prepare('SELECT * FROM menu_items WHERE id = ?').get(req.params.id) as Record<string, unknown>;
  res.json({
    success: true,
    data: {
      item: { ...updated, isAvailable: Boolean(updated.isAvailable), isPopular: Boolean(updated.isPopular) },
    },
  });
});

// Delete menu item
router.delete('/:id', authenticate, requireRole('owner', 'admin'), (req: AuthRequest, res: Response) => {
  const db = getDb();
  const existing = db
    .prepare(
      `SELECT m.id, r.ownerId
       FROM menu_items m
       JOIN restaurants r ON r.id = m.restaurantId
       WHERE m.id = ?`
    )
    .get(req.params.id) as { id: string; ownerId: string } | undefined;

  if (!existing) {
    res.status(404).json({ success: false, message: 'Menu item not found' });
    return;
  }

  if (req.user!.role !== 'admin' && existing.ownerId !== req.user!.id) {
    res.status(403).json({ success: false, message: 'Unauthorized to delete this menu item' });
    return;
  }

  db.prepare('DELETE FROM menu_items WHERE id = ?').run(req.params.id);
  res.json({ success: true, message: 'Menu item deleted' });
});

export default router;
