# FoodieHub Deployment & Architecture Guide

## Architecture Summary

FoodieHub runs as a unified TypeScript full-stack application:
- **Frontend**: React 19 + Vite + React Router + Tailwind CSS v4 + Recharts (`src/`).
- **Backend**: Express.js REST API (`server/` + `server.ts`) with JWT + `HttpOnly` cookie sessions, bcryptjs hashing, Helmet security headers, CORS allowlisting, and rate limiting.
- **Database**: Embedded SQLite (`node:sqlite`, `foodiehub.db`) with normalized tables, foreign keys, and ACID transactions out of the box, plus optional `MONGODB_URI` configuration documented for MongoDB Atlas deployments.

## Environment Variables

Configure via `.env` or platform secret panels (see `.env.example`):
- `PORT` (default `3000`)
- `APP_URL` — Public service URL
- `ADMIN_SETUP_PASSCODE` — Optional passcode required for first-run admin bootstrap
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` — Optional Razorpay test/live keys
- `ALLOWED_ORIGIN` — Comma-separated allowed CORS origins
- `MONGODB_URI` — Optional external MongoDB Atlas connection URI
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` — Optional SMTP credentials

## Deployment Steps

1. **Build Frontend & Verify**:
   ```bash
   npm install
   npm run build
   npm test
   ```
2. **Start Production Server**:
   ```bash
   NODE_ENV=production npm start
   ```
   The server serves both `/api/*` and the compiled `dist/` SPA on port `3000` (or `process.env.PORT`), with `/api/health` providing database readiness checks.
3. **Troubleshooting**:
   - **401 on Cookie Requests**: Ensure requests include `credentials: true` and `X-Requested-With: XMLHttpRequest`.
   - **Razorpay Unavailable**: If `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` are unset, Cash on Delivery remains active and online checkout cleanly reports unconfigured status.
