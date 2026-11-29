'use client';
import { useState, useRef, useEffect } from 'react';

type Msg = {
  role: 'user' | 'bot';
  text: string;
  dataSufficient?: boolean;
  usedData?: string[];
  pendingAction?: { type: 'create_task'; draft: any } | { type: 'reallocate_budget'; draft: { changes: any[] } };
  actionDone?: boolean;
};

const SUGGESTIONS = [
  'How are we doing against targets?',
  'Which channel is underperforming?',
  'Compare Student Referrals and Paid Social',
  'What should we do next?',
  'What open tasks do we have?',
  "What's our projected outcome for 2026?"
];

export default function ChatWidget() {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([
    {
      role: 'bot',
      text: "Hi — I'm the Growth Analyst. Ask me about funnel progress, channel performance, or trends; tell me to log a task; or ask me to move budget (e.g. \"move ₹20000 from Paid Social to College Partnerships\"). I only answer from the live campaign data, and nothing I propose is applied until you confirm it."
    }
  ]);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [msgs, open]);

  async function send(question: string) {
    if (!question.trim() || busy) return;
    setMsgs((m) => [...m, { role: 'user', text: question }]);
    setInput('');
    setBusy(true);
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question })
      });
      const data = await res.json();
      setMsgs((m) => [...m, { role: 'bot', text: data.answer, dataSufficient: data.dataSufficient, usedData: data.usedData, pendingAction: data.pendingAction }]);
    } catch {
      setMsgs((m) => [...m, { role: 'bot', text: 'Something went wrong reaching the analytics engine — try again.', dataSufficient: false }]);
    } finally {
      setBusy(false);
    }
  }

  async function confirmTask(idx: number, draft: any) {
    setBusy(true);
    try {
      const res = await fetch('/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...draft, source: 'chatbot' })
      });
      if (res.ok) {
        setMsgs((m) => m.map((msg, i) => (i === idx ? { ...msg, actionDone: true } : msg)));
        setMsgs((m) => [...m, { role: 'bot', text: `Task created and added to the management tool.` }]);
      }
    } finally {
      setBusy(false);
    }
  }

  async function confirmReallocation(idx: number, changes: { campaign_id: string; campaign_name: string; to: number }[]) {
    setBusy(true);
    try {
      const results = await Promise.all(
        changes.map((c) =>
          fetch('/api/campaigns', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ campaign_id: c.campaign_id, planned_budget_inr: c.to, source: 'chatbot' })
          })
        )
      );
      const allOk = results.every((r) => r.ok);
      setMsgs((m) => m.map((msg, i) => (i === idx ? { ...msg, actionDone: allOk } : msg)));
      setMsgs((m) => [
        ...m,
        {
          role: 'bot',
          text: allOk
            ? `Done — ${changes.map((c) => `${c.campaign_name} is now ${new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(c.to)}`).join(', ')}. The dashboard and Projected Outcome panel reflect this immediately.`
            : `Something went wrong applying that — check the Campaigns page to see what actually landed.`
        }
      ]);
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="fixed bottom-6 right-6 bg-brand text-white rounded-full px-5 py-3 shadow-lg font-medium text-sm z-50"
      >
        💬 Ask the Growth Analyst
      </button>
    );
  }

  return (
    <div className="fixed bottom-6 right-6 w-[420px] max-w-[92vw] h-[600px] max-h-[82vh] bg-paper2 border border-line rounded-2xl shadow-2xl flex flex-col z-50">
      <div className="flex items-center justify-between px-4 py-3 border-b border-line">
        <div className="font-semibold text-sm text-ink">Growth Analyst</div>
        <button onClick={() => setOpen(false)} className="text-sub text-sm">✕</button>
      </div>
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-3 space-y-3 text-sm">
        {msgs.map((m, i) => (
          <div key={i} className={m.role === 'user' ? 'flex justify-end' : 'flex justify-start'}>
            <div
              className={`rounded-xl px-3 py-2 max-w-[90%] ${
                m.role === 'user' ? 'bg-brand text-white' : m.dataSufficient === false ? 'bg-amber/10 border border-amber text-ink' : 'bg-line text-ink'
              }`}
            >
              <div>{m.text}</div>
              {m.usedData && m.usedData.length > 0 && (
                <div className="text-[11px] text-sub mt-1">grounded in: {m.usedData.join(', ')}</div>
              )}
              {m.pendingAction?.type === 'create_task' && !m.actionDone && (
                <button
                  onClick={() => confirmTask(i, m.pendingAction!.draft)}
                  className="mt-2 bg-brand2 text-paper text-xs rounded-md px-3 py-1.5 font-medium"
                  disabled={busy}
                >
                  ✓ Confirm — add this task
                </button>
              )}
              {m.pendingAction?.type === 'reallocate_budget' && !m.actionDone && (
                <button
                  onClick={() => confirmReallocation(i, m.pendingAction!.draft.changes)}
                  className="mt-2 bg-brand2 text-paper text-xs rounded-md px-3 py-1.5 font-medium"
                  disabled={busy}
                >
                  ✓ Confirm — move the budget
                </button>
              )}
              {m.actionDone && <div className="text-[11px] text-teal mt-1">✓ applied</div>}
            </div>
          </div>
        ))}
        {busy && <div className="text-sub text-xs">Thinking…</div>}
      </div>
      <div className="px-4 py-2 flex gap-1.5 flex-wrap border-t border-line">
        {SUGGESTIONS.slice(0, 3).map((s) => (
          <button key={s} onClick={() => send(s)} className="text-[11px] bg-line rounded-full px-2.5 py-1 text-sub">
            {s}
          </button>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
        className="flex gap-2 p-3 border-t border-line"
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about funnel, channels, tasks…"
          className="flex-1 border border-line rounded-lg px-3 py-2 text-sm outline-none bg-paper text-ink placeholder:text-sub"
        />
        <button type="submit" className="bg-brand text-white rounded-lg px-3 py-2 text-sm font-medium" disabled={busy}>
          Send
        </button>
      </form>
    </div>
  );
}
