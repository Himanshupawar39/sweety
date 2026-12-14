import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';

const secret = process.env.JWT_SECRET || crypto.createHash('sha256')
  .update(process.env.DATABASE_URL || 'sweety-development-secret')
  .digest('hex');

export function signUser(user) {
  return jwt.sign({ sub: String(user.id), email: user.email, name: user.name }, secret, { expiresIn: '7d' });
}

export function requireAuth(req, res, next) {
  const token = req.headers.authorization?.startsWith('Bearer ')
    ? req.headers.authorization.slice(7)
    : null;
  if (!token) return res.status(401).json({ error: 'Authentication required' });
  try {
    req.user = jwt.verify(token, secret);
    return next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}
