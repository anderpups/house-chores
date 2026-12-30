# AGENTS.md — House Chores

Comprehensive engineering guide for AI coding agents working in this repository.

---

## 1. Project Overview & Domain Model

**House Chores** is a two-person household chore tracker with:
- **Smart Chore Suggestions** filtered by available time budget, ranked by relative overdue urgency and turn-taking fairness.
- **Symmetric Match-Up Pairings** that surface due companion chores as optional add-ons (e.g., `Wash Dogs` + `Brush Dogs` + `Cut Dog Nails`, `Wash Sheets` + `Rotate Mattress`).
- **Cleaner Visit Support** allowing per-chore opt-in (`doneByCleaner`) and one-flow bulk completion when the cleaner visits, attributed distinctly to `"Cleaner"` so household member stats and turn-taking stay accurate.
- **Completion History & Analytics** with chronological audit logs, atomic undo (single and batch), and time-range household statistics.
- **PWA & Dark Mode** with install prompt support, class-based light/dark theming, and offline app-shell caching.

The application deploys as a **single Cloudflare Worker** (`wrangler.jsonc`) that serves the built React SPA (`./dist`) via Cloudflare Static Assets and handles all `/api/*` requests (`run_worker_first: ["/api/*"]`) backed by **Cloudflare D1 (SQLite)**.

> **Important Documentation Note (`README.md` vs. Code):**
> `README.md` still references the original Cloudflare Access (`TEAM_DOMAIN` / `POLICY_AUD`) authentication flow from the initial commit. Authentication was replaced in commit `fd6a4f8` with built-in shared household credentials (`AUTH_USERNAME`, `AUTH_PASSWORD`, optional `AUTH_SECRET`) using HMAC-SHA256 signed, 400-day sliding `HttpOnly` session cookies (`worker/middleware/auth.ts`). **Always treat the code and this `AGENTS.md` as authoritative.**

---

## 2. Tech Stack & Runtime Environment

### Frontend
- **React 19** (`react`, `react-dom`) + **TypeScript 5.9**
- **Vite 7** (`@vitejs/plugin-react`)
- **Tailwind CSS v4** (`@tailwindcss/vite`) with class-based dark mode (`@custom-variant dark (&:where(.dark, .dark *));` in `src/index.css`)
- **Icons**: `lucide-react`
- **PWA**: Hand-written service worker (`public/sw.js`), web manifest (`public/manifest.webmanifest`), Cloudflare Pages/Assets headers (`public/_headers`), and `usePwaInstall` hook

### Backend
- **Cloudflare Workers** (`compatibility_date: "2026-12-06"`, `compatibility_flags: ["nodejs_compat"]`, `upload_source_maps: true`)
- **Hono v4** (`worker/app.ts`) mounted by `worker/index.ts`
- **Cloudflare D1** (SQLite) bound as `env.DB` (`database_name: "chore-tracker-db"`, `migrations_dir: "migrations"`)
- **Observability**: Structured JSON request/error logging (`observability.logs.head_sampling_rate: 1`) and tracing (`observability.traces.head_sampling_rate: 0.1`) enabled in `wrangler.jsonc`

### Local Development & Testing Bridge
- **Local Dev (`npm run dev`)**: Custom Vite plugin `localCloudflareWorkerApiPlugin` in `vite.config.ts` intercepts `/api/*`, SSR-loads `/worker/app.ts`, injects a local SQLite D1 adapter backed by `.wrangler/local-d1.sqlite`, and reads `.dev.vars` (defaulting to `household` / `chores` when absent).
- **Automated Tests (`npm test`)**: **Vitest 5** runs directly against `worker/app.ts` using `createLocalD1Database(":memory:")` from `scripts/local-d1.ts` (built on Node's built-in `node:sqlite` `DatabaseSync`), requiring no Wrangler dev server.

---

## 3. Repository Directory & File Map

```text
.
├── AGENTS.md                           # This guide
├── README.md                           # User-facing overview (auth section outdated; see §1 & §6)
├── index.html                          # SPA shell, PWA meta tags, anti-FOUC dark-mode inline script
├── package.json                        # Scripts & dependencies
├── wrangler.jsonc                      # Cloudflare Worker, D1 binding, Static Assets & observability config
├── worker-configuration.d.ts           # Generated Env & Cloudflare types (`npm run cf-typegen`)
├── .dev.vars.example                   # Template for local AUTH_USERNAME / AUTH_PASSWORD / AUTH_SECRET
├── tsconfig.json                       # Project references (app + worker)
├── tsconfig.app.json                   # Frontend TS config (`src/`, DOM libs, strict)
├── tsconfig.worker.json                # Worker TS config (`worker/`, `src/shared/`, workers-types, NO DOM)
├── vite.config.ts                      # Vite config + local Cloudflare Worker `/api/*` middleware
├── vitest.config.ts                    # Vitest runner config (`test/**/*.test.ts`)
│
├── migrations/
│   ├── 0001_initial_schema.sql         # Base tables: app_meta, users, chores, chore_pairings, completions
│   ├── 0002_seed_chores.sql            # 52 initial chores, 3 initial pairings, seeded_v1 flag
│   └── 0003_cleaner_support.sql        # Cleaner columns on chores & completions
│
├── worker/
│   ├── index.ts                        # Cloudflare Worker ExportedHandler entrypoint delegating to app.fetch
│   ├── app.ts                          # Hono API routes, validation, D1 queries, batch transactions
│   ├── db/
│   │   └── seed.ts                     # INITIAL_CHORES, INITIAL_PAIRINGS, SCHEMA_STATEMENTS, ensureDatabaseInitialized()
│   └── middleware/
│       └── auth.ts                     # Shared login credentials, HMAC session tokens, cookies, default users
│
├── scripts/
│   └── local-d1.ts                     # Node `node:sqlite` D1Database shim for Vite dev & Vitest
│
├── src/
│   ├── main.tsx                        # React entrypoint + service worker registration
│   ├── index.css                       # Tailwind v4 import, dark variant, Inter font stack
│   ├── App.tsx                         # Top-level app shell, bootstrap state, tabs, header, toasts, modals
│   ├── api/
│   │   └── client.ts                   # Typed fetch wrapper, ApiError, active-user localStorage helpers
│   ├── shared/                         # PURE runtime-agnostic TS shared by browser & Worker (NO DOM/Worker globals)
│   │   ├── types.ts                    # Shared domain interfaces & API input/response contracts
│   │   ├── scheduling.ts               # Next-due calendar math, suggestion scoring, All Chores search/filter/sort
│   │   └── stats.ts                    # Date-range filtering, activity buckets, contributor & health stats
│   ├── hooks/
│   │   ├── useTheme.ts                 # Light/dark toggle synced with localStorage & <meta name="theme-color">
│   │   └── usePwaInstall.ts            # `beforeinstallprompt` / standalone PWA detection
│   └── components/
│       ├── LoginScreen.tsx             # Shared credential sign-in & 503 setup/connection error screens
│       ├── SuggestView.tsx             # Time-budget suggestion hero card and paired add-ons
│       ├── ChoresListView.tsx          # Search/filter/sort list, 1-click Cleaner checkbox, quick check-off & delete
│       ├── ChoreEditorModal.tsx        # Create/Edit chore, cleaner toggle, pairings manager, history override, delete
│       ├── CleanerVisitModal.tsx       # Bulk cleaner visit confirmation, per-visit unchecking, date picker
│       ├── AttributionSelector.tsx     # Reusable completer picker (household users, Both of us, Cleaner)
│       ├── HouseholdModal.tsx          # Edit household member display names & avatar badge colors
│       ├── HistoryView.tsx             # Chronological completion log with undo + Stats sub-view switcher
│       └── HistoryStatsView.tsx        # KPIs, stacked contributor share bar, time-series & weekday charts
│
├── public/
│   ├── sw.js                           # Service worker (network-first nav, cache-first /assets, never caches /api)
│   ├── manifest.webmanifest            # PWA manifest
│   ├── _headers                        # Static asset headers
│   └── favicon.svg, apple-touch-icon.png, icons/
│
└── test/
    ├── api.test.ts                     # Worker API + D1 integration, auth, CRUD, pairings, cleaner, batch undo, v1 upgrade
    ├── scheduling.test.ts              # Calendar math, scoring, turn-taking, pairings, filtering/sorting
    └── stats.test.ts                   # Stats aggregation, ranges, contributors (including Cleaner), health
```

---

## 4. Development Commands & TypeScript Boundaries

### Common Commands
| Command | Purpose |
| --- | --- |
| `npm run dev` | Start Vite dev server with embedded local Worker API + `.wrangler/local-d1.sqlite` |
| `npm test` | Run all Vitest test suites (`vitest run`) |
| `npm run build` | Typecheck both TS projects (`tsc -b`) and build production SPA bundle (`vite build`) |
| `npm run preview` | Build and preview static assets locally |
| `npm run cf-typegen` | Regenerate `worker-configuration.d.ts` from `wrangler.jsonc` + `.dev.vars.example` |
| `npm run db:migrate:local` | Apply `migrations/*.sql` to local Wrangler D1 |
| `npm run db:migrate:remote` | Apply `migrations/*.sql` to remote production D1 |
| `npm run deploy` | Run `npm run build && wrangler deploy` |

### Strict Dual-TSConfig Boundary
- `tsconfig.app.json` compiles `src/` with `DOM` and `DOM.Iterable` libs.
- `tsconfig.worker.json` compiles `worker/`, `src/shared/`, and `worker-configuration.d.ts` with `@cloudflare/workers-types` and **no DOM libs**.
- Both configs enforce `strict: true`, `noUnusedLocals: true`, `noUnusedParameters: true`, and `noFallthroughCasesInSwitch: true`.
- **Rule**: Everything in `src/shared/` (`types.ts`, `scheduling.ts`, `stats.ts`) MUST stay pure, runtime-agnostic TypeScript—never reference `window`, `document`, `localStorage`, `D1Database`, or `Env` there.
- **Note on `test/`**: `tsc -b` checks `src/` and `worker/` (not `test/`). Keep test fixtures (`makeChore`, `CompletionRecord`, etc.) strictly aligned with `src/shared/types.ts` whenever shared types change.
- **Bindings**: Whenever bindings or variables change in `wrangler.jsonc` or `.dev.vars.example`, run `npm run cf-typegen` to keep `worker-configuration.d.ts` in sync.

---

## 5. Database Schema, Invariants & Dual-Path Migration Protocol

### Tables & Constraints

1. **`app_meta`**
   - `key TEXT PRIMARY KEY`, `value TEXT NOT NULL`
   - Tracks `('seeded_v1', 'true')` to prevent re-seeding after initial setup.

2. **`users`**
   - `id TEXT PRIMARY KEY` (UUID)
   - `email TEXT NOT NULL UNIQUE`
   - `display_name TEXT NOT NULL`
   - `avatar_color TEXT NOT NULL DEFAULT '#0d9488'`
   - `name_confirmed INTEGER NOT NULL DEFAULT 0`
   - `created_at TEXT NOT NULL` (ISO-8601)

3. **`chores`**
   - `id TEXT PRIMARY KEY` (slug for seeded chores; UUID for user-created chores)
   - `name TEXT NOT NULL`, `description TEXT NOT NULL DEFAULT ''`
   - `duration_minutes INTEGER NOT NULL CHECK (duration_minutes > 0)`
   - `is_full_day INTEGER NOT NULL DEFAULT 0 CHECK (is_full_day IN (0, 1))`
   - `frequency_value INTEGER NOT NULL CHECK (frequency_value > 0)`
   - `frequency_unit TEXT NOT NULL CHECK (frequency_unit IN ('days', 'weeks', 'months', 'years'))`
   - `last_completed_at TEXT` (nullable ISO-8601)
   - `last_completed_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL`
   - `last_completed_by_both INTEGER NOT NULL DEFAULT 0 CHECK (last_completed_by_both IN (0, 1))`
   - `last_completed_by_cleaner INTEGER NOT NULL DEFAULT 0 CHECK (last_completed_by_cleaner IN (0, 1))`
   - `done_by_cleaner INTEGER NOT NULL DEFAULT 0 CHECK (done_by_cleaner IN (0, 1))`
   - `next_due_at TEXT` (nullable ISO-8601; indexed via `idx_chores_next_due_at`)
   - `created_at TEXT NOT NULL`, `updated_at TEXT NOT NULL`

4. **`chore_pairings`**
   - `chore_a_id TEXT NOT NULL REFERENCES chores(id) ON DELETE CASCADE`
   - `chore_b_id TEXT NOT NULL REFERENCES chores(id) ON DELETE CASCADE`
   - `PRIMARY KEY (chore_a_id, chore_b_id)`, `CHECK (chore_a_id < chore_b_id)`
   - Indexed via `idx_chore_pairings_b ON chore_pairings(chore_b_id)`.
   - **Invariant**: Every pairing edge MUST be normalized with `normalizePairEdge(id1, id2)` (`worker/db/seed.ts`) so `chore_a_id < chore_b_id` before insert or delete.

5. **`completions`**
   - `id TEXT PRIMARY KEY` (UUID)
   - `chore_id TEXT NOT NULL REFERENCES chores(id) ON DELETE CASCADE`
   - `completed_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL`
   - `completed_by_both INTEGER NOT NULL DEFAULT 0 CHECK (completed_by_both IN (0, 1))`
   - `completed_by_cleaner INTEGER NOT NULL DEFAULT 0 CHECK (completed_by_cleaner IN (0, 1))`
   - `completed_at TEXT NOT NULL`
   - Undo snapshot columns: `prev_last_completed_at TEXT`, `prev_last_completed_by_user_id TEXT`, `prev_last_completed_by_both INTEGER NOT NULL DEFAULT 0`, `prev_last_completed_by_cleaner INTEGER NOT NULL DEFAULT 0`, `prev_next_due_at TEXT`
   - Indexed via `idx_completions_completed_at (completed_at DESC)` and `idx_completions_chore_id (chore_id, completed_at DESC)`.

### CRITICAL: Mandatory 3-Place Schema Change Protocol
Production deployments via GitHub / Cloudflare Workers Builds run `npx wrangler deploy` **without** running `wrangler d1 migrations apply`. Instead, `worker/app.ts` calls `await ensureDatabaseInitialized(c.env.DB)` on every `/api/*` request (memoized per `D1Database` reference via `initializedDatabases = new WeakSet<object>()`).

Whenever you add or alter columns/tables, you **MUST** update all three places:
1. **Add a sequential migration file**: `migrations/000N_<name>.sql` for CLI migration workflows (`db:migrate:local` / `db:migrate:remote`).
2. **Update `SCHEMA_STATEMENTS`** in `worker/db/seed.ts` so fresh databases (`:memory:` in Vitest or brand-new deployments) create the full schema immediately.
3. **Add idempotent runtime upgrade logic** in `ensureDatabaseInitialized(db)` in `worker/db/seed.ts` using `PRAGMA table_info(<table>)` and conditional `ALTER TABLE ... ADD COLUMN ...` statements:
   - Always supply a constant non-NULL `DEFAULT` for `NOT NULL` columns added via `ALTER TABLE`.
   - Omit `CHECK (...)` constraints inside `ALTER TABLE ADD COLUMN` statements for maximum SQLite compatibility across D1 and `node:sqlite`.
4. **Add a migration test** in `test/api.test.ts` that initializes an in-memory DB from `migrations/0001_initial_schema.sql` + `migrations/0002_seed_chores.sql` and verifies the Worker upgrades it automatically on first request.

### D1 Limits & Local Shim Rules
- **100 bound parameters per SQL query limit (Cloudflare D1)**: Never interpolate an unbounded list of IDs into `WHERE id IN (?, ?, ...)`. Always chunk variable-length `IN (...)` queries into slices of **50** (see `POST /api/completions` and `POST /api/completions/undo` in `worker/app.ts`).
- **Atomic multi-statement writes**: Always group multi-row or multi-table mutations in `await c.env.DB.batch(statements)` (executed inside `BEGIN IMMEDIATE` / `COMMIT` in `scripts/local-d1.ts` and as an atomic transaction in D1).
- **`scripts/local-d1.ts` caveat**: `LocalD1PreparedStatement` classifies result-returning queries via `/^\s*(SELECT|PRAGMA|WITH)\b/i`. Avoid `INSERT/UPDATE/DELETE ... RETURNING` unless you also update `scripts/local-d1.ts`; prefer reloading state via `loadAllChoresWithPairings(db)` after writes.

---

## 6. Authentication, Sessions & Household Identity

Implemented in `worker/middleware/auth.ts`:
- **Environment Secrets (`Env`)**:
  - `AUTH_USERNAME` (matched case-insensitively)
  - `AUTH_PASSWORD` (matched case-sensitively)
  - `AUTH_SECRET` (optional; defaults to `${username}\0${password}\0chore-tracker-v1`, so changing `AUTH_PASSWORD` automatically invalidates existing sessions)
- **Failure Codes**:
  - `503 AUTH_SETUP_REQUIRED` when `AUTH_USERNAME` or `AUTH_PASSWORD` is missing/blank.
  - `401 UNAUTHORIZED` when the session cookie is missing or invalid.
  - `401 INVALID_CREDENTIALS` on failed login.
- **Cryptography & Cookies**:
  - Credentials and signatures are compared in constant time via SHA-256 digest XOR (`timingSafeEqualStrings`).
  - Tokens use Web Crypto HMAC-SHA256 in format `v1.<timestamp>.<base64url_sig>`.
  - Cookie name: `chore_tracker_session`, `Path=/`, `HttpOnly`, `SameSite=Lax`, `Max-Age=34560000` (400 days), plus `Secure` when `x-forwarded-proto` is `https` or request URL protocol is `https:`.
  - `GET /api/bootstrap` re-issues `Set-Cookie` to keep the session sliding indefinitely.
- **Household Users**:
  - `ensureDefaultHouseholdUsers(db)` guarantees at least 2 rows in `users` (`Partner 1` `#0f766e`, `Partner 2` `#c2410c`, `name_confirmed = 0`).
  - On bootstrap, if every user has `!nameConfirmed`, `App.tsx` opens `HouseholdModal` in first-login welcome mode.
  - Which household member is active on the current browser/device is stored client-side in `localStorage["chore_tracker_active_user_id"]` (`src/api/client.ts`).

---

## 7. API Reference (`worker/app.ts` & `src/api/client.ts`)

All endpoints except `POST /api/auth/login` and `POST /api/auth/logout` require a valid `chore_tracker_session` cookie.

| Method & Path | Purpose | Request Body | Response |
| --- | --- | --- | --- |
| `POST /api/auth/login` | Sign in with shared credentials | `{ username, password }` | `200 { ok: true }` + `Set-Cookie` |
| `POST /api/auth/logout` | Clear session cookie | — | `200 { ok: true }` + cleared cookie |
| `GET /api/bootstrap` | Load users & all chores (with pairings); refreshes cookie | — | `200 { users, chores }` |
| `PATCH /api/users/:id` | Update display name (1–50 chars) & hex `avatarColor`; sets `name_confirmed = 1` | `{ displayName, avatarColor? }` | `200 { users }` |
| `POST /api/chores` | Create chore, optional pairings & `initialLastCompleted` | `CreateChoreInput` | `201 { chore, chores }` |
| `PUT /api/chores/:id` | Update chore fields, pairings, and `lastCompletedOverride` (`keep` / `reset` / `set`) | `UpdateChoreInput` | `200 { chore, chores }` |
| `PATCH /api/chores/:id/cleaner` | Fast 1-click toggle of `done_by_cleaner` | `{ doneByCleaner: boolean }` | `200 { chore, chores }` |
| `POST /api/chores/:id/pairings` | Add symmetric pairing edge | `{ targetChoreId }` | `200 { chores }` |
| `DELETE /api/chores/:id/pairings/:targetId` | Remove symmetric pairing edge | — | `200 { chores }` |
| `DELETE /api/chores/:id` | Delete chore + cascade pairings & completions | — | `200 { chores }` |
| `POST /api/completions` | Complete 1+ chores with attribution (`user`, `both`, or `cleaner`) & optional `completedAt` | `CompleteChoresInput` | `201 { completionIds, chores }` |
| `GET /api/completions?limit=N` | List recent completions (default 5000, max 10000) with `canUndo` flag | — | `200 { completions }` |
| `POST /api/completions/undo` | Atomically undo a batch of completions in one D1 batch | `{ completionIds: string[] }` | `200 { chores }` |
| `POST /api/completions/:id/undo` | Undo a single completion (must be latest for its chore) | — | `200 { chores }` |

### Key Validation & Domain Invariants
- **Chore field validation (`validateChoreFields`)**:
  - `name`: required, trimmed, 1–140 chars.
  - `isFullDay`: when `true`, `durationMinutes` is forced to `480`. Otherwise integer `1..1440`.
  - `frequencyValue`: integer `1..365`; `frequencyUnit`: `"days" | "weeks" | "months" | "years"`.
  - On `PUT /api/chores/:id`, if `doneByCleaner` is `undefined`, the existing `done_by_cleaner` value is preserved.
- **Attribution (`resolveAttributionColumns`)**:
  - `{ mode: "user", userId }` -> `userId` (validated against `users`), `byBoth = 0`, `byCleaner = 0`
  - `{ mode: "both" }` -> `userId = null`, `byBoth = 1`, `byCleaner = 0`
  - `{ mode: "cleaner" }` -> `userId = null`, `byBoth = 0`, `byCleaner = 1`
- **Undo Semantics**:
  - Only the most recent completion(s) per `chore_id` (ordered by `completed_at DESC, rowid DESC`) may be undone; attempting to undo an older record returns `400`.
  - Undoing restores `prev_last_completed_at`, `prev_last_completed_by_user_id`, `prev_last_completed_by_both`, `prev_last_completed_by_cleaner`, and `prev_next_due_at` onto `chores`.
  - When undoing multiple completions from a toast (e.g., paired add-ons or a Cleaner Visit), always use `POST /api/completions/undo` (`api.undoCompletionsBatch`) rather than sequential single-undo requests.

---

## 8. Scheduling, Ranking & Stats Algorithms (`src/shared/`)

### Next-Due Calculation (`computeNextDueAt` in `src/shared/scheduling.ts`)
- Always rolls forward from `completedAtIso` (never from the old `nextDueAt`), so overdue chores do not immediately re-trigger after completion.
- Uses UTC calendar math with month-end clamping (e.g., `2026-01-31` + 1 month -> `2026-02-28`, leap year safe for `years`).

### Suggestion Scoring (`evaluateChoreForUser` & `rankChoreSuggestions`)
- **Never completed**: `isDue = true`, `progressRatio = 1`, `baseScore = 1 + 7 / cycleDays` (so shorter cycles like weekly chores rank ahead of 6-month/yearly chores on Day 1).
- **Previously completed**: `cycleMs = Math.max(86_400_000, dueMs - lastMs)`, `progressRatio = Math.max(0, nowMs - lastMs) / cycleMs`, `isDue = nowMs >= dueMs`, `baseScore = progressRatio`.
- **Turn-taking bonus (`turnBonus`)**:
  - Partner completed last (`lastCompletedByUserId && lastCompletedByUserId !== currentUserId`): `+0.25`, `partnerDidLast = true`.
  - Never completed, `"both"`, or `"cleaner"`: `+0.12` (neutral), `partnerDidLast = false`.
  - Current user completed last: `0`, `partnerDidLast = false`.
- **Sorting**: `totalScore = baseScore + turnBonus` descending (epsilon `1e-6`), tie-broken by `durationMinutes` ascending, then `name` ascending.
- **Full Day filtering**:
  - In `rankChoreSuggestions` (Suggest): `isFullDay` chores match when `maxDurationMinutes === null` or `maxDurationMinutes >= 480`.
  - In `filterAndSortEvaluatedChores` (All Chores): `isFullDay` chores are excluded whenever `maxDuration !== null`, and sort with effective duration `Math.max(1440, durationMinutes)`.
- **Match-Up Pairings**: `duePairedChores` surfaces any paired chore that is currently due (`isChoreDue`) as an optional checkbox add-on on the suggestion card, even if combined time exceeds the selected duration filter.
- **All Chores Search & Filters (`filterAndSortEvaluatedChores`)**:
  - Multi-token AND search across `name`, `description`, formatted duration, formatted frequency, paired chore names, and `"cleaner"` (when `chore.doneByCleaner === true`).
  - Status filters: `"all" | "due" | "upcoming" | "paired" | "cleaner"`.
  - Sort fields: `"priority"` (default `desc`), `"name"`, `"duration"`, `"frequency"` (default `asc`).

### Household Analytics (`computeChoreStats` in `src/shared/stats.ts`)
- Supports ranges `"7d" | "30d" | "90d" | "year" | "all"` with daily (`7d`), weekly (`30d`/`90d`), or monthly (`year`/`all`, 6–12 months) activity buckets.
- Contributor breakdown tracks:
  - Each household user (`key: user.id`, includes `sharedCount` for `"Both of us"` context).
  - `"Both of us"` (`key: "__both__"`, `isBoth: true`, color `#0f766e`).
  - `"Cleaner"` (`key: "__cleaner__"`, `isBoth: false`, `sharedCount: 0`, color `#0284c7`) — included only when `cleanerCount > 0`.
  - `"Former member"` (`key: "__other__"`, color `#78716c`) — fallback only when `completedByUserId` does not match a current user and neither `completedByBoth` nor `completedByCleaner` is set.
- `HistoryStatsView.tsx` hides the `(+N together)` suffix whenever `c.isBoth || c.sharedCount === 0`, which automatically keeps `"Cleaner"` clean.

---

## 9. Frontend Architecture, UX & Styling Conventions

### State Management (`src/App.tsx`)
- `App.tsx` owns `data: BootstrapResponse | null`, `activeUserId`, `activeTab` (`"suggest" | "chores" | "history"`), modals (`showHouseholdModal`, `showCleanerModal`, `editorState`), and `toast` (6-second auto-dismiss with optional `undoCompletionIds`).
- **Concurrency-Safe Optimistic Updates**: For rapid per-chore actions like toggling `doneByCleaner` (`handleToggleChoreCleaner`), update ONLY `chore.id` optimistically and merge ONLY `res.chore` by `id` on response (never replace the entire `chores` array from an individual toggle response), rolling back `chore.id` on error. This prevents overlapping clicks from clobbering each other.

### Timezone-Safe Date Inputs
- Whenever converting an `<input type="date">` string (`YYYY-MM-DD`) to an ISO timestamp (see `ChoreEditorModal.tsx` and `CleanerVisitModal.tsx`), parse at **local noon** (`new Date(`${dateStr}T12:00:00`).toISOString()`) so the calendar day never shifts across UTC offsets.

### Tailwind v4 Styling & Dark Mode
- **Semantic Color Palette**:
  - Neutrals/Surfaces: `stone` (`bg-stone-50 dark:bg-stone-950`, cards `bg-white dark:bg-stone-900`, borders `border-stone-200 dark:border-stone-800`)
  - Primary brand & check-off actions: `teal` (`bg-teal-700 dark:bg-teal-600`)
  - Cleaner features (checkbox pills, badges, buttons, modal): `sky` (`bg-sky-50 text-sky-800 border-sky-200`, primary `bg-sky-700 dark:bg-sky-600`)
  - Due / overdue / match-up callouts: `amber`
  - Up-to-date badges: `emerald`
  - Destructive actions & errors: `red`
- Always pair light-mode classes with `dark:` equivalents on every surface, border, and text element.
- Add `cursor-pointer` to interactive `<button>` and `<label>` controls, and include `aria-label` on icon-only buttons.
- Keep `index.html`'s inline anti-FOUC script and `src/hooks/useTheme.ts` synchronized (`localStorage["chore_tracker_theme"]`, `.dark` class on `<html>`, and `<meta name="theme-color">` values `#0f766e` light / `#0c0a09` dark).

### Service Worker & PWA (`public/sw.js`)
- `/api/*` requests are explicitly excluded and **MUST NEVER** be cached.
- Navigation requests use network-first with `/` cache fallback; `/assets/*` uses cache-first (content-hashed Vite chunks); icons/manifest use stale-while-revalidate.
- If you modify `APP_SHELL` or caching logic in `public/sw.js`, bump `CACHE_NAME` (e.g., `house-chores-v2`) so old caches are purged on activate.

---

## 10. Testing Guide & Pre-Completion Checklist

### Test Suites
- **`test/api.test.ts`**: End-to-end Worker + D1 tests via `app.fetch(request, env)` using `makeTestEnv()`, `loginAndGetCookie(env)`, and `callApi<T>(env, path, init, cookie)`. Covers auto-seeding, auth/cookie rotation/logout, chore CRUD + symmetric pairings, bundled completions + `"Both"` attribution, cleaner toggle/visit/batch-undo, and automatic v1-to-current schema migration.
- **`test/scheduling.test.ts`**: Pure unit tests for `computeNextDueAt`, Day-1 priority, turn-taking bonus (partner vs. self vs. cleaner), duration filtering + due paired add-ons, Get Ahead mode, and All Chores search/filter/sort.
- **`test/stats.test.ts`**: Pure unit tests for `formatTotalMinutes` and `computeChoreStats` across date ranges, household health, top chores, and contributor attribution (including `"Cleaner"`).

### Pre-Completion Checklist
Before concluding any task:
1. Run `npm test` — confirm all Vitest suites pass.
2. Run `npm run build` — confirm both `tsconfig.app.json` and `tsconfig.worker.json` pass `tsc -b` with zero errors (including `noUnusedLocals` / `noUnusedParameters`) and `vite build` succeeds.
3. If database columns or tables were changed, verify all 3 migration locations (`migrations/000N_*.sql`, `SCHEMA_STATEMENTS`, and `PRAGMA table_info` upgrades in `worker/db/seed.ts`) plus the legacy-schema upgrade test in `test/api.test.ts`.
4. If `wrangler.jsonc` bindings or `.dev.vars.example` variables changed, run `npm run cf-typegen`.

---

## 11. Change Scope & Engineering Quality

Aim for small, focused commits by default so changes are easy to review. Prioritize engineering quality over diff size, and never force a band-aid patch when a broader fix is clearly better. Do not hunt for unrelated refactors; only expand scope or push back when you directly hit an obvious structural problem during the task.

- **Go small:** Use a localized fix or addition when it solves the problem cleanly without adding technical debt.
- **Go big:** Propose a rewrite, new architecture, reusable module, or meaningful cleanup when a localized fix would clearly degrade maintainability. Get user approval before starting unapproved broad work. Subagents should treat delegated work as already authorized, proceed within scope, and report out-of-scope refactors to the orchestrator instead of starting them so it can decide or get user approval.
- **Precedence:** This section overrides any rule, skill, or default that forces small changes at the expense of engineering quality. It never overrides safety rules, approval or git guardrails, or hard prohibitions on what may be modified. If the user or orchestrator knows the trade-off and still confirms a narrow fix, implement it.
