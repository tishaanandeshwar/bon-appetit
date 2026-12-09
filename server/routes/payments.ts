import crypto from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import { getDb } from '../db.ts';
import { generateId } from '../seed.ts';
import { authenticate, type AuthRequest } from '../middleware/auth.ts';
import { timingSafeEqualStr } from '../utils/security.ts';

const router = Router();
const RUNTIME_PAYMENT_SECRET = crypto.randomBytes(32).toString('hex');

function getPaymentSecret(): { secret: string; isLiveRazorpay: boolean } {
  const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
  if (keyId && keySecret) {
    return { secret: keySecret, isLiveRazorpay: true };
  }
  return { secret: RUNTIME_PAYMENT_SECRET, isLiveRazorpay: false };
}

router.get('/config', (_req: Request, res: Response) => {
  const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
  const razorpayConfigured = Boolean(keyId && keySecret);
  res.json({
    success: true,
    data: {
      razorpayConfigured,
      testGatewayAvailable: !razorpayConfigured,
      keyId: keyId || null,
    },
  });
});

// Create payment order on backend (live Razorpay API when configured, HMAC test gateway otherwise)
router.post('/create-order', authenticate, async (req: AuthRequest, res: Response) => {
  const { orderId } = req.body || {};
  if (typeof orderId !== 'string' || !orderId.trim()) {
    res.status(400).json({ success: false, message: 'orderId is required' });
    return;
  }

  const db = getDb();
  const order = db
    .prepare('SELECT id, orderNumber, userId, totalAmount, paymentStatus, orderStatus FROM orders WHERE id = ?')
    .get(orderId.trim()) as
    | {
        id: string;
        orderNumber: string;
        userId: string;
        totalAmount: number;
        paymentStatus: string;
        orderStatus: string;
      }
    | undefined;

  if (!order) {
    res.status(404).json({ success: false, message: 'Order not found' });
    return;
  }
  if (order.userId !== req.user!.id) {
    res.status(403).json({ success: false, message: 'Unauthorized payment access' });
    return;
  }
  if (order.paymentStatus === 'paid') {
    res.status(409).json({ success: false, message: 'This order has already been paid' });
    return;
  }
  if (order.orderStatus === 'Cancelled' || order.orderStatus === 'Rejected') {
    res.status(400).json({ success: false, message: 'Cannot pay for a cancelled or rejected order' });
    return;
  }

  const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
  const amountPaise = Math.round(order.totalAmount * 100);

  if (keyId && keySecret) {
    try {
      const authToken = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
      const rzpResp = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${authToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: amountPaise,
          currency: 'INR',
          receipt: order.orderNumber,
        }),
      });

      if (!rzpResp.ok) {
        res.status(502).json({ success: false, message: 'Unable to initialize Razorpay order' });
        return;
      }

      const rzpOrder = (await rzpResp.json()) as { id: string; amount: number; currency: string };
      db.prepare("UPDATE payments SET provider = 'razorpay', providerOrderId = ? WHERE orderId = ?").run(
        rzpOrder.id,
        order.id
      );

      res.json({
        success: true,
        data: {
          mode: 'razorpay_live',
          razorpayOrderId: rzpOrder.id,
          amount: rzpOrder.amount,
          currency: rzpOrder.currency,
          keyId,
          orderNumber: order.orderNumber,
        },
      });
      return;
    } catch {
      res.status(502).json({ success: false, message: 'Payment gateway request failed' });
      return;
    }
  }

  // Test Gateway mode when live Razorpay keys are not set
  const testOrderId = `order_test_${crypto.randomBytes(8).toString('hex')}`;
  db.prepare("UPDATE payments SET provider = 'razorpay_test', providerOrderId = ?, paymentStatus = 'pending' WHERE orderId = ?").run(
    testOrderId,
    order.id
  );

  res.json({
    success: true,
    data: {
      mode: 'test_gateway',
      razorpayOrderId: testOrderId,
      amount: amountPaise,
      currency: 'INR',
      keyId: null,
      orderNumber: order.orderNumber,
    },
  });
});

// Test Gateway Authorization (disabled automatically whenever real RAZORPAY_KEY_SECRET is set)
router.post('/test-authorize', authenticate, (req: AuthRequest, res: Response) => {
  const { secret, isLiveRazorpay } = getPaymentSecret();
  if (isLiveRazorpay) {
    res.status(403).json({
      success: false,
      message: 'Test authorization is disabled when live Razorpay keys are configured',
    });
    return;
  }

  const { orderId, razorpayOrderId, channel, details, outcome } = req.body || {};
  if (typeof orderId !== 'string' || typeof razorpayOrderId !== 'string') {
    res.status(400).json({ success: false, message: 'orderId and razorpayOrderId are required' });
    return;
  }

  const validChannel = channel === 'card' || channel === 'netbanking' ? channel : 'upi';
  if (outcome !== 'fail') {
    if (validChannel === 'upi' && (typeof details?.upiId !== 'string' || !details.upiId.includes('@'))) {
      res.status(400).json({ success: false, message: 'Enter a valid UPI ID (e.g. name@upi)' });
      return;
    }
    if (
      validChannel === 'card' &&
      (typeof details?.cardNumber !== 'string' || details.cardNumber.replace(/\s+/g, '').length < 12)
    ) {
      res.status(400).json({ success: false, message: 'Enter at least 12 digits for test card number' });
      return;
    }
  }

  const db = getDb();
  const payment = db
    .prepare(
      `SELECT p.orderId, p.providerOrderId, p.paymentStatus, o.userId
       FROM payments p
       JOIN orders o ON o.id = p.orderId
       WHERE p.orderId = ?`
    )
    .get(orderId) as
    | { orderId: string; providerOrderId: string | null; paymentStatus: string; userId: string }
    | undefined;

  if (!payment) {
    res.status(404).json({ success: false, message: 'Payment record not found' });
    return;
  }
  if (payment.userId !== req.user!.id) {
    res.status(403).json({ success: false, message: 'Unauthorized payment access' });
    return;
  }
  if (payment.paymentStatus === 'paid') {
    res.status(409).json({ success: false, message: 'Order is already paid' });
    return;
  }
  if (payment.providerOrderId !== razorpayOrderId) {
    res.status(400).json({ success: false, message: 'Mismatched gateway order reference' });
    return;
  }

  if (outcome === 'fail') {
    const now = new Date().toISOString();
    db.prepare("UPDATE orders SET paymentStatus = 'failed', updatedAt = ? WHERE id = ?").run(now, orderId);
    db.prepare("UPDATE payments SET paymentStatus = 'failed' WHERE orderId = ?").run(orderId);
    res.status(402).json({
      success: false,
      message: 'Payment declined by test bank simulation. You can retry payment or pay on delivery.',
    });
    return;
  }

  const razorpayPaymentId = `pay_${validChannel}_${crypto.randomBytes(6).toString('hex')}`;
  const razorpaySignature = crypto
    .createHmac('sha256', secret)
    .update(`${razorpayOrderId}|${razorpayPaymentId}`)
    .digest('hex');

  res.json({
    success: true,
    data: {
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature,
    },
  });
});

// Verify payment signature on backend (used by both live Razorpay & Test Gateway)
router.post('/verify', authenticate, (req: AuthRequest, res: Response) => {
  const { orderId, razorpayOrderId, razorpayPaymentId, razorpaySignature } = req.body || {};
  const { secret } = getPaymentSecret();

  if (
    typeof orderId !== 'string' ||
    typeof razorpayOrderId !== 'string' ||
    typeof razorpayPaymentId !== 'string' ||
    typeof razorpaySignature !== 'string'
  ) {
    res.status(400).json({ success: false, message: 'Missing payment verification parameters' });
    return;
  }

  const db = getDb();
  const order = db
    .prepare(
      `SELECT o.id, o.orderNumber, o.userId, o.totalAmount, o.paymentStatus, p.providerOrderId
       FROM orders o
       LEFT JOIN payments p ON p.orderId = o.id
       WHERE o.id = ?`
    )
    .get(orderId) as
    | {
        id: string;
        orderNumber: string;
        userId: string;
        totalAmount: number;
        paymentStatus: string;
        providerOrderId: string | null;
      }
    | undefined;

  if (!order) {
    res.status(404).json({ success: false, message: 'Order not found' });
    return;
  }
  if (order.userId !== req.user!.id) {
    res.status(403).json({ success: false, message: 'Unauthorized' });
    return;
  }
  if (order.paymentStatus === 'paid') {
    res.status(409).json({ success: false, message: 'Duplicate payment verification ignored' });
    return;
  }
  if (order.providerOrderId && order.providerOrderId !== razorpayOrderId) {
    res.status(400).json({ success: false, message: 'Order reference mismatch' });
    return;
  }

  const expectedSignature = crypto
    .createHmac('sha256', secret)
    .update(`${razorpayOrderId}|${razorpayPaymentId}`)
    .digest('hex');

  if (!timingSafeEqualStr(expectedSignature, razorpaySignature)) {
    db.prepare("UPDATE orders SET paymentStatus = 'failed', updatedAt = ? WHERE id = ?").run(
      new Date().toISOString(),
      order.id
    );
    db.prepare("UPDATE payments SET paymentStatus = 'failed' WHERE orderId = ?").run(order.id);
    res.status(400).json({ success: false, message: 'Invalid payment signature' });
    return;
  }

  const duplicateTx = db
    .prepare('SELECT id FROM payments WHERE transactionId = ?')
    .get(razorpayPaymentId);
  if (duplicateTx) {
    res.status(409).json({ success: false, message: 'Transaction ID already recorded' });
    return;
  }

  const now = new Date().toISOString();
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(
      "UPDATE orders SET paymentStatus = 'paid', orderStatus = CASE WHEN orderStatus = 'Pending' THEN 'Confirmed' ELSE orderStatus END, updatedAt = ? WHERE id = ?"
    ).run(now, order.id);

    db.prepare(
      "UPDATE payments SET paymentStatus = 'paid', transactionId = ?, providerOrderId = ?, paidAt = ? WHERE orderId = ?"
    ).run(razorpayPaymentId, razorpayOrderId, now, order.id);

    db.prepare(`
      INSERT INTO notifications (id, userId, title, message, type, isRead, createdAt)
      VALUES (?, ?, ?, ?, 'payment', 0, ?)
    `).run(
      generateId('ntf'),
      order.userId,
      `Payment Confirmed (${order.orderNumber})`,
      `Online payment of ₹${order.totalAmount.toFixed(2)} verified (${razorpayPaymentId}).`,
      now
    );

    db.exec('COMMIT');
  } catch {
    db.exec('ROLLBACK');
    res.status(500).json({ success: false, message: 'Failed to finalize verified payment' });
    return;
  }

  res.json({
    success: true,
    message: 'Payment verified and recorded',
    data: { transactionId: razorpayPaymentId },
  });
});

// Webhook endpoint with HMAC-SHA256 verification
router.post('/webhook', (req: Request, res: Response) => {
  const webhookSecret = (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim();
  const signature = req.headers['x-razorpay-signature'];

  if (!webhookSecret || typeof signature !== 'string') {
    res.status(400).json({ success: false, message: 'Webhook verification unavailable' });
    return;
  }

  const rawBody = (req as Request & { rawBody?: Buffer }).rawBody;
  if (!rawBody) {
    res.status(400).json({ success: false, message: 'Raw body required for signature verification' });
    return;
  }

  const expected = crypto.createHmac('sha256', webhookSecret).update(rawBody).digest('hex');
  if (!timingSafeEqualStr(expected, signature)) {
    res.status(401).json({ success: false, message: 'Invalid webhook signature' });
    return;
  }

  const event = req.body;
  if (event?.event === 'payment.captured' && event?.payload?.payment?.entity) {
    const entity = event.payload.payment.entity;
    const providerOrderId = String(entity.order_id || '');
    const transactionId = String(entity.id || '');
    if (providerOrderId && transactionId) {
      const db = getDb();
      const payment = db
        .prepare('SELECT orderId, paymentStatus FROM payments WHERE providerOrderId = ?')
        .get(providerOrderId) as { orderId: string; paymentStatus: string } | undefined;

      if (payment && payment.paymentStatus !== 'paid') {
        const now = new Date().toISOString();
        db.prepare("UPDATE payments SET paymentStatus = 'paid', transactionId = ?, paidAt = ? WHERE orderId = ?").run(
          transactionId,
          now,
          payment.orderId
        );
        db.prepare("UPDATE orders SET paymentStatus = 'paid', updatedAt = ? WHERE id = ?").run(now, payment.orderId);
      }
    }
  }

  res.json({ success: true });
});

export default router;
