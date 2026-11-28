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
- Tailwind CSS 4 + shadcn/ui
- PostgreSQL 16 + Drizzle ORM, migrations committed in `drizzle/`
- Auth.js (Google + email magic link + password; Apple prepared but disabled)
- next-intl: `sk` (default), `de`, `en` complete; `cs`, `pl`, `es` keys prepared. **No hard-coded UI strings.**
- @react-pdf/renderer, PAY by square + EPC QR, Paddle Billing (sandbox first)
- Vitest (business logic) + Playwright (main flows)

## Architecture rules
- Business logic (hours, overtime, invoice totals, VAT) lives in pure functions in `src/lib/domain/` with unit tests. No DB or React there.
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
| `npm run build` | Production build (standalone output) |

## Layout
```
src/app/            routes (pages + api)
src/app/api/health  health check (GET /api/health)
src/db/             drizzle client + schema
src/lib/            env, helpers; src/lib/domain/ pure business logic
drizzle/            generated SQL migrations (committed)
scripts/            maintenance scripts
```
