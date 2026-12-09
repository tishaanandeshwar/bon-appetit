import { Router, type Response } from 'express';
import { getDb } from '../db.ts';
import { generateId } from '../seed.ts';
import { authenticate, requireRole, type AuthRequest } from '../middleware/auth.ts';
import { calculateCouponDiscount } from './coupons.ts';

const router = Router();
router.use(authenticate);

const ALLOWED_TRANSITIONS: Record<string, string[]> = {
  Pending: ['Confirmed', 'Rejected', 'Cancelled'],
  Confirmed: ['Preparing', 'Rejected', 'Cancelled'],
  Preparing: ['Ready for Pickup'],
  'Ready for Pickup': ['Out for Delivery', 'Delivered'],
  'Out for Delivery': ['Delivered'],
  Delivered: [],
  Cancelled: [],
  Rejected: [],
};

function hydrateOrder(row: Record<string, unknown>) {
  return {
    ...row,
    items: JSON.parse(String(row.items || '[]')),
    deliveryAddress: JSON.parse(String(row.deliveryAddress || '{}')),
  };
}

// Place order from authenticated user's persisted cart (strict backend price & total calculation)
router.post('/', (req: AuthRequest, res: Response) => {
  const { deliveryAddress, contactPhone, couponCode, paymentMethod, specialInstructions } = req.body || {};

  if (
    !deliveryAddress ||
    typeof deliveryAddress !== 'object' ||
    typeof deliveryAddress.fullAddress !== 'string' ||
    !deliveryAddress.fullAddress.trim() ||
    typeof deliveryAddress.city !== 'string' ||
    !deliveryAddress.city.trim()
  ) {
    res.status(400).json({ success: false, message: 'Complete delivery address is required' });
    return;
  }

  if (typeof contactPhone !== 'string' || contactPhone.trim().length < 7) {
    res.status(400).json({ success: false, message: 'Valid contact phone number is required' });
    return;
  }

  const chosenPaymentMethod = paymentMethod === 'razorpay' ? 'razorpay' : 'cod';

  const db = getDb();
  const userId = req.user!.id;

  const cart = db.prepare('SELECT id, restaurantId FROM carts WHERE userId = ?').get(userId) as
    | { id: string; restaurantId: string | null }
    | undefined;

  if (!cart || !cart.restaurantId) {
    res.status(400).json({ success: false, message: 'Your shopping cart is empty' });
    return;
  }

  const restaurant = db
    .prepare('SELECT * FROM restaurants WHERE id = ?')
    .get(cart.restaurantId) as
    | {
        id: string;
        ownerId: string;
        name: string;
        deliveryFee: number;
        minOrderAmount: number;
        approvalStatus: string;
        isOpen: number;
      }
    | undefined;

  if (!restaurant || restaurant.approvalStatus !== 'approved' || !restaurant.isOpen) {
    res.status(400).json({ success: false, message: 'Restaurant is currently closed or unavailable' });
    return;
  }

  const cartItems = db
    .prepare(
      `SELECT ci.quantity, m.id as menuItemId, m.name, m.price, m.foodType, m.isAvailable, m.image
       FROM cart_items ci
       JOIN menu_items m ON m.id = ci.menuItemId
       WHERE ci.cartId = ?`
    )
    .all(cart.id) as Array<{
    quantity: number;
    menuItemId: string;
    name: string;
    price: number;
    foodType: string;
    isAvailable: number;
    image: string;
  }>;

  if (cartItems.length === 0) {
    res.status(400).json({ success: false, message: 'Your shopping cart is empty' });
    return;
  }

  const unavailable = cartItems.find((i) => !i.isAvailable);
  if (unavailable) {
    res.status(400).json({
      success: false,
      message: `${unavailable.name} is currently unavailable. Please remove it from your cart.`,
    });
    return;
  }

  const subtotal = Math.round(cartItems.reduce((sum, item) => sum + item.price * item.quantity, 0) * 100) / 100;
  if (subtotal < restaurant.minOrderAmount) {
    res.status(400).json({
      success: false,
      message: `Minimum order amount for ${restaurant.name} is ₹${restaurant.minOrderAmount}`,
    });
    return;
  }

  let discount = 0;
  let validCouponId: string | undefined;
  let normalizedCouponCode: string | null = null;
  if (typeof couponCode === 'string' && couponCode.trim()) {
    const couponCheck = calculateCouponDiscount(couponCode, subtotal);
    if (!couponCheck.valid) {
      res.status(400).json({ success: false, message: couponCheck.message });
      return;
    }
    discount = couponCheck.discount;
    validCouponId = couponCheck.couponId;
    normalizedCouponCode = couponCode.trim().toUpperCase();
  }

  const tax = Math.round(subtotal * 0.05 * 100) / 100;
  const deliveryFee = restaurant.deliveryFee;
  const totalAmount = Math.max(0, Math.round((subtotal + tax + deliveryFee - discount) * 100) / 100);

  const orderId = generateId('ord');
  const orderNumber = `BA-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;
  const paymentId = generateId('pay');
  const now = new Date().toISOString();

  const snapshotItems = cartItems.map((i) => ({
    menuItemId: i.menuItemId,
    name: i.name,
    price: i.price,
    quantity: i.quantity,
    foodType: i.foodType,
    image: i.image,
  }));

  const cleanAddress = {
    addressLabel: String(deliveryAddress.addressLabel || 'Delivery').slice(0, 40),
    fullAddress: deliveryAddress.fullAddress.trim().slice(0, 250),
    city: deliveryAddress.city.trim().slice(0, 80),
    state: String(deliveryAddress.state || '').trim().slice(0, 80),
    postalCode: String(deliveryAddress.postalCode || '').trim().slice(0, 20),
  };

  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(`
      INSERT INTO orders (
        id, orderNumber, userId, restaurantId, deliveryAddress, contactPhone,
        items, subtotal, tax, deliveryFee, discount, couponCode, totalAmount,
        paymentMethod, paymentStatus, orderStatus, specialInstructions, createdAt, updatedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 'Pending', ?, ?, ?)
    `).run(
      orderId,
      orderNumber,
      userId,
      restaurant.id,
      JSON.stringify(cleanAddress),
      contactPhone.trim().slice(0, 25),
      JSON.stringify(snapshotItems),
      subtotal,
      tax,
      deliveryFee,
      discount,
      normalizedCouponCode,
      totalAmount,
      chosenPaymentMethod,
      typeof specialInstructions === 'string' ? specialInstructions.trim().slice(0, 300) : '',
      now,
      now
    );

    db.prepare(`
      INSERT INTO payments (id, orderId, userId, provider, amount, paymentMethod, paymentStatus, createdAt)
      VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)
    `).run(paymentId, orderId, userId, chosenPaymentMethod === 'razorpay' ? 'razorpay' : 'cod', totalAmount, chosenPaymentMethod, now);

    if (validCouponId) {
      db.prepare('UPDATE coupons SET usedCount = usedCount + 1 WHERE id = ?').run(validCouponId);
    }

    // Clear cart for COD immediately; for Razorpay keep or clear once verified? Clearing cart on order creation prevents stale duplicate orders
    db.prepare('DELETE FROM cart_items WHERE cartId = ?').run(cart.id);
    db.prepare('UPDATE carts SET restaurantId = NULL, updatedAt = ? WHERE id = ?').run(now, cart.id);

    // Notifications for customer and restaurant owner
    db.prepare(`
      INSERT INTO notifications (id, userId, title, message, type, isRead, createdAt)
      VALUES (?, ?, ?, ?, 'order', 0, ?)
    `).run(
      generateId('ntf'),
      userId,
      `Order ${orderNumber} Placed`,
      `Your order with ${restaurant.name} for ₹${totalAmount} is awaiting confirmation.`,
      now
    );

    db.prepare(`
      INSERT INTO notifications (id, userId, title, message, type, isRead, createdAt)
      VALUES (?, ?, ?, ?, 'order', 0, ?)
    `).run(
      generateId('ntf'),
      restaurant.ownerId,
      `New Order ${orderNumber}`,
      `Incoming order for ₹${totalAmount} at ${restaurant.name}.`,
      now
    );

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(500).json({ success: false, message: 'Failed to place order' });
    return;
  }

  const created = db
    .prepare(
      `SELECT o.*, r.name as restaurantName, r.address as restaurantAddress, r.city as restaurantCity
       FROM orders o
       JOIN restaurants r ON r.id = o.restaurantId
       WHERE o.id = ?`
    )
    .get(orderId) as Record<string, unknown>;

  res.status(201).json({ success: true, data: { order: hydrateOrder(created) } });
});

// List orders scoped strictly by role
router.get('/', (req: AuthRequest, res: Response) => {
  const db = getDb();
  const { status, restaurantId } = req.query;
  const user = req.user!;

  let query = `
    SELECT o.*, r.name as restaurantName, r.address as restaurantAddress, r.city as restaurantCity,
           u.name as customerName, u.email as customerEmail
    FROM orders o
    JOIN restaurants r ON r.id = o.restaurantId
    JOIN users u ON u.id = o.userId
    WHERE 1=1
  `;
  const params: Array<string> = [];

  if (user.role === 'customer') {
    query += ' AND o.userId = ?';
    params.push(user.id);
  } else if (user.role === 'owner') {
    query += ' AND r.ownerId = ?';
    params.push(user.id);
  }

  if (typeof status === 'string' && status.trim() && status !== 'all') {
    query += ' AND o.orderStatus = ?';
    params.push(status.trim());
  }

  if (typeof restaurantId === 'string' && restaurantId.trim()) {
    query += ' AND o.restaurantId = ?';
    params.push(restaurantId.trim());
  }

  query += ' ORDER BY o.createdAt DESC LIMIT 200';
  const rows = db.prepare(query).all(...params) as Array<Record<string, unknown>>;

  res.json({ success: true, data: { orders: rows.map(hydrateOrder) } });
});

// Get single order (owner of order, restaurant owner, or admin only)
router.get('/:id', (req: AuthRequest, res: Response) => {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT o.*, r.name as restaurantName, r.address as restaurantAddress, r.city as restaurantCity,
              r.ownerId as restaurantOwnerId, r.deliveryTimeMinutes,
              u.name as customerName, u.email as customerEmail,
              p.provider as paymentProvider, p.transactionId, p.paidAt
       FROM orders o
       JOIN restaurants r ON r.id = o.restaurantId
       JOIN users u ON u.id = o.userId
       LEFT JOIN payments p ON p.orderId = o.id
       WHERE o.id = ? OR o.orderNumber = ?`
    )
    .get(req.params.id, req.params.id) as Record<string, unknown> | undefined;

  if (!row) {
    res.status(404).json({ success: false, message: 'Order not found' });
    return;
  }

  const user = req.user!;
  const isAllowed =
    user.role === 'admin' ||
    row.userId === user.id ||
    (user.role === 'owner' && row.restaurantOwnerId === user.id);

  if (!isAllowed) {
    res.status(403).json({ success: false, message: 'Unauthorized to view this order' });
    return;
  }

  const review = db.prepare('SELECT * FROM reviews WHERE orderId = ?').get(String(row.id));

  res.json({
    success: true,
    data: {
      order: hydrateOrder(row),
      hasReviewed: Boolean(review),
    },
  });
});

// Update order status (Owner of restaurant or Admin)
router.patch('/:id/status', requireRole('owner', 'admin'), (req: AuthRequest, res: Response) => {
  const { orderStatus, rejectionReason } = req.body || {};
  if (typeof orderStatus !== 'string' || !orderStatus.trim()) {
    res.status(400).json({ success: false, message: 'orderStatus is required' });
    return;
  }

  const db = getDb();
  const order = db
    .prepare(
      `SELECT o.*, r.ownerId as restaurantOwnerId, r.name as restaurantName
       FROM orders o
       JOIN restaurants r ON r.id = o.restaurantId
       WHERE o.id = ?`
    )
    .get(req.params.id) as Record<string, unknown> | undefined;

  if (!order) {
    res.status(404).json({ success: false, message: 'Order not found' });
    return;
  }

  if (req.user!.role !== 'admin' && order.restaurantOwnerId !== req.user!.id) {
    res.status(403).json({ success: false, message: 'You can only manage orders for your own restaurant' });
    return;
  }

  const currentStatus = String(order.orderStatus);
  const allowedNext = ALLOWED_TRANSITIONS[currentStatus] || [];
  if (!allowedNext.includes(orderStatus)) {
    res.status(400).json({
      success: false,
      message: `Cannot transition order from ${currentStatus} to ${orderStatus}`,
    });
    return;
  }

  if (orderStatus === 'Rejected' && (typeof rejectionReason !== 'string' || !rejectionReason.trim())) {
    res.status(400).json({ success: false, message: 'Please provide a rejection reason' });
    return;
  }

  const now = new Date().toISOString();
  let nextPaymentStatus = String(order.paymentStatus);
  if (orderStatus === 'Delivered' && order.paymentMethod === 'cod') {
    nextPaymentStatus = 'paid';
  }

  db.exec('BEGIN IMMEDIATE');
  try {
    const orderIdStr = String(order.id);
    const nextRejection =
      orderStatus === 'Rejected'
        ? String(rejectionReason).trim().slice(0, 250)
        : order.rejectionReason
          ? String(order.rejectionReason)
          : null;

    db.prepare(
      'UPDATE orders SET orderStatus = ?, rejectionReason = ?, paymentStatus = ?, updatedAt = ? WHERE id = ?'
    ).run(orderStatus, nextRejection, nextPaymentStatus, now, orderIdStr);

    if (orderStatus === 'Delivered' && order.paymentMethod === 'cod') {
      db.prepare("UPDATE payments SET paymentStatus = 'paid', paidAt = ? WHERE orderId = ?").run(now, orderIdStr);
    }

    db.prepare(`
      INSERT INTO notifications (id, userId, title, message, type, isRead, createdAt)
      VALUES (?, ?, ?, ?, 'order', 0, ?)
    `).run(
      generateId('ntf'),
      String(order.userId),
      `Order ${order.orderNumber} ${orderStatus}`,
      `${order.restaurantName} updated your order status to ${orderStatus}.`,
      now
    );

    db.exec('COMMIT');
  } catch {
    db.exec('ROLLBACK');
    res.status(500).json({ success: false, message: 'Failed to update order status' });
    return;
  }

  const updated = db
    .prepare(
      `SELECT o.*, r.name as restaurantName, r.address as restaurantAddress, r.city as restaurantCity
       FROM orders o
       JOIN restaurants r ON r.id = o.restaurantId
       WHERE o.id = ?`
    )
    .get(String(order.id)) as Record<string, unknown>;

  res.json({ success: true, data: { order: hydrateOrder(updated) } });
});

// Customer cancels Pending or Confirmed order
router.post('/:id/cancel', (req: AuthRequest, res: Response) => {
  const db = getDb();
  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id) as
    | Record<string, unknown>
    | undefined;

  if (!order) {
    res.status(404).json({ success: false, message: 'Order not found' });
    return;
  }

  if (req.user!.role !== 'admin' && order.userId !== req.user!.id) {
    res.status(403).json({ success: false, message: 'Unauthorized to cancel this order' });
    return;
  }

  if (!['Pending', 'Confirmed'].includes(String(order.orderStatus))) {
    res.status(400).json({
      success: false,
      message: 'Orders already being prepared cannot be cancelled',
    });
    return;
  }

  const now = new Date().toISOString();
  const nextPayStatus = order.paymentStatus === 'paid' ? 'refunded' : 'failed';
  const orderIdStr = String(order.id);

  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare("UPDATE orders SET orderStatus = 'Cancelled', paymentStatus = ?, updatedAt = ? WHERE id = ?").run(
      nextPayStatus,
      now,
      orderIdStr
    );
    db.prepare('UPDATE payments SET paymentStatus = ? WHERE orderId = ?').run(nextPayStatus, orderIdStr);
    db.exec('COMMIT');
  } catch {
    db.exec('ROLLBACK');
    res.status(500).json({ success: false, message: 'Failed to cancel order' });
    return;
  }

  res.json({ success: true, message: 'Order cancelled successfully' });
});

export default router;
