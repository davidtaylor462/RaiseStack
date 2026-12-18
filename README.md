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

## Warm-intro workflow
Founder requests an intro (readiness >= 70, max 5 pending) -> admin approves/declines in `/admin` -> approved brief
(IC memo + metrics, never red flags) goes to the investor in `/investor` -> Accept or Pass with feedback.
Link an investor login to a firm: `update capital_providers set owner_user_id = '<profile id>' where firm_name = '...';`
Remove demo data: `delete from capital_providers where is_demo;`

## Status
- Phase 1 (foundation, auth, intake): built
- Phase 2 (AI underwriting engine): built (needs `ANTHROPIC_API_KEY` and `SUPABASE_SERVICE_ROLE_KEY`; apply migrations 0001 and 0002)
- Phase 3 (capital stack & dilution modeler): built (apply migration 0003)
- Phase 4 (provider graph, matching, warm intros): built (apply migration 0004; optionally `supabase/seed.sql` for 24 fictional demo providers)
- Phase 5 (Partner Meeting simulator): built (apply migration 0005)

All five roadmap phases are built. Apply migrations 0001-0005 in order.

Scoring benchmarks in `src/lib/heuristics/` are placeholders until you replace them.
