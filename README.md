# Household Chore Tracker

A smart household chore tracker for two users built for the **Cloudflare Free Plan** using **Cloudflare Workers + Static Assets**, **Cloudflare D1 (SQLite)**, and **Cloudflare Access (Zero Trust)**.

## Features

- **Smart Chore Suggestions**: Filter by how much time you have (`≤ 5m`, `≤ 10m`, `≤ 15m`, `≤ 30m`, `≤ 45m`, `≤ 1h`, `≤ 2h`, or `Any / Full Day`), prioritized by relative overdue urgency with a natural turn-taking bonus when your partner completed it last.
- **Match-Up Pairings**: Automatically highlights due paired chores as optional add-ons on suggestion cards (e.g., `Wash Dogs` + `Brush Dogs` + `Cut Dog Nails`, or `Wash Sheets` + `Rotate Mattress`), while still letting solo pieces run when time is short.
- **Full Chore & Pairing Management in UI**:
  - Add new chores, edit any field (`name`, `description`, `duration`, `frequency`, `last completed date/user`), and delete chores.
  - Symmetrically **pair and unpair** any chores directly from either the **Suggest** card or **All Chores** view.
- **2-User Attribution + "Both of Us"**: Automatically detects the logged-in Cloudflare Access user, with 1-tap switching to credit your partner or **Both of us** on team chores.
- **Completion History & Undo**: View recent completions and undo accidental check-offs with exact schedule restoration.

---

## Local Development

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.dev.vars.example` to `.dev.vars` ( enables local dev user switching without Cloudflare Access):
   ```bash
   cp .dev.vars.example .dev.vars
   ```
3. Start the Vite + Cloudflare Workers local dev server:
   ```bash
   npm run dev
   ```
   *(The database schema and initial 52 household chores + 3 pairings initialize automatically on first request, or you can run `npm run db:migrate:local` explicitly.)*

---

## Deploying via GitHub (Cloudflare Workers Builds)

This repository is pre-configured for zero-touch deployment when connected to GitHub:

1. Push this repository to GitHub (`main` branch).
2. In the **Cloudflare Dashboard**, go to **Workers & Pages → Create → Import a repository** and select this GitHub repo.
3. Keep the standard Workers Builds settings:
   - **Build command**: `npm run build`
   - **Deploy command**: `npx wrangler deploy`
4. Click **Save and Deploy**:
   - Wrangler automatically provisions the `chore-tracker-db` D1 database on your Cloudflare account and links the `DB` binding.
   - On first visit, the Worker automatically applies the schema and seeds the initial 52 chores and 3 pairings.

### Securing with Cloudflare Access (Zero Trust Free Tier)

1. In **Cloudflare Dashboard → Workers & Pages → chore-tracker → Settings → Domains & Routes**:
   - Next to `workers.dev` (and Preview URLs if enabled), click **Enable Cloudflare Access**.
   - Click **Manage Cloudflare Access** and add your **2 household email addresses** to the Allow policy.
   - Copy the **Application Audience (AUD) Tag** shown on the Access application page, and note your **Team Domain** (`https://<your-team-name>.cloudflareaccess.com`).
2. In **Workers & Pages → chore-tracker → Settings → Variables and Secrets**, add two variables:
   - `TEAM_DOMAIN`: `https://<your-team-name>.cloudflareaccess.com`
   - `POLICY_AUD`: `<your-application-aud-tag>`
3. Redeploy or refresh — every API request now cryptographically verifies the `Cf-Access-Jwt-Assertion` token at the Worker level.
