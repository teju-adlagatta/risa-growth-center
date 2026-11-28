// Our own 2026 forward-plan assumptions (NOT part of the provided Attendee
// Dataset — these are the strategy's own numbers, traceable to the deck).
// Kept in one file so seed.ts and the one-time Turso migration script
// (migrate-2026-plan.ts) use the exact same values and never drift apart.

// Per-channel planned 2026 budget — the "base case" figure from Slide 2's
// ranked-bets table (Where Will You Place Your Bets?). Source: deck Slide 2 /
// claude/growth-strategy-content.md.
//
// Honest note (see README §3 for the full version): Slide 1's aggregate
// funnel model arrives at a ₹320,000 base-case / ₹410,000 stretch-case total
// via a blended, portfolio-level CAC-inflation calculation. Summing these
// seven per-channel numbers gives ₹225,000 — a bottom-up, per-bet ask that is
// deliberately lower than the top-down aggregate (which includes reallocation
// headroom not tied to a single named bet). Both numbers are real and both
// are in this repo; they are not meant to reconcile to the rupee, and we say
// so rather than silently forcing a false match.
export const PLAN_2026_BUDGET: Record<string, number> = {
  C01: 42000, // Campus Ambassadors — hold at last year's spend
  C02: 46000, // Paid Social — cut ~50% (reject/deprioritize)
  C03: 0, // Creator Partners — wound down (reject)
  C04: 70000, // College Partnerships — Rank 1, double down
  C05: 37000, // Student Referrals (Referral Squad 2.0) — Rank 2, double down
  C06: 14000, // Organic/SEO — Rank 3, double down
  C07: 16000 // Community Groups (Hyperlocal Captains) — Rank 4
};

export type Plan2026Target = {
  effective_at: string;
  identified_external_people_goal: number | null;
  registration_goal: number | null;
  unique_external_visitors_goal: number;
  marketing_budget_inr: number;
  target_version: string;
};

// Total attendee/budget goals — Slide 1's aggregate model (README §3). The
// funnel-stage (identified/registration) goals aren't modeled individually
// for 2026 in the deck (only the total verified-attendee outcome is), so
// those columns are left null rather than invented.
export const PLAN_2026_TARGETS: Plan2026Target[] = [
  {
    effective_at: '2026-06-01T09:00:00',
    identified_external_people_goal: null,
    registration_goal: null,
    unique_external_visitors_goal: 3100,
    marketing_budget_inr: 320000,
    target_version: '2026 Base Case'
  },
  {
    effective_at: '2026-06-01T09:00:01',
    identified_external_people_goal: null,
    registration_goal: null,
    unique_external_visitors_goal: 4000,
    marketing_budget_inr: 410000,
    target_version: '2026 Stretch Case'
  }
];
