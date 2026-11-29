'use client';
import { useEffect, useState } from 'react';

type Channel = {
  campaign_id: string; campaign_name: string; channel: string; status: string; planned_budget_inr: number | null;
  spend: number; attendees: number; cost_per_attendee: number | null;
};
type Task = {
  id: string; title: string; campaign_id: string | null; owner_name: string | null; due_date: string | null;
  status: string; priority: string; notes: string | null; source: string;
};
type AuditEntry = {
  id: number; at: string; username: string; action: string; campaign_id: string | null; campaign_name: string | null; detail: string;
};
type FestUser = { username: string; display_name: string };

function inr(n: number) {
  return `₹${Math.round(n).toLocaleString('en-IN')}`;
}

export default function CampaignsPage() {
  const [channels, setChannels] = useState<Channel[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [newTask, setNewTask] = useState({ title: '', campaign_id: '', owner_name: '', due_date: '', priority: 'medium' });
  const [spendInputs, setSpendInputs] = useState<Record<string, string>>({});
  const [spendBusy, setSpendBusy] = useState<string | null>(null);
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [newCampaign, setNewCampaign] = useState({ campaign_name: '', channel: '', planned_budget_inr: '' });
  const [addingCampaign, setAddingCampaign] = useState(false);
  const [festUsers, setFestUsers] = useState<FestUser[]>([]);

  async function load() {
    const [c, t, a, u] = await Promise.all([
      fetch('/api/campaigns').then((r) => r.json()),
      fetch('/api/tasks').then((r) => r.json()),
      fetch('/api/audit').then((r) => r.json()),
      fetch('/api/users').then((r) => r.json())
    ]);
    setChannels(c);
    setTasks(t);
    setAudit(a);
    setFestUsers(u);
  }
  async function loadAudit() {
    const a = await fetch('/api/audit').then((r) => r.json());
    setAudit(a);
  }
  useEffect(() => {
    load();
  }, []);

  function timeAgo(iso: string) {
    const diffMs = Date.now() - new Date(iso).getTime();
    const mins = Math.round(diffMs / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.round(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    return `${Math.round(hrs / 24)}d ago`;
  }

  async function updateCampaign(campaign_id: string, patch: Partial<{ planned_budget_inr: number; status: string }>) {
    const res = await fetch('/api/campaigns', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ campaign_id, ...patch })
    });
    const data = await res.json();
    setChannels(data.campaigns);
    loadAudit();
  }

  async function addSpend(campaign_id: string) {
    const raw = spendInputs[campaign_id];
    const amount = Number(raw);
    if (!raw || !isFinite(amount) || amount === 0) return;
    setSpendBusy(campaign_id);
    try {
      const res = await fetch('/api/campaigns/spend', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ campaign_id, marketing_spend_inr: amount })
      });
      const data = await res.json();
      if (data.campaigns) setChannels(data.campaigns);
      setSpendInputs((s) => ({ ...s, [campaign_id]: '' }));
      loadAudit();
    } finally {
      setSpendBusy(null);
    }
  }

  async function resetSpend(campaign_id?: string) {
    setSpendBusy(campaign_id ?? 'all');
    try {
      const res = await fetch('/api/campaigns/spend', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(campaign_id ? { campaign_id } : {})
      });
      const data = await res.json();
      if (data.campaigns) setChannels(data.campaigns);
      loadAudit();
    } finally {
      setSpendBusy(null);
    }
  }

  async function addCampaign(e: React.FormEvent) {
    e.preventDefault();
    if (!newCampaign.campaign_name.trim()) return;
    setAddingCampaign(true);
    try {
      const res = await fetch('/api/campaigns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          campaign_name: newCampaign.campaign_name,
          channel: newCampaign.channel || undefined,
          planned_budget_inr: newCampaign.planned_budget_inr === '' ? null : Number(newCampaign.planned_budget_inr)
        })
      });
      const data = await res.json();
      if (data.campaigns) setChannels(data.campaigns);
      setNewCampaign({ campaign_name: '', channel: '', planned_budget_inr: '' });
      loadAudit();
    } finally {
      setAddingCampaign(false);
    }
  }

  async function updateTask(id: string, patch: Partial<Task>) {
    const res = await fetch('/api/tasks', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, ...patch })
    });
    const data = await res.json();
    setTasks(data.tasks);
  }

  async function addTask(e: React.FormEvent) {
    e.preventDefault();
    if (!newTask.title.trim()) return;
    const res = await fetch('/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...newTask, campaign_id: newTask.campaign_id || null })
    });
    const data = await res.json();
    setTasks(data.tasks);
    setNewTask({ title: '', campaign_id: '', owner_name: '', due_date: '', priority: 'medium' });
  }

  return (
    <div className="space-y-10">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold">Campaign management</h1>
          <p className="text-sub text-sm mt-1">Edit planned budget, status, or add spend below — the Dashboard's analytics and the chatbot's thresholds update live from this same data, no separate refresh step.</p>
        </div>
        <button
          onClick={() => resetSpend()}
          disabled={spendBusy === 'all'}
          className="text-xs border border-line rounded px-3 py-1.5 font-medium text-sub hover:text-ink disabled:opacity-50 whitespace-nowrap"
          title="Deletes every test spend entry added via the 'Add spend' column, restoring the original Attendee Dataset numbers. Does not touch planned budgets or tasks."
        >
          ↺ Reset all test spend to dataset values
        </button>
      </div>

      <form onSubmit={addCampaign} className="card flex flex-wrap gap-2 items-end">
        <div className="flex flex-col">
          <label className="text-xs text-sub">New campaign name</label>
          <input
            value={newCampaign.campaign_name}
            onChange={(e) => setNewCampaign((s) => ({ ...s, campaign_name: e.target.value }))}
            placeholder="e.g. Instagram Reels Push"
            className="border border-line rounded px-2 py-1.5 text-sm w-56 bg-paper text-ink placeholder:text-sub"
          />
        </div>
        <div className="flex flex-col">
          <label className="text-xs text-sub">Channel (optional)</label>
          <input
            value={newCampaign.channel}
            onChange={(e) => setNewCampaign((s) => ({ ...s, channel: e.target.value }))}
            placeholder="e.g. reels"
            className="border border-line rounded px-2 py-1.5 text-sm w-36 bg-paper text-ink placeholder:text-sub"
          />
        </div>
        <div className="flex flex-col">
          <label className="text-xs text-sub">Planned budget (optional)</label>
          <input
            type="number"
            value={newCampaign.planned_budget_inr}
            onChange={(e) => setNewCampaign((s) => ({ ...s, planned_budget_inr: e.target.value }))}
            placeholder="₹"
            className="border border-line rounded px-2 py-1.5 text-sm w-32 bg-paper text-ink placeholder:text-sub"
          />
        </div>
        <button
          type="submit"
          disabled={addingCampaign || !newCampaign.campaign_name.trim()}
          className="bg-brand text-white rounded px-4 py-2 text-sm font-medium disabled:opacity-50"
        >
          + Add campaign
        </button>
      </form>

      <div className="card overflow-x-auto">
        <table className="data-table">
          <thead>
            <tr><th>Campaign</th><th>Channel</th><th>Status</th><th>Planned budget (editable)</th><th>Spend so far</th><th>Add spend</th><th>Attendees</th><th>Cost/attendee</th></tr>
          </thead>
          <tbody>
            {channels.map((c) => (
              <tr key={c.campaign_id}>
                <td className="font-medium">{c.campaign_name}</td>
                <td>{c.channel}</td>
                <td>
                  <select
                    value={c.status}
                    onChange={(e) => updateCampaign(c.campaign_id, { status: e.target.value })}
                    className="border border-line rounded px-2 py-1 text-xs bg-paper text-ink"
                  >
                    <option value="active">active</option>
                    <option value="paused">paused</option>
                    <option value="ended">ended</option>
                  </select>
                </td>
                <td>
                  <input
                    type="number"
                    defaultValue={c.planned_budget_inr ?? ''}
                    placeholder="not set"
                    className="border border-line rounded px-2 py-1 w-28 text-xs bg-paper text-ink"
                    onBlur={(e) => {
                      const val = e.target.value === '' ? null : Number(e.target.value);
                      updateCampaign(c.campaign_id, { planned_budget_inr: val as any });
                    }}
                  />
                </td>
                <td>{inr(c.spend)}</td>
                <td>
                  <div className="flex gap-1 items-center">
                    <input
                      type="number"
                      value={spendInputs[c.campaign_id] ?? ''}
                      onChange={(e) => setSpendInputs((s) => ({ ...s, [c.campaign_id]: e.target.value }))}
                      placeholder="₹ amount"
                      className="border border-line rounded px-2 py-1 w-24 text-xs bg-paper text-ink placeholder:text-sub"
                    />
                    <button
                      onClick={() => addSpend(c.campaign_id)}
                      disabled={spendBusy === c.campaign_id}
                      className="bg-brand2 text-paper text-[11px] rounded px-2 py-1 font-medium disabled:opacity-50"
                      title="Adds a new spend entry for today — this is what moves cost/attendee and the chatbot's thresholds live, unlike planned budget."
                    >
                      + Add
                    </button>
                    <button
                      onClick={() => resetSpend(c.campaign_id)}
                      disabled={spendBusy === c.campaign_id}
                      className="text-[11px] text-sub hover:text-ink disabled:opacity-50"
                      title="Deletes just this channel's test spend entries, restoring its original dataset spend."
                    >
                      ↺
                    </button>
                  </div>
                </td>
                <td>{c.attendees}</td>
                <td>{c.cost_per_attendee != null ? inr(c.cost_per_attendee) : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div>
        <h2 className="text-xl font-bold mb-3">Recent changes</h2>
        <div className="card">
          {audit.length === 0 ? (
            <p className="text-sub text-sm">No financial changes recorded yet — spend additions, planned budget edits, status changes, and chatbot-confirmed reallocations will all show up here with who made them.</p>
          ) : (
            <div className="divide-y divide-line">
              {audit.map((a) => (
                <div key={a.id} className="py-2 text-sm flex items-start justify-between gap-4">
                  <div>
                    <span className="font-medium text-ink">{a.username}</span>
                    <span className="text-sub"> — {a.detail}</span>
                    {a.campaign_name && <span className="text-sub"> ({a.campaign_name})</span>}
                  </div>
                  <span className="text-xs text-sub whitespace-nowrap">{timeAgo(a.at)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div>
        <h2 className="text-xl font-bold mb-3">Tasks</h2>
        <form onSubmit={addTask} className="card flex flex-wrap gap-2 mb-4 items-end">
          <div className="flex flex-col"><label className="text-xs text-sub">Title</label>
            <input value={newTask.title} onChange={(e) => setNewTask({ ...newTask, title: e.target.value })} className="border border-line rounded px-2 py-1.5 text-sm w-64 bg-paper text-ink placeholder:text-sub" placeholder="New task…" />
          </div>
          <div className="flex flex-col"><label className="text-xs text-sub">Campaign</label>
            <select value={newTask.campaign_id} onChange={(e) => setNewTask({ ...newTask, campaign_id: e.target.value })} className="border border-line rounded px-2 py-1.5 text-sm bg-paper text-ink">
              <option value="">—</option>
              {channels.map((c) => <option key={c.campaign_id} value={c.campaign_id}>{c.campaign_name}</option>)}
            </select>
          </div>
          <div className="flex flex-col"><label className="text-xs text-sub">Owner</label>
            <select value={newTask.owner_name} onChange={(e) => setNewTask({ ...newTask, owner_name: e.target.value })} className="border border-line rounded px-2 py-1.5 text-sm bg-paper text-ink">
              <option value="">—</option>
              {festUsers.map((u) => <option key={u.username} value={u.display_name}>{u.display_name}</option>)}
            </select>
          </div>
          <div className="flex flex-col"><label className="text-xs text-sub">Due date</label>
            <input type="date" value={newTask.due_date} onChange={(e) => setNewTask({ ...newTask, due_date: e.target.value })} className="border border-line rounded px-2 py-1.5 text-sm bg-paper text-ink" />
          </div>
          <button type="submit" className="bg-brand text-white rounded px-4 py-2 text-sm font-medium">Add task</button>
        </form>

        <div className="grid md:grid-cols-3 gap-4">
          {['todo', 'in_progress', 'done'].map((col) => (
            <div key={col} className="card">
              <h3 className="font-semibold text-sm mb-3 uppercase text-sub">{col.replace('_', ' ')} ({tasks.filter((t) => t.status === col).length})</h3>
              <div className="space-y-2">
                {tasks.filter((t) => t.status === col).map((t) => (
                  <div key={t.id} className="border border-line rounded-lg p-3 text-sm">
                    <div className="font-medium flex items-center gap-1.5">
                      {t.title}
                      {t.source === 'chatbot' && <span className="text-[10px] bg-teal/15 text-teal rounded-full px-1.5 py-0.5">from AI</span>}
                    </div>
                    <div className="text-xs text-sub mt-1">
                      {t.owner_name ?? 'unassigned'} · {t.due_date ?? 'no date'} · {channels.find((c) => c.campaign_id === t.campaign_id)?.campaign_name ?? ''}
                    </div>
                    <div className="flex gap-1 mt-2">
                      {['todo', 'in_progress', 'done'].filter((s) => s !== col).map((s) => (
                        <button key={s} onClick={() => updateTask(t.id, { status: s })} className="text-[11px] bg-line rounded px-2 py-0.5">
                          → {s.replace('_', ' ')}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
