import { getDb } from './db';

// All analytics logic lives here — one place — so the dashboard and the
// chatbot always compute the same numbers the same way (dedupe rules,
// "latest status wins", external-only filters, etc. match the source
// dataset's field guide).

export type ChannelRow = {
  campaign_id: string;
  campaign_name: string;
  channel: string;
  status: string;
  planned_budget_inr: number | null;
  reach: number;
  spend: number;
  registrations: number;
  confirmed: number;
  attendees: number;
  cost_per_attendee: number | null;
  show_up_rate: number | null;
};

export async function getFunnelSummary() {
  const db = getDb();

  // Excludes the 2026 forward-plan rows ("2026 Base Case" / "2026 Stretch
  // Case") so this stays a comparison of the *historical* 2025 season
  // against its own contemporaneous goals. The 2026 plan is a different,
  // forward-looking comparison — see getProjectedOutcome() below.
  const targetsRes = await db.execute(
    `select * from targets where target_version not like '2026%' order by effective_at desc limit 1`
  );
  const target = targetsRes.rows[0] as any;

  const identified = await db.execute(
    `select count(*) as c from people where person_type = 'external'`
  );

  const registered = await db.execute(
    `select count(distinct r.registration_id) as c
     from registrations r join people p on p.person_id = r.person_id
     where p.person_type = 'external'`
  );

  // Latest status per registration_id (by effective_at), external only.
  const confirmed = await db.execute(`
    select count(*) as c from (
      select rh.registration_id, rh.status,
             row_number() over (partition by rh.registration_id order by rh.effective_at desc) as rn
      from registration_history rh
      join people p on p.person_id = rh.person_id
      where p.person_type = 'external'
    ) latest
    where latest.rn = 1 and latest.status = 'confirmed'
  `);

  const attendees = await db.execute(`
    select count(distinct c.person_id) as c
    from checkins c
    join people p on p.person_id = c.person_id
    where p.person_type = 'external' and c.result = 'admitted' and c.verification = 'verified'
  `);

  const spend = await db.execute(`select coalesce(sum(marketing_spend_inr),0) as s from daily_marketing`);
  const reach = await db.execute(`select coalesce(sum(reported_reach),0) as s from daily_marketing`);

  return {
    target: target
      ? {
          identified_goal: target.identified_external_people_goal,
          registration_goal: target.registration_goal,
          visitor_goal: target.unique_external_visitors_goal,
          budget_goal: target.marketing_budget_inr,
          version: target.target_version
        }
      : null,
    actual: {
      identified: Number((identified.rows[0] as any).c),
      registered: Number((registered.rows[0] as any).c),
      confirmed: Number((confirmed.rows[0] as any).c),
      attendees: Number((attendees.rows[0] as any).c),
      spend: Number((spend.rows[0] as any).s),
      reach: Number((reach.rows[0] as any).s)
    }
  };
}

export async function getChannelBreakdown(): Promise<ChannelRow[]> {
  const db = getDb();

  const rows = await db.execute(`
    with spend_agg as (
      select campaign_id, sum(marketing_spend_inr) as spend, sum(reported_reach) as reach
      from daily_marketing group by campaign_id
    ),
    reg_latest as (
      select rh.registration_id, rh.campaign_id, rh.person_id, rh.status,
             row_number() over (partition by rh.registration_id order by rh.effective_at desc) as rn
      from registration_history rh
      join people p on p.person_id = rh.person_id
      where p.person_type = 'external'
    ),
    reg_agg as (
      select campaign_id,
             count(*) as registrations,
             sum(case when status = 'confirmed' then 1 else 0 end) as confirmed
      from reg_latest where rn = 1
      group by campaign_id
    ),
    attendee_agg as (
      select p.first_campaign_id as campaign_id, count(distinct c.person_id) as attendees
      from checkins c
      join people p on p.person_id = c.person_id
      where p.person_type = 'external' and c.result = 'admitted' and c.verification = 'verified'
      group by p.first_campaign_id
    )
    select
      camp.campaign_id, camp.campaign_name, camp.channel, camp.status, camp.planned_budget_inr,
      coalesce(sp.reach, 0) as reach,
      coalesce(sp.spend, 0) as spend,
      coalesce(rg.registrations, 0) as registrations,
      coalesce(rg.confirmed, 0) as confirmed,
      coalesce(at.attendees, 0) as attendees
    from campaigns camp
    left join spend_agg sp on sp.campaign_id = camp.campaign_id
    left join reg_agg rg on rg.campaign_id = camp.campaign_id
    left join attendee_agg at on at.campaign_id = camp.campaign_id
    order by camp.campaign_id
  `);

  return rows.rows.map((r: any) => {
    const attendees = Number(r.attendees);
    const confirmed = Number(r.confirmed);
    const spend = Number(r.spend);
    return {
      campaign_id: r.campaign_id,
      campaign_name: r.campaign_name,
      channel: r.channel,
      status: r.status,
      planned_budget_inr: r.planned_budget_inr != null ? Number(r.planned_budget_inr) : null,
      reach: Number(r.reach),
      spend,
      registrations: Number(r.registrations),
      confirmed,
      attendees,
      cost_per_attendee: attendees > 0 ? Math.round((spend / attendees) * 100) / 100 : null,
      show_up_rate: confirmed > 0 ? Math.round((attendees / confirmed) * 1000) / 1000 : null
    };
  });
}

export async function getWeeklyTimeseries() {
  const db = getDb();
  const spend = await db.execute(`
    select strftime('%Y-W%W', activity_date) as week,
           sum(marketing_spend_inr) as spend,
           sum(reported_reach) as reach,
           sum(clicks) as clicks
    from daily_marketing group by week order by week
  `);
  const regs = await db.execute(`
    select strftime('%Y-W%W', registered_at) as week, count(*) as registrations
    from registrations r join people p on p.person_id = r.person_id
    where p.person_type = 'external'
    group by week order by week
  `);
  const regMap = new Map(regs.rows.map((r: any) => [r.week, Number(r.registrations)]));
  return spend.rows.map((r: any) => ({
    week: r.week,
    spend: Number(r.spend),
    reach: Number(r.reach),
    clicks: Number(r.clicks),
    registrations: regMap.get(r.week) ?? 0
  }));
}

export type ProjectionRow = {
  campaign_id: string;
  campaign_name: string;
  channel: string;
  planned_budget_inr: number | null;
  baseline_cost_per_attendee: number | null;
  cac_inflated: boolean;
  projected_attendees: number | null;
};

export type ProjectedOutcome = {
  rows: ProjectionRow[];
  total_planned_budget: number;
  total_projected_attendees: number;
  blended_projected_cpa: number | null;
  plan2026: {
    base: { visitor_goal: number; budget_goal: number } | null;
    stretch: { visitor_goal: number; budget_goal: number } | null;
  };
};

// "Projected outcomes" — required by the brief's dashboard spec, distinct
// from "targets vs actuals" (which compares the *closed* 2025 season to its
// own goals). This instead projects forward: given each campaign's currently
// planned 2026 budget (editable on /campaigns) and that channel's own
// historical cost-per-attendee, how many attendees would that budget buy —
// and how does the resulting total compare to the 2026 Base/Stretch targets?
//
// Method (documented in README §3 and here, not hidden): baseline CPA = the
// channel's own 2025 cost/attendee. A flat +15% CAC-inflation is applied only
// to channels whose planned budget exceeds their 2025 spend (i.e. being
// scaled up past last year's proven volume — the same "saturation" premise
// the deck's Slide 1 model uses, simplified here to one flat rate instead of
// the deck's 10-20% range for auditability). A channel with no historical
// attendees falls back to the blended cost/attendee across all channels.
// This recomputes live on every call — editing a planned budget on
// /campaigns changes this projection on the next load, no separate step.
export async function getProjectedOutcome(): Promise<ProjectedOutcome> {
  const channels = await getChannelBreakdown();
  const totalSpend = channels.reduce((a, c) => a + c.spend, 0);
  const totalAttendees = channels.reduce((a, c) => a + c.attendees, 0);
  const blendedCpa = totalAttendees > 0 ? totalSpend / totalAttendees : null;

  const rows: ProjectionRow[] = channels.map((c) => {
    const baseline = c.cost_per_attendee ?? blendedCpa;
    if (c.planned_budget_inr == null) {
      return {
        campaign_id: c.campaign_id,
        campaign_name: c.campaign_name,
        channel: c.channel,
        planned_budget_inr: null,
        baseline_cost_per_attendee: baseline,
        cac_inflated: false,
        projected_attendees: null
      };
    }
    const scalingUp = c.spend > 0 && c.planned_budget_inr > c.spend;
    const cpa = baseline != null && scalingUp ? baseline * 1.15 : baseline;
    const projected =
      c.planned_budget_inr === 0 ? 0 : cpa != null && cpa > 0 ? Math.round(c.planned_budget_inr / cpa) : null;
    return {
      campaign_id: c.campaign_id,
      campaign_name: c.campaign_name,
      channel: c.channel,
      planned_budget_inr: c.planned_budget_inr,
      baseline_cost_per_attendee: baseline,
      cac_inflated: scalingUp,
      projected_attendees: projected
    };
  });

  const total_planned_budget = rows.reduce((a, r) => a + (r.planned_budget_inr ?? 0), 0);
  const total_projected_attendees = rows.reduce((a, r) => a + (r.projected_attendees ?? 0), 0);

  const db = getDb();
  const planRes = await db.execute(`select * from targets where target_version like '2026%' order by effective_at asc`);
  const base = planRes.rows.find((r: any) => r.target_version === '2026 Base Case') as any;
  const stretch = planRes.rows.find((r: any) => r.target_version === '2026 Stretch Case') as any;

  return {
    rows,
    total_planned_budget,
    total_projected_attendees,
    blended_projected_cpa: total_projected_attendees > 0 ? total_planned_budget / total_projected_attendees : null,
    plan2026: {
      base: base ? { visitor_goal: Number(base.unique_external_visitors_goal), budget_goal: Number(base.marketing_budget_inr) } : null,
      stretch: stretch
        ? { visitor_goal: Number(stretch.unique_external_visitors_goal), budget_goal: Number(stretch.marketing_budget_inr) }
        : null
    }
  };
}

export async function getTasks(filter?: { campaign_id?: string; status?: string }) {
  const db = getDb();
  let sql = `select * from tasks`;
  const clauses: string[] = [];
  const args: any[] = [];
  if (filter?.campaign_id) {
    clauses.push('campaign_id = ?');
    args.push(filter.campaign_id);
  }
  if (filter?.status) {
    clauses.push('status = ?');
    args.push(filter.status);
  }
  if (clauses.length) sql += ' where ' + clauses.join(' and ');
  sql += ' order by due_date asc';
  const res = await db.execute({ sql, args });
  return res.rows;
}
