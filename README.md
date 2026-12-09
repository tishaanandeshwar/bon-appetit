# Bon Appétit — Food Ordering & Restaurant Management System

Bon Appétit is a full-stack food delivery marketplace and restaurant management platform built with React, TypeScript, Tailwind CSS, Recharts, Express.js, and SQLite (`node:sqlite`).

## Key Capabilities

- **Customer Marketplace**: Search restaurants and dishes, filter by city, cuisine, rating, and budget, manage a single-restaurant persisted cart, apply promo coupons, place Cash on Delivery or Razorpay-verified orders, track live order progress, and review delivered meals.
- **Restaurant Partner Dashboard**: Manage restaurant profiles and operating status, create/edit/toggle menu items with photo uploads, accept/reject/advance incoming orders, and analyze daily revenue and popular dishes.
- **Administrator Console**: Platform-wide analytics charts, restaurant application approvals/suspensions, user account governance, global category and coupon management, review moderation, and CSV financial report export.

## Scripts

- `npm run dev` — Start Express + Vite development server on port `3000`.
- `npm run build` — Compile production frontend bundle to `dist/`.
- `npm run lint` — TypeScript type check (`tsc --noEmit`).
- `npm test` — Execute Vitest + Supertest API & security test suite.
