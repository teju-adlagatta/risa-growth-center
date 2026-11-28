export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { ensureAuthTables } from '@/lib/auth';

export async function GET() {
  const db = getDb();
  await ensureAuthTables(db);
  const res = await db.execute('select id, at, username, action, campaign_id, campaign_name, detail from audit_log order by id desc limit 50');
  return NextResponse.json(res.rows);
}
