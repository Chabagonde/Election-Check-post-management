import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismaClient } from '@prisma/client';
import { env } from './environment.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const resolveRuntimeDbUrl = () => {
  // Prefer pooled PostgreSQL connection when provisioned (e.g. Prisma Postgres / Neon)
  if (process.env.DATABASE_URL_POOLED) return process.env.DATABASE_URL_POOLED;
  if (process.env.DATABASE_URL && !process.env.DATABASE_URL.startsWith('file:')) {
    return process.env.DATABASE_URL;
  }

  // On Vercel serverless without a remote Postgres URL yet, copy bundled SQLite DB to writable /tmp
  if (process.env.VERCEL) {
    const tmpDbPath = '/tmp/dev.db';
    if (!fs.existsSync(tmpDbPath)) {
      const candidates = [
        path.resolve(__dirname, '../../prisma/dev.db'),
        path.resolve(process.cwd(), 'backend/prisma/dev.db'),
      ];
      const source = candidates.find((p) => fs.existsSync(p));
      if (source) {
        fs.copyFileSync(source, tmpDbPath);
      }
    }
    return `file:${tmpDbPath}`;
  }

  return process.env.DATABASE_URL;
};

const runtimeDbUrl = resolveRuntimeDbUrl();
const isSqlite = !runtimeDbUrl || runtimeDbUrl.startsWith('file:');

const prisma = new PrismaClient({
  ...(runtimeDbUrl ? { datasources: { db: { url: runtimeDbUrl } } } : {}),
  log: env.nodeEnv === 'development' ? ['warn', 'error'] : ['error'],
});

export const connectDatabase = async () => {
  await prisma.$connect();
  if (isSqlite) {
    await prisma.$queryRawUnsafe('PRAGMA foreign_keys = ON;');
    await prisma.$queryRawUnsafe('PRAGMA journal_mode = WAL;');
  }
};

export const disconnectDatabase = async () => {
  await prisma.$disconnect();
};

export default prisma;
