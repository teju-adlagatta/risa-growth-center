// Optional LLM-assisted query rewriting — a second pass used ONLY when the
// deterministic intent router in lib/chatbot.ts finds no match for a
// question. See README §6b for the full rationale; short version:
//
// The assignment brief warns the chatbot "will be tested by changing
// data/constraints and re-asking questions" and must "answer from actual
// current app data — not generic/hardcoded responses." A model that computes
// or states an answer itself risks exactly the hallucination/staleness that
// warning is about. So this file's only job is to REWRITE an arbitrarily-
// phrased question into one of a fixed set of canonical phrasings the
// deterministic router already understands — never to answer it. The
// rewritten string is re-run through the exact same SQL-backed logic as any
// other question, so every number still comes from the live database, same
// as before this file existed. If the model can't confidently map the
// question onto a supported capability, it returns null and the normal
// honest "I don't know" fallback applies — this file is never the reason a
// number appears that isn't in the data.
//
// Calls Gemini directly over HTTPS (no SDK) since there's no network access
// to install a new npm package in the environment this was built in. Needs
// GEMINI_API_KEY set in Vercel's Environment Variables (free tier at
// aistudio.google.com); without it, this silently no-ops and the chatbot
// behaves exactly as it did before this feature existed.

const MODEL = 'gemini-2.0-flash';

const GUIDE = (channelNames: string[]) => `You rewrite questions for a festival growth analytics chatbot. You NEVER answer the question yourself and NEVER state a number, fact, or recommendation — your only job is to rewrite the user's question into exactly ONE canonical phrasing from the list below, copying across any channel name, amount, or date the user mentioned. A separate system matches your rewritten phrasing against the live database; it ignores everything you say beyond the single phrase you output.

The campaigns/channels that exist right now are: ${channelNames.join(', ')}. If the user names something close to one of these, use the real name exactly as listed above in your rewrite.

Canonical phrasings (pick the single best match, keep the wording close to these forms, do not add explanation):
- "what is our 2026 projected outcome" — for 2026 / projection / base case / stretch case questions
- "what tasks are todo" / "what tasks are in progress" / "what tasks are done" / "what tasks are blocked" / "what tasks are overdue" / "what tasks do we have" — for task-status questions; pick the specific status asked about, else the generic form
- "how are we doing against targets" — overall funnel/progress, no specific channel named
- "which channel is underperforming" / "which channel is the best" — ranking questions
- "tell me about <channel name>" — full detail on one specific named channel
- "compare <channel A> and <channel B>" — comparing two or more named channels
- "is the trend growing or declining" — trend/momentum questions
- "move ₹<amount> from <channel A> to <channel B>" — an explicit reallocation command naming an amount and two channels
- "increase <channel>'s budget by ₹<amount>" / "reduce <channel>'s budget by ₹<amount>" / "set <channel>'s budget to ₹<amount>" — an explicit single-channel budget adjustment
- "what should we do" — general recommendation, or "is any channel crossing a threshold"
- "create a task to <task description> by <date>" — logging/creating a task
- unknown — if the question genuinely needs something not covered above (e.g. data this app doesn't track at all, like sponsorship or NPS data)

Output ONLY the single rewritten phrase, or the word unknown. No quotes, no markdown, no explanation.`;

export async function rephraseViaLLM(question: string, channelNames: string[]): Promise<string | null> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${apiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: GUIDE(channelNames) }] },
        contents: [{ role: 'user', parts: [{ text: question }] }],
        generationConfig: { temperature: 0, maxOutputTokens: 60 }
      }),
      signal: AbortSignal.timeout(8000)
    });
    if (!res.ok) return null;
    const data = await res.json();
    const text: string | undefined = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) return null;
    const cleaned = text.trim().replace(/^["'`]+|["'`]+$/g, '').replace(/[.!]+$/, '');
    if (!cleaned || /^unknown$/i.test(cleaned)) return null;
    return cleaned;
  } catch {
    // Network error, timeout, bad/missing key, rate limit, malformed response —
    // fail open to the deterministic fallback. This must never crash the chat.
    return null;
  }
}
