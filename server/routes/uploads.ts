import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Router, type Response } from 'express';
import { authenticate, type AuthRequest } from '../middleware/auth.ts';

const router = Router();
const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB

const ALLOWED_MIMES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

router.post('/', authenticate, (req: AuthRequest, res: Response) => {
  const { dataUrl } = req.body || {};
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) {
    res.status(400).json({ success: false, message: 'Valid image file payload is required' });
    return;
  }

  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    res.status(400).json({ success: false, message: 'Malformed image upload payload' });
    return;
  }

  const mime = match[1].toLowerCase();
  const ext = ALLOWED_MIMES[mime];
  if (!ext) {
    res.status(400).json({ success: false, message: 'Only JPEG, PNG, and WebP images are permitted' });
    return;
  }

  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0 || buffer.length > MAX_IMAGE_BYTES) {
    res.status(413).json({ success: false, message: 'Image must be smaller than 2 MB' });
    return;
  }

  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }

  const fileName = `${crypto.randomUUID()}.${ext}`;
  const targetPath = path.resolve(UPLOADS_DIR, fileName);
  if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
    res.status(400).json({ success: false, message: 'Invalid upload destination' });
    return;
  }

  fs.writeFileSync(targetPath, buffer);
  res.status(201).json({ success: true, data: { url: `/uploads/${fileName}` } });
});

export default router;
