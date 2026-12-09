import { Router, type Response } from 'express';
import { getDb } from '../db.ts';
import { generateId } from '../seed.ts';
import { authenticate, type AuthRequest } from '../middleware/auth.ts';
import { parsePositiveInt } from '../utils/security.ts';

const router = Router();
router.use(authenticate);

function getHydratedCart(userId: string) {
  const db = getDb();
  let cart = db.prepare('SELECT * FROM carts WHERE userId = ?').get(userId) as
    | { id: string; userId: string; restaurantId: string | null; updatedAt: string }
    | undefined;

  if (!cart) {
    const id = generateId('cart');
    const now = new Date().toISOString();
    db.prepare('INSERT INTO carts (id, userId, restaurantId, updatedAt) VALUES (?, ?, NULL, ?)').run(
      id,
      userId,
      now
    );
    cart = { id, userId, restaurantId: null, updatedAt: now };
  }

  const items = db
    .prepare(
      `SELECT ci.id, ci.menuItemId, ci.quantity, m.name, m.price, m.image, m.foodType, m.isAvailable
       FROM cart_items ci
       JOIN menu_items m ON m.id = ci.menuItemId
       WHERE ci.cartId = ?`
    )
    .all(cart.id) as Array<{
    id: string;
    menuItemId: string;
    quantity: number;
    name: string;
    price: number;
    image: string;
    foodType: string;
    isAvailable: number;
  }>;

  let restaurant = null;
  if (cart.restaurantId) {
    restaurant = db
      .prepare('SELECT id, name, deliveryFee, minOrderAmount, deliveryTimeMinutes, isOpen, city FROM restaurants WHERE id = ?')
      .get(cart.restaurantId) as Record<string, unknown> | undefined;
  }

  const subtotal = Math.round(items.reduce((sum, i) => sum + i.price * i.quantity, 0) * 100) / 100;
  const deliveryFee = items.length > 0 && restaurant ? Number(restaurant.deliveryFee || 0) : 0;
  const tax = Math.round(subtotal * 0.05 * 100) / 100;
  const totalAmount = Math.round((subtotal + tax + deliveryFee) * 100) / 100;

  return {
    id: cart.id,
    restaurantId: cart.restaurantId,
    restaurant,
    items: items.map((i) => ({ ...i, isAvailable: Boolean(i.isAvailable) })),
    subtotal,
    tax,
    deliveryFee,
    totalAmount,
  };
}

router.get('/', (req: AuthRequest, res: Response) => {
  const cart = getHydratedCart(req.user!.id);
  res.json({ success: true, data: { cart } });
});

router.post('/items', (req: AuthRequest, res: Response) => {
  const { menuItemId, quantity, replaceCart } = req.body || {};
  if (typeof menuItemId !== 'string' || !menuItemId.trim()) {
    res.status(400).json({ success: false, message: 'menuItemId is required' });
    return;
  }

  const qty = Math.max(1, parsePositiveInt(quantity, 1, 25));
  const db = getDb();
  const menuItem = db
    .prepare(
      `SELECT m.*, r.name as restaurantName, r.approvalStatus, r.isOpen
       FROM menu_items m
       JOIN restaurants r ON r.id = m.restaurantId
       WHERE m.id = ?`
    )
    .get(menuItemId.trim()) as
    | {
        id: string;
        restaurantId: string;
        restaurantName: string;
        approvalStatus: string;
        isOpen: number;
        isAvailable: number;
      }
    | undefined;

  if (!menuItem) {
    res.status(404).json({ success: false, message: 'Dish not found' });
    return;
  }
  if (menuItem.approvalStatus !== 'approved' || !menuItem.isOpen) {
    res.status(400).json({ success: false, message: 'This restaurant is currently closed for orders' });
    return;
  }
  if (!menuItem.isAvailable) {
    res.status(400).json({ success: false, message: 'This dish is currently unavailable' });
    return;
  }

  const userId = req.user!.id;
  const currentCart = getHydratedCart(userId);

  if (
    currentCart.restaurantId &&
    currentCart.restaurantId !== menuItem.restaurantId &&
    currentCart.items.length > 0 &&
    !replaceCart
  ) {
    res.status(409).json({
      success: false,
      requiresConfirmation: true,
      currentRestaurantName: currentCart.restaurant ? String(currentCart.restaurant.name) : 'another restaurant',
      newRestaurantName: menuItem.restaurantName,
      message: `Your cart contains items from ${currentCart.restaurant ? String(currentCart.restaurant.name) : 'another restaurant'}. Replace cart with items from ${menuItem.restaurantName}?`,
    });
    return;
  }

  const now = new Date().toISOString();
  db.exec('BEGIN IMMEDIATE');
  try {
    if (replaceCart || !currentCart.restaurantId || currentCart.items.length === 0) {
      if (currentCart.restaurantId !== menuItem.restaurantId) {
        db.prepare('DELETE FROM cart_items WHERE cartId = ?').run(currentCart.id);
      }
      db.prepare('UPDATE carts SET restaurantId = ?, updatedAt = ? WHERE id = ?').run(
        menuItem.restaurantId,
        now,
        currentCart.id
      );
    }

    const existingItem = db
      .prepare('SELECT id, quantity FROM cart_items WHERE cartId = ? AND menuItemId = ?')
      .get(currentCart.id, menuItem.id) as { id: string; quantity: number } | undefined;

    if (existingItem) {
      const nextQty = Math.min(25, existingItem.quantity + qty);
      db.prepare('UPDATE cart_items SET quantity = ? WHERE id = ?').run(nextQty, existingItem.id);
    } else {
      db.prepare('INSERT INTO cart_items (id, cartId, menuItemId, quantity) VALUES (?, ?, ?, ?)').run(
        generateId('ci'),
        currentCart.id,
        menuItem.id,
        qty
      );
    }
    db.prepare('UPDATE carts SET updatedAt = ? WHERE id = ?').run(now, currentCart.id);
    db.exec('COMMIT');
  } catch {
    db.exec('ROLLBACK');
    res.status(500).json({ success: false, message: 'Failed to update cart' });
    return;
  }

  res.status(201).json({ success: true, data: { cart: getHydratedCart(userId) } });
});

router.put('/items/:itemId', (req: AuthRequest, res: Response) => {
  const { quantity } = req.body || {};
  const qty = parsePositiveInt(quantity, -1, 25);
  const db = getDb();
  const cart = getHydratedCart(req.user!.id);

  const existing = db
    .prepare('SELECT id FROM cart_items WHERE id = ? AND cartId = ?')
    .get(req.params.itemId, cart.id);

  if (!existing) {
    res.status(404).json({ success: false, message: 'Cart item not found' });
    return;
  }

  if (qty <= 0) {
    db.prepare('DELETE FROM cart_items WHERE id = ?').run(req.params.itemId);
    const remaining = db.prepare('SELECT COUNT(*) as c FROM cart_items WHERE cartId = ?').get(cart.id) as { c: number };
    if (remaining.c === 0) {
      db.prepare('UPDATE carts SET restaurantId = NULL WHERE id = ?').run(cart.id);
    }
  } else {
    db.prepare('UPDATE cart_items SET quantity = ? WHERE id = ?').run(qty, req.params.itemId);
  }

  db.prepare('UPDATE carts SET updatedAt = ? WHERE id = ?').run(new Date().toISOString(), cart.id);
  res.json({ success: true, data: { cart: getHydratedCart(req.user!.id) } });
});

router.delete('/items/:itemId', (req: AuthRequest, res: Response) => {
  const db = getDb();
  const cart = getHydratedCart(req.user!.id);
  db.prepare('DELETE FROM cart_items WHERE id = ? AND cartId = ?').run(req.params.itemId, cart.id);
  const remaining = db.prepare('SELECT COUNT(*) as c FROM cart_items WHERE cartId = ?').get(cart.id) as { c: number };
  if (remaining.c === 0) {
    db.prepare('UPDATE carts SET restaurantId = NULL WHERE id = ?').run(cart.id);
  }
  res.json({ success: true, data: { cart: getHydratedCart(req.user!.id) } });
});

router.delete('/', (req: AuthRequest, res: Response) => {
  const db = getDb();
  const cart = getHydratedCart(req.user!.id);
  db.prepare('DELETE FROM cart_items WHERE cartId = ?').run(cart.id);
  db.prepare('UPDATE carts SET restaurantId = NULL, updatedAt = ? WHERE id = ?').run(
    new Date().toISOString(),
    cart.id
  );
  res.json({ success: true, data: { cart: getHydratedCart(req.user!.id) } });
});

export default router;
