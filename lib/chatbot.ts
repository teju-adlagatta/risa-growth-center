import { getFunnelSummary, getChannelBreakdown, getWeeklyTimeseries, getTasks, getProjectedOutcome, ChannelRow } from './analytics';
import { thresholdFor } from './thresholds';

// ---------------------------------------------------------------------------
// Deterministic Growth Analyst engine.
//
// Design choice (documented in README): this bot does NOT call an external
// LLM to decide facts or numbers. It parses intent + entities from the
// question, runs real queries/aggregations against the live database via
// lib/analytics.ts (the exact same functions the dashboard uses), and
// assembles the answer from a template. This guarantees:
//   - numbers in chat answers always match the dashboard (same source fns)
//   - it cannot "hallucinate" a campaign or figure that doesn't exist
//   - when the data genuinely can't answer something, it says so explicitly
//     instead of guessing
// The tradeoff is less free-form natural language — acceptable for a growth
// analyst tool whose main job is to be *right*, not eloquent.
// ---------------------------------------------------------------------------

export type ChatResult = {
  answer: string;
  dataSufficient: boolean;
  pendingAction?: {
    type: 'create_task';
    draft: { title: string; campaign_id?: string; owner_name?: string; due_date?: string; priority?: string };
  };
  usedData?: string[]; // short labels of what was queried, shown in the UI as "grounded in:"
};

function fmtInr(n: number) {
  return `₹${Math.round(n).toLocaleString('en-IN')}`;
}
function fmtPct(n: number) {
  return `${Math.round(n * 1000) / 10}%`;
}

function findChannel(rows: ChannelRow[], needle: string): ChannelRow | null {
  const n = needle.toLowerCase().trim();
  // exact id match
  let hit = rows.find((r) => r.campaign_id.toLowerCase() === n);
  if (hit) return hit;
  // name contains / channel contains
  hit = rows.find((r) => r.campaign_name.toLowerCase().includes(n) || r.channel.toLowerCase().includes(n) || n.includes(r.channel.toLowerCase()));
  if (hit) return hit;
  // word-overlap fuzzy match
  const words = n.split(/\s+/).filter((w) => w.length > 3);
  let best: ChannelRow | null = null;
  let bestScore = 0;
  for (const r of rows) {
    const haystack = (r.campaign_name + ' ' + r.channel).toLowerCase();
    const score = words.filter((w) => haystack.includes(w)).length;
    if (score > bestScore) {
      bestScore = score;
      best = r;
    }
  }
  return bestScore > 0 ? best : null;
}

function mentionedChannels(rows: ChannelRow[], q: string): ChannelRow[] {
  const found: ChannelRow[] = [];
  for (const r of rows) {
    const names = [r.campaign_name.toLowerCase(), r.channel.toLowerCase(), r.campaign_id.toLowerCase()];
    if (names.some((n) => q.includes(n))) found.push(r);
  }
  return found;
}

function linearSlope(values: number[]): number {
  const n = values.length;
  if (n < 2) return 0;
  const xs = values.map((_, i) => i);
  const xMean = xs.reduce((a, b) => a + b, 0) / n;
  const yMean = values.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - xMean) * (values[i] - yMean);
    den += (xs[i] - xMean) ** 2;
  }
  return den === 0 ? 0 : num / den;
}

export async function answerQuestion(question: string): Promise<ChatResult> {
  const q = question.toLowerCase().trim();

  // --- intent: create a task ------------------------------------------------
  const taskTrigger = /(create|add|make|log)\s+a?\s*task|remind\s+\w+\s+to|follow[- ]?up (task|with)/i;
  if (taskTrigger.test(question)) {
    const channels = await getChannelBreakdown();
    const owner = question.match(/(?:remind|assign(?:ed)? to|for)\s+([A-Z][a-z]+(?:\s[A-Z][a-z]+)?)/)?.[1];
    const dateMatch = question.match(/by\s+(\d{4}-\d{2}-\d{2})/)?.[1];
    const mc = mentionedChannels(channels, q);
    const campaign_id = mc[0]?.campaign_id;
    // Title = question stripped of trigger phrase and "by <date>" clause, capped length.
    let title = question
      .replace(taskTrigger, '')
      .replace(/by\s+\d{4}-\d{2}-\d{2}/i, '')
      .replace(/(?:remind|assign(?:ed)? to|for)\s+[A-Z][a-z]+(?:\s[A-Z][a-z]+)?/, '')
      .replace(/^[\s:,-]+|[\s:,-]+$/g, '')
      .trim();
    if (!title) title = 'Follow up on growth action';
    title = title.charAt(0).toUpperCase() + title.slice(1);
    return {
      answer: `I can log this as a task: "${title}"${campaign_id ? ` (linked to ${mc[0].campaign_name})` : ''}${owner ? `, owner ${owner}` : ''}${dateMatch ? `, due ${dateMatch}` : ''}. Confirm to actually add it to the management tool — I won't create it without your OK.`,
      dataSufficient: true,
      pendingAction: {
        type: 'create_task',
        draft: { title, campaign_id, owner_name: owner, due_date: dateMatch, priority: 'medium' }
      }
    };
  }

  const channels = await getChannelBreakdown();
  const funnel = await getFunnelSummary();

  // --- intent: 2026 forward plan / projected outcome -------------------------
  // Distinct from the funnel/overall intent below: this is forward-looking
  // (planned 2026 budgets → projected attendees vs Base/Stretch targets),
  // not actual-vs-2025-goal. Checked first so "on track for 2026" / "stretch
  // case" don't fall into the generic funnel-status branch, which only knows
  // about the closed 2025 season.
  if (/\b(projected|projection|2026|stretch case|base case)\b/.test(q)) {
    const proj = await getProjectedOutcome();
    const base = proj.plan2026.base;
    const stretch = proj.plan2026.stretch;
    if (!base && !stretch) {
      return {
        answer: `No 2026 Base/Stretch Case target is loaded, so I can't compare a projection to it — the data cannot answer that.`,
        dataSufficient: false
      };
    }
    const unset = proj.rows.filter((r) => r.planned_budget_inr == null);
    return {
      answer:
        `At the currently planned 2026 budgets (₹${proj.total_planned_budget.toLocaleString('en-IN')} total across ${proj.rows.length} channels), ` +
        `projected verified attendees ≈ ${proj.total_projected_attendees.toLocaleString()}` +
        (proj.blended_projected_cpa ? ` (blended ₹${Math.round(proj.blended_projected_cpa)}/attendee).` : '.') +
        (base ? ` That's ${fmtPct(proj.total_projected_attendees / base.visitor_goal)} of the ${base.visitor_goal.toLocaleString()} Base Case target` : '') +
        (stretch ? ` and ${fmtPct(proj.total_projected_attendees / stretch.visitor_goal)} of the ${stretch.visitor_goal.toLocaleString()} Stretch Case target.` : '.') +
        (unset.length ? ` Note: ${unset.map((r) => r.campaign_name).join(', ')} ${unset.length > 1 ? 'have' : 'has'} no planned budget set yet, so ${unset.length > 1 ? 'they are' : 'it is'} excluded from this projection — set it on the Campaigns page.` : ''),
      dataSufficient: true,
      usedData: ['projected outcome', '2026 targets', 'planned budgets']
    };
  }

  // --- intent: overall funnel / targets vs actual ---------------------------
  if (/\b(funnel|overall|progress|how are we doing|status|summary|on track)\b/.test(q) && !mentionedChannels(channels, q).length) {
    const a = funnel.actual;
    const t = funnel.target;
    if (!t) {
      return { answer: `I have actuals (identified: ${a.identified}, registered: ${a.registered}, confirmed: ${a.confirmed}, attendees: ${a.attendees}) but no targets row is loaded, so I can't say whether that's on-track — the data cannot answer "on track vs what".`, dataSufficient: false, usedData: ['funnel actuals'] };
    }
    const pctOfVisitorGoal = t.visitor_goal ? a.attendees / t.visitor_goal : null;
    return {
      answer:
        `Funnel so far — identified ${a.identified.toLocaleString()} (goal ${t.identified_goal?.toLocaleString() ?? '—'}), ` +
        `registered ${a.registered.toLocaleString()} (goal ${t.registration_goal?.toLocaleString() ?? '—'}), ` +
        `confirmed ${a.confirmed.toLocaleString()}, verified attendees ${a.attendees.toLocaleString()} (goal ${t.visitor_goal?.toLocaleString() ?? '—'}` +
        (pctOfVisitorGoal ? `, ${fmtPct(pctOfVisitorGoal)} of goal` : '') +
        `). Spend to date: ${fmtInr(a.spend)}${t.budget_goal ? ` of ${fmtInr(t.budget_goal)} approved (${fmtPct(a.spend / t.budget_goal)})` : ''}. Blended cost/attendee: ${a.attendees > 0 ? fmtInr(a.spend / a.attendees) : 'n/a'}.`,
      dataSufficient: true,
      usedData: ['funnel actuals', 'targets']
    };
  }

  // --- intent: best/worst channel ------------------------------------------
  if (/\b(best|worst|top|underperform|which channel|which campaign)\b/.test(q)) {
    const withAttendees = channels.filter((c) => c.attendees > 0);
    if (!withAttendees.length) {
      return { answer: `None of the loaded campaigns have any attendees recorded yet, so I can't rank them — the data cannot answer this.`, dataSufficient: false };
    }
    const sorted = [...withAttendees].sort((a, b) => (a.cost_per_attendee ?? Infinity) - (b.cost_per_attendee ?? Infinity));
    const best = sorted[0];
    const worst = sorted[sorted.length - 1];
    if (/worst|underperform/.test(q)) {
      const th = thresholdFor(worst.campaign_id);
      return {
        answer: `Worst by cost/attendee: ${worst.campaign_name} (${worst.channel}) at ${fmtInr(worst.cost_per_attendee!)}/attendee, show-up rate ${worst.show_up_rate != null ? fmtPct(worst.show_up_rate) : 'n/a'}. ${th ? th.note : ''}`,
        dataSufficient: true,
        usedData: ['channel breakdown', 'thresholds']
      };
    }
    return {
      answer: `Best by cost/attendee: ${best.campaign_name} (${best.channel}) at ${fmtInr(best.cost_per_attendee!)}/attendee, show-up rate ${best.show_up_rate != null ? fmtPct(best.show_up_rate) : 'n/a'}. Full ranking: ${sorted.map((c) => `${c.campaign_name} ${fmtInr(c.cost_per_attendee!)}`).join(' < ')}.`,
      dataSufficient: true,
      usedData: ['channel breakdown']
    };
  }

  // --- intent: specific channel detail / diagnosis --------------------------
  const mc = mentionedChannels(channels, q);
  if (mc.length === 1) {
    const c = mc[0];
    const th = thresholdFor(c.campaign_id);
    let verdict = '';
    if (th?.max_cpa != null && c.cost_per_attendee != null) {
      verdict = c.cost_per_attendee > th.max_cpa
        ? ` ⚠ This is above its ${fmtInr(th.max_cpa)} stop threshold — ${th.note}`
        : ` This is within its ${fmtInr(th.max_cpa)} threshold, so no action needed yet.`;
    }
    return {
      answer: `${c.campaign_name} (${c.channel}, status: ${c.status}): reach ${c.reach.toLocaleString()}, spend ${fmtInr(c.spend)}, registrations ${c.registrations}, confirmed ${c.confirmed}, attendees ${c.attendees}, cost/attendee ${c.cost_per_attendee != null ? fmtInr(c.cost_per_attendee) : 'n/a'}, show-up rate ${c.show_up_rate != null ? fmtPct(c.show_up_rate) : 'n/a'}.${verdict}`,
      dataSufficient: true,
      usedData: ['channel breakdown', 'thresholds']
    };
  }
  if (mc.length >= 2) {
    const lines = mc.map((c) => `${c.campaign_name}: ${fmtInr(c.cost_per_attendee ?? 0)}/attendee, ${c.show_up_rate != null ? fmtPct(c.show_up_rate) : 'n/a'} show-up, ${c.attendees} attendees`);
    return { answer: `Comparison — ${lines.join(' | ')}.`, dataSufficient: true, usedData: ['channel breakdown'] };
  }

  // --- intent: trend / growing / declining ----------------------------------
  if (/\b(trend|growing|declining|increasing|decreasing|week over week|momentum)\b/.test(q)) {
    const ts = await getWeeklyTimeseries();
    if (ts.length < 3) {
      return { answer: `There are only ${ts.length} weeks of data loaded — not enough to call a trend reliably.`, dataSufficient: false };
    }
    const regSlope = linearSlope(ts.map((w) => w.registrations));
    const spendSlope = linearSlope(ts.map((w) => w.spend));
    const direction = regSlope > 2 ? 'rising' : regSlope < -2 ? 'falling' : 'roughly flat';
    return {
      answer: `Weekly registrations are ${direction} (slope ≈ ${regSlope.toFixed(1)} registrations/week over ${ts.length} weeks). Weekly spend slope ≈ ${fmtInr(spendSlope)}/week. Last week: ${ts[ts.length - 1].registrations} registrations on ${fmtInr(ts[ts.length - 1].spend)} spend.`,
      dataSufficient: true,
      usedData: ['weekly timeseries']
    };
  }

  // --- intent: recommend / reallocate ---------------------------------------
  if (/\b(recommend|should we|reallocat|prioriti[sz]e|what to do|next action)\b/.test(q)) {
    const flagged = channels
      .map((c) => ({ c, th: thresholdFor(c.campaign_id) }))
      .filter(({ c, th }) => th?.max_cpa != null && c.cost_per_attendee != null && c.cost_per_attendee > th.max_cpa);
    if (!flagged.length) {
      const best = [...channels].filter((c) => c.attendees > 0).sort((a, b) => (a.cost_per_attendee ?? 1e9) - (b.cost_per_attendee ?? 1e9))[0];
      return {
        answer: `No channel is currently over its stop threshold. If you have uncommitted budget, the evidence points to ${best?.campaign_name ?? 'the lowest-CPA channel'} (lowest cost/attendee) as the best next-rupee bet.`,
        dataSufficient: true,
        usedData: ['channel breakdown', 'thresholds']
      };
    }
    const lines = flagged.map(({ c, th }) => `${c.campaign_name} is over its ${fmtInr(th!.max_cpa!)} threshold at ${fmtInr(c.cost_per_attendee!)}/attendee — ${th!.note}`);
    return { answer: `Flagged: ${lines.join(' ')}`, dataSufficient: true, usedData: ['channel breakdown', 'thresholds'] };
  }

  // --- intent: tasks ---------------------------------------------------------
  if (/\b(open tasks|to-?do|task list|what's pending|overdue)\b/.test(q)) {
    const tasks = (await getTasks()) as any[];
    const open = tasks.filter((t) => t.status !== 'done');
    if (!open.length) return { answer: `No open tasks — everything in the management tool is marked done.`, dataSufficient: true, usedData: ['tasks'] };
    return {
      answer: `${open.length} open task(s): ${open.map((t) => `"${t.title}" (${t.status}, owner: ${t.owner_name ?? 'unassigned'}, due ${t.due_date ?? 'no date'})`).join('; ')}.`,
      dataSufficient: true,
      usedData: ['tasks']
    };
  }

  // --- fallback: explicit uncertainty, never a guess ------------------------
  const knownTopics = ['funnel/targets', 'per-channel cost & show-up rate', 'weekly trend', 'recommendations against thresholds', 'open tasks', 'creating a task', '2026 projected outcome vs Base/Stretch Case'];
  return {
    answer: `I don't have enough to answer that from the current data. I can only speak to: ${knownTopics.join(', ')} — all computed from the Attendee Growth dataset currently loaded (no sponsorship data, no post-event satisfaction/NPS data, and nothing beyond the ${channels.length} campaigns loaded is tracked here). Try rephrasing around one of those, or name a specific campaign/channel.`,
    dataSufficient: false
  };
}
