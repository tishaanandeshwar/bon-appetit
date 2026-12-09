# FoodieHub Database Schema & Relationships

## Entity-Relationship Diagram

```
+----------------+       1:N       +-------------------+       1:N       +------------------+
|     USERS      |---------------->|    RESTAURANTS    |---------------->|    MENU_ITEMS    |
|----------------|                 |-------------------|                 |------------------|
| id (PK)        |                 | id (PK)           |                 | id (PK)          |
| name           |                 | ownerId (FK)      |                 | restaurantId(FK) |
| email (UNIQUE) |                 | name              |                 | categoryId (FK)  |
| passwordHash   |                 | approvalStatus    |                 | name, price      |
| role           |                 | isOpen            |                 | foodType         |
+----------------+                 +-------------------+                 | isAvailable      |
        |                                    |                           +------------------+
        | 1:N                                | 1:N                                 ^
        v                                    v                                     | N:1
+----------------+                 +-------------------+                 +------------------+
|   ADDRESSES    |                 |      ORDERS       |                 |    CATEGORIES    |
+----------------+                 |-------------------|                 +------------------+
| id (PK)        |                 | id (PK)           |                 | id (PK)          |
| userId (FK)    |                 | orderNumber (UNQ) |                 | name (UNIQUE)    |
+----------------+                 | userId (FK)       |                 +------------------+
        |                          | restaurantId (FK) |
        | 1:1                      | items (SNAPSHOT)  |
        v                          | totalAmount       |
+----------------+                 | orderStatus       |
|     CARTS      |                 +-------------------+
|----------------|                   | 1:1         | 1:1
| id (PK)        |                   v             v
| userId (UNQ)   |         +-------------+   +-----------+
| restaurantId   |         |  PAYMENTS   |   |  REVIEWS  |
+----------------+         +-------------+   +-----------+
        |                  | orderId(UNQ)|   | orderId   |
        v                  | txId (UNQ)  |   | rating    |
+----------------+         +-------------+   +-----------+
|   CART_ITEMS   |
+----------------+
```

## Collections / Tables

1. **users**: Stores Customers, Restaurant Owners, and Administrators (`role` enum, `bcrypt` `passwordHash`, `isActive` flag, reset token hash/expiry).
2. **restaurants**: Linked to `ownerId`, tracks `cuisines`, `openingHours`, `deliveryFee`, `deliveryTimeMinutes`, `minOrderAmount`, `priceForTwo`, `approvalStatus`, `isOpen`, and aggregated `ratingAvg`/`ratingCount`.
3. **categories**: Global food categories (`Ramen & Bowls`, `Wood-Fired Pizza`, etc.).
4. **menu_items**: Dish catalog per restaurant with `foodType` (`veg`, `non-veg`, `vegan`), `price`, `preparationTime`, and `isAvailable`.
5. **addresses**: Saved customer delivery addresses.
6. **carts & cart_items**: Server-persisted shopping cart locked to a single `restaurantId`.
7. **orders**: Authoritative backend-calculated order record storing immutable JSON snapshots of `items` and `deliveryAddress`, `tax`, `deliveryFee`, `discount`, `totalAmount`, and `orderStatus`.
8. **payments**: 1:1 payment ledger per order with unique `transactionId` constraint to prevent duplicate captures.
9. **reviews**: Verified post-delivery ratings (`1..5`) and comments tied 1:1 to delivered orders.
10. **coupons**: Promotional discount rules (`percent`/`flat`, minimum order, usage cap, expiry).
11. **notifications**: Real-time order and restaurant approval notifications per user.
12. **revoked_tokens**: Revoked JWT identifiers (`jti`) created on logout.
