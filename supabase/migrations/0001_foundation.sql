-- RaiseStack Phase 1 + 2 foundation
create extension if not exists "pgcrypto";

create type user_role     as enum ('founder','investor','admin');
create type document_type as enum ('deck','financials','cap_table');
create type parse_status  as enum ('pending','parsed','failed');

-- Spec's `users` table: profile row keyed to Supabase Auth
create table profiles (
  id           uuid primary key references auth.users(id) on delete cascade,
  email        text not null,
  name         text,
  role         user_role not null default 'founder',
  linkedin_url text,
  created_at   timestamptz not null default now()
);

create table companies (
  id              uuid primary key default gen_random_uuid(),
  founder_id      uuid not null references profiles(id) on delete cascade,
  name            text not null,
  website         text,
  sector          text,
  business_model  text,
  stage           text,
  readiness_score smallint check (readiness_score between 0 and 100),
  created_at      timestamptz not null default now()
);
create index companies_founder_idx on companies(founder_id);

create table documents (
  id             uuid primary key default gen_random_uuid(),
  company_id     uuid not null references companies(id) on delete cascade,
  type           document_type not null,
  file_url       text not null,              -- Supabase Storage object path
  file_name      text,
  extracted_text text,
  parsed_json    jsonb,
  status         parse_status not null default 'pending',
  uploaded_at    timestamptz not null default now()
);
create index documents_company_idx on documents(company_id);

create table financial_snapshots (
  id               uuid primary key default gen_random_uuid(),
  company_id       uuid not null references companies(id) on delete cascade,
  source           text not null default 'extracted' check (source in ('extracted','manual')),
  arr              numeric, mrr numeric,
  mom_growth_pct   numeric, gross_margin_pct numeric,
  monthly_burn     numeric, cash_balance numeric,
  runway_months    numeric,
  cac numeric, ltv numeric, payback_months numeric, nrr numeric,
  inconsistencies  jsonb not null default '[]',
  missing_metrics  text[] not null default '{}',
  raw_table_json   jsonb,
  created_at       timestamptz not null default now()
);
create index snapshots_company_idx on financial_snapshots(company_id, created_at desc);

create table underwriting_reports (
  id                     uuid primary key default gen_random_uuid(),
  company_id             uuid not null references companies(id) on delete cascade,
  snapshot_id            uuid references financial_snapshots(id),
  version                int  not null,
  readiness_score        smallint not null check (readiness_score between 0 and 100),
  score_breakdown_json   jsonb not null,   -- {narrative, financials, traction, data_room}
  ic_memo_markdown       text not null,
  red_flags_json         jsonb not null,   -- [{severity, category, issue, fix}]
  checklist_state_json   jsonb not null default '{}',
  capital_stack_rec_json jsonb,            -- Phase 3
  model_used             text,
  created_at             timestamptz not null default now(),
  unique (company_id, version)
);

-- RLS --------------------------------------------------------------
create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'admin')
$$;

create or replace function owns_company(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from companies c
                 where c.id = cid and (c.founder_id = auth.uid() or is_admin()))
$$;

alter table profiles             enable row level security;
alter table companies            enable row level security;
alter table documents            enable row level security;
alter table financial_snapshots  enable row level security;
alter table underwriting_reports enable row level security;

-- Users may read their profile but never write role (set by trigger / service role only)
create policy profiles_select on profiles for select using (id = auth.uid() or is_admin());
create policy profiles_update on profiles for update using (id = auth.uid())
  with check (id = auth.uid() and role = (select role from profiles where id = auth.uid()));

create policy companies_all on companies for all
  using (founder_id = auth.uid() or is_admin())
  with check (founder_id = auth.uid() or is_admin());

create policy documents_all on documents for all
  using (owns_company(company_id)) with check (owns_company(company_id));
create policy snapshots_all on financial_snapshots for all
  using (owns_company(company_id)) with check (owns_company(company_id));
-- Reports are written by the server (service role); founders read and tick checklist.
create policy reports_select on underwriting_reports for select using (owns_company(company_id));
create policy reports_update on underwriting_reports for update using (owns_company(company_id));

-- New auth user -> founder profile. Investor/admin roles are granted manually
-- (service role / SQL), never from client-supplied signup metadata.
create function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, email, name, role)
  values (new.id, new.email, new.raw_user_meta_data->>'name', 'founder');
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();

-- Storage: private bucket, objects live under {user_id}/{company_id}/...
insert into storage.buckets (id, name, public, file_size_limit)
values ('documents', 'documents', false, 26214400)
on conflict (id) do nothing;

create policy documents_objects_rw on storage.objects for all
  using (bucket_id = 'documents' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'documents' and (storage.foldername(name))[1] = auth.uid()::text);
