import { ZodError } from 'zod';

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

export const publicUser = (u) => ({ id: u.id, role: u.role, name: u.name, username: u.username, email: u.email || '' });

export function errorHandler(err, _req, res, _next) {
  if (err instanceof ZodError) {
    const i = err.issues[0];
    return res.status(400).json({ error: `${i.path.join('.') || 'Request'}: ${i.message}` });
  }
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
  if (err?.type === 'entity.too.large') return res.status(413).json({ error: 'Request too large.' });
  if (err?.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: 'File is too large (max 5 MB).' });
  if (err?.code === '23505') return res.status(409).json({ error: 'That value already exists.' });
  console.error('[error]', err);
  res.status(500).json({ error: 'Something went wrong on the server.' });
}
