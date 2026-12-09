import crypto from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import { getDb } from '../db.ts';
import { generateId } from '../seed.ts';
import {
  authenticate,
  clearAuthCookie,
  optionalAuth,
  setAuthCookie,
  type AuthRequest,
} from '../middleware/auth.ts';
import {
  hashPassword,
  isValidEmail,
  sha256Hex,
  signAuthToken,
  timingSafeEqualStr,
  verifyPassword,
} from '../utils/security.ts';

const router = Router();

// Check whether an admin account or ADMIN_SETUP_PASSCODE exists
router.get('/admin-status', (_req: Request, res: Response) => {
  const db = getDb();
  const row = db.prepare("SELECT COUNT(*) as count FROM users WHERE role = 'admin'").get() as { count: number };
  const envPasscode = (process.env.ADMIN_SETUP_PASSCODE || '').trim();
  res.json({
    success: true,
    data: {
      adminClaimed: row.count > 0,
      envPasscodeConfigured: envPasscode.length > 0,
    },
  });
});

// First-run atomic admin bootstrap route (locked once claimed unless ADMIN_SETUP_PASSCODE matches)
router.post('/bootstrap-admin', (req: Request, res: Response) => {
  const db = getDb();
  const { name, email, password, passcode } = req.body || {};

  if (typeof name !== 'string' || name.trim().length < 2) {
    res.status(400).json({ success: false, message: 'Admin name must be at least 2 characters' });
    return;
  }
  if (typeof email !== 'string' || !isValidEmail(email.trim().toLowerCase())) {
    res.status(400).json({ success: false, message: 'Valid email address is required' });
    return;
  }
  if (typeof password !== 'string' || password.length < 8) {
    res.status(400).json({ success: false, message: 'Password must be at least 8 characters' });
    return;
  }

  const envPasscode = (process.env.ADMIN_SETUP_PASSCODE || '').trim();
  if (envPasscode.length > 0) {
    if (typeof passcode !== 'string' || !timingSafeEqualStr(passcode.trim(), envPasscode)) {
      res.status(403).json({ success: false, message: 'Invalid admin setup passcode' });
      return;
    }
  }

  const normalizedEmail = email.trim().toLowerCase();
  const now = new Date().toISOString();
  const id = generateId('usr');
  const passwordHash = hashPassword(password);

  try {
    db.exec('BEGIN IMMEDIATE');
    const existingAdmin = db.prepare("SELECT COUNT(*) as count FROM users WHERE role = 'admin'").get() as {
      count: number;
    };
    if (existingAdmin.count > 0 && envPasscode.length === 0) {
      db.exec('ROLLBACK');
      res.status(409).json({
        success: false,
        message: 'Administrator account has already been claimed. Please sign in.',
      });
      return;
    }

    const emailTaken = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
    if (emailTaken) {
      db.exec('ROLLBACK');
      res.status(409).json({ success: false, message: 'An account with this email already exists' });
      return;
    }

    db.prepare(`
      INSERT INTO users (id, name, email, passwordHash, phone, role, profileImage, isActive, createdAt, updatedAt)
      VALUES (?, ?, ?, ?, '', 'admin', '', 1, ?, ?)
    `).run(id, name.trim(), normalizedEmail, passwordHash, now, now);
    db.exec('COMMIT');
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore rollback errors
    }
    res.status(500).json({ success: false, message: 'Failed to create administrator account' });
    return;
  }

  const { token } = signAuthToken(id, 'admin');
  setAuthCookie(req, res, token);
  res.status(201).json({
    success: true,
    data: {
      token,
      user: {
        id,
        name: name.trim(),
        email: normalizedEmail,
        phone: '',
        role: 'admin',
        profileImage: '',
        isActive: true,
      },
    },
  });
});

// Register Customer or Restaurant Owner (never admin)
router.post('/register', (req: Request, res: Response) => {
  const { name, email, password, phone, role } = req.body || {};

  if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 80) {
    res.status(400).json({ success: false, message: 'Name must be between 2 and 80 characters' });
    return;
  }
  if (typeof email !== 'string' || !isValidEmail(email.trim().toLowerCase())) {
    res.status(400).json({ success: false, message: 'Please enter a valid email address' });
    return;
  }
  if (typeof password !== 'string' || password.length < 6 || password.length > 128) {
    res.status(400).json({ success: false, message: 'Password must be at least 6 characters long' });
    return;
  }

  const requestedRole = role === 'owner' ? 'owner' : 'customer';
  const normalizedEmail = email.trim().toLowerCase();
  const cleanPhone = typeof phone === 'string' ? phone.trim().slice(0, 20) : '';

  const db = getDb();
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
  if (existing) {
    res.status(409).json({ success: false, message: 'An account with this email already exists' });
    return;
  }

  const id = generateId('usr');
  const now = new Date().toISOString();
  const passwordHash = hashPassword(password);

  db.prepare(`
    INSERT INTO users (id, name, email, passwordHash, phone, role, profileImage, isActive, createdAt, updatedAt)
    VALUES (?, ?, ?, ?, ?, ?, '', 1, ?, ?)
  `).run(id, name.trim(), normalizedEmail, passwordHash, cleanPhone, requestedRole, now, now);

  const { token } = signAuthToken(id, requestedRole);
  setAuthCookie(req, res, token);

  res.status(201).json({
    success: true,
    data: {
      token,
      user: {
        id,
        name: name.trim(),
        email: normalizedEmail,
        phone: cleanPhone,
        role: requestedRole,
        profileImage: '',
        isActive: true,
      },
    },
  });
});

// Login
router.post('/login', (req: Request, res: Response) => {
  const { email, password } = req.body || {};

  if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
    res.status(400).json({ success: false, message: 'Email and password are required' });
    return;
  }

  const normalizedEmail = email.trim().toLowerCase();
  const db = getDb();
  const userRow = db
    .prepare(
      'SELECT id, name, email, passwordHash, phone, role, profileImage, isActive FROM users WHERE email = ?'
    )
    .get(normalizedEmail) as
    | {
        id: string;
        name: string;
        email: string;
        passwordHash: string;
        phone: string;
        role: 'customer' | 'owner' | 'admin';
        profileImage: string;
        isActive: number;
      }
    | undefined;

  if (!userRow || !verifyPassword(password, userRow.passwordHash)) {
    res.status(401).json({ success: false, message: 'Invalid email or password' });
    return;
  }

  if (!userRow.isActive) {
    res.status(403).json({ success: false, message: 'Your account has been deactivated. Contact support.' });
    return;
  }

  const { token } = signAuthToken(userRow.id, userRow.role);
  setAuthCookie(req, res, token);

  res.json({
    success: true,
    data: {
      token,
      user: {
        id: userRow.id,
        name: userRow.name,
        email: userRow.email,
        phone: userRow.phone,
        role: userRow.role,
        profileImage: userRow.profileImage,
        isActive: Boolean(userRow.isActive),
      },
    },
  });
});

// Logout (revokes JWT jti + clears cookie)
router.post('/logout', authenticate, (req: AuthRequest, res: Response) => {
  if (req.tokenJti && req.tokenExp) {
    const db = getDb();
    db.prepare('INSERT OR IGNORE INTO revoked_tokens (jti, expiresAt) VALUES (?, ?)').run(
      req.tokenJti,
      req.tokenExp
    );
  }
  clearAuthCookie(req, res);
  res.json({ success: true, message: 'Logged out successfully' });
});

// Forgot password (generates 15-min token)
router.post('/forgot-password', (req: Request, res: Response) => {
  const { email } = req.body || {};
  if (typeof email !== 'string' || !isValidEmail(email.trim().toLowerCase())) {
    res.status(400).json({ success: false, message: 'Please enter a valid email address' });
    return;
  }

  const normalizedEmail = email.trim().toLowerCase();
  const db = getDb();
  const userRow = db
    .prepare('SELECT id, passwordHash FROM users WHERE email = ?')
    .get(normalizedEmail) as { id: string; passwordHash: string } | undefined;

  let devResetToken: string | undefined;
  if (userRow && !userRow.passwordHash.startsWith('!')) {
    const rawToken = crypto.randomBytes(20).toString('hex');
    const tokenHash = sha256Hex(rawToken);
    const expires = Date.now() + 15 * 60 * 1000;
    db.prepare('UPDATE users SET resetTokenHash = ?, resetTokenExpires = ? WHERE id = ?').run(
      tokenHash,
      expires,
      userRow.id
    );
    // In non-production environments without SMTP configured, expose reset code only if explicitly previewing
    if (!process.env.SMTP_HOST && process.env.NODE_ENV !== 'production') {
      devResetToken = rawToken;
    }
  }

  res.json({
    success: true,
    message: 'If an account matches that email, password reset instructions have been issued.',
    ...(devResetToken ? { data: { previewResetToken: devResetToken } } : {}),
  });
});

// Reset password
router.post('/reset-password', (req: Request, res: Response) => {
  const { token, newPassword } = req.body || {};
  if (typeof token !== 'string' || !token.trim()) {
    res.status(400).json({ success: false, message: 'Reset token is required' });
    return;
  }
  if (typeof newPassword !== 'string' || newPassword.length < 6) {
    res.status(400).json({ success: false, message: 'New password must be at least 6 characters' });
    return;
  }

  const tokenHash = sha256Hex(token.trim());
  const db = getDb();
  const userRow = db
    .prepare('SELECT id, resetTokenExpires FROM users WHERE resetTokenHash = ?')
    .get(tokenHash) as { id: string; resetTokenExpires: number | null } | undefined;

  if (!userRow || !userRow.resetTokenExpires || userRow.resetTokenExpires < Date.now()) {
    res.status(400).json({ success: false, message: 'Reset token is invalid or has expired' });
    return;
  }

  const newHash = hashPassword(newPassword);
  db.prepare(
    'UPDATE users SET passwordHash = ?, resetTokenHash = NULL, resetTokenExpires = NULL, updatedAt = ? WHERE id = ?'
  ).run(newHash, new Date().toISOString(), userRow.id);

  res.json({ success: true, message: 'Password updated successfully. You may now sign in.' });
});

// Soft session inspection (returns 200 with user: null when signed out)
router.get('/session', optionalAuth, (req: AuthRequest, res: Response) => {
  res.json({ success: true, data: { user: req.user || null } });
});

// Current authenticated user
router.get('/me', authenticate, (req: AuthRequest, res: Response) => {
  res.json({ success: true, data: { user: req.user } });
});

export default router;
