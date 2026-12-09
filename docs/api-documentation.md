# FoodieHub REST API Reference

Base URL: `/api`

All authenticated routes accept either an `HttpOnly` session cookie (`foodiehub_token` with `X-Requested-With: XMLHttpRequest`) or `Authorization: Bearer <jwt>`.

## Authentication (`/api/auth`)
- `GET /api/auth/admin-status` — Returns `{ adminClaimed, envPasscodeConfigured }`.
- `POST /api/auth/bootstrap-admin` — One-time atomic creation of the initial Administrator account.
- `POST /api/auth/register` — Registers a `customer` or `owner` account (`409` on duplicate email).
- `POST /api/auth/login` — Verifies bcrypt password hash and issues JWT.
- `POST /api/auth/logout` — Revokes token `jti` and clears cookie.
- `POST /api/auth/forgot-password` — Issues 15-minute SHA-256 reset token.
- `POST /api/auth/reset-password` — Resets password using valid reset token.
- `GET /api/auth/me` — Returns current authenticated user.

## Users (`/api/users`)
- `GET /api/users/profile` — Profile, saved addresses, and reviews.
- `PUT /api/users/profile` — Update name, phone, avatar URL.
- `GET /api/users/orders` — Customer order & payment history.
- `GET/POST/DELETE /api/users/addresses` — Saved delivery addresses CRUD.
- `GET/PATCH /api/users/notifications` — User notifications.

## Restaurants & Menu (`/api/restaurants`, `/api/menu`, `/api/categories`)
- `GET /api/restaurants` — Query params: `search`, `city`, `cuisine`, `minRating`, `maxPrice`, `sort`, `page`, `limit`.
- `GET /api/restaurants/:id` — Restaurant profile, menu items, and visible reviews.
- `GET /api/restaurants/owner/my` — Owner's restaurants and revenue analytics.
- `POST/PUT/DELETE /api/restaurants` — Owner/Admin restaurant management (ownership enforced).
- `GET /api/menu/:restaurantId` — Menu catalog for a restaurant.
- `POST/PUT/DELETE /api/menu` — Owner/Admin dish management (ownership enforced).
- `GET/POST/PUT/DELETE /api/categories` — Food categories management.

## Cart, Coupons, Orders & Payments
- `GET /api/cart` — Hydrated persisted cart with calculated subtotal, tax, and delivery fee.
- `POST /api/cart/items` — Adds item; returns `409` with `requiresConfirmation: true` if switching restaurants unless `replaceCart: true`.
- `PUT/DELETE /api/cart/items/:itemId` & `DELETE /api/cart` — Cart mutations.
- `GET/POST /api/coupons` & `POST /api/coupons/validate` — Coupon lookup & server-side validation.
- `POST /api/orders` — Transactional order creation calculating subtotal, 5% GST, delivery fee, and discount strictly on the backend.
- `GET /api/orders` & `GET /api/orders/:id` — Role-scoped order retrieval.
- `PATCH /api/orders/:id/status` — Owner/Admin order state transitions.
- `POST /api/orders/:id/cancel` — Customer cancellation for `Pending` / `Confirmed` orders.
- `GET /api/payments/config`, `POST /api/payments/create-order`, `POST /api/payments/verify`, `POST /api/payments/webhook` — Razorpay REST integration and HMAC-SHA256 verification.

## Reviews, Uploads & Admin
- `POST /api/reviews` — Submit 1–5 star review on `Delivered` orders; updates restaurant rating atomically.
- `POST /api/uploads` — Authenticated JPEG/PNG/WebP image upload (2 MB cap).
- `GET /api/admin/dashboard`, `GET/PATCH /api/admin/users`, `GET/PATCH /api/admin/restaurants`, `GET /api/admin/orders`, `GET /api/admin/payments`, `GET/PATCH /api/admin/reviews`, `GET /api/admin/reports?format=csv`.
