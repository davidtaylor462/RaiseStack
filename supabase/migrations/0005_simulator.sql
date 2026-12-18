-- Phase 5: Partner Meeting simulator. Founder-private; written only by the server.
create table simulator_sessions (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references companies(id) on delete cascade,
  provider_id uuid references capital_providers(id) on delete set null,
  report_id   uuid references underwriting_reports(id) on delete set null,
  persona     text not null check (persona in ('lead_partner','credit_underwriter')),
  summary_json jsonb,                     -- debrief, written when the session ends
  ended_at    timestamptz,
  created_at  timestamptz not null default now()
);
create index simulator_sessions_company_idx on simulator_sessions(company_id, created_at desc);

create table simulator_messages (
  id         uuid primary key default gen_random_uuid(),
  seq        bigint generated always as identity,
  session_id uuid not null references simulator_sessions(id) on delete cascade,
  role       text not null check (role in ('user','assistant')),
  content    text not null,
  created_at timestamptz not null default now()
);
create index simulator_messages_session_idx on simulator_messages(session_id, seq);

alter table simulator_sessions enable row level security;
alter table simulator_messages enable row level security;

create policy sim_sessions_select on simulator_sessions for select using (owns_company(company_id));
create policy sim_messages_select on simulator_messages for select using (
  exists (select 1 from simulator_sessions s where s.id = session_id and owns_company(s.company_id)));
-- No insert/update policies: the server (service role) writes, so turn caps and ownership are enforced there.
