import crypto from 'node:crypto';
import { promisify } from 'node:util';
import bcrypt from 'bcryptjs';
import { config } from './config.js';

const scrypt = promisify(crypto.scrypt);
const N = 32768, R = 8, P = 1, KEYLEN = 64;
const OPTS = { N, r: R, p: P, maxmem: 64 * 1024 * 1024 };

/** scrypt runs on libuv's thread pool, so it neither blocks the event loop nor serialises bulk imports. */
export async function hashPassword(password, { random = false } = {}) {
  // Machine-generated 10-char passwords (~57 bits of entropy) don't need the full work factor; this keeps bulk imports fast.
  const n = random ? 4096 : N;
  const salt = crypto.randomBytes(16);
  const key = await scrypt(password, salt, KEYLEN, { ...OPTS, N: n });
  return `scrypt$${n}$${R}$${P}$${salt.toString('base64')}$${key.toString('base64')}`;
}

export async function verifyPassword(password, stored) {
  if (!stored) return false;
  if (stored.startsWith('$2')) return bcrypt.compare(password, stored); // hashes created by the first version
  const [, n, r, p, salt, hash] = stored.split('$');
  const expected = Buffer.from(hash, 'base64');
  const key = await scrypt(password, Buffer.from(salt, 'base64'), expected.length, { N: +n, r: +r, p: +p, maxmem: 64 * 1024 * 1024 });
  return crypto.timingSafeEqual(key, expected);
}

const ALPHABET = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function randomPassword(len = 10) {
  const bytes = crypto.randomBytes(len);
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('');
}

export const DUMMY_HASH = await hashPassword('not-a-real-password');


/* ---------- Recoverable copy (so an admin can view a student's password) ----------
   AES-256-GCM. Key comes from PASSWORD_ENC_KEY, falling back to JWT_SECRET. If the key changes,
   old copies can no longer be read (they just show as "not available"). */
const encKey = () => crypto.createHash('sha256').update(String(process.env.PASSWORD_ENC_KEY || config.jwtSecret || '')).digest();

export function encryptPassword(plain) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', encKey(), iv);
  const enc = Buffer.concat([c.update(String(plain), 'utf8'), c.final()]);
  return `v1.${iv.toString('base64')}.${c.getAuthTag().toString('base64')}.${enc.toString('base64')}`;
}

export function decryptPassword(stored) {
  if (!stored) return null;
  try {
    const [, iv, tag, enc] = stored.split('.');
    const d = crypto.createDecipheriv('aes-256-gcm', encKey(), Buffer.from(iv, 'base64'));
    d.setAuthTag(Buffer.from(tag, 'base64'));
    return Buffer.concat([d.update(Buffer.from(enc, 'base64')), d.final()]).toString('utf8');
  } catch { return null; }
}
