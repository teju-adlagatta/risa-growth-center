import { getDb } from '../lib/db';
import { PLAN_2026_BUDGET, PLAN_2026_TARGETS } from './plan-2026';

// One-time migration for databases that were already seeded before the 2026
// Base/Stretch Case targets + planned_budget_inr defaults existed (notably
// the deployed Turso DB — `npm run seed` is intentionally idempotent and
// skips re-inserting once campaigns exist, so it won't pick these up).
//
// Safe to run more than once:
//  - targets rows are keyed by effective_at (fixed, deterministic timestamps
//    in plan-2026.ts), inserted with `insert or replace`.
//  - campaigns.planned_budget_inr is only filled where it is still NULL, so
//    this never clobbers a budget you've already edited by hand in the UI.
async function main() {
  const db = getDb();

  for (const t of PLAN_2026_TARGETS) {
    await db.execute({
      sql: `insert or replace into targets (effective_at, identified_external_people_goal, registration_goal, unique_external_visitors_goal, marketing_budget_inr, target_version) values (?,?,?,?,?,?)`,
      args: [t.effective_at, t.identified_external_people_goal, t.registration_goal, t.unique_external_visitors_goal, t.marketing_budget_inr, t.target_version]
    });
  }
  console.log(`2026 targets: upserted ${PLAN_2026_TARGETS.length} rows (Base Case / Stretch Case).`);

  let filled = 0;
  for (const [campaign_id, budget] of Object.entries(PLAN_2026_BUDGET)) {
    const res = await db.execute({
      sql: `update campaigns set planned_budget_inr = ? where campaign_id = ? and planned_budget_inr is null`,
      args: [budget, campaign_id]
    });
    if ((res as any).rowsAffected > 0) filled++;
  }
  console.log(`Planned budgets: filled ${filled} campaign(s) that still had no budget set (left any manually-edited ones untouched).`);
  console.log('Migration complete.');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
