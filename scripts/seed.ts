import { getDb } from '../lib/db';
import fs from 'fs';
import path from 'path';
import { PLAN_2026_BUDGET, PLAN_2026_TARGETS } from './plan-2026';

async function main() {
  const db = getDb();
  const schema = fs.readFileSync(path.join(process.cwd(), 'lib', 'schema.sql'), 'utf-8');
  // executeMultiple (not a loop of individual .execute() calls) avoids a known
  // bug in @libsql/client's local-file driver that throws a spurious
  // "SQLITE_OK: not an error" on some DDL statements when run one at a time.
  await db.executeMultiple(schema);

  const seedPath = path.join(process.cwd(), 'data', 'seed.json');
  if (!fs.existsSync(seedPath)) {
    console.log('No data/seed.json found — skipping data load (schema created).');
    return;
  }
  const raw = JSON.parse(fs.readFileSync(seedPath, 'utf-8'));

  // Only seed once: if campaigns already populated, skip (idempotent reseeds
  // would duplicate history on every `npm run seed` otherwise).
  const existing = await db.execute('select count(*) as c from campaigns');
  if (((existing.rows[0] as any).c as number) > 0) {
    console.log('Data already seeded — skipping (drop data/app.db to reseed from scratch).');
    return;
  }

  const ev = raw.event[0];
  await db.execute({
    sql: `insert into event (event_name, history_start, history_end, event_starts_at, event_ends_at, timezone, currency) values (?,?,?,?,?,?,?)`,
    args: [ev.event_name, ev.history_start, ev.history_end, ev.event_starts_at, ev.event_ends_at, ev.timezone, ev.currency]
  });

  // Historical (2025) target revisions — sourced from the provided dataset.
  for (const t of raw.targets) {
    await db.execute({
      sql: `insert into targets (effective_at, identified_external_people_goal, registration_goal, unique_external_visitors_goal, marketing_budget_inr, target_version) values (?,?,?,?,?,?)`,
      args: [t.effective_at, t.identified_external_people_goal, t.registration_goal, t.unique_external_visitors_goal, t.marketing_budget_inr, t.target_version]
    });
  }

  // Our own 2026 forward plan (Base Case / Stretch Case) — NOT part of the
  // provided historical dataset, this is the assumption-driven model from
  // Slide 1 / README §3. Kept in code (not data/seed.json) so sourced facts
  // and our own planning assumptions are never silently mixed in one file.
  // target_version is prefixed "2026" so getFunnelSummary()'s "latest row"
  // query for the historical actual-vs-2025-goal comparison can explicitly
  // exclude these — see lib/analytics.ts.
  for (const t of PLAN_2026_TARGETS) {
    await db.execute({
      sql: `insert into targets (effective_at, identified_external_people_goal, registration_goal, unique_external_visitors_goal, marketing_budget_inr, target_version) values (?,?,?,?,?,?)`,
      args: [t.effective_at, t.identified_external_people_goal, t.registration_goal, t.unique_external_visitors_goal, t.marketing_budget_inr, t.target_version]
    });
  }

  for (const c of raw.campaigns) {
    // planned_budget_inr seeded from the Slide 2 per-channel "Budget" ask
    // (our own assumption, see scripts/plan-2026.ts) — not from the source
    // dataset, and fully editable afterward from /campaigns.
    const planned = PLAN_2026_BUDGET[c.campaign_id] ?? null;
    await db.execute({
      sql: `insert into campaigns (campaign_id, campaign_name, channel, target_audience, objective, owner_name, owner_id, created_at, planned_start_at, planned_end_at, planned_budget_inr, status)
            values (?,?,?,?,?,?,?,?,?,?,?,?)`,
      args: [c.campaign_id, c.campaign_name, c.channel, c.target_audience, c.objective, c.owner_name, c.owner_id, c.created_at, c.planned_start_at, c.planned_end_at, planned, 'active']
    });
  }

  const batch = async (table: string, cols: string[], rows: any[]) => {
    const placeholders = `(${cols.map(() => '?').join(',')})`;
    const sql = `insert or ignore into ${table} (${cols.join(',')}) values ${placeholders}`;
    const chunkSize = 200;
    for (let i = 0; i < rows.length; i += chunkSize) {
      const chunk = rows.slice(i, i + chunkSize);
      const stmts = chunk.map((r) => ({ sql, args: cols.map((c) => r[c] ?? null) }));
      await db.batch(stmts, 'write');
    }
    console.log(`  ${table}: ${rows.length} rows`);
  };

  await batch('daily_marketing', ['activity_id', 'campaign_id', 'owner_id', 'activity_date', 'impressions', 'clicks', 'reported_reach', 'landing_page_sessions', 'registration_starts', 'marketing_spend_inr', 'platform'], raw.daily_marketing);
  await batch('people', ['person_id', 'person_name', 'person_type', 'first_seen_at', 'first_touch_source', 'first_campaign_id', 'owner_id'], raw.people);
  await batch('interactions', ['interaction_id', 'person_id', 'campaign_id', 'owner_id', 'occurred_at', 'event_type', 'detail'], raw.interactions);
  await batch('registrations', ['registration_id', 'person_id', 'campaign_id', 'owner_id', 'registered_at'], raw.registrations);
  await batch('registration_history', ['history_id', 'registration_id', 'person_id', 'campaign_id', 'owner_id', 'effective_at', 'status'], raw.registration_history);
  await batch('checkins', ['event_id', 'person_id', 'registration_id', 'campaign_id', 'owner_id', 'occurred_at', 'result', 'verification', 'source'], raw.checkins);

  // Seed a handful of starter tasks so the management tool isn't empty on first run.
  const starterTasks = [
    ['t1', 'Sign 15 new partner colleges for College Partnerships push', 'C04', 'Partnerships Lead', '2026-02-15', 'todo', 'high'],
    ['t2', 'Launch Referral Squad 2.0 tiered incentive', 'C05', 'Marketing Lead', '2026-02-01', 'todo', 'high'],
    ['t3', 'Publish 6 SEO/content pieces for organic push', 'C06', 'Marketing Lead', '2026-02-20', 'todo', 'medium'],
    ['t4', 'Recruit hyperlocal community captains (PG clusters)', 'C07', 'Operations Lead', '2026-02-10', 'todo', 'medium'],
    ['t5', 'Cut Creator Partners budget to zero, reallocate', 'C03', 'Operations Lead', '2026-01-25', 'done', 'high']
  ];
  for (const [id, title, campaign_id, owner_name, due_date, status, priority] of starterTasks) {
    await db.execute({
      sql: `insert into tasks (id, title, campaign_id, owner_name, due_date, status, priority, source) values (?,?,?,?,?,?,?,?)`,
      args: [id, title, campaign_id, owner_name, due_date, status, priority, 'manual']
    });
  }

  console.log('Seed complete.');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
