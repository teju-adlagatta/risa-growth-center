export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { ensureAuthTables, ensureDefaultUsers } from '@/lib/auth';

// Fest-team accounts, for the Owner dropdown on the Campaigns/Tasks page —
// never returns password data. Also doubles as the lazy migration point: a
// renamed/added account in lib/auth.ts's DEFAULT_USERS takes effect the next
// time anyone loads this list, no manual DB step needed.
export async function GET() {
  const db = getDb();
  await ensureAuthTables(db);
  await ensureDefaultUsers(db);
  const res = await db.execute('select username, display_name from users order by display_name');
  return NextResponse.json(res.rows);
}
