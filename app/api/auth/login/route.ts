export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { ensureAuthTables, ensureDefaultUsers, verifyPassword, signSession } from '@/lib/auth';

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const { username, password } = body;
  if (!username || !password) {
    return NextResponse.json({ error: 'Username and password are required.' }, { status: 400 });
  }
  const db = getDb();
  await ensureAuthTables(db);
  await ensureDefaultUsers(db);

  const res = await db.execute({ sql: 'select * from users where username = ?', args: [String(username).trim().toLowerCase()] });
  const row = res.rows[0] as any;
  if (!row || !verifyPassword(password, row.password_salt, row.password_hash)) {
    return NextResponse.json({ error: 'Invalid username or password.' }, { status: 401 });
  }

  const token = signSession(row.username);
  const response = NextResponse.json({ ok: true, username: row.username, display_name: row.display_name });
  response.cookies.set('session', token, {
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 14
  });
  return response;
}
