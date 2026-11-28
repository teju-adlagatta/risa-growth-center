import { createClient, type Client } from '@libsql/client';
import path from 'path';

// Local dev: plain SQLite file on disk (persists across requests/restarts).
// Production (Vercel): set DATABASE_URL to a Turso libsql:// URL + DATABASE_AUTH_TOKEN
// in your Vercel project's Environment Variables. Same client code works for both —
// see README "Deploying" for the one-time Turso setup (free tier, ~2 minutes).
let client: Client | null = null;

export function getDb(): Client {
  if (client) return client;
  const url = process.env.DATABASE_URL || `file:${path.join(process.cwd(), 'data', 'app.db')}`;
  const authToken = process.env.DATABASE_AUTH_TOKEN;
  client = createClient({ url, authToken });
  return client;
}
