export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getChannelBreakdown } from '@/lib/analytics';

export async function GET() {
  const data = await getChannelBreakdown();
  return NextResponse.json(data);
}

// Editing a campaign's planned budget or status here is a real write to the
// database that getChannelBreakdown() (used by the dashboard) reads live —
// there is no separate cached "analytics snapshot" to go stale.
export async function PATCH(req: Request) {
  const body = await req.json();
  const { campaign_id, planned_budget_inr, status } = body;
  if (!campaign_id) {
    return NextResponse.json({ error: 'campaign_id is required' }, { status: 400 });
  }
  const db = getDb();
  const sets: string[] = [];
  const args: any[] = [];
  if (planned_budget_inr !== undefined) {
    sets.push('planned_budget_inr = ?');
    args.push(planned_budget_inr);
  }
  if (status !== undefined) {
    sets.push('status = ?');
    args.push(status);
  }
  if (!sets.length) {
    return NextResponse.json({ error: 'nothing to update' }, { status: 400 });
  }
  args.push(campaign_id);
  await db.execute({ sql: `update campaigns set ${sets.join(', ')} where campaign_id = ?`, args });
  const updated = await getChannelBreakdown();
  return NextResponse.json({ ok: true, campaigns: updated });
}
