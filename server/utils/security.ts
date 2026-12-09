import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

// In-memory cryptographic fallback when JWT_SECRET is not provided in environment
const RUNTIME_JWT_SECRET = process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex');

export type UserRole = 'customer' | 'owner' | 'admin';

export interface JwtPayload {
  sub: string;
  role: UserRole;
  jti: string;
  iat?: number;
  exp?: number;
}

export function hashPassword(password: string): string {
  return bcrypt.hashSync(password, 10);
}

export function verifyPassword(password: string, hash: string): boolean {
  if (!hash || hash.startsWith('!')) {
    return false;
  }
  return bcrypt.compareSync(password, hash);
}

export function signAuthToken(userId: string, role: UserRole): { token: string; jti: string; expiresAt: number } {
  const jti = crypto.randomUUID();
  const expiresInSeconds = 60 * 60 * 24 * 7; // 7 days
  const expiresAt = Math.floor(Date.now() / 1000) + expiresInSeconds;
  const token = jwt.sign({ sub: userId, role, jti }, RUNTIME_JWT_SECRET, {
    expiresIn: expiresInSeconds,
  });
  return { token, jti, expiresAt };
}

export function verifyAuthToken(token: string): JwtPayload | null {
  try {
    const decoded = jwt.verify(token, RUNTIME_JWT_SECRET) as JwtPayload;
    if (!decoded || typeof decoded.sub !== 'string' || typeof decoded.jti !== 'string') {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

export function sha256Hex(input: string): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

export function timingSafeEqualStr(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function sanitizeImageUrl(url: unknown): string {
  if (typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/src/assets/') || trimmed.startsWith('/uploads/')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return trimmed;
    }
  } catch {
    return '';
  }
  return '';
}

export function parsePositiveInt(value: unknown, fallback: number, max = 100000): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return Math.min(Math.floor(n), max);
}

export function parsePositiveFloat(value: unknown, fallback: number, max = 1000000): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return Math.min(Math.round(n * 100) / 100, max);
}
