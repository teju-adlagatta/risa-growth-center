'use client';
import { useEffect, useState } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar, Legend } from 'recharts';
import { thresholdFor } from '@/lib/thresholds';

type Funnel = {
  target: { identified_goal: number; registration_goal: number; visitor_goal: number; budget_goal: number; version: string } | null;
  actual: { identified: number; registered: number; confirmed: number; attendees: number; spend: number; reach: number };
};
type Channel = {
  campaign_id: string; campaign_name: string; channel: string; status: string; planned_budget_inr: number | null;
  reach: number; spend: number; registrations: number; confirmed: number; attendees: number;
  cost_per_attendee: number | null; show_up_rate: number | null;
};
type Week = { week: string; spend: number; reach: number; clicks: number; registrations: number };
type ProjectionRow = {
  campaign_id: string; campaign_name: string; channel: string; planned_budget_inr: number | null;
  baseline_cost_per_attendee: number | null; cac_inflated: boolean; projected_attendees: number | null;
};
type Projection = {
  rows: ProjectionRow[]; total_planned_budget: number; total_projected_attendees: number; blended_projected_cpa: number | null;
  plan2026: { base: { visitor_goal: number; budget_goal: number } | null; stretch: { visitor_goal: number; budget_goal: number } | null };
};

function inr(n: number) {
  return `₹${Math.round(n).toLocaleString('en-IN')}`;
}
function pct(n: number) {
  return `${Math.round(n * 1000) / 10}%`;
}

export default function Dashboard() {
  const [funnel, setFunnel] = useState<Funnel | null>(null);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [weeks, setWeeks] = useState<Week[]>([]);
  const [projection, setProjection] = useState<Projection | null>(null);

  async function load() {
    const [f, c, w, p] = await Promise.all([
      fetch('/api/metrics/funnel').then((r) => r.json()),
      fetch('/api/metrics/channels').then((r) => r.json()),
      fetch('/api/metrics/timeseries').then((r) => r.json()),
      fetch('/api/metrics/projection').then((r) => r.json())
    ]);
    setFunnel(f);
    setChannels(c);
    setWeeks(w);
    setProjection(p);
  }

  useEffect(() => {
    load();
  }, []);

  if (!funnel) return <div className="text-sub">Loading analytics…</div>;

  const a = funnel.actual;
  const t = funnel.target;
  const blendedCpa = a.attendees > 0 ? a.spend / a.attendees : 0;
  const sorted = [...channels].sort((x, y) => (x.cost_per_attendee ?? 1e9) - (y.cost_per_attendee ?? 1e9));

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold">Funnel analytics</h1>
        <p className="text-sub text-sm mt-1">
          CampusFest Bengaluru — live from the campaign database. Target version: {t?.version ?? 'none loaded'}.
        </p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <Kpi label="Identified" value={a.identified.toLocaleString()} sub={t ? `goal ${t.identified_goal.toLocaleString()}` : undefined} />
        <Kpi label="Registered" value={a.registered.toLocaleString()} sub={t ? `goal ${t.registration_goal.toLocaleString()}` : undefined} />
        <Kpi label="Confirmed" value={a.confirmed.toLocaleString()} />
        <Kpi label="Verified attendees" value={a.attendees.toLocaleString()} sub={t ? `goal ${t.visitor_goal.toLocaleString()} (${pct(a.attendees / t.visitor_goal)})` : undefined} highlight />
        <Kpi label="Blended cost/attendee" value={inr(blendedCpa)} sub={t ? `budget used ${pct(a.spend / t.budget_goal)}` : undefined} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card">
          <h3 className="font-semibold mb-3">Weekly registrations vs spend</h3>
          <ResponsiveContainer width="100%" height={260}>
            <LineChart data={weeks}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E6ED" />
              <XAxis dataKey="week" fontSize={10} tick={{ fill: '#5B6472' }} />
              <YAxis yAxisId="left" fontSize={11} tick={{ fill: '#5B6472' }} />
              <YAxis yAxisId="right" orientation="right" fontSize={11} tick={{ fill: '#5B6472' }} />
              <Tooltip contentStyle={{ background: '#FFFFFF', border: '1px solid #E2E6ED', color: '#0B0E14' }} />
              <Legend />
              <Line yAxisId="left" type="monotone" dataKey="registrations" stroke="#0F5BFF" strokeWidth={2} dot={false} name="Registrations" />
              <Line yAxisId="right" type="monotone" dataKey="spend" stroke="#C97E1E" strokeWidth={2} dot={false} name="Spend (₹)" />
            </LineChart>
          </ResponsiveContainer>
        </div>
        <div className="card">
          <h3 className="font-semibold mb-3">Cost per attendee by channel</h3>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={sorted} layout="vertical" margin={{ left: 30 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E6ED" />
              <XAxis type="number" fontSize={11} tick={{ fill: '#5B6472' }} />
              <YAxis type="category" dataKey="campaign_name" fontSize={11} width={140} tick={{ fill: '#0B0E14' }} />
              <Tooltip formatter={(v: any) => inr(Number(v))} contentStyle={{ background: '#FFFFFF', border: '1px solid #E2E6ED', color: '#0B0E14' }} />
              <Bar dataKey="cost_per_attendee" fill="#0F5BFF" radius={[0, 6, 6, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="card overflow-x-auto">
        <h3 className="font-semibold mb-3">Per-channel performance (targets vs actuals)</h3>
        <table className="data-table">
          <thead>
            <tr>
              <th>Campaign</th><th>Channel</th><th>Status</th><th>Planned budget</th><th>Spend</th><th>Reach</th><th>Registrations</th><th>Confirmed</th><th>Attendees</th><th>Cost/attendee</th><th>Show-up rate</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((c) => {
              const th = thresholdFor(c.campaign_id);
              const overCpa = th?.max_cpa != null && c.cost_per_attendee != null && c.cost_per_attendee > th.max_cpa;
              const underShowUp = th?.min_show_up != null && c.show_up_rate != null && c.show_up_rate < th.min_show_up;
              const flagged = overCpa || underShowUp;
              return (
                <tr key={c.campaign_id}>
                  <td className="font-medium">
                    {c.campaign_name}
                    {flagged && (
                      <span
                        className="ml-1.5 text-[10px] bg-bad/15 text-bad rounded-full px-1.5 py-0.5 align-middle"
                        title={th?.note ?? 'Over its Slide 3 stop threshold'}
                      >
                        ⚠ over threshold
                      </span>
                    )}
                  </td>
                  <td>{c.channel}</td>
                  <td>
                    <span className={`text-xs px-2 py-0.5 rounded-full ${c.status === 'active' ? 'bg-brand/15 text-brand2' : c.status === 'paused' ? 'bg-amber/15 text-amber' : 'bg-line text-sub'}`}>
                      {c.status}
                    </span>
                  </td>
                  <td>{c.planned_budget_inr != null ? inr(c.planned_budget_inr) : '—'}</td>
                  <td>{inr(c.spend)}</td>
                  <td>{c.reach.toLocaleString()}</td>
                  <td>{c.registrations}</td>
                  <td>{c.confirmed}</td>
                  <td>{c.attendees}</td>
                  <td className={overCpa ? 'text-bad font-semibold' : ''} title={th?.max_cpa != null ? `Ceiling: ${inr(th.max_cpa)}` : undefined}>
                    {c.cost_per_attendee != null ? inr(c.cost_per_attendee) : '—'}
                  </td>
                  <td className={underShowUp ? 'text-bad font-semibold' : ''} title={th?.min_show_up != null ? `Floor: ${pct(th.min_show_up)}` : undefined}>
                    {c.show_up_rate != null ? pct(c.show_up_rate) : '—'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="text-sub text-xs mt-2">
          Red = over this channel's own Slide 3 stop threshold (cost/attendee ceiling or show-up-rate floor from{' '}
          <code>lib/thresholds.ts</code>) — not one flat number across all channels. Ask the chatbot "what should we do?" for why and a proposed fix.
        </p>
      </div>

      {projection && (
        <div className="card overflow-x-auto">
          <div className="flex items-center justify-between flex-wrap gap-2 mb-1">
            <h3 className="font-semibold">Projected outcome — 2026 plan</h3>
            <p className="text-sub text-xs">
              Live, from each channel's planned 2026 budget ÷ its own historical cost/attendee. Edit budgets on{' '}
              <a href="/campaigns" className="underline">
                Campaigns
              </a>{' '}
              to see this move.
            </p>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 my-4">
            <Kpi label="Planned 2026 budget" value={inr(projection.total_planned_budget)} />
            <Kpi label="Projected attendees" value={projection.total_projected_attendees.toLocaleString()} highlight />
            <Kpi
              label="2026 Base Case target"
              value={projection.plan2026.base ? projection.plan2026.base.visitor_goal.toLocaleString() : '—'}
              sub={
                projection.plan2026.base
                  ? `${pct(projection.total_projected_attendees / projection.plan2026.base.visitor_goal)} of base`
                  : undefined
              }
            />
            <Kpi
              label="2026 Stretch Case target"
              value={projection.plan2026.stretch ? projection.plan2026.stretch.visitor_goal.toLocaleString() : '—'}
              sub={
                projection.plan2026.stretch
                  ? `${pct(projection.total_projected_attendees / projection.plan2026.stretch.visitor_goal)} of stretch`
                  : undefined
              }
            />
          </div>

          <table className="data-table">
            <thead>
              <tr>
                <th>Campaign</th>
                <th>Planned 2026 budget</th>
                <th>Baseline cost/attendee</th>
                <th>CAC inflation applied?</th>
                <th>Projected attendees</th>
              </tr>
            </thead>
            <tbody>
              {projection.rows.map((r) => (
                <tr key={r.campaign_id}>
                  <td className="font-medium">{r.campaign_name}</td>
                  <td>{r.planned_budget_inr != null ? inr(r.planned_budget_inr) : 'not set'}</td>
                  <td>{r.baseline_cost_per_attendee != null ? inr(r.baseline_cost_per_attendee) : '—'}</td>
                  <td>{r.cac_inflated ? 'yes, +15% (scaling past 2025 spend)' : '—'}</td>
                  <td>{r.projected_attendees != null ? r.projected_attendees.toLocaleString() : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-sub text-xs mt-3">
            Note: these 7 channel budgets sum to {inr(projection.total_planned_budget)} — a bottom-up, per-bet ask (Slide 2). Slide
            1's aggregate model (₹320,000 base / ₹410,000 stretch) is a separate top-down, portfolio-level estimate with
            blended reallocation headroom. Both are real numbers from the same strategy; they are not meant to reconcile
            to the rupee, and we say so rather than forcing a false match (see README §3).
          </p>
        </div>
      )}
    </div>
  );
}

function Kpi({ label, value, sub, highlight }: { label: string; value: string; sub?: string; highlight?: boolean }) {
  return (
    <div className={`card ${highlight ? 'border-teal' : ''}`}>
      <div className="text-sub text-xs uppercase tracking-wide">{label}</div>
      <div className="text-2xl font-bold mt-1">{value}</div>
      {sub && <div className="text-sub text-xs mt-1">{sub}</div>}
    </div>
  );
}
