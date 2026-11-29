export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getTasks } from '@/lib/analytics';
import { renameLegacyTaskOwners } from '@/lib/auth';

export async function GET(req: Request) {
  await renameLegacyTaskOwners(getDb());
  const { searchParams } = new URL(req.url);
  const campaign_id = searchParams.get('campaign_id') || undefined;
  const status = searchParams.get('status') || undefined;
  const tasks = await getTasks({ campaign_id, status });
  return NextResponse.json(tasks);
}

export async function POST(req: Request) {
  const body = await req.json();
  const { title, campaign_id, owner_name, due_date, priority, notes, source } = body;
  if (!title) return NextResponse.json({ error: 'title is required' }, { status: 400 });
  const db = getDb();
  const id = `t_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  await db.execute({
    sql: `insert into tasks (id, title, campaign_id, owner_name, due_date, priority, notes, source) values (?,?,?,?,?,?,?,?)`,
    args: [id, title, campaign_id ?? null, owner_name ?? null, due_date ?? null, priority ?? 'medium', notes ?? null, source ?? 'manual']
  });
  const all = await getTasks();
  return NextResponse.json({ ok: true, id, tasks: all });
}

export async function PATCH(req: Request) {
  const body = await req.json();
  const { id, status, owner_name, due_date, priority, notes } = body;
  if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 });
  const db = getDb();
  const sets: string[] = [];
  const args: any[] = [];
  for (const [key, val] of Object.entries({ status, owner_name, due_date, priority, notes })) {
    if (val !== undefined) {
      sets.push(`${key} = ?`);
      args.push(val);
    }
  }
  sets.push(`updated_at = datetime('now')`);
  if (!sets.length) return NextResponse.json({ error: 'nothing to update' }, { status: 400 });
  args.push(id);
  await db.execute({ sql: `update tasks set ${sets.join(', ')} where id = ?`, args });
  const all = await getTasks();
  return NextResponse.json({ ok: true, tasks: all });
}
