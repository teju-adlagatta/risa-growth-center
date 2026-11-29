# CampusFest Bengaluru — Growth Center (RISA Labs Growth APM Assignment)

**Challenge chosen:** A — Attendee Growth. **City:** Bengaluru.

**Why Attendee Growth over Sponsorship:** the provided Attendee Dataset is genuinely rich (full funnel from reach through verified check-ins, 7 channels of real spend/performance history), which makes it possible to build a target model and a chatbot that are evidence-based rather than invented. Attendance is also the more universally legible north-star for a festival than sponsorship cash, which would depend on a sales pipeline this dataset doesn't give much texture on. **Why Bengaluru:** largest tier-1 student base by college count (1,000+ colleges, ~400–450k students), a tech-forward population suited to the digital/partnership channels this plan uses, and the only city with a full year of real performance data (CampusFest 2025) to build an evidence-based target from rather than a cold-start guess — see the deck's Slide 1 for the same reasoning in brief.

This repo is the working product (Part 2) behind the 3-slide strategy deck (Part 1): a live analytics dashboard, a campaign/task management tool, and an embedded AI growth analyst, all reading and writing the same database.

Visual theme: both the deck and this app are styled in RISA Labs' own brand colors — black background, white text, `#0F5BFF` brand blue as the single accent — sampled directly from risalabs.ai rather than guessed.

## 1. Research & data sources

- **Historical funnel data:** `Attendee Dataset.xlsx` (provided), linked from the assignment PDF's hyperlinks (`docs.google.com/spreadsheets/d/1iVkqfl7FPr-uiAiBy5aFZtWS92_8O3zv` — actually the Sponsor dataset; the Attendee dataset is at `.../1o7JKPu3AWkhlblF4i4qf7BEH5YTgW0O0`). 11 sheets: Event, Targets, Campaigns, Daily Marketing, People, Interest and Engagement, Registrations, Registration History, Check-ins, plus Read-me/Field-guide.
- **Bengaluru audience sizing:** All India Survey on Higher Education (AISHE) 2023–24 and Careers360 — Bengaluru Urban has 1,000+ colleges; Karnataka's average enrollment/college is ~430 students (23.2 lakh students / ~4,529 colleges), giving an estimated ~400–450k enrolled students citywide. This is a **derived estimate**, not a direct Bengaluru-only figure (AISHE doesn't publish city-level enrollment), flagged explicitly as an assumption in the deck.
- **Venue capacity assumption:** no venue data was provided; the deck assumes a 2-day venue holding ~3,500–4,000 same-day footfall with ~60% day-to-day overlap (≈6,000–6,500 unique 2-day capacity). This is an **assumption**, not sourced.

## 2. How the historical numbers were calculated

Source dataset guidance was followed exactly (see its own "Read me" sheet):
- Check-ins deduplicated by `event_id` (import retries repeat IDs).
- Registration status = the **latest** `effective_at` version per `registration_id` (a reconfirmation is not a new registration).
- All funnel stages filtered to `person_type == 'external'` (targets apply to distinct external visitors, not staff/internal/test records).
- "Attendee" = `result = 'admitted' AND verification = 'verified'` only (pending/unverified records don't count).
- Reach/impressions/clicks are explicitly **not** distinct people per the field guide — never treated as such anywhere in the model.

**Result (CampusFest 2025, realized):**

| Stage | Actual | 2025 Goal |
|---|---|---|
| Identified external people | 3,625 | 3,200 |
| Registrations (any status) | 2,800 | 2,800 |
| Confirmed registrations | 2,500 | — |
| Verified unique attendees | 2,050 | 1,800 |

Spend: ₹274,000 across 7 channels. Blended cost/attendee: ₹133.7.

**Per-channel economics** (spend and attendees joined via `daily_marketing` aggregated by `campaign_id`, and `people.first_campaign_id` for attendee attribution):

| Channel | Spend | Attendees | Cost/attendee | Show-up rate |
|---|---|---|---|---|
| Student Referrals | ₹19,000 | 275 | ₹69 | 86% |
| Organic Search | ₹14,000 | 195 | ₹72 | 87% |
| College Partnerships | ₹31,000 | 385 | ₹81 | 92% |
| Community Groups | ₹16,000 | 165 | ₹97 | 89% |
| Campus Ambassadors | ₹42,000 | 390 | ₹108 | 81% |
| Paid Social | ₹93,000 | 340 | ₹274 | 59% |
| Creator Partners | ₹59,000 | 175 | ₹337 | 60% |

This table is the entire evidentiary basis for the Slide 2 prioritization — nothing in the "double down / hold / cut" calls is a guess.

## 3. The 2026 model (base & stretch case)

Method: each channel scaled toward an assumption-flagged realistic ceiling (e.g. College Partnerships ×3 via more partner colleges), with CAC inflation (10–20%) applied past last year's volume to model saturation. Paid Social and Creator Partners are wound down/cut. A viral-loop uplift (5% base / 10% stretch) and walk-in scaling (6.1%, matching 2025's walk-in share) are layered on top. Full per-channel numbers are in `claude/growth-strategy-content.md` (shared with the project) and reproduced in the deck.

| Case | Marketing budget | Verified attendees | vs. 2025 |
|---|---|---|---|
| Base | ₹320,000 (+17%) | ~3,100 | 1.5× |
| Stretch | ₹410,000 (+50%) | ~4,000 | ~2× |

## 4. Prioritization framework

RICE-style: **Priority = (Reach × Confidence) ÷ (Cost × Effort)**, applied to the 7 historical channels plus one new idea (Bring-a-Friend flash bundles — a viral group-booking mechanic not present in the historical data, included for creativity as the brief asks). Full ranked table with budgets, timelines and KPIs is in the deck (Slide 2) and `claude/growth-strategy-content.md`.

## 5. What's in this product

- **Dashboard** (`/dashboard`): funnel KPIs vs. 2025 targets (actual-vs-goal for the closed historical season), weekly registrations/spend trend, per-channel cost/attendee and show-up rate, **and a Projected Outcome panel** (see §5a) — all computed live from the database (`lib/analytics.ts` — single source of truth shared by the dashboard API and the chatbot, so the two can never disagree).
- **Campaign & task management** (`/campaigns`): edit a campaign's planned budget or status — the dashboard (including the projection) reflects it immediately, no separate sync step, because both read the same tables. A kanban-style task board (todo/in progress/done) with owners and due dates; tasks can be added manually or by the chatbot (tagged "from AI").
- **Embedded AI Growth Analyst** (floating chat widget on every page): see design rationale below.

### 5a. Projected outcome (forward-looking, not just targets-vs-actuals)

The brief's "Measure Performance" spec asks for conversion rates, budgets, **and projected outcomes** — distinct from targets-vs-actuals, which only looks backward at the closed 2025 season. `getProjectedOutcome()` (`lib/analytics.ts`) computes, live:

1. For each of the 7 channels, take its currently **planned 2026 budget** (editable on `/campaigns`, seeded from Slide 2's per-channel budget ask — see `scripts/plan-2026.ts`).
2. Divide by that channel's own **2025 cost-per-attendee** (a flat +15% CAC-inflation is applied only when the planned budget exceeds 2025 spend — i.e. scaling past a proven volume — simplifying the deck's 10–20% range to one auditable number; a channel with zero historical attendees falls back to the blended cost/attendee).
3. Sum to a total **projected attendees**, shown against the **2026 Base Case** (₹320,000 / ~3,100) and **2026 Stretch Case** (₹410,000 / ~4,000) targets from Slide 1.

Editing a planned budget on `/campaigns` changes this projection on the next dashboard load — this is the clearest demonstration in the product of "edits to underlying data update the relevant analytics."

**Honest reconciliation note:** the 7 per-channel budgets seeded here sum to ₹225,000, not ₹320,000. Slide 1's ₹320,000 is a top-down, portfolio-level figure from the aggregate funnel model (blended CAC-inflation across all channels plus reallocation headroom); Slide 2's per-channel numbers are a bottom-up, per-bet ask estimated independently. Both are real numbers from the same strategy and are not meant to reconcile to the rupee — we say so explicitly here rather than quietly forcing a false match. You can edit any channel's planned budget up toward the aggregate model's implied spend and watch the projection move accordingly.

## 6. Chatbot design — deterministic core, with an LLM used only to rewrite (never to answer)

The brief explicitly warns against "a decorative chatbot, hardcoded responses, or a generic marketing Q&A assistant" and says the product will be tested by changing the underlying data and re-asking questions. A thin wrapper around a general LLM risks the model answering from its own world knowledge or guessing a plausible-sounding number instead of the actual current database state.

Instead, `lib/chatbot.ts` implements a small intent router: it classifies the question (funnel status, best/worst channel, specific channel detail, trend, recommendation, task creation, or unknown), extracts entities (campaign/channel names via fuzzy matching, dates, owners), and then calls the **exact same `lib/analytics.ts` functions the dashboard uses** to compute the answer. This guarantees:

- Numbers in chat always match the dashboard (same source functions, not a duplicate calculation path).
- It cannot invent a campaign, metric, or figure that isn't in the database — if the question doesn't map to a known query, it says explicitly what it can and can't answer, rather than guessing.
- Changing the underlying data (e.g. editing a campaign's spend, adding new daily marketing rows) changes the chatbot's answers on the next question, live — there's no separate "training" step or stale cache.
- Task creation goes through an explicit confirm step: the bot proposes a draft (title/owner/due date/linked campaign parsed from the question) and only writes it after the user clicks Confirm in the UI — satisfying "connect to execution... with user confirmation."
- **Budget reallocation works the same way.** Slide 3 explicitly describes the AI analyst's role as "flags a threshold breach, explains why, and proposes the reallocation — with the team confirming before budget actually moves." Ask e.g. *"move ₹20000 from Paid Social to College Partnerships"*, or just ask *"what should we do?"* when one channel is over its stop threshold — the bot computes a concrete before/after per campaign and proposes it; nothing is written to `planned_budget_inr` until Confirm is clicked, and the dashboard/Projected Outcome panel reflect it immediately after.

**One complete demonstrated workflow:** ask *"Which channel is underperforming?"* → bot flags Paid Social/Creator Partners against their cut thresholds and proposes moving the flagged channel's full planned budget to the best-performing channel → confirm → `/campaigns` and the dashboard reflect the new budgets immediately → ask the follow-up *"create a task to review paid social budget by 2026-02-05"* → bot proposes a task draft → confirm → task appears in `/campaigns` tagged "from AI". Ask something out of scope (e.g. *"what's our sponsorship pipeline?"*) → bot explicitly says that data isn't loaded here, rather than fabricating an answer.

**Tradeoff, stated honestly:** this approach trades some conversational flexibility (it won't gracefully handle completely novel phrasings outside its intent patterns) for guaranteed accuracy on the numbers — which is what the rubric weights (20% "reliable calculations... honest handling of uncertainty"). §6b below is exactly the "layer a real LLM on top purely for phrasing" addition this paragraph used to only gesture at — it's now built.

## 6a. Access control & audit trail

The product is gated behind a login — only the fest team can reach it, not the open internet.

- **Five starter accounts** (see `lib/auth.ts`'s `DEFAULT_USERS` to change these):

  | Username | Password | Role |
  |---|---|---|
  | `organizer` | `CampusFest2026!` | Fest Organizer |
  | `finance` | `Finance2026!` | Finance Lead |
  | `marketing` | `Marketing2026!` | Marketing Lead |
  | `partnerships` | `Partnerships2026!` | Partnerships Lead |
  | `operations` | `Operations2026!` | Operations Lead |

  All five have identical access today (no per-role permission differences yet — see Known limitations) — the point right now is *attribution* (who did what), not restriction. These five are also the selectable options in the Owner dropdown when adding a task on the Campaigns page (`GET /api/users`), replacing the individual placeholder names (Meera Iyer, Dev Malhotra, etc.) the starter tasks originally used — `lib/auth.ts`'s `renameLegacyTaskOwners` migrates any already-created tasks onto the matching role the first time the Campaigns page loads, no manual step needed.

- **How it works, and why no auth library:** there's no network access to install a new package mid-assignment, so this is a small hand-rolled scheme using only Node's built-in `crypto` — salted `scrypt` for passwords, and a signed, stateless session cookie (HMAC-SHA256) verified on every request by `middleware.ts`. No separate session table, which matters because Vercel's serverless functions are stateless between invocations. The `users` and `audit_log` tables are created and all 5 accounts kept in sync automatically on every login (`lib/auth.ts`'s `ensureAuthTables`/`ensureDefaultUsers`) — no manual migration script to run against production, unlike §7/§8's `migrate:2026plan`.
- **Set `AUTH_SECRET`** in Vercel's Environment Variables (any long random string) the same way `DATABASE_URL`/`DATABASE_AUTH_TOKEN` are set below. Without it, sessions still work but fall back to a hardcoded dev-only secret — fine for local `npm run dev`, not for production (anyone could forge a session cookie).
- **Audit trail:** every financial/campaign write — adding spend, editing a planned budget, changing a campaign's status, resetting test spend, creating a new campaign, and chatbot-proposed reallocations once confirmed — is recorded to `audit_log` with who did it (from the session cookie), what changed, and when. Visible as a "Recent changes" list on the Campaigns page. Task creation/edits are intentionally not included — the brief's ask was specifically financial changes.

## 6b. The LLM layer — Gemini, used strictly as a query rewriter

Still deterministic at its core (§6 above is unchanged and is always tried first, at zero cost and zero latency). This adds a second pass, used **only** when every pattern in §6 fails to match a question — e.g. the deck's own words pasted back as a question ("flags any channel crossing a threshold"), or any phrasing the regex patterns didn't anticipate.

**The non-negotiable constraint:** the brief warns the chatbot "will be tested by changing data/constraints and re-asking questions" and must answer from *actual* current data, not generic responses. An LLM that computes or states the answer itself risks exactly that failure mode — it could state a stale or hallucinated number. So Gemini's *only* job here (`lib/llm.ts`) is to **rewrite** the question into one of the same canonical phrasings §6's patterns already handle — e.g. "flags any channel crossing a threshold" → rewritten to "what should we do" — which is then re-run through the *exact same* deterministic, SQL-backed function as any other question. The model never sees the database and never outputs a number; if it can't confidently map the question onto a supported capability, it says `unknown`, and the normal honest fallback fires exactly as if this layer didn't exist.

- **Provider:** Google Gemini (`gemini-2.0-flash`), called directly over HTTPS with `fetch` — no SDK, since this was built in an environment with no network access to install a new npm package. Gemini was picked both because the brief explicitly lists "Google AI Studio/Gemini" as a suggested free option, and because its free tier needs no billing setup.
- **Setup:** get a free key at [aistudio.google.com](https://aistudio.google.com) → API keys, then set `GEMINI_API_KEY` in Vercel's Environment Variables (same pattern as `DATABASE_URL`/`AUTH_SECRET`). Without it, `rephraseViaLLM` silently no-ops and the chatbot behaves exactly as it did in §6 — this layer is additive, never a dependency.
- **Failure handling:** any error (missing key, network, rate limit, malformed response) is caught and treated as "no rewrite available," falling through to the normal fallback — a Gemini outage can never crash the chat endpoint or produce a wrong answer, only a slightly less flexible one.
- **Visible in the UI:** when this path fires, the reply's "grounded in:" footer includes "LLM query rewrite (Gemini)," so it's obvious when this layer did the work versus the pure pattern-matcher in §6.

## 7. Setup instructions (local)

Requires Node 18+.

```bash
npm install
npm run seed     # creates data/app.db and loads the historical dataset + starter tasks
npm run dev      # http://localhost:3000
```

`npm run seed` is idempotent — it checks whether campaigns are already loaded and skips re-inserting if so. Delete `data/app.db` to reseed from scratch.

**If you seeded before the Projected Outcome feature existed** (§5a), either delete `data/app.db` and reseed, or run `npm run migrate:2026plan` once — a small idempotent script that adds the 2026 Base/Stretch Case targets and fills `planned_budget_inr` only where it's still unset, so it never overwrites a budget you've already edited.

## 8. Deploying (Vercel + persistent database)

SQLite's local file won't persist across Vercel's serverless invocations, so for the deployed version, point the same client at **Turso** (a free, serverless-friendly SQLite-compatible DB — `@libsql/client` talks to both a local file and a remote Turso DB with zero code changes):

1. Create a free account at turso.tech (or `turso auth signup`), then `turso db create risa-growth-center` and `turso db tokens create risa-growth-center`.
2. In your Vercel project → Settings → Environment Variables, set `DATABASE_URL` (the `libsql://...` URL) and `DATABASE_AUTH_TOKEN`.
3. Run `npm run seed` once locally with those same env vars set (`DATABASE_URL=... DATABASE_AUTH_TOKEN=... npm run seed`) to load the dataset into the remote DB.
4. Push to GitHub, import the repo in Vercel, deploy.
5. If your Turso DB was seeded before §5a existed, run the same env vars with `npm run migrate:2026plan` once against it too (idempotent, additive-only — see §7 above).

Without a Turso DB configured, the deployed app will still run but any writes will be lost on the next cold start — fine for a demo, not for "persistent changes" as the brief requires, hence step 2–3 above.

## 9. Tools used

- Next.js 14 (App Router) + TypeScript — full-stack React, API routes double as the backend.
- `@libsql/client` — SQLite-compatible, works identically against a local file (dev) or Turso (prod); chosen over `better-sqlite3` specifically to avoid native-binary build issues on Vercel's serverless runtime.
- Tailwind CSS — styling.
- Recharts — dashboard charts.
- Google AI Studio / Gemini (`gemini-2.0-flash`) — used only as the chatbot's query-rewrite layer (see §6b); it never computes or states an answer itself.
- No AI website builder (Lovable) or Supabase was used — plain Next.js + libSQL was simpler to reason about for an auditable chatbot.

**How this was built:** the city/challenge choice, the target model and its assumptions, which of the 5 bets to fund vs. cut, the exact thresholds, and every feature added to the product (login + audit trail, live spend editing, the owner dropdown, the Gemini rewrite layer, the dashboard/chatbot bug fixes below) were specified and directed here, then verified against the live, deployed product rather than taken on faith — several of the fixes in this README exist because testing the running app surfaced a real bug (chatbot phrasing gaps, a dashboard threshold check that used one flat number instead of each channel's own ceiling, a missing live way to trigger a threshold breach for testing). Claude (Anthropic) was used as the coding assistant that implemented each of these under that direction.

## 10. Known limitations

- Login is single-tier: all 3 accounts can do everything (no view-only vs. edit-capable role split). Good enough for attribution/audit today; a real deployment would want per-role permissions.
- No password reset/change flow and no rate-limiting on login attempts — acceptable for 3 known team members on a short-lived assignment deployment, not for a public product.
- The chatbot's intent router is pattern-based, not a full NLU model — unusual phrasings may fall through to the "I don't have enough to answer that" fallback rather than a specific answer. This is a deliberate accuracy/flexibility tradeoff (see §6).
- Weekly trend grouping uses SQLite's `strftime('%W')`, which is ISO-week-adjacent but not identical to true ISO 8601 weeks; fine for a within-season trend read, not for cross-year week alignment.
- Bengaluru audience sizing is a state-average-enrollment-based estimate (§1), not a city-specific primary source — AISHE does not publish Bengaluru-only enrollment.
- Venue capacity is an explicit assumption (no data provided) and should be replaced with a real number once a venue is contracted.
- The "Bring-a-Friend" viral bundle idea's 5–10% uplift is a stated planning assumption, not derived from any historical A/B test (none exists in the provided data) — the plan treats it as a stretch-case lever to validate early (see Slide 3 thresholds), not a guaranteed outcome.
