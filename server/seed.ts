import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';

export function seedDatabase(db: DatabaseSync): void {
  const existingCategories = db.prepare('SELECT COUNT(*) as count FROM categories').get() as { count: number };
  if (existingCategories.count === 0) {
    seedInitialCatalog(db);
  }
  ensureNagpurAndIndianSeed(db);
}

function seedInitialCatalog(db: DatabaseSync): void {

  const now = new Date().toISOString();

  // Showcase partner profiles (non-loginable placeholder hashes so zero hardcoded passwords exist)
  const partnerOwnerId = 'usr_partner_showcase_1';
  const partnerOwner2Id = 'usr_partner_showcase_2';
  const showcaseReviewerId = 'usr_diner_showcase_1';

  const insertUser = db.prepare(`
    INSERT INTO users (id, name, email, passwordHash, phone, role, profileImage, isActive, createdAt, updatedAt)
    VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
  `);

  insertUser.run(
    partnerOwnerId,
    'Arjun Mehta Hospitality',
    'partner.kitchens@foodiehub.local',
    '!DISABLED_PARTNER_RECORD!',
    '+91 98000 11223',
    'owner',
    '',
    now,
    now
  );
  insertUser.run(
    partnerOwner2Id,
    'Atelier Culinary Group',
    'atelier.group@foodiehub.local',
    '!DISABLED_PARTNER_RECORD!',
    '+91 98000 44556',
    'owner',
    '',
    now,
    now
  );
  insertUser.run(
    showcaseReviewerId,
    'Kavya Rao',
    'kavya.reviewer@foodiehub.local',
    '!DISABLED_SHOWCASE_RECORD!',
    '+91 98000 77889',
    'customer',
    '',
    now,
    now
  );

  // Categories
  const categories = [
    {
      id: 'cat_ramen',
      name: 'Ramen & Bowls',
      description: 'Slow-simmered broths, hand-pulled noodles, and rice bowls.',
      image: '/src/assets/images/dish_truffle_ramen_1796727907091.jpg',
    },
    {
      id: 'cat_pizza',
      name: 'Wood-Fired Pizza',
      description: '72-hour sourdough crusts baked in stone-hearth ovens.',
      image: '/src/assets/images/dish_artisan_pizza_1796727906334.jpg',
    },
    {
      id: 'cat_indian',
      name: 'Modern Indian',
      description: 'Regional Indian plates refined with contemporary techniques.',
      image: '/src/assets/images/hero_foodiehub_dining_1796727904953.jpg',
    },
    {
      id: 'cat_pasta',
      name: 'Artisanal Pasta',
      description: 'Fresh bronze-die pasta and handmade sauces.',
      image: '/src/assets/images/restaurant_atelier_bistro_1796727907645.jpg',
    },
    {
      id: 'cat_patisserie',
      name: 'Patisserie & Desserts',
      description: 'Laminated pastries, tarts, and single-origin chocolate.',
      image: '/src/assets/images/dish_artisan_pastry_1796727906722.jpg',
    },
    {
      id: 'cat_healthy',
      name: 'Salads & Small Plates',
      description: 'Seasonal produce, grain bowls, and cold-pressed pairings.',
      image: '/src/assets/images/restaurant_nordic_kitchen_1796727906547.jpg',
    },
  ];

  const insertCategory = db.prepare(`
    INSERT INTO categories (id, name, description, image, isActive, createdAt)
    VALUES (?, ?, ?, ?, 1, ?)
  `);
  for (const c of categories) {
    insertCategory.run(c.id, c.name, c.description, c.image, now);
  }

  // Restaurants
  const restaurants = [
    {
      id: 'rest_kuro_ramen',
      ownerId: partnerOwnerId,
      name: 'Kuro Ramen House',
      description:
        'Precision broth craftsmanship featuring 18-hour mushroom dashi, handmade alkaline noodles, and seasonal small plates.',
      address: '100 Feet Road, Indiranagar',
      city: 'Bengaluru',
      latitude: 12.9784,
      longitude: 77.6408,
      contactNumber: '+91 80 4123 8890',
      cuisines: ['Japanese', 'Ramen', 'Asian'],
      coverImage: '/src/assets/images/dish_truffle_ramen_1796727907091.jpg',
      openingHours: '11:30 AM - 11:00 PM',
      deliveryFee: 35,
      deliveryTimeMinutes: 28,
      minOrderAmount: 199,
      priceForTwo: 850,
      ratingAvg: 4.8,
      ratingCount: 2,
    },
    {
      id: 'rest_forno_bianco',
      ownerId: partnerOwner2Id,
      name: 'Forno Bianco',
      description:
        'Stone-hearth sourdough pizzeria and minimalist Italian kitchen serving charred flatbreads, fresh burrata, and handmade pasta.',
      address: '14th Road, Bandra West',
      city: 'Mumbai',
      latitude: 19.0607,
      longitude: 72.8362,
      contactNumber: '+91 22 2640 5510',
      cuisines: ['Italian', 'Pizza', 'Pasta'],
      coverImage: '/src/assets/images/dish_artisan_pizza_1796727906334.jpg',
      openingHours: '12:00 PM - 11:30 PM',
      deliveryFee: 40,
      deliveryTimeMinutes: 32,
      minOrderAmount: 249,
      priceForTwo: 1100,
      ratingAvg: 4.7,
      ratingCount: 1,
    },
    {
      id: 'rest_nordic_table',
      ownerId: partnerOwnerId,
      name: 'The Monochrome Table',
      description:
        'Contemporary tasting bowls, herb-seared coastal fish, and market-fresh plates crafted for clean everyday dining.',
      address: 'Lavelle Road, Shanthala Nagar',
      city: 'Bengaluru',
      latitude: 12.9716,
      longitude: 77.5979,
      contactNumber: '+91 80 4901 2234',
      cuisines: ['Modern European', 'Healthy', 'Seafood'],
      coverImage: '/src/assets/images/restaurant_nordic_kitchen_1796727906547.jpg',
      openingHours: '11:00 AM - 10:30 PM',
      deliveryFee: 30,
      deliveryTimeMinutes: 25,
      minOrderAmount: 199,
      priceForTwo: 950,
      ratingAvg: 4.9,
      ratingCount: 1,
    },
    {
      id: 'rest_atelier_bistro',
      ownerId: partnerOwner2Id,
      name: 'Atelier Pasta & Espresso',
      description:
        'Freshly extruded pasta, slow-roasted tomato ragu, and espresso bar classics served straight from our marble pass.',
      address: 'Khan Market, Middle Lane',
      city: 'New Delhi',
      latitude: 28.6001,
      longitude: 77.227,
      contactNumber: '+91 11 4175 9001',
      cuisines: ['Italian', 'Bistro', 'Coffee'],
      coverImage: '/src/assets/images/restaurant_atelier_bistro_1796727907645.jpg',
      openingHours: '09:00 AM - 11:00 PM',
      deliveryFee: 25,
      deliveryTimeMinutes: 24,
      minOrderAmount: 149,
      priceForTwo: 780,
      ratingAvg: 4.6,
      ratingCount: 1,
    },
    {
      id: 'rest_patisserie_noir',
      ownerId: partnerOwner2Id,
      name: 'Maison Grise Patisserie',
      description:
        'French laminated viennoiserie, crispy vanilla bean mille-feuille, and dark cocoa tarts baked in small morning batches.',
      address: 'Jubilee Hills, Road No. 36',
      city: 'Hyderabad',
      latitude: 17.4326,
      longitude: 78.4071,
      contactNumber: '+91 40 2355 7711',
      cuisines: ['Desserts', 'Bakery', 'French'],
      coverImage: '/src/assets/images/dish_artisan_pastry_1796727906722.jpg',
      openingHours: '08:30 AM - 10:00 PM',
      deliveryFee: 20,
      deliveryTimeMinutes: 20,
      minOrderAmount: 129,
      priceForTwo: 600,
      ratingAvg: 4.8,
      ratingCount: 1,
    },
    {
      id: 'rest_saffron_stone',
      ownerId: partnerOwnerId,
      name: 'Saffron & Stone Kitchen',
      description:
        'Refined North Indian tandoor platters, slow-simmered black lentils, and charcoal-smoked artisanal breads.',
      address: 'Koramangala 4th Block',
      city: 'Bengaluru',
      latitude: 12.9352,
      longitude: 77.6245,
      contactNumber: '+91 80 4110 6622',
      cuisines: ['North Indian', 'Tandoor', 'Biryani'],
      coverImage: '/src/assets/images/hero_foodiehub_dining_1796727904953.jpg',
      openingHours: '11:30 AM - 11:45 PM',
      deliveryFee: 30,
      deliveryTimeMinutes: 30,
      minOrderAmount: 199,
      priceForTwo: 720,
      ratingAvg: 4.7,
      ratingCount: 1,
    },
  ];

  const insertRestaurant = db.prepare(`
    INSERT INTO restaurants (
      id, ownerId, name, description, address, city, latitude, longitude,
      contactNumber, cuisines, logo, coverImage, openingHours, deliveryFee,
      deliveryTimeMinutes, minOrderAmount, priceForTwo, approvalStatus, isOpen,
      ratingAvg, ratingCount, createdAt, updatedAt
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?, ?, ?, ?, ?, 'approved', 1, ?, ?, ?, ?)
  `);

  for (const r of restaurants) {
    insertRestaurant.run(
      r.id,
      r.ownerId,
      r.name,
      r.description,
      r.address,
      r.city,
      r.latitude,
      r.longitude,
      r.contactNumber,
      JSON.stringify(r.cuisines),
      r.coverImage,
      r.openingHours,
      r.deliveryFee,
      r.deliveryTimeMinutes,
      r.minOrderAmount,
      r.priceForTwo,
      r.ratingAvg,
      r.ratingCount,
      now,
      now
    );
  }

  // Menu items
  const menuItems = [
    // Kuro Ramen House
    {
      id: 'item_kuro_1',
      restaurantId: 'rest_kuro_ramen',
      categoryId: 'cat_ramen',
      name: 'Black Truffle Shiitake Ramen',
      description: '18-hour roasted mushroom dashi, shaved black truffle, ajitama egg, bamboo shoots.',
      image: '/src/assets/images/dish_truffle_ramen_1796727907091.jpg',
      price: 480,
      foodType: 'veg',
      preparationTime: 18,
      isPopular: 1,
    },
    {
      id: 'item_kuro_2',
      restaurantId: 'rest_kuro_ramen',
      categoryId: 'cat_ramen',
      name: 'Smoked Chashu Tonkotsu',
      description: 'Rich pork bone emulsion, charred pork belly, scallions, black garlic oil.',
      image: '/src/assets/images/dish_truffle_ramen_1796727907091.jpg',
      price: 540,
      foodType: 'non-veg',
      preparationTime: 20,
      isPopular: 1,
    },
    {
      id: 'item_kuro_3',
      restaurantId: 'rest_kuro_ramen',
      categoryId: 'cat_healthy',
      name: 'Sesame Edamame & Kelp Salad',
      description: 'Steamed edamame pods, crisp cucumber, toasted white sesame dressing.',
      image: '/src/assets/images/hero_foodiehub_dining_1796727904953.jpg',
      price: 260,
      foodType: 'vegan',
      preparationTime: 10,
      isPopular: 0,
    },
    {
      id: 'item_kuro_4',
      restaurantId: 'rest_kuro_ramen',
      categoryId: 'cat_ramen',
      name: 'Crispy Gyoza Trio (6 pcs)',
      description: 'Pan-seared dumplings stuffed with wild mushroom, ginger, and scallions.',
      image: '/src/assets/images/restaurant_atelier_bistro_1796727907645.jpg',
      price: 310,
      foodType: 'veg',
      preparationTime: 14,
      isPopular: 0,
    },

    // Forno Bianco
    {
      id: 'item_forno_1',
      restaurantId: 'rest_forno_bianco',
      categoryId: 'cat_pizza',
      name: 'Charred Basil Margherita',
      description: 'San Marzano tomatoes, fior di latte mozzarella, cold-pressed olive oil, sea salt.',
      image: '/src/assets/images/dish_artisan_pizza_1796727906334.jpg',
      price: 495,
      foodType: 'veg',
      preparationTime: 16,
      isPopular: 1,
    },
    {
      id: 'item_forno_2',
      restaurantId: 'rest_forno_bianco',
      categoryId: 'cat_pizza',
      name: 'Wild Mushroom & Rosemary Bianco',
      description: 'White garlic cream base, roasted cremini mushrooms, thyme, aged parmesan.',
      image: '/src/assets/images/dish_artisan_pizza_1796727906334.jpg',
      price: 560,
      foodType: 'veg',
      preparationTime: 18,
      isPopular: 1,
    },
    {
      id: 'item_forno_3',
      restaurantId: 'rest_forno_bianco',
      categoryId: 'cat_pizza',
      name: 'Smoked Pepperoni & Hot Honey',
      description: 'Artisanal cured pepperoni, oregano, chili flakes, wildflower honey drizzle.',
      image: '/src/assets/images/dish_artisan_pizza_1796727906334.jpg',
      price: 620,
      foodType: 'non-veg',
      preparationTime: 18,
      isPopular: 0,
    },
    {
      id: 'item_forno_4',
      restaurantId: 'rest_forno_bianco',
      categoryId: 'cat_healthy',
      name: 'Heirloom Tomato & Burrata Plate',
      description: 'Creamy burrata, aged balsamic reduction, pine nuts, micro basil.',
      image: '/src/assets/images/hero_foodiehub_dining_1796727904953.jpg',
      price: 420,
      foodType: 'veg',
      preparationTime: 10,
      isPopular: 0,
    },

    // The Monochrome Table
    {
      id: 'item_nordic_1',
      restaurantId: 'rest_nordic_table',
      categoryId: 'cat_healthy',
      name: 'Seared Sea Bass & Asparagus',
      description: 'Pan-roasted coastal sea bass, charred asparagus, lemon caper emulsion.',
      image: '/src/assets/images/hero_foodiehub_dining_1796727904953.jpg',
      price: 680,
      foodType: 'non-veg',
      preparationTime: 22,
      isPopular: 1,
    },
    {
      id: 'item_nordic_2',
      restaurantId: 'rest_nordic_table',
      categoryId: 'cat_healthy',
      name: 'Roasted Cauliflower & Herb Puree',
      description: 'Caramelized romanesco florets, parsnip cream, cold-pressed herb oil.',
      image: '/src/assets/images/hero_foodiehub_dining_1796727904953.jpg',
      price: 410,
      foodType: 'vegan',
      preparationTime: 16,
      isPopular: 1,
    },
    {
      id: 'item_nordic_3',
      restaurantId: 'rest_nordic_table',
      categoryId: 'cat_pasta',
      name: 'Brown Butter Truffle Tagliatelle',
      description: 'Hand-cut ribbon pasta, wild forest mushrooms, black truffle shavings.',
      image: '/src/assets/images/restaurant_atelier_bistro_1796727907645.jpg',
      price: 530,
      foodType: 'veg',
      preparationTime: 18,
      isPopular: 0,
    },

    // Atelier Pasta & Espresso
    {
      id: 'item_atelier_1',
      restaurantId: 'rest_atelier_bistro',
      categoryId: 'cat_pasta',
      name: 'Pappardelle Lamb Ragu',
      description: 'Six-hour braised lamb shoulder, rosemary, aged pecorino romano.',
      image: '/src/assets/images/restaurant_atelier_bistro_1796727907645.jpg',
      price: 550,
      foodType: 'non-veg',
      preparationTime: 20,
      isPopular: 1,
    },
    {
      id: 'item_atelier_2',
      restaurantId: 'rest_atelier_bistro',
      categoryId: 'cat_pasta',
      name: 'Genovese Pesto Linguine',
      description: 'Stone-ground basil pesto, roasted cherry tomatoes, whipped ricotta.',
      image: '/src/assets/images/restaurant_atelier_bistro_1796727907645.jpg',
      price: 430,
      foodType: 'veg',
      preparationTime: 15,
      isPopular: 1,
    },
    {
      id: 'item_atelier_3',
      restaurantId: 'rest_atelier_bistro',
      categoryId: 'cat_pasta',
      name: 'Cacio e Pepe Spaghetti',
      description: 'Tellicherry cracked black pepper, pecorino emulsion, bronze-extruded pasta.',
      image: '/src/assets/images/restaurant_atelier_bistro_1796727907645.jpg',
      price: 390,
      foodType: 'veg',
      preparationTime: 14,
      isPopular: 0,
    },

    // Maison Grise Patisserie
    {
      id: 'item_patisserie_1',
      restaurantId: 'rest_patisserie_noir',
      categoryId: 'cat_patisserie',
      name: 'Madagascar Vanilla Mille-Feuille',
      description: 'Caramelized puff pastry layers, diplomat cream, fresh berries, cocoa dust.',
      image: '/src/assets/images/dish_artisan_pastry_1796727906722.jpg',
      price: 340,
      foodType: 'veg',
      preparationTime: 12,
      isPopular: 1,
    },
    {
      id: 'item_patisserie_2',
      restaurantId: 'rest_patisserie_noir',
      categoryId: 'cat_patisserie',
      name: '70% Dark Ganache Tart',
      description: 'Crisp cacao sablé shell filled with single-origin dark chocolate ganache.',
      image: '/src/assets/images/dish_artisan_pastry_1796727906722.jpg',
      price: 290,
      foodType: 'veg',
      preparationTime: 10,
      isPopular: 1,
    },
    {
      id: 'item_patisserie_3',
      restaurantId: 'rest_patisserie_noir',
      categoryId: 'cat_patisserie',
      name: 'Cultured Butter Croissant Box (2 pcs)',
      description: 'Honeycomb-crumb French butter croissants baked fresh every morning.',
      image: '/src/assets/images/dish_artisan_pastry_1796727906722.jpg',
      price: 240,
      foodType: 'veg',
      preparationTime: 8,
      isPopular: 0,
    },

    // Saffron & Stone Kitchen
    {
      id: 'item_saffron_1',
      restaurantId: 'rest_saffron_stone',
      categoryId: 'cat_indian',
      name: '24-Hour Charcoal Dal Makhani',
      description: 'Slow-simmered black urad lentils finished with cultured butter and fenugreek.',
      image: '/src/assets/images/hero_foodiehub_dining_1796727904953.jpg',
      price: 360,
      foodType: 'veg',
      preparationTime: 20,
      isPopular: 1,
    },
    {
      id: 'item_saffron_2',
      restaurantId: 'rest_saffron_stone',
      categoryId: 'cat_indian',
      name: 'Smoked Chicken Tikka Masala',
      description: 'Charcoal-grilled chicken thighs simmered in heirloom tomato makhani gravy.',
      image: '/src/assets/images/hero_foodiehub_dining_1796727904953.jpg',
      price: 440,
      foodType: 'non-veg',
      preparationTime: 22,
      isPopular: 1,
    },
    {
      id: 'item_saffron_3',
      restaurantId: 'rest_saffron_stone',
      categoryId: 'cat_indian',
      name: 'Garlic & Sea Salt Tandoori Naan',
      description: 'Crisp stone-baked flatbread brushed with roasted garlic butter.',
      image: '/src/assets/images/dish_artisan_pizza_1796727906334.jpg',
      price: 95,
      foodType: 'veg',
      preparationTime: 10,
      isPopular: 0,
    },
  ];

  const insertMenu = db.prepare(`
    INSERT INTO menu_items (
      id, restaurantId, categoryId, name, description, image, price,
      foodType, preparationTime, isAvailable, isPopular, createdAt, updatedAt
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
  `);

  for (const m of menuItems) {
    insertMenu.run(
      m.id,
      m.restaurantId,
      m.categoryId,
      m.name,
      m.description,
      m.image,
      m.price,
      m.foodType,
      m.preparationTime,
      m.isPopular,
      now,
      now
    );
  }

  // Coupons
  const futureDate = new Date(Date.now() + 180 * 24 * 60 * 60 * 1000).toISOString();
  const insertCoupon = db.prepare(`
    INSERT INTO coupons (
      id, code, discountType, discountValue, minimumOrderAmount,
      maximumDiscount, expiryDate, usageLimit, usedCount, isActive, createdAt
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 1, ?)
  `);

  insertCoupon.run('coup_welcome20', 'WELCOME20', 'percent', 20, 300, 150, futureDate, 500, now);
  insertCoupon.run('coup_flat100', 'FLAT100', 'flat', 100, 500, 100, futureDate, 250, now);
  insertCoupon.run('coup_foodie15', 'FOODIE15', 'percent', 15, 250, 120, futureDate, 300, now);

  // Initial showcase reviews
  const insertReview = db.prepare(`
    INSERT INTO reviews (id, userId, restaurantId, orderId, rating, comment, isHidden, createdAt)
    VALUES (?, ?, ?, NULL, ?, ?, 0, ?)
  `);
  insertReview.run(
    'rev_seed_1',
    showcaseReviewerId,
    'rest_kuro_ramen',
    5,
    'Deeply savory mushroom broth and springy noodles delivered piping hot.',
    now
  );
  insertReview.run(
    'rev_seed_2',
    showcaseReviewerId,
    'rest_forno_bianco',
    5,
    'Blistered sourdough crust held its crispness all the way through delivery.',
    now
  );
  insertReview.run(
    'rev_seed_3',
    showcaseReviewerId,
    'rest_nordic_table',
    5,
    'Clean, balanced flavors and zero packaging spills.',
    now
  );
  insertReview.run(
    'rev_seed_4',
    showcaseReviewerId,
    'rest_atelier_bistro',
    5,
    'Silky cacio e pepe emulsion that tastes fresh off the marble pass.',
    now
  );
  insertReview.run(
    'rev_seed_5',
    showcaseReviewerId,
    'rest_patisserie_noir',
    5,
    'Flaky mille-feuille pastry layers remained remarkably crisp.',
    now
  );
  insertReview.run(
    'rev_seed_6',
    showcaseReviewerId,
    'rest_saffron_stone',
    5,
    'Authentic slow-cooked dal makhani with subtle charcoal smokiness.',
    now
  );
}

function ensureNagpurAndIndianSeed(db: DatabaseSync): void {
  const now = new Date().toISOString();
  const partnerOwnerId = 'usr_partner_showcase_1';
  const partnerOwner2Id = 'usr_partner_showcase_2';
  const showcaseReviewerId = 'usr_diner_showcase_1';

  // Ensure new Indian categories exist
  const insertCat = db.prepare(`
    INSERT OR IGNORE INTO categories (id, name, description, image, isActive, createdAt)
    VALUES (?, ?, ?, ?, 1, ?)
  `);
  insertCat.run(
    'cat_south_indian',
    'South Indian',
    'Crisp dosas, steamed idlis, medu vada, and filter coffee.',
    '/src/assets/images/hero_foodiehub_dining_1796727904953.jpg',
    now
  );
  insertCat.run(
    'cat_biryani',
    'Biryani & Thalis',
    'Fragrant dum biryanis, Nagpur Saoji curries, and homestyle Indian thalis.',
    '/src/assets/images/hero_foodiehub_dining_1796727904953.jpg',
    now
  );

  // Ensure Saffron & Stone Kitchen includes 'Indian' in cuisines
  db.prepare(`
    UPDATE restaurants
    SET cuisines = ?
    WHERE id = 'rest_saffron_stone' AND cuisines NOT LIKE '%\"Indian\"%'
  `).run(JSON.stringify(['Indian', 'North Indian', 'Tandoor', 'Biryani']));

  // Add 3 Nagpur restaurants
  const nagpurRestaurants = [
    {
      id: 'rest_nagpur_spice_thali',
      ownerId: partnerOwnerId,
      name: 'Haldiram Spice & Thali House',
      description:
        'Classic Nagpur dining room serving homestyle North Indian thalis, Varhadi paneer curries, chole bhature, and warm saffron sweets.',
      address: 'West High Court Road, Dharampeth',
      city: 'Nagpur',
      latitude: 21.1422,
      longitude: 79.0604,
      contactNumber: '+91 712 254 8811',
      cuisines: ['Indian', 'North Indian', 'Maharashtrian', 'Thali'],
      coverImage: '/src/assets/images/hero_foodiehub_dining_1796727904953.jpg',
      openingHours: '10:30 AM - 11:00 PM',
      deliveryFee: 25,
      deliveryTimeMinutes: 25,
      minOrderAmount: 149,
      priceForTwo: 550,
      ratingAvg: 4.8,
      ratingCount: 1,
    },
    {
      id: 'rest_nagpur_saoji',
      ownerId: partnerOwner2Id,
      name: 'Saoji Heritage Kitchen',
      description:
        'Authentic Nagpur Vidarbha kitchen famous for slow-roasted Saoji spice curries, morning Tarri Poha, and saffron dum biryani.',
      address: 'Residency Road, Sadar',
      city: 'Nagpur',
      latitude: 21.1592,
      longitude: 79.0772,
      contactNumber: '+91 712 252 4490',
      cuisines: ['Indian', 'Saoji', 'Maharashtrian', 'Biryani'],
      coverImage: '/src/assets/images/restaurant_nordic_kitchen_1796727906547.jpg',
      openingHours: '08:00 AM - 11:30 PM',
      deliveryFee: 30,
      deliveryTimeMinutes: 28,
      minOrderAmount: 199,
      priceForTwo: 700,
      ratingAvg: 4.9,
      ratingCount: 1,
    },
    {
      id: 'rest_nagpur_south_indian',
      ownerId: partnerOwnerId,
      name: 'Deccan Courtyard Tiffins',
      description:
        'All-day South Indian kitchen in Civil Lines Nagpur serving ghee-roasted masala dosas, soft idli platters, and Malabar parotta.',
      address: 'Central Avenue, Civil Lines',
      city: 'Nagpur',
      latitude: 21.1498,
      longitude: 79.0706,
      contactNumber: '+91 712 256 7720',
      cuisines: ['Indian', 'South Indian', 'Tiffins'],
      coverImage: '/src/assets/images/restaurant_atelier_bistro_1796727907645.jpg',
      openingHours: '07:30 AM - 10:30 PM',
      deliveryFee: 20,
      deliveryTimeMinutes: 22,
      minOrderAmount: 129,
      priceForTwo: 420,
      ratingAvg: 4.7,
      ratingCount: 1,
    },
  ];

  const insertRest = db.prepare(`
    INSERT OR IGNORE INTO restaurants (
      id, ownerId, name, description, address, city, latitude, longitude,
      contactNumber, cuisines, logo, coverImage, openingHours, deliveryFee,
      deliveryTimeMinutes, minOrderAmount, priceForTwo, approvalStatus, isOpen,
      ratingAvg, ratingCount, createdAt, updatedAt
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?, ?, ?, ?, ?, 'approved', 1, ?, ?, ?, ?)
  `);

  for (const r of nagpurRestaurants) {
    insertRest.run(
      r.id,
      r.ownerId,
      r.name,
      r.description,
      r.address,
      r.city,
      r.latitude,
      r.longitude,
      r.contactNumber,
      JSON.stringify(r.cuisines),
      r.coverImage,
      r.openingHours,
      r.deliveryFee,
      r.deliveryTimeMinutes,
      r.minOrderAmount,
      r.priceForTwo,
      r.ratingAvg,
      r.ratingCount,
      now,
      now
    );
  }

  // Indian food menu items for Nagpur kitchens + Saffron & Stone
  const indianMenuItems = [
    // Haldiram Spice & Thali House (Nagpur)
    {
      id: 'item_ngp_thali_1',
      restaurantId: 'rest_nagpur_spice_thali',
      categoryId: 'cat_biryani',
      name: 'Special Nagpur Vegetarian Thali',
      description: 'Paneer butter masala, dal tadka, seasonal sabzi, 3 butter rotis, jeera rice, and gulab jamun.',
      image: '/src/assets/images/hero_foodiehub_dining_1796727904953.jpg',
      price: 290,
      foodType: 'veg',
      preparationTime: 18,
      isPopular: 1,
    },
    {
      id: 'item_ngp_thali_2',
      restaurantId: 'rest_nagpur_spice_thali',
      categoryId: 'cat_indian',
      name: 'Varhadi Paneer Masala',
      description: 'Slow-roasted Vidarbha black masala gravy with charred cottage cheese cubes.',
      image: '/src/assets/images/hero_foodiehub_dining_1796727904953.jpg',
      price: 310,
      foodType: 'veg',
      preparationTime: 20,
      isPopular: 1,
    },
    {
      id: 'item_ngp_thali_3',
      restaurantId: 'rest_nagpur_spice_thali',
      categoryId: 'cat_indian',
      name: 'Dal Tadka & Jeera Rice Bowl',
      description: 'Tempered yellow lentils with ghee, cumin, garlic, and fragrant basmati rice.',
      image: '/src/assets/images/hero_foodiehub_dining_1796727904953.jpg',
      price: 220,
      foodType: 'veg',
      preparationTime: 15,
      isPopular: 0,
    },
    {
      id: 'item_ngp_thali_4',
      restaurantId: 'rest_nagpur_spice_thali',
      categoryId: 'cat_indian',
      name: 'Crispy Chole Bhature',
      description: 'Spiced Amritsari chickpeas served with two puffed golden bhaturas and pickled onions.',
      image: '/src/assets/images/dish_artisan_pizza_1796727906334.jpg',
      price: 195,
      foodType: 'veg',
      preparationTime: 16,
      isPopular: 1,
    },
    {
      id: 'item_ngp_thali_5',
      restaurantId: 'rest_nagpur_spice_thali',
      categoryId: 'cat_patisserie',
      name: 'Warm Saffron Gulab Jamun (2 pcs)',
      description: 'Soft khoya dumplings steeped in cardamom rose syrup.',
      image: '/src/assets/images/dish_artisan_pastry_1796727906722.jpg',
      price: 110,
      foodType: 'veg',
      preparationTime: 8,
      isPopular: 0,
    },

    // Saoji Heritage Kitchen (Nagpur)
    {
      id: 'item_ngp_saoji_1',
      restaurantId: 'rest_nagpur_saoji',
      categoryId: 'cat_indian',
      name: 'Authentic Nagpur Saoji Chicken Curry',
      description: 'Signature Vidarbha spice blend slow-cooked with tender bone-in chicken.',
      image: '/src/assets/images/hero_foodiehub_dining_1796727904953.jpg',
      price: 390,
      foodType: 'non-veg',
      preparationTime: 24,
      isPopular: 1,
    },
    {
      id: 'item_ngp_saoji_2',
      restaurantId: 'rest_nagpur_saoji',
      categoryId: 'cat_indian',
      name: 'Saoji Mutton Handi',
      description: 'Traditional slow-braised mutton in aromatic roasted coconut and whole-spice gravy.',
      image: '/src/assets/images/hero_foodiehub_dining_1796727904953.jpg',
      price: 480,
      foodType: 'non-veg',
      preparationTime: 28,
      isPopular: 1,
    },
    {
      id: 'item_ngp_saoji_3',
      restaurantId: 'rest_nagpur_saoji',
      categoryId: 'cat_indian',
      name: 'Nagpur Tarri Poha',
      description: 'Classic Nagpur morning flattened rice topped with spicy chickpea tarri, sev, and fresh coriander.',
      image: '/src/assets/images/hero_foodiehub_dining_1796727904953.jpg',
      price: 120,
      foodType: 'veg',
      preparationTime: 10,
      isPopular: 1,
    },
    {
      id: 'item_ngp_saoji_4',
      restaurantId: 'rest_nagpur_saoji',
      categoryId: 'cat_biryani',
      name: 'Hyderabadi Chicken Dum Biryani',
      description: 'Long-grain basmati layered with saffron, mint, caramelized onions, and raita.',
      image: '/src/assets/images/hero_foodiehub_dining_1796727904953.jpg',
      price: 360,
      foodType: 'non-veg',
      preparationTime: 22,
      isPopular: 1,
    },
    {
      id: 'item_ngp_saoji_5',
      restaurantId: 'rest_nagpur_saoji',
      categoryId: 'cat_indian',
      name: 'Butter Roti & Garlic Naan Basket',
      description: 'Assorted tandoor-baked Indian flatbreads brushed with cultured butter.',
      image: '/src/assets/images/dish_artisan_pizza_1796727906334.jpg',
      price: 140,
      foodType: 'veg',
      preparationTime: 12,
      isPopular: 0,
    },

    // Deccan Courtyard Tiffins (Nagpur)
    {
      id: 'item_ngp_south_1',
      restaurantId: 'rest_nagpur_south_indian',
      categoryId: 'cat_south_indian',
      name: 'Ghee Roast Masala Dosa',
      description: 'Crisp fermented rice-lentil crepe filled with spiced potato masala, coconut chutney, and sambar.',
      image: '/src/assets/images/dish_artisan_pizza_1796727906334.jpg',
      price: 175,
      foodType: 'veg',
      preparationTime: 12,
      isPopular: 1,
    },
    {
      id: 'item_ngp_south_2',
      restaurantId: 'rest_nagpur_south_indian',
      categoryId: 'cat_south_indian',
      name: 'Idli Vada Combo',
      description: 'Three steamed rice cakes and one crispy medu vada served with hot drumstick sambar.',
      image: '/src/assets/images/hero_foodiehub_dining_1796727904953.jpg',
      price: 140,
      foodType: 'veg',
      preparationTime: 10,
      isPopular: 1,
    },
    {
      id: 'item_ngp_south_3',
      restaurantId: 'rest_nagpur_south_indian',
      categoryId: 'cat_south_indian',
      name: 'Malabar Parotta & Veg Kurma',
      description: 'Flaky layered parottas paired with creamy cashew-coconut vegetable curry.',
      image: '/src/assets/images/hero_foodiehub_dining_1796727904953.jpg',
      price: 210,
      foodType: 'veg',
      preparationTime: 16,
      isPopular: 0,
    },

    // Additional Indian items on Saffron & Stone Kitchen
    {
      id: 'item_saffron_4',
      restaurantId: 'rest_saffron_stone',
      categoryId: 'cat_biryani',
      name: 'Royal Subz Dum Biryani',
      description: 'Slow-steamed saffron basmati rice with roasted paneer, spiced vegetables, and burhani raita.',
      image: '/src/assets/images/hero_foodiehub_dining_1796727904953.jpg',
      price: 340,
      foodType: 'veg',
      preparationTime: 22,
      isPopular: 1,
    },
    {
      id: 'item_saffron_5',
      restaurantId: 'rest_saffron_stone',
      categoryId: 'cat_indian',
      name: 'Chargrilled Paneer Tikka Platter',
      description: 'Cottage cheese marinated in hung curd, Kashmiri chili, and carom seeds roasted in clay oven.',
      image: '/src/assets/images/hero_foodiehub_dining_1796727904953.jpg',
      price: 320,
      foodType: 'veg',
      preparationTime: 18,
      isPopular: 1,
    },
  ];

  const insertItem = db.prepare(`
    INSERT OR IGNORE INTO menu_items (
      id, restaurantId, categoryId, name, description, image, price,
      foodType, preparationTime, isAvailable, isPopular, createdAt, updatedAt
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
  `);
  for (const m of indianMenuItems) {
    insertItem.run(
      m.id,
      m.restaurantId,
      m.categoryId,
      m.name,
      m.description,
      m.image,
      m.price,
      m.foodType,
      m.preparationTime,
      m.isPopular,
      now,
      now
    );
  }

  // Nagpur showcase reviews
  const insertReview = db.prepare(`
    INSERT OR IGNORE INTO reviews (id, userId, restaurantId, orderId, rating, comment, isHidden, createdAt)
    VALUES (?, ?, ?, NULL, ?, ?, 0, ?)
  `);
  insertReview.run(
    'rev_ngp_1',
    showcaseReviewerId,
    'rest_nagpur_spice_thali',
    5,
    'Generous Nagpur thali with fresh hot rotis and rich Varhadi paneer.',
    now
  );
  insertReview.run(
    'rev_ngp_2',
    showcaseReviewerId,
    'rest_nagpur_saoji',
    5,
    'Authentic Saoji spice depth and Tarri Poha arrived hot.',
    now
  );
  insertReview.run(
    'rev_ngp_3',
    showcaseReviewerId,
    'rest_nagpur_south_indian',
    5,
    'Crisp ghee roast dosa and fresh coconut chutney right from Civil Lines.',
    now
  );
}

export function generateId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
}
