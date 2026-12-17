# DECISIONS

## Frontend: React + TypeScript
React and TypeScript are not alternatives: React is a UI framework typically written in TypeScript. Using React + TS together satisfies all three interview stack requirements (Python backend, TypeScript language, React framework).

## Backend framework: FastAPI
- Async-friendly, pairs cleanly with Playwright.
- Ships OpenAPI docs for easy interviewer review.

## Storage: SQLite
- Zero-config local dev. Schema rebuilt for WhatsApp spec: products, groups, clients, campaigns, schedules, campaign_posts, logs, analytics.

## Frontend tooling: Vite + Tailwind CSS
- Fast to scaffold, small bundle.

## WhatsApp automation: Playwright (headed Chrome)
- Visible Chromium window so the user can see WhatsApp Web in action.
- Persistent user-data-dir session, disabled Blink AutomationControlled, random typing/post delays.
- No cmd shell popup: the desktop shortcut runs `launch-hidden.vbs` → `run.bat`, which builds the frontend and starts the single FastAPI server on :8299. One origin, one database.

## Running it
- End user: Marketing Bot shortcut → builds `frontend/dist`, serves it from FastAPI on `http://127.0.0.1:8299`, opens the browser.
- Dev (optional): `uvicorn --reload` on :8299 + `npm run dev` on :5173 (API base from `.env.development`). The shortcut never uses dev mode.

## WhatsApp business rules (implemented)
- Products: name + link OR image + name OR image + name + link; optional description; category nullable; full edit/update (name, description, link, image, category) and delete without re-creating; status isPosted | isNotPosted | isPending; when every product is posted all are reset to isNotPosted; isPending means "selected by a scheduled campaign, not yet posted" and clears on post; equitable-but-random category rotation; attached images are sent to WhatsApp as an image + caption, not text-only.
- Groups: name + category(nullable) + location(nullable) + n (max posts/day); isPostedProductToday < n else skipped; link nullable; is_my_group marks link sources; is_core marks priority sources and excluded targets for link marketing; failures count disables a group after 100 consecutive failures; enable/disable without deleting.
- Clients/individuals: name + number + category(nullable) + location(nullable) + birthdays(nullable).
- Campaigns: name; product→group(s) OR product→client(s) OR my-group-link→group(s); statuses isPosted | isRunning | isScheduledFor | isBusy; fixed product or auto product (equitable by category); target a single group/client, **one or more selected clients**, or all of them; all-target runs are batched with a cursor and a single run keeps looping the batches until every group/client is covered, so a cycle never stops half-way; rePost allows re-sending an already-posted product; repeatPost is a schedule type (daily / weekly / monthly at a chosen day and time) that keeps running while the app is open; Run now / Run again / Stop / Cancel / Delete; cancel is cooperative and works during a run.
- Scheduling: the **campaign is the source of truth**. Creating or editing a campaign generates its schedule (start + run window); the Schedules page is a read-only reflection with a "Clear schedule" action. Overlapping slots are pushed to the next free slot; a campaign that is due while another is running is moved to the next free slot instead of retrying every few seconds. A manual early run keeps the future scheduled slot.
- Link marketing: sources are only "my groups" that have a link; core groups are prioritised as sources and excluded as targets; links are posted to the campaign's target groups exactly like product posts, with the same daily caps and batch cursor.

## Anti-detection
- Persistent user-data-dir session, disabled Blink AutomationControlled, random typing/post delays.

## Multi-workspace / multi-account scoping
- One dashboard, one FastAPI process and one SQLite database still. A workspace
  groups accounts; every owned table carries `workspace_id` + `account_id`.
- The active scope comes from `X-Workspace-Id` / `X-Account-Id` headers (or query
  params), resolved by middleware into a contextvar. Missing headers default to
  account #1, and legacy NULL scope columns are treated as the default account at
  read time, so existing data and tests keep working.
- Per-account isolation is enforced in SQL, not just the UI: cross-scope edits and
  lookups return 404. Campaign claiming is per account, so different accounts can
  run at the same time; one account still runs one campaign at a time.
- WhatsApp keeps the Playwright runner with one browser profile per account.
  Instagram/Facebook/LinkedIn/X use an adapter seam. `auth_mode == "mock"` (DEMO)
  always selects the offline mock adapter, which needs no credentials and never
  launches a browser; this includes WhatsApp DEMO accounts.
- Workspace templates snapshot products or campaigns and clone independent rows
  into another account in the same workspace. DEMO -> OAuth only changes
  `auth_mode`/`credentials_ref`; products, campaigns and history are untouched.

## Deferred (not now)
- Real Graph/LinkedIn/X publishing clients (the adapter seam and mock path are in
  place; OAuth Meta fails safely until a client is configured).
- Auth, multi-user permissions, deployment, billing.

## Canonical publishing targets (2026-12-07)
- One physical destination store: `targets` plus `target_collections` and their
  campaign link tables. `groups`, `platform_targets`, `group_batches`,
  `group_batch_members` and `campaign_group_batches` are read-only compatibility
  views, not separate stores.
- WhatsApp groups keep their original ids 1:1 in `targets`, so existing posts,
  run targets, events and history remain valid. Legacy column names (`n`,
  `isPostedProductToday`, `is_my_group`, `is_core`, `failures`, `is_silenced`)
  stay on the canonical table to keep the runner small and compatible.
- Targets are owned by an account/workspace and are never shared. Clients remain
  separate DM recipients. The UI has one Targets page with platform/kind/status
  filters and one collection editor; Accounts only links to it.
- Campaigns store selected target ids in `campaign_targets` and selected
  collections in `campaign_target_collections`. Legacy scopes `single` and
  `batch` are accepted as aliases for `selected` and `collection`.
- Startup group seeding is limited to the default account and empty demo
  accounts. Seeding every account copied PSE's marketing groups into unrelated
  live accounts such as CSE; live non-default accounts now start empty until
  the user adds targets.
- The live catalog moved to PSE workspace #3. Account #1 keeps its id, WhatsApp
  session and metadata; only its label and workspace changed.
