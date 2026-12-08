import 'dotenv/config';

process.env.UV_THREADPOOL_SIZE ||= '8'; // parallel password hashing for bulk student imports

const env = process.env;

export const config = {
  isProd: env.NODE_ENV === 'production',
  port: Number(env.PORT || 3001),
  databaseUrl: env.DATABASE_URL,
  jwtSecret: env.JWT_SECRET,
  cookieSecure: env.COOKIE_SECURE ? env.COOKIE_SECURE === 'true' : env.NODE_ENV === 'production',
  groqKey: env.GROQ_API_KEY,
  groqModel: env.GROQ_MODEL || 'openai/gpt-oss-120b',
  groqBase: env.GROQ_BASE_URL || 'https://api.groq.com/openai/v1',
  admin: {
    username: env.ADMIN_USERNAME,
    password: env.ADMIN_PASSWORD,
    name: env.ADMIN_NAME || 'ASIF Administrator',
  },
  allowedOrigins: (env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean),
  runMigrationsOnStart: env.RUN_MIGRATIONS_ON_START !== 'false',
};

export function assertConfig() {
  const problems = [];
  if (!config.databaseUrl) problems.push('DATABASE_URL is required (Neon connection string).');
  if (!config.jwtSecret || config.jwtSecret.length < 32) problems.push('JWT_SECRET is required and must be at least 32 characters.');
  if (problems.length) throw new Error('Invalid configuration:\n - ' + problems.join('\n - '));
}
