import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.ts';
import { closeDb } from '../db.ts';

let app: ReturnType<typeof createApp>;
let tempDbFile: string;

describe('Bon Appétit End-to-End API & Security Suite', () => {
  let customerToken = '';
  let customer2Token = '';
  let ownerToken = '';
  let owner2Token = '';
  let adminToken = '';

  let ownerRestaurantId = '';
  let ownerDishId = '';
  let orderId = '';

  beforeAll(() => {
    tempDbFile = path.join(os.tmpdir(), `foodiehub-test-${Date.now()}.db`);
    process.env.FOODIEHUB_DB_PATH = tempDbFile;
    app = createApp();
  });

  afterAll(() => {
    closeDb();
    if (fs.existsSync(tempDbFile)) {
      fs.unlinkSync(tempDbFile);
    }
  });

  it('returns healthy status from /api/health', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('healthy');
  });

  it('lists Nagpur restaurants and Indian food menus', async () => {
    const res = await request(app).get('/api/restaurants?city=Nagpur&cuisine=Indian');
    expect(res.status).toBe(200);
    expect(res.body.data.restaurants.length).toBeGreaterThanOrEqual(3);
    expect(res.body.data.cities).toContain('Nagpur');

    const menuRes = await request(app).get('/api/menu/rest_nagpur_saoji');
    expect(menuRes.status).toBe(200);
    expect(menuRes.body.data.items.some((i: { name: string }) => i.name.includes('Saoji'))).toBe(true);

    const popularRes = await request(app).get('/api/menu/popular?city=Nagpur');
    expect(popularRes.status).toBe(200);
    expect(popularRes.body.data.items.length).toBeGreaterThan(0);
    expect(
      popularRes.body.data.items.every((i: { restaurantCity: string }) => i.restaurantCity === 'Nagpur')
    ).toBe(true);
  });

  it('registers customer, prevents duplicate emails, and authenticates login', async () => {
    const reg = await request(app).post('/api/auth/register').send({
      name: 'Asha Diner',
      email: 'asha@test.local',
      password: 'password123',
      phone: '+91 9876500001',
      role: 'customer',
    });
    expect(reg.status).toBe(201);
    expect(reg.body.data.user.role).toBe('customer');
    customerToken = reg.body.data.token;

    const dup = await request(app).post('/api/auth/register').send({
      name: 'Duplicate',
      email: 'asha@test.local',
      password: 'password123',
      role: 'customer',
    });
    expect(dup.status).toBe(409);

    const cust2 = await request(app).post('/api/auth/register').send({
      name: 'Other Diner',
      email: 'other@test.local',
      password: 'password123',
      role: 'customer',
    });
    expect(cust2.status).toBe(201);
    customer2Token = cust2.body.data.token;

    // Never allow public registration as admin
    const escalation = await request(app).post('/api/auth/register').send({
      name: 'Fake Admin',
      email: 'fakeadmin@test.local',
      password: 'password123',
      role: 'admin',
    });
    expect(escalation.status).toBe(201);
    expect(escalation.body.data.user.role).toBe('customer');
  });

  it('claims first-run admin atomically and locks subsequent bootstrap attempts', async () => {
    const claim = await request(app).post('/api/auth/bootstrap-admin').send({
      name: 'Root Admin',
      email: 'admin@test.local',
      password: 'AdminStrongPassword1',
    });
    expect(claim.status).toBe(201);
    expect(claim.body.data.user.role).toBe('admin');
    adminToken = claim.body.data.token;

    const secondClaim = await request(app).post('/api/auth/bootstrap-admin').send({
      name: 'Second Admin',
      email: 'admin2@test.local',
      password: 'AdminStrongPassword2',
    });
    expect(secondClaim.status).toBe(409);
  });

  it('allows restaurant owner to create restaurant, admin approves it, and blocks cross-owner IDOR', async () => {
    const owner1 = await request(app).post('/api/auth/register').send({
      name: 'Chef Owner',
      email: 'owner1@test.local',
      password: 'password123',
      role: 'owner',
    });
    ownerToken = owner1.body.data.token;

    const owner2 = await request(app).post('/api/auth/register').send({
      name: 'Rival Owner',
      email: 'owner2@test.local',
      password: 'password123',
      role: 'owner',
    });
    owner2Token = owner2.body.data.token;

    const createRest = await request(app)
      .post('/api/restaurants')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        name: 'Monochrome Hearth',
        description: 'Artisanal wood-fired kitchen and seasonal bowls.',
        address: 'Indiranagar 12th Main',
        city: 'Bengaluru',
        contactNumber: '+91 80 1234 5678',
        cuisines: ['Italian', 'Bistro'],
        deliveryFee: 30,
        minOrderAmount: 150,
      });

    expect(createRest.status).toBe(201);
    expect(createRest.body.data.restaurant.approvalStatus).toBe('pending');
    ownerRestaurantId = createRest.body.data.restaurant.id;

    // Customer cannot approve restaurants
    const forbiddenApprove = await request(app)
      .patch(`/api/admin/restaurants/${ownerRestaurantId}/approval`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ approvalStatus: 'approved' });
    expect(forbiddenApprove.status).toBe(403);

    // Admin approves restaurant
    const approve = await request(app)
      .patch(`/api/admin/restaurants/${ownerRestaurantId}/approval`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ approvalStatus: 'approved' });
    expect(approve.status).toBe(200);

    // Owner 1 adds a menu item
    const addDish = await request(app)
      .post('/api/menu')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        restaurantId: ownerRestaurantId,
        name: 'Roasted Cauliflower Flatbread',
        description: 'Charred sourdough with garlic confit.',
        price: 380,
        foodType: 'veg',
        preparationTime: 18,
      });
    expect(addDish.status).toBe(201);
    ownerDishId = addDish.body.data.item.id;

    // Rival owner 2 cannot edit owner 1's restaurant or dish (IDOR check)
    const idorRest = await request(app)
      .put(`/api/restaurants/${ownerRestaurantId}`)
      .set('Authorization', `Bearer ${owner2Token}`)
      .send({ name: 'Hijacked Name' });
    expect(idorRest.status).toBe(403);

    const idorDish = await request(app)
      .put(`/api/menu/${ownerDishId}`)
      .set('Authorization', `Bearer ${owner2Token}`)
      .send({ price: 1 });
    expect(idorDish.status).toBe(403);
  });

  it('enforces single-restaurant cart confirmation, calculates backend totals, and completes full order lifecycle', async () => {
    // Add dish from seeded restaurant first
    const addSeeded = await request(app)
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ menuItemId: 'item_kuro_1', quantity: 1 });
    expect(addSeeded.status).toBe(201);

    // Attempt to add dish from ownerRestaurantId without replaceCart -> 409 confirmation
    const conflict = await request(app)
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ menuItemId: ownerDishId, quantity: 2 });
    expect(conflict.status).toBe(409);
    expect(conflict.body.requiresConfirmation).toBe(true);

    // Confirm replaceCart: true
    const replaced = await request(app)
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ menuItemId: ownerDishId, quantity: 2, replaceCart: true });
    expect(replaced.status).toBe(201);
    expect(replaced.body.data.cart.subtotal).toBe(760);

    // Place order with WELCOME20 (20% off 760 = 152, capped at maxDiscount 150)
    const placeOrder = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        deliveryAddress: {
          addressLabel: 'Home',
          fullAddress: '42 Maple Lane',
          city: 'Bengaluru',
          postalCode: '560038',
        },
        contactPhone: '+91 9876500001',
        couponCode: 'WELCOME20',
        paymentMethod: 'cod',
      });
    expect(placeOrder.status).toBe(201);
    orderId = placeOrder.body.data.order.id;
    // Subtotal 760 + 5% tax (38) + deliveryFee (30) - discount (150) = 678
    expect(placeOrder.body.data.order.totalAmount).toBe(678);

    // Cross-customer access blocked (customer2 cannot view customer1's order)
    const crossCustomer = await request(app)
      .get(`/api/orders/${orderId}`)
      .set('Authorization', `Bearer ${customer2Token}`);
    expect(crossCustomer.status).toBe(403);

    // Owner advances order through full status machine to Delivered
    for (const nextStatus of ['Confirmed', 'Preparing', 'Ready for Pickup', 'Out for Delivery', 'Delivered']) {
      const step = await request(app)
        .patch(`/api/orders/${orderId}/status`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ orderStatus: nextStatus });
      expect(step.status).toBe(200);
      expect(step.body.data.order.orderStatus).toBe(nextStatus);
    }

    // Customer submits review for Delivered order
    const rev = await request(app)
      .post('/api/reviews')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ orderId, rating: 5, comment: 'Crisp flatbread and timely delivery.' });
    expect(rev.status).toBe(201);

    // Admin dashboard aggregates revenue
    const dash = await request(app)
      .get('/api/admin/dashboard')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(dash.status).toBe(200);
    expect(dash.body.data.stats.completedOrders).toBe(1);
    expect(dash.body.data.stats.totalRevenue).toBe(678);
  });

  it('processes online payment test gateway with failure simulation, tamper check, verification, and replay block', async () => {
    const addNagpur = await request(app)
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ menuItemId: 'item_ngp_saoji_1', quantity: 1, replaceCart: true });
    expect(addNagpur.status).toBe(201);

    const placeOnline = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        deliveryAddress: {
          addressLabel: 'Home',
          fullAddress: '12 Civil Lines',
          city: 'Nagpur',
          postalCode: '440001',
        },
        contactPhone: '+91 9876500001',
        paymentMethod: 'razorpay',
      });
    expect(placeOnline.status).toBe(201);
    expect(placeOnline.body.data.order.orderNumber).toMatch(/^BA-/);
    const onlineOrderId = placeOnline.body.data.order.id;

    // Step 1: Create payment session
    const sess1 = await request(app)
      .post('/api/payments/create-order')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ orderId: onlineOrderId });
    expect(sess1.status).toBe(200);
    expect(sess1.body.data.mode).toBe('test_gateway');
    const rzpOrderId1 = sess1.body.data.razorpayOrderId;

    // Step 2: Simulate bank decline -> 402
    const decline = await request(app)
      .post('/api/payments/test-authorize')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        orderId: onlineOrderId,
        razorpayOrderId: rzpOrderId1,
        channel: 'upi',
        outcome: 'fail',
      });
    expect(decline.status).toBe(402);

    // Step 3: Reject tampered HMAC signature -> 400
    const tampered = await request(app)
      .post('/api/payments/verify')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        orderId: onlineOrderId,
        razorpayOrderId: rzpOrderId1,
        razorpayPaymentId: 'pay_tampered_123',
        razorpaySignature: '0'.repeat(64),
      });
    expect(tampered.status).toBe(400);

    // Step 4: Re-initialize session and complete valid HMAC authorization + verification
    const sess2 = await request(app)
      .post('/api/payments/create-order')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ orderId: onlineOrderId });
    expect(sess2.status).toBe(200);
    const rzpOrderId2 = sess2.body.data.razorpayOrderId;

    const authOk = await request(app)
      .post('/api/payments/test-authorize')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        orderId: onlineOrderId,
        razorpayOrderId: rzpOrderId2,
        channel: 'upi',
        details: { upiId: 'asha@upi' },
        outcome: 'success',
      });
    expect(authOk.status).toBe(200);

    const verifyOk = await request(app)
      .post('/api/payments/verify')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        orderId: onlineOrderId,
        razorpayOrderId: authOk.body.data.razorpayOrderId,
        razorpayPaymentId: authOk.body.data.razorpayPaymentId,
        razorpaySignature: authOk.body.data.razorpaySignature,
      });
    expect(verifyOk.status).toBe(200);
    expect(verifyOk.body.data.transactionId).toBe(authOk.body.data.razorpayPaymentId);

    // Confirm order status moved to Confirmed & paid
    const orderCheck = await request(app)
      .get(`/api/orders/${onlineOrderId}`)
      .set('Authorization', `Bearer ${customerToken}`);
    expect(orderCheck.status).toBe(200);
    expect(orderCheck.body.data.order.paymentStatus).toBe('paid');
    expect(orderCheck.body.data.order.orderStatus).toBe('Confirmed');

    // Step 5: Duplicate verification blocked with 409
    const duplicateVerify = await request(app)
      .post('/api/payments/verify')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        orderId: onlineOrderId,
        razorpayOrderId: authOk.body.data.razorpayOrderId,
        razorpayPaymentId: authOk.body.data.razorpayPaymentId,
        razorpaySignature: authOk.body.data.razorpaySignature,
      });
    expect(duplicateVerify.status).toBe(409);
  });

  it('revokes JWT token on logout', async () => {
    const logout = await request(app)
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(logout.status).toBe(200);

    const afterLogout = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(afterLogout.status).toBe(401);
  });
});
