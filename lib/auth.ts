// Lightweight, dependency-free auth: no next-auth/bcrypt/jsonwebtoken, just
// Node's built-in `crypto` module. There's no network access to install new
// packages in this environment, and the need is modest (3 fixed fest-team
// accounts, not public signup), so a small hand-rolled scheme is the honest
// tradeoff — documented here rather than hidden.
//
// - Passwords: salted scrypt (crypto.scryptSync), timing-safe compare.
// - Sessions: a signed, stateless cookie — `${base64(payload)}.${hmacHex}` —
//   verified with HMAC-SHA256 against AUTH_SECRET. No server-side session
//   table, so it works across Vercel's stateless serverless invocations.
//   Set AUTH_SECRET in Vercel's Environment Variables (any long random
//   string) the same way DATABASE_URL/DATABASE_AUTH_TOKEN are set — see
//   README "Deploying". Without it, a fallback dev-only secret is used,
//   which is fine for local `npm run dev` but must not be relied on in
//   production (anyone could forge a session).
import crypto from 'crypto';
import type { Client } from '@libsql/client';

const SECRET = process.env.AUTH_SECRET || 'dev-only-insecure-secret-change-me';
const SESSION_DAYS = 14;

function hmacHex(data: string): string {
  return crypto.createHmac('sha256', SECRET).update(data).digest('hex');
}

export function hashPassword(password: string): { salt: string; hash: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash };
}

export function verifyPassword(password: string, salt: string, hash: string): boolean {
  const candidate = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, 'hex');
  return candidate.length === expected.length && crypto.timingSafeEqual(candidate, expected);
}

export function signSession(username: string): string {
  const payload = JSON.stringify({ u: username, exp: Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000 });
  const payloadB64 = Buffer.from(payload, 'utf-8').toString('base64');
  return `${payloadB64}.${hmacHex(payloadB64)}`;
}

export function verifySession(token: string | null | undefined): { u: string } | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sig] = parts;
  const expected = Buffer.from(hmacHex(payloadB64), 'hex');
  const got = Buffer.from(sig, 'hex');
  if (got.length !== expected.length || !crypto.timingSafeEqual(got, expected)) return null;
  try {
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64').toString('utf-8'));
    if (typeof payload.exp !== 'number' || Date.now() > payload.exp) return null;
    if (typeof payload.u !== 'string') return null;
    return { u: payload.u };
  } catch {
    return null;
  }
}

export function getUserFromCookieHeader(cookieHeader: string | null): string | null {
  if (!cookieHeader) return null;
  const match = cookieHeader
    .split(';')
    .map((s) => s.trim())
    .find((s) => s.startsWith('session='));
  if (!match) return null;
  const token = decodeURIComponent(match.slice('session='.length));
  return verifySession(token)?.u ?? null;
}

// --- schema + default accounts (self-migrating, no manual script to run) ---

export async function ensureAuthTables(db: Client) {
  await db.executeMultiple(`
    CREATE TABLE IF NOT EXISTS users (
      username TEXT PRIMARY KEY,
      display_name TEXT,
      password_hash TEXT,
      password_salt TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS audit_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      at TEXT,
      username TEXT,
      action TEXT,
      campaign_id TEXT,
      campaign_name TEXT,
      detail TEXT
    );
  `);
}

// Five starter accounts, one per fest-team role — these are also the
// selectable task owners on the Campaigns page (see app/api/users). Change
// these passwords after first login isn't wired up yet (out of scope for the
// assignment deadline) — if you want different credentials, edit this list
// and delete that user's row from `users` so it reseeds, or update a row's
// password_hash/password_salt directly via hashPassword().
export const DEFAULT_USERS = [
  { username: 'organizer', display_name: 'Fest Organizer', password: 'CampusFest2026!' },
  { username: 'finance', display_name: 'Finance Lead', password: 'Finance2026!' },
  { username: 'marketing', display_name: 'Marketing Lead', password: 'Marketing2026!' },
  { username: 'partnerships', display_name: 'Partnerships Lead', password: 'Partnerships2026!' },
  { username: 'operations', display_name: 'Operations Lead', password: 'Operations2026!' }
];

// Idempotent, called on every login + every /api/users fetch — not just when
// the table is empty — so renaming/adding accounts here takes effect on the
// already-deployed production DB with no manual migration step. Existing
// accounts are left untouched (their password isn't reset); only missing
// ones are created. The old "volunteer" account is explicitly retired in
// favor of "marketing" below, rather than left alongside it.
export async function ensureDefaultUsers(db: Client) {
  await db.execute(`delete from users where username = 'volunteer'`);
  for (const u of DEFAULT_USERS) {
    const existing = await db.execute({ sql: 'select 1 from users where username = ?', args: [u.username] });
    if (existing.rows.length) continue;
    const { salt, hash } = hashPassword(u.password);
    await db.execute({
      sql: `insert into users (username, display_name, password_hash, password_salt) values (?,?,?,?)`,
      args: [u.username, u.display_name, hash, salt]
    });
  }
}

// One-time, idempotent cleanup of the placeholder person-names seeded into
// starter tasks (scripts/seed.ts) before real team-role accounts existed —
// maps them onto the role that owns that kind of work, so the Campaigns page
// doesn't show names that aren't login accounts and can't be re-selected
// from the new Owner dropdown.
const LEGACY_TASK_OWNER_RENAMES: Record<string, string> = {
  'Meera Iyer': 'Partnerships Lead',
  'Dev Malhotra': 'Marketing Lead',
  'Arjun Verma': 'Marketing Lead',
  'Nisha Rao': 'Operations Lead'
};

export async function renameLegacyTaskOwners(db: Client) {
  for (const [oldName, newName] of Object.entries(LEGACY_TASK_OWNER_RENAMES)) {
    await db.execute({ sql: `update tasks set owner_name = ? where owner_name = ?`, args: [newName, oldName] });
  }
}

export async function logAudit(
  db: Client,
  entry: { username: string | null; action: string; campaign_id?: string | null; campaign_name?: string | null; detail: string }
) {
  await db.execute({
    sql: `insert into audit_log (at, username, action, campaign_id, campaign_name, detail) values (?,?,?,?,?,?)`,
    args: [new Date().toISOString(), entry.username ?? 'unknown', entry.action, entry.campaign_id ?? null, entry.campaign_name ?? null, entry.detail]
  });
}
