# Organizer PRO – project rules

Time tracking, Stundenzettel (timesheets) and invoices for tradespeople working shifts abroad
(SK/CZ/PL workers in Germany). Runs at `organizer.prehladsk.sk`. Freemium: Free = time tracking,
Pro (15 €/month) = PDFs, invoices, reports, calculators.

The owner has < 5 h per week for this project: **simple, boring, maintainable code wins over clever code.**

## Communication
- Talk to the owner in **Slovak**. Code, comments, commit messages and identifiers in **English**.
- Work in phases (see README → Roadmap). After each phase: stop, summarise (done / how to test / next) and wait for "pokračuj".
- Unclear legal texts, company data, colours → put a `TODO` and ask. Never invent legal values (VAT rates, per-diem rates) as hard-coded facts – they are editable user settings.

## Stack
- Next.js 16 (App Router, TypeScript strict) – **read `node_modules/next/dist/docs/` before using an API you are unsure about; this version differs from older training data.** Cache Components is OFF (plain dynamic rendering, simpler with auth).
- Tailwind CSS 4 + shadcn/ui-style components written by hand in `src/components/ui` (the shadcn registry was unreachable when scaffolding; same code pattern: cva + tailwind-merge)
- PostgreSQL 16 + Drizzle ORM, migrations committed in `drizzle/`
- Auth.js (Google + email magic link + password; Apple prepared but disabled)
- next-intl: `sk` (default), `de`, `en` complete; `cs`, `pl`, `es` keys prepared. **No hard-coded UI strings.**
- @react-pdf/renderer, PAY by square + EPC QR, Paddle Billing (sandbox first)
- Vitest (business logic) + Playwright (main flows)

## Architecture rules
- Business logic (hours, overtime, invoice totals, VAT) lives in pure functions in `src/lib/domain/` with unit tests. No DB or React there.
- Data access in `src/server/services/*` – plain functions taking `userId` and **always filtering by it** (ownership). Server actions (`src/server/actions/*`) only: `requireUser()` → zod parse → service → `refresh()`/`redirect()`. Future JSON API routes for the mobile app call the same services.
- Time: stored as UTC `timestamptz`; an entry belongs to the local date where it **started**, in the user's `time_zone` (default Europe/Berlin). Use helpers in `src/lib/domain/time.ts` – no date library.
- Auth: Auth.js v5 with JWT sessions (`src/auth.ts`). `proxy.ts` does only locale routing; protection is `requireUser()` in the `/app` layout and in every action.
- i18n: texts in `messages/{sk,de,en}.json` (same keys – enforced by a unit test). After adding keys run `node scripts/sync-messages.mjs` to update cs/pl/es (English placeholders until translated). Validation errors are keys under `errors.*`. Use `Link`/`redirect` from `@/i18n/navigation`, never `next/link`.
- Money as integer **cents**, durations as integer **minutes**. Never floats for money.
- Every input validated with zod (server side). Route handlers under `src/app/api/` must stay usable from a future mobile app (Capacitor) → JSON in/out, no reliance on page-only state.
- Secrets only in `.env` (gitignored). Every new variable goes to `src/lib/env.ts` and `.env.example`.
- Mobile first; touch targets ≥ 48 px; light/dark mode.

## Server (mnxserver) – safety
- Other services run there (Immich, n8n, websites). **Never stop, restart, remove or reconfigure anything that is not ours, and never change Docker networks, without asking first.**
- Public access only via Cloudflare Tunnel; no router port forwarding.
- `scripts/server-check.sh` is read-only inventory.

## Commands (run inside `organizer/`)
| Command | What it does |
|---|---|
| `npm run db:up` | Start local Postgres 16 (host port 5433) |
| `npm run dev` | Dev server on http://localhost:3000 |
| `npm run db:generate` | Create a migration from `src/db/schema.ts` |
| `npm run db:migrate` | Apply migrations |
| `npm run check` | Lint + typecheck + unit tests (run before finishing any phase) |
| `npm run test:e2e` | Playwright main flows (needs DB + `npm run build`) |
| `npm run build` | Production build (standalone output) |

## Layout
```
src/app/[locale]/   pages (/, /login, /register, /app/...)
src/app/api/        auth + health check (GET /api/health)
src/auth.ts         Auth.js config;  src/proxy.ts  locale routing
src/components/     ui/ (shadcn-style primitives), app/ (feature components)
src/db/             drizzle client + schema
src/i18n/           next-intl routing/navigation/request config
src/lib/            env, zod validation; src/lib/domain/ pure business logic
src/server/         services (DB), actions (server actions), session, password, rate limit
messages/           translations;  drizzle/  SQL migrations (committed);  e2e/  Playwright
```
