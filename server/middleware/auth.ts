import type { Request, Response, NextFunction } from 'express';
import { getDb } from '../db.ts';
import { verifyAuthToken, type UserRole } from '../utils/security.ts';

export interface AuthenticatedUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  profileImage: string;
  isActive: boolean;
}

export interface AuthRequest extends Request {
  user?: AuthenticatedUser;
  tokenJti?: string;
  tokenExp?: number;
  authSource?: 'bearer' | 'cookie';
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx > 0) {
      const key = pair.slice(0, idx).trim();
      const val = pair.slice(idx + 1).trim();
      try {
        result[key] = decodeURIComponent(val);
      } catch {
        result[key] = val;
      }
    }
  }
  return result;
}

export function extractToken(req: Request): { token: string | null; source: 'bearer' | 'cookie' | null } {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return { token, source: 'bearer' };
  }
  const cookies = parseCookies(req.headers.cookie);
  if (cookies.foodiehub_token) {
    return { token: cookies.foodiehub_token, source: 'cookie' };
  }
  return { token: null, source: null };
}

function verifyCsrfIfCookieAuth(req: AuthRequest): boolean {
  if (req.authSource !== 'cookie') return true;
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return true;

  // Allow custom header X-Requested-With or same-host Origin check
  const xrw = req.headers['x-requested-with'];
  if (typeof xrw === 'string' && xrw.toLowerCase() === 'xmlhttprequest') {
    return true;
  }

  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] as string) || req.headers.host;
  if (typeof origin === 'string' && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) return true;
    } catch {
      return false;
    }
  }

  return false;
}

export function authenticate(req: AuthRequest, res: Response, next: NextFunction): void {
  const { token, source } = extractToken(req);
  if (!token || !source) {
    res.status(401).json({ success: false, message: 'Authentication required' });
    return;
  }

  const decoded = verifyAuthToken(token);
  if (!decoded) {
    res.status(401).json({ success: false, message: 'Invalid or expired authentication token' });
    return;
  }

  const db = getDb();
  const revoked = db.prepare('SELECT jti FROM revoked_tokens WHERE jti = ?').get(decoded.jti);
  if (revoked) {
    res.status(401).json({ success: false, message: 'Session has been revoked. Please log in again.' });
    return;
  }

  const userRow = db
    .prepare('SELECT id, name, email, phone, role, profileImage, isActive FROM users WHERE id = ?')
    .get(decoded.sub) as
    | {
        id: string;
        name: string;
        email: string;
        phone: string;
        role: UserRole;
        profileImage: string;
        isActive: number;
      }
    | undefined;

  if (!userRow) {
    res.status(401).json({ success: false, message: 'User account not found' });
    return;
  }

  if (!userRow.isActive) {
    res.status(403).json({ success: false, message: 'Account has been deactivated' });
    return;
  }

  req.user = {
    id: userRow.id,
    name: userRow.name,
    email: userRow.email,
    phone: userRow.phone,
    role: userRow.role,
    profileImage: userRow.profileImage,
    isActive: Boolean(userRow.isActive),
  };
  req.tokenJti = decoded.jti;
  req.tokenExp = decoded.exp;
  req.authSource = source;

  if (!verifyCsrfIfCookieAuth(req)) {
    res.status(403).json({ success: false, message: 'CSRF validation failed for cookie session' });
    return;
  }

  next();
}

export function optionalAuth(req: AuthRequest, _res: Response, next: NextFunction): void {
  const { token, source } = extractToken(req);
  if (!token || !source) {
    next();
    return;
  }
  const decoded = verifyAuthToken(token);
  if (!decoded) {
    next();
    return;
  }
  const db = getDb();
  const revoked = db.prepare('SELECT jti FROM revoked_tokens WHERE jti = ?').get(decoded.jti);
  if (revoked) {
    next();
    return;
  }
  const userRow = db
    .prepare('SELECT id, name, email, phone, role, profileImage, isActive FROM users WHERE id = ?')
    .get(decoded.sub) as
    | {
        id: string;
        name: string;
        email: string;
        phone: string;
        role: UserRole;
        profileImage: string;
        isActive: number;
      }
    | undefined;

  if (userRow && userRow.isActive) {
    req.user = {
      id: userRow.id,
      name: userRow.name,
      email: userRow.email,
      phone: userRow.phone,
      role: userRow.role,
      profileImage: userRow.profileImage,
      isActive: Boolean(userRow.isActive),
    };
    req.tokenJti = decoded.jti;
    req.tokenExp = decoded.exp;
    req.authSource = source;
  }
  next();
}

export function requireRole(...roles: UserRole[]) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Authentication required' });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({ success: false, message: 'Insufficient permissions for this resource' });
      return;
    }
    next();
  };
}

export function setAuthCookie(req: Request, res: Response, token: string): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const parts = [
    `foodiehub_token=${encodeURIComponent(token)}`,
    'HttpOnly',
    'Path=/',
    `Max-Age=${60 * 60 * 24 * 7}`,
  ];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function clearAuthCookie(req: Request, res: Response): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const parts = ['foodiehub_token=', 'HttpOnly', 'Path=/', 'Max-Age=0'];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}
