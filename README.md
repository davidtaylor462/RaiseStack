# RaiseStack

AI underwriting and capital-routing platform. Next.js 15 (App Router) + Supabase + Claude.

## Setup
1. `cp .env.example .env.local` and fill in your Supabase keys.
2. Apply `supabase/migrations/0001_foundation.sql` (Supabase SQL editor or `supabase db push`).
3. In Supabase Auth, enable Email and Google providers; add `http://localhost:3000/auth/callback` as a redirect URL.
4. `npm install && npm run dev`

## Roles
Signups are always `founder`. Grant `investor` / `admin` manually:
`update profiles set role = 'admin' where email = '...';`

## Status
- Phase 1 (foundation, auth, intake): built
- Phase 2 (AI underwriting engine): built (needs `ANTHROPIC_API_KEY` and `SUPABASE_SERVICE_ROLE_KEY`; apply migrations 0001 and 0002)
- Phase 3 (capital stack & dilution modeler): next

Scoring benchmarks in `src/lib/heuristics/` are placeholders until you replace them.
