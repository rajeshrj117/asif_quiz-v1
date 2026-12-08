import jwt from 'jsonwebtoken';
import { config } from './config.js';
import { query } from './db.js';

export const COOKIE = 'asif_token';
const MAX_AGE_MS = 7 * 24 * 3600 * 1000;

export function setSession(res, user) {
  const token = jwt.sign({ sub: user.id, role: user.role }, config.jwtSecret, { expiresIn: '7d' });
  res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: config.cookieSecure, maxAge: MAX_AGE_MS, path: '/' });
}

export function clearSession(res) {
  res.clearCookie(COOKIE, { httpOnly: true, sameSite: 'lax', secure: config.cookieSecure, path: '/' });
}

export async function authenticate(req, _res, next) {
  const token = req.cookies?.[COOKIE];
  if (!token) return next();
  try {
    const p = jwt.verify(token, config.jwtSecret);
    const { rows } = await query('SELECT id, role, name, username, email FROM users WHERE id = $1', [p.sub]);
    if (rows[0]) req.user = rows[0];
  } catch {
    /* invalid or expired token: treat as signed out */
  }
  next();
}

export const requireAuth = (req, res, next) =>
  req.user ? next() : res.status(401).json({ error: 'Please sign in.' });

export const requireAdmin = (req, res, next) => {
  if (!req.user) return res.status(401).json({ error: 'Please sign in.' });
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Administrator access required.' });
  next();
};

export const requireStudent = (req, res, next) => {
  if (!req.user) return res.status(401).json({ error: 'Please sign in.' });
  if (req.user.role !== 'student') return res.status(403).json({ error: 'Student account required.' });
  next();
};
