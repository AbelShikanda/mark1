# Marketing Bot

WhatsApp marketing automation bot built with Python + Playwright, served through a
FastAPI backend that also serves the React + TypeScript dashboard from the same origin.

## Stack
- **Backend:** Python 3.12+, FastAPI, Playwright (headed Chromium), pydantic, SQLite, python-dotenv
- **Frontend:** React, TypeScript, Vite, Tailwind CSS, axios
- **Clients & release automation:** installable PWA (web manifest + service worker), hidden Windows launcher and desktop shortcut, manual update checks, semantic-release + GitHub Actions

## Product tour & screenshots

[![Marketing Bot Overview in the Midnight theme](site/screenshots/overview-dark.png)](https://abelshikanda.github.io/mark1/)

**[Open the Marketing Bot product tour →](https://abelshikanda.github.io/mark1/)**

The GitHub Pages site is a static product tour for clients, not a hosted copy of
the dashboard. The real app runs on your computer because it needs Python, SQLite
and the Playwright-managed WhatsApp browser session. Pages shows sanitized
screenshots rendered from the real interface with illustrative sample workspace
data, a client walkthrough, install/update notes and the latest GitHub Release.
The Pages workflow rebuilds the screenshots and redeploys the site on pushes
to `main`.

## Run it (what the end user sees)

Double-click the **Marketing Bot** desktop shortcut, or run:

```bat
run.bat
```

That is the single production-style runtime:

1. builds the current frontend into `frontend/dist`
2. starts FastAPI on `http://127.0.0.1:8299`
3. serves the API, the dashboard and uploaded media from that one origin
4. opens the browser

One app, one origin, one database: `data/marketing.db` (path is shown by `/health`).

Clicking **Marketing Bot** again while the app is already running opens another browser
tab; it does not start a second server. If a launch is still building, a second click
waits for that server instead of starting a duplicate build.

To stop the app, either:

- double-click `stop.bat` in the project folder, or
- open Task Manager → **Details**, find `python.exe` with `main.py` in its command line
  (the one under `backend\venv\Scripts`), right-click → **End process tree**.

Launcher activity goes to `run.log`; the server's own output goes to `backend.log`
(both are ignored by git).

**Default landing page:** the dashboard now opens on **Overview**, a live command
centre built only from the backend's real `/live/db`, `/analytics`, `/products`,
`/targets`, `/campaigns`, `/schedules`, `/clients`, `/feedback`, `/logs` and
`/version` responses. It shows the active or latest run, workspace/connection/version
pills, counts taken from those endpoints, upcoming schedules, newest run events and
items that need attention. Sidebar navigation updates a hash (`/#live`,
`/#campaigns`, `/#settings`, …), so refreshes and PWA shortcuts land on the same
page. If an endpoint is unreachable, the affected section says so instead of showing
placeholder numbers.

## Install as an app (PWA & desktop shortcut)

- **In-app install prompt:** while the app is not already running in standalone mode,
  the sidebar has an **Install app** button and **Overview → Install app** / **Settings
  → Install as an app** show platform-specific guidance. Chromium browsers trigger
  their native install prompt; iOS/iPadOS users are told to use Share → Add to Home
  Screen.
- **What you get:** an installed Marketing Bot window with its own taskbar/desktop
  entry, mobile-friendly layout, responsive mobile drawer and the selected theme.
  The manifest (`frontend/public/manifest.webmanifest`) declares standalone display,
  icons and shortcuts to Overview, Live, Campaigns and Schedules.
- **Windows desktop shortcut without the browser prompt:** run:

  ```bat
  create-desktop-shortcut.bat
  ```

  This calls `scripts/create-desktop-shortcut.ps1` and creates (or refreshes) a
  **Marketing Bot** shortcut on the current user's Desktop. It points at
  `launch-hidden.vbs` via `wscript.exe`, so the server starts without a console
  window and repeated clicks reuse the running server. The install card keeps
  offering setup until the app is installed on that device; nothing is installed
  silently.
- **Service worker behaviour:** `frontend/public/sw.js` pre-caches only the static
  app shell, icons and built assets. API responses, uploads, SQLite data and WhatsApp
  session files are never cached; cross-origin requests bypass it. Vite stamps each
  build into the worker so a fresh shell is detected, but a waiting worker only
  activates when the user chooses **Reload to update** in the in-app toast. Dismissing
  it (**Later**) leaves the current page and any running work alone.

## Development (optional)

The shortcut **never** uses the dev server — it always shows the built app.
For hot-reload work, start the two dev processes manually:

```bash
# terminal 1
cd backend
.\venv\Scripts\python.exe -m uvicorn main:app --reload --host 127.0.0.1 --port 8299

# terminal 2
cd frontend
npm run dev
```

Dev uses `frontend/.env.development` (`VITE_API_BASE=http://localhost:8299`) and opens
`http://localhost:5173`. Production builds are same-origin and need no API base.

## First-time setup

```bash
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
playwright install chromium

cd ..\frontend
npm install

# optional: root release tooling (semantic-release) and dry-run helper
cd ..
npm ci
```

## Workspaces, accounts and targets

One dashboard, one FastAPI process and one SQLite database. A **workspace** groups
**accounts** (publishing destinations); every owned row carries `workspace_id` and
`account_id`. The active scope comes from the `X-Workspace-Id` / `X-Account-Id`
headers (or query params). Missing headers default to account #1, and legacy NULL
scope columns are treated as the default account at read time.

- **Accounts** sits above **Market** in the sidebar and is only for creating,
  switching and configuring workspaces/accounts.
- **Targets** is the single place to manage publishing destinations. It supports
  platform / kind / status filters, silenced targets and reusable collections.
- Targets belong to exactly one account/workspace and are never shared. Clients are
  separate DM recipients and are not publishing targets.
- The canonical tables are `targets`, `target_collections`,
  `target_collection_members`, `campaign_targets` and
  `campaign_target_collections`. The older `groups`, `platform_targets`,
  `group_batches`, `group_batch_members` and `campaign_group_batches` names are
  read-compatible views; writes always go to the canonical tables.
- WhatsApp groups keep their original ids in `targets`, so existing posts, run
  targets, events and history remain valid. Legacy columns (`n`,
  `isPostedProductToday`, `is_my_group`, `is_core`, `failures`, `is_silenced`)
  remain for runner compatibility.
- The live catalog lives in the **PSE** workspace (#3). Account #1 is named
  `PrintShopELd` and keeps its original id, WhatsApp session and metadata.
  `Custom Software Engineering` remains a separate account in workspace #2.

## Seeding groups

Drop the original `target_groups.py` into `backend/` (it may expose `CORE_GROUPS`,
`MARKETING_GROUPS`, `GROUP_CATEGORIES` and optionally `GROUP_LINKS`), then either:

- restart the app — the default account (and empty demo accounts) are seeded
  automatically; live non-default accounts are never populated silently;
- run `.\venv\Scripts\python.exe seed_groups.py` from `backend/`;
- upload a JSON seed file from the Targets page (or `POST /admin/seed-groups/upload`).

The supplied reference copy is also picked up from `backend/adopt/target_groups.py`
when no file exists directly in `backend/`. The current seed has 51 core and 338
marketing entries, giving 367 unique groups after case-insensitive dedupe.

Alternatively, save `data/groups_seed.json`:

```json
{
  "core": ["My Group A", {"name": "My Group B", "link": "https://chat.whatsapp.com/..."}],
  "marketing": ["Target Group 1", "Target Group 2"],
  "categories": {"business": ["Target Group 1"], "property": ["Target Group 2"]},
  "links": {"My Group A": "https://chat.whatsapp.com/..."}
}
```

The seeder removes duplicates case-insensitively (core wins), fills region from the
group name or an explicit `region`, classifies the topic, sets `n = 1`, and marks core
groups as both core and "my groups". Existing UI edits are never overwritten; only
empty fields are filled.

## Seeding products

The default catalog is `backend/seed_data/products.json`, a 186-row snapshot of the
live catalog (names, captions, categories, status and timestamps). Import it from the
Products page with **Seed products**, or:

```bash
cd backend
.\venv\Scripts\python.exe seed_products.py            # import
.\venv\Scripts\python.exe seed_products.py --dry-run  # report only
```

The older adoption exports in `backend/adopt/products/` (`wa_products.json`,
`instagram_posts.json`, `linkedin_posts.json`) are local/adoption files and are
ignored by git. Pass them explicitly when you need that legacy import:

```bash
.\venv\Scripts\python.exe seed_products.py ..\backend\adopt\products
```

Options:

- `--preserve-status` — keep source status for Instagram items (by default Instagram
  items are imported as **Not posted**, because "posted" there means Instagram, not
  WhatsApp).
- `--all-pending` — import every product as **Not posted**, including WhatsApp
  products the source marks as posted.
- `path ...` — JSON files or folders to read instead of the default catalog.

Mapping: `link` is the source URL, WhatsApp names keep `product_name` verbatim,
Instagram items are named `Instagram Reel <id>` / `Instagram Post <id>`, category
is `whatsapp` or `instagram`, and `media_url` stays empty. WhatsApp `posted`
items get `posted_at`/`last_posted_at` from the source date and time.
`description` is only filled from a non-empty caption. Scheduling fields are
ignored; campaigns own scheduling.

Seeding is idempotent: products are matched by exact link/name (no URL
normalisation), existing rows are never overwritten or deleted, and only blank
name/description/category/media-url fields are filled. Invalid/non-http links are
skipped with a warning. The API equivalent is `POST /admin/seed-products` (optional
query flags `dry_run`, `preserve_status`, `all_pending`). Nothing is seeded
automatically at startup, so products deleted in the UI stay deleted.

## Campaigns

- Kinds: product → target(s), product → client(s), or my-group link → target(s).
- A campaign can select one target, several selected targets, one or more reusable
  **target collections**, or every active target. Legacy scopes `single` / `batch`
  are accepted as aliases for `selected` / `collection`.
- Target collections are named, reusable presets managed on the Targets page. A
  collection is a live link, not a snapshot: every campaign that selects it resolves
  the current members at run time, so editing a collection changes all campaigns
  that use it on their next run. A collection may be selected by several campaigns;
  duplicate targets are counted once, and inactive, silenced or currently capped
  targets are filtered out at run time.
- All-target and collection campaigns post in batches of `batch_size` and keep
  looping inside the same run until the whole cycle is covered; the cursor resets
  only at cycle end, so nobody is skipped or repeated early. `BATCH_PAUSE_SECONDS`
  (default 5) paces the gaps between batches.
- Link marketing uses only "my groups" that have a link; core groups are prioritised
  as sources and excluded as targets. Links are posted exactly like product posts,
  with the same daily caps and batch cursor.
- Repeat daily / weekly / monthly at a chosen day and time. Busy slots push forward to
  the next free slot; a manual early run keeps the scheduled slot. Cancel works while a
  run is in progress.

## Manual update checks

Update notifications are deliberately manual-only: nothing downloads, installs or
restarts automatically.

- **Version source:** `backend/VERSION` is read by `backend/app_version.py` and used
  by FastAPI, `/version` and `/updates/check`. The current release baseline is
  `0.1.0`, kept in sync with the root and frontend packages.
- **Backend check:** `GET /updates/check` asks GitHub Releases for the latest
  published release of `AbelShikanda/mark1`, compares semantic versions and caches
  the answer for 10 minutes. The response includes `current_version`,
  `latest_version`, `update_available`, `release_name`, `release_url`,
  `published_at`, `notes`, `checked_at` and a `status` of `ok`, `no_releases` or
  `unavailable`. Set `MARKETING_BOT_GITHUB_TOKEN` (or `GITHUB_TOKEN`) to raise GitHub
  API rate limits; only release metadata is requested and no workspace data is sent.
- **Where clients see it:** the **bell** in the sidebar checks `/updates/check` and
  shows a dot when a newer release exists, with a summary, release notes and a
  **View release** link. **Settings → App updates** shows the running and latest
  versions, release notes, a manual **Check now** button and the same link. A new
  release is a notice, never an automatic upgrade — open the release and update when
  you choose to.

## Release automation & GitHub Pages workflows

- **Semantic Release:** `.releaserc.json` configures semantic-release with
  commit-analyzer, release-notes-generator, changelog, exec, git and github plugins.
  `.github/workflows/release.yml` runs `npm run release` on pushes to `main` (and
  `workflow_dispatch`). It needs Node 20.8.1+ (CI uses Node 22), the root
  `package-lock.json`, and `GITHUB_TOKEN` with `contents`/`issues`/`pull-requests`
  write permission. Write conventional commits (`feat:`, `fix:`, `perf:`,
  `BREAKING CHANGE:`) so a release is proposed. During prepare,
  `scripts/sync-version.mjs <version>` updates `package.json`, `package-lock.json`,
  `frontend/package.json`, `frontend/package-lock.json` and `backend/VERSION`;
  semantic-release then updates `CHANGELOG.md`, commits the release, tags
  `v<version>` and publishes the GitHub Release. If `main` is protected, allow the
  Actions bot to push the release commit or supply a suitable token. The release
  commit carries `[skip ci]` so it does not trigger another release.
- **GitHub Pages:** `.github/workflows/pages.yml` runs on pushes to `main` and on
  `workflow_dispatch`. It builds `frontend/`, installs Playwright Chromium from
  `scripts/requirements-showcase.txt`, serves `frontend/dist` locally and runs
  `scripts/capture_showcase.py` to regenerate `site/screenshots/` from mocked API
  fixtures (so published images never contain real groups, clients, messages or
  totals). It then uploads `site/` with `actions/upload-pages-artifact` and deploys
  with `actions/deploy-pages`. In the repository settings, set **Pages → Build and
  deployment → Source** to **GitHub Actions**. The showcase is a static site in
  `site/`: update the tour copy there when features change.
- **Local showcase check:** use the same capture script after a frontend build:

  ```powershell
  backend\venv\Scripts\python.exe -m http.server 4173 --bind 127.0.0.1 --directory frontend\dist
  # in another terminal
  backend\venv\Scripts\python.exe scripts\capture_showcase.py --base-url http://127.0.0.1:4173 --out site\screenshots
  ```

  Pages tour: <https://abelshikanda.github.io/mark1/>

## API

`http://127.0.0.1:8299/docs` while the server is running.

Core routes: `/health`, `/version`, `/scope`, `/workspaces`, `/accounts`,
`/workspace-templates`, `/products`, `/targets`, `/target-collections`, `/clients`,
`/group-batches` (legacy alias for target collections), `/campaigns`, `/schedules`,
`/analytics`, `/logs`, `/upload` (+ `/uploads/*`), `/admin/seed-groups`
(+ `/admin/seed-groups/upload`), `/admin/seed-products`, `/updates/check`,
`/live/db` and `/live/connection`.

Legacy routes `/groups`, `/group-batches` and `/platform-targets` remain available
for compatibility and write to the canonical target tables.

## Disclaimer
For educational purposes only. Comply with WhatsApp's Terms of Service. Use a test WhatsApp account, never your primary number.
