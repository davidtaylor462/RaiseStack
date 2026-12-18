-- Phase 4: capital provider graph, matches, warm-intro workflow.
create extension if not exists vector with schema extensions;

create type provider_type as enum ('vc','angel','rbf','venture_debt','grant');
create type match_status  as enum ('suggested','requested','introduced','passed','in_diligence');

alter table companies add column hq_country text;

create table capital_providers (
  id                  uuid primary key default gen_random_uuid(),
  owner_user_id       uuid references profiles(id) on delete set null,  -- investor login for this firm
  firm_name           text not null,
  contact_name        text,                                              -- never shown to founders pre-intro
  type                provider_type not null,
  min_check           numeric not null check (min_check >= 0),
  max_check           numeric not null,
  stages_json         jsonb not null default '[]',
  sectors_json        jsonb not null default '[]',
  geographies_json    jsonb not null default '["Global"]',
  thesis_summary      text not null,
  portfolio_summary   text,
  thesis_embedding    extensions.vector(1536),                           -- reserved; matching is LLM-reranked for now
  is_network_verified boolean not null default false,
  is_demo             boolean not null default false,
  created_at          timestamptz not null default now(),
  check (max_check >= min_check)
);
create index providers_type_idx on capital_providers(type);

create table matches (
  id               uuid primary key default gen_random_uuid(),
  company_id       uuid not null references companies(id) on delete cascade,
  provider_id      uuid not null references capital_providers(id) on delete cascade,
  fit_score        smallint check (fit_score between 0 and 100),
  structured_score smallint check (structured_score between 0 and 100),
  rationale        text,
  status           match_status not null default 'suggested',
  investor_feedback text,
  admin_note       text,
  brief_json       jsonb,            -- frozen deal brief, written when the curator approves the intro
  scored_at        timestamptz not null default now(),
  requested_at     timestamptz,
  decided_at       timestamptz,
  created_at       timestamptz not null default now(),
  unique (company_id, provider_id)
);
create index matches_company_idx  on matches(company_id);
create index matches_provider_idx on matches(provider_id, status);

alter table capital_providers enable row level security;
alter table matches           enable row level security;

-- Founders never read providers directly (contact details stay private); the app serves a
-- safe subset through the server. Admins manage; an investor sees only their own firm.
create policy providers_select on capital_providers for select
  using (is_admin() or owner_user_id = auth.uid());
create policy providers_admin_write on capital_providers for all
  using (is_admin()) with check (is_admin());

-- All match writes go through the server (service role) so status transitions are enforced there.
create policy matches_select on matches for select using (
  owns_company(company_id)
  or exists (select 1 from capital_providers p
             where p.id = provider_id and p.owner_user_id = auth.uid()
               and matches.status in ('introduced','passed','in_diligence'))
);
