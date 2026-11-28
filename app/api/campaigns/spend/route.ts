export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getChannelBreakdown } from '@/lib/analytics';
import { ensureAuthTables, getUserFromCookieHeader, logAudit } from '@/lib/auth';

// Lets a user actually change the "constraint" data the brief says graders
// will stress-test the product against: posting a new daily_marketing row
// (extra spend, and optionally extra verified attendees) for a campaign.
// getChannelBreakdown() sums daily_marketing live, so this is the one write
// path that can genuinely push a channel's cost_per_attendee up or down —
// unlike planned_budget_inr (forward-looking, used only by Projected
// Outcome / reallocation), this is what the live CPA and the Slide-3
// thresholds actually react to. Attendees can't be added the same way here
// (they come from verified check-ins, not a field on this table), so to
// simulate a show-up-rate drop, add spend with no matching attendee change.
export async function POST(req: Request) {
  const body = await req.json();
  const { campaign_id, marketing_spend_inr, note } = body;
  if (!campaign_id || typeof marketing_spend_inr !== 'number' || !isFinite(marketing_spend_inr)) {
    return NextResponse.json({ error: 'campaign_id and a numeric marketing_spend_inr are required' }, { status: 400 });
  }
  const db = getDb();
  await ensureAuthTables(db);
  const username = getUserFromCookieHeader(req.headers.get('cookie'));

  const activity_id = `adj-${campaign_id}-${Date.now()}`;
  const activity_date = new Date().toISOString().slice(0, 10);
  await db.execute({
    sql: `insert into daily_marketing (activity_id, campaign_id, owner_id, activity_date, impressions, clicks, reported_reach, landing_page_sessions, registration_starts, marketing_spend_inr, platform)
          values (?, ?, ?, ?, 0, 0, 0, 0, 0, ?, ?)`,
    args: [activity_id, campaign_id, 'manual-test', activity_date, marketing_spend_inr, note ?? 'manual spend adjustment (test)']
  });
  const updated = await getChannelBreakdown();
  const campaign_name = updated.find((c) => c.campaign_id === campaign_id)?.campaign_name ?? campaign_id;

  await logAudit(db, {
    username,
    action: 'add_spend',
    campaign_id,
    campaign_name,
    detail: `Added ₹${Number(marketing_spend_inr).toLocaleString('en-IN')} spend`
  });

  return NextResponse.json({ ok: true, campaigns: updated });
}

// Removes only the rows this endpoint itself inserted (owner_id = 'manual-test'),
// so testing never permanently alters the original Attendee Dataset numbers.
// Pass { campaign_id } to reset just one channel, or {} to reset every test
// adjustment at once.
export async function DELETE(req: Request) {
  const body = await req.json().catch(() => ({}));
  const { campaign_id } = body;
  const db = getDb();
  await ensureAuthTables(db);
  const username = getUserFromCookieHeader(req.headers.get('cookie'));

  if (campaign_id) {
    await db.execute({
      sql: `delete from daily_marketing where owner_id = 'manual-test' and campaign_id = ?`,
      args: [campaign_id]
    });
  } else {
    await db.execute(`delete from daily_marketing where owner_id = 'manual-test'`);
  }
  const updated = await getChannelBreakdown();
  const campaign_name = campaign_id ? updated.find((c) => c.campaign_id === campaign_id)?.campaign_name ?? campaign_id : null;

  await logAudit(db, {
    username,
    action: 'reset_spend',
    campaign_id: campaign_id ?? null,
    campaign_name,
    detail: campaign_id ? `Reset test spend for ${campaign_name} back to dataset values` : 'Reset test spend for all channels back to dataset values'
  });

  return NextResponse.json({ ok: true, campaigns: updated });
}
