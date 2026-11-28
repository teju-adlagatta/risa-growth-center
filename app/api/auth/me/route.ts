export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getUserFromCookieHeader } from '@/lib/auth';

export async function GET(req: Request) {
  const username = getUserFromCookieHeader(req.headers.get('cookie'));
  if (!username) return NextResponse.json({ user: null });
  const db = getDb();
  const res = await db.execute({ sql: 'select display_name from users where username = ?', args: [username] });
  const display_name = (res.rows[0] as any)?.display_name ?? username;
  return NextResponse.json({ user: username, display_name });
}
