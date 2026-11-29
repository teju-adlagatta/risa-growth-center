export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getChannelBreakdown } from '@/lib/analytics';
import { ensureAuthTables, getUserFromCookieHeader, logAudit } from '@/lib/auth';

export async function GET() {
  const data = await getChannelBreakdown();
  return NextResponse.json(data);
}

// Adds a brand-new channel/campaign (not one of the original 7) — e.g. a new
// bet mid-cycle. It starts with zero historical spend/attendees (there's no
// daily_marketing/checkins data for it yet), is immediately editable and
// spendable from the same UI as any other campaign, and is automatically
// discoverable by name in the chatbot (lib/chatbot.ts reads live channels on
// every question, not a fixed list) — no code change needed for the bot to
// know about it. It has no Slide-3 threshold (lib/thresholds.ts only covers
// the original 7 strategic bets), so it won't be flagged by the chatbot's
// threshold check until one is added there by hand.
export async function POST(req: Request) {
  const body = await req.json();
  const { campaign_name, channel, planned_budget_inr } = body;
  if (!campaign_name || typeof campaign_name !== 'string' || !campaign_name.trim()) {
    return NextResponse.json({ error: 'campaign_name is required' }, { status: 400 });
  }
  const db = getDb();
  await ensureAuthTables(db);
  const username = getUserFromCookieHeader(req.headers.get('cookie'));

  const existing = await db.execute('select campaign_id from campaigns');
  const usedNumbers = (existing.rows as any[])
    .map((r) => /^C(\d+)$/i.exec(String(r.campaign_id)))
    .filter((m): m is RegExpExecArray => !!m)
    .map((m) => parseInt(m[1], 10));
  const nextNum = (usedNumbers.length ? Math.max(...usedNumbers) : 0) + 1;
  const campaign_id = `C${String(nextNum).padStart(2, '0')}`;

  await db.execute({
    sql: `insert into campaigns (campaign_id, campaign_name, channel, owner_name, owner_id, created_at, planned_budget_inr, status)
          values (?, ?, ?, ?, ?, ?, ?, 'active')`,
    args: [
      campaign_id,
      campaign_name.trim(),
      (channel && String(channel).trim()) || campaign_name.trim().toLowerCase().replace(/\s+/g, '_'),
      username,
      username,
      new Date().toISOString(),
      planned_budget_inr ?? null
    ]
  });

  const updated = await getChannelBreakdown();
  await logAudit(db, {
    username,
    action: 'create_campaign',
    campaign_id,
    campaign_name: campaign_name.trim(),
    detail: `Created new campaign "${campaign_name.trim()}"${planned_budget_inr != null ? ` with planned budget ₹${Number(planned_budget_inr).toLocaleString('en-IN')}` : ''}`
  });

  return NextResponse.json({ ok: true, campaigns: updated });
}

// Editing a campaign's planned budget or status here is a real write to the
// database that getChannelBreakdown() (used by the dashboard) reads live —
// there is no separate cached "analytics snapshot" to go stale. Every write
// is also recorded to audit_log with who made it (from the session cookie)
// and what changed, so financial edits are traceable — including ones the
// chatbot proposes, which arrive here with source:'chatbot' once confirmed.
export async function PATCH(req: Request) {
  const body = await req.json();
  const { campaign_id, planned_budget_inr, status, source } = body;
  if (!campaign_id) {
    return NextResponse.json({ error: 'campaign_id is required' }, { status: 400 });
  }
  const db = getDb();
  await ensureAuthTables(db);
  const username = getUserFromCookieHeader(req.headers.get('cookie'));

  const sets: string[] = [];
  const args: any[] = [];
  const changeDescriptions: string[] = [];
  if (planned_budget_inr !== undefined) {
    sets.push('planned_budget_inr = ?');
    args.push(planned_budget_inr);
    changeDescriptions.push(
      planned_budget_inr == null ? 'cleared planned budget' : `set planned budget to ₹${Number(planned_budget_inr).toLocaleString('en-IN')}`
    );
  }
  if (status !== undefined) {
    sets.push('status = ?');
    args.push(status);
    changeDescriptions.push(`changed status to "${status}"`);
  }
  if (!sets.length) {
    return NextResponse.json({ error: 'nothing to update' }, { status: 400 });
  }
  args.push(campaign_id);
  await db.execute({ sql: `update campaigns set ${sets.join(', ')} where campaign_id = ?`, args });
  const updated = await getChannelBreakdown();
  const campaign_name = updated.find((c) => c.campaign_id === campaign_id)?.campaign_name ?? campaign_id;

  await logAudit(db, {
    username,
    action: source === 'chatbot' ? 'chatbot_reallocation' : 'update_campaign',
    campaign_id,
    campaign_name,
    detail: `${changeDescriptions.join('; ')}${source === 'chatbot' ? ' — proposed by Growth Analyst, confirmed by user' : ''}`
  });

  return NextResponse.json({ ok: true, campaigns: updated });
}
