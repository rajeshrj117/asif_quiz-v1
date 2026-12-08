import { Router } from 'express';
import { hashPassword, verifyPassword, DUMMY_HASH } from '../password.js';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { query } from '../db.js';
import { setSession, clearSession, requireAuth } from '../auth.js';
import { wrap, publicUser, HttpError } from '../http.js';
import { aiEnabled } from '../groq.js';

const r = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: 'draft-7', legacyHeaders: false, skipSuccessfulRequests: true,
  message: { error: 'Too many sign-in attempts. Please wait a few minutes and try again.' },
});
const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, limit: 20, standardHeaders: 'draft-7', legacyHeaders: false,
  message: { error: 'Too many registrations from this network. Please try later.' },
});

export const usernameRule = z.string().trim().regex(/^[A-Za-z0-9._-]{3,40}$/, 'Username needs 3-40 characters (letters, numbers, . _ - only).');
export const passwordRule = z.string().min(8, 'Password must be at least 8 characters.').max(100);
export const emailRule = z.union([z.literal(''), z.string().trim().toLowerCase().email('Please enter a valid email address.').max(160)]).optional();

const features = () => ({ ai: aiEnabled() });

r.post('/login', loginLimiter, wrap(async (req, res) => {
  const { username, password, role } = z.object({
    username: z.string().trim().min(1).max(160),
    password: z.string().min(1).max(100),
    role: z.enum(['admin', 'student']).optional(),
  }).parse(req.body);

  const { rows } = await query(
    `SELECT * FROM users WHERE lower(username) = lower($1) OR lower(email) = lower($1) LIMIT 1`, [username],
  );
  const u = rows[0];
  const ok = await verifyPassword(password, u?.password_hash || DUMMY_HASH);
  if (!u || !ok || (role && u.role !== role)) {
    throw new HttpError(401, role === 'admin' ? 'Invalid administrator login. Please try again.' : 'Invalid login details. Please try again.');
  }
  setSession(res, u);
  res.json({ user: publicUser(u), features: features() });
}));

r.post('/register', registerLimiter, wrap(async (req, res) => {
  const b = z.object({
    name: z.string().trim().min(2, 'Please enter your full name.').max(100),
    username: usernameRule, email: emailRule, password: passwordRule,
  }).parse(req.body);

  const dupe = await query(
    `SELECT username, email FROM users WHERE lower(username) = lower($1) OR (lower(email) = lower($2) AND $2 <> '')`,
    [b.username, b.email || ''],
  );
  if (dupe.rowCount) {
    throw new HttpError(409, dupe.rows[0].username.toLowerCase() === b.username.toLowerCase()
      ? 'That username is already taken.' : 'An account with that email already exists.');
  }
  const hash = await hashPassword(b.password);
  const { rows } = await query(
    `INSERT INTO users (role, name, username, email, password_hash, source) VALUES ('student',$1,$2,$3,$4,'self') RETURNING *`,
    [b.name, b.username, b.email || null, hash],
  );
  setSession(res, rows[0]);
  res.status(201).json({ user: publicUser(rows[0]), features: features() });
}));

r.post('/logout', (_req, res) => { clearSession(res); res.json({ ok: true }); });

r.get('/me', requireAuth, (req, res) => res.json({ user: publicUser(req.user), features: features() }));

export default r;
