import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import fs from 'node:fs';

let dbInstance: DatabaseSync | null = null;

export function getDbPath(): string {
  return process.env.FOODIEHUB_DB_PATH || path.resolve(process.cwd(), 'foodiehub.db');
}

export function getDb(): DatabaseSync {
  if (dbInstance) {
    return dbInstance;
  }

  const dbPath = getDbPath();
  if (dbPath !== ':memory:') {
    const dir = path.dirname(dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  if (dbPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
  }

  initSchema(db);
  dbInstance = db;
  return db;
}

export function closeDb(): void {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}

function initSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      passwordHash TEXT NOT NULL,
      phone TEXT DEFAULT '',
      role TEXT NOT NULL CHECK(role IN ('customer', 'owner', 'admin')),
      profileImage TEXT DEFAULT '',
      isActive INTEGER NOT NULL DEFAULT 1,
      resetTokenHash TEXT DEFAULT NULL,
      resetTokenExpires INTEGER DEFAULT NULL,
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);

    CREATE TABLE IF NOT EXISTS restaurants (
      id TEXT PRIMARY KEY,
      ownerId TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      address TEXT NOT NULL,
      city TEXT NOT NULL,
      latitude REAL NOT NULL DEFAULT 12.9716,
      longitude REAL NOT NULL DEFAULT 77.5946,
      contactNumber TEXT NOT NULL,
      cuisines TEXT NOT NULL DEFAULT '[]',
      logo TEXT DEFAULT '',
      coverImage TEXT DEFAULT '',
      openingHours TEXT NOT NULL DEFAULT '10:00 AM - 11:00 PM',
      deliveryFee INTEGER NOT NULL DEFAULT 30,
      deliveryTimeMinutes INTEGER NOT NULL DEFAULT 30,
      minOrderAmount INTEGER NOT NULL DEFAULT 149,
      priceForTwo INTEGER NOT NULL DEFAULT 500,
      approvalStatus TEXT NOT NULL DEFAULT 'pending' CHECK(approvalStatus IN ('pending', 'approved', 'rejected', 'suspended')),
      isOpen INTEGER NOT NULL DEFAULT 1,
      ratingAvg REAL NOT NULL DEFAULT 0,
      ratingCount INTEGER NOT NULL DEFAULT 0,
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_restaurants_owner ON restaurants(ownerId);
    CREATE INDEX IF NOT EXISTS idx_restaurants_city ON restaurants(city);
    CREATE INDEX IF NOT EXISTS idx_restaurants_status ON restaurants(approvalStatus);

    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      description TEXT DEFAULT '',
      image TEXT DEFAULT '',
      isActive INTEGER NOT NULL DEFAULT 1,
      createdAt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS menu_items (
      id TEXT PRIMARY KEY,
      restaurantId TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
      categoryId TEXT REFERENCES categories(id) ON DELETE SET NULL,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      image TEXT DEFAULT '',
      price REAL NOT NULL CHECK(price >= 0),
      foodType TEXT NOT NULL DEFAULT 'veg' CHECK(foodType IN ('veg', 'non-veg', 'vegan')),
      preparationTime INTEGER NOT NULL DEFAULT 20,
      isAvailable INTEGER NOT NULL DEFAULT 1,
      isPopular INTEGER NOT NULL DEFAULT 0,
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_menu_restaurant ON menu_items(restaurantId);
    CREATE INDEX IF NOT EXISTS idx_menu_category ON menu_items(categoryId);

    CREATE TABLE IF NOT EXISTS addresses (
      id TEXT PRIMARY KEY,
      userId TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      addressLabel TEXT NOT NULL,
      fullAddress TEXT NOT NULL,
      city TEXT NOT NULL,
      state TEXT NOT NULL,
      postalCode TEXT NOT NULL,
      latitude REAL DEFAULT NULL,
      longitude REAL DEFAULT NULL,
      isDefault INTEGER NOT NULL DEFAULT 0,
      createdAt TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_addresses_user ON addresses(userId);

    CREATE TABLE IF NOT EXISTS carts (
      id TEXT PRIMARY KEY,
      userId TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      restaurantId TEXT REFERENCES restaurants(id) ON DELETE SET NULL,
      updatedAt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS cart_items (
      id TEXT PRIMARY KEY,
      cartId TEXT NOT NULL REFERENCES carts(id) ON DELETE CASCADE,
      menuItemId TEXT NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
      quantity INTEGER NOT NULL CHECK(quantity >= 1),
      UNIQUE(cartId, menuItemId)
    );

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      orderNumber TEXT NOT NULL UNIQUE,
      userId TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      restaurantId TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
      deliveryAddress TEXT NOT NULL,
      contactPhone TEXT NOT NULL,
      items TEXT NOT NULL,
      subtotal REAL NOT NULL,
      tax REAL NOT NULL,
      deliveryFee REAL NOT NULL,
      discount REAL NOT NULL DEFAULT 0,
      couponCode TEXT DEFAULT NULL,
      totalAmount REAL NOT NULL,
      paymentMethod TEXT NOT NULL CHECK(paymentMethod IN ('cod', 'razorpay')),
      paymentStatus TEXT NOT NULL DEFAULT 'pending' CHECK(paymentStatus IN ('pending', 'paid', 'failed', 'refunded')),
      orderStatus TEXT NOT NULL DEFAULT 'Pending' CHECK(orderStatus IN (
        'Pending', 'Confirmed', 'Preparing', 'Ready for Pickup',
        'Out for Delivery', 'Delivered', 'Cancelled', 'Rejected'
      )),
      rejectionReason TEXT DEFAULT NULL,
      specialInstructions TEXT DEFAULT '',
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(userId);
    CREATE INDEX IF NOT EXISTS idx_orders_restaurant ON orders(restaurantId);
    CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(orderStatus);

    CREATE TABLE IF NOT EXISTS payments (
      id TEXT PRIMARY KEY,
      orderId TEXT NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
      userId TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      provider TEXT NOT NULL,
      providerOrderId TEXT DEFAULT NULL,
      transactionId TEXT UNIQUE DEFAULT NULL,
      amount REAL NOT NULL,
      paymentMethod TEXT NOT NULL,
      paymentStatus TEXT NOT NULL CHECK(paymentStatus IN ('pending', 'paid', 'failed', 'refunded')),
      paidAt TEXT DEFAULT NULL,
      createdAt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id TEXT PRIMARY KEY,
      userId TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      restaurantId TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
      orderId TEXT UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
      rating INTEGER NOT NULL CHECK(rating >= 1 AND rating <= 5),
      comment TEXT NOT NULL,
      isHidden INTEGER NOT NULL DEFAULT 0,
      complaintNote TEXT DEFAULT NULL,
      createdAt TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_reviews_restaurant ON reviews(restaurantId);

    CREATE TABLE IF NOT EXISTS coupons (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      discountType TEXT NOT NULL CHECK(discountType IN ('percent', 'flat')),
      discountValue REAL NOT NULL,
      minimumOrderAmount REAL NOT NULL DEFAULT 0,
      maximumDiscount REAL NOT NULL DEFAULT 0,
      expiryDate TEXT NOT NULL,
      usageLimit INTEGER NOT NULL DEFAULT 100,
      usedCount INTEGER NOT NULL DEFAULT 0,
      isActive INTEGER NOT NULL DEFAULT 1,
      createdAt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      userId TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'order',
      isRead INTEGER NOT NULL DEFAULT 0,
      createdAt TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(userId);

    CREATE TABLE IF NOT EXISTS revoked_tokens (
      jti TEXT PRIMARY KEY,
      expiresAt INTEGER NOT NULL
    );
  `);
}
