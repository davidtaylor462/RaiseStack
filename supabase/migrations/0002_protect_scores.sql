-- Founders must not be able to edit server-computed results via the API.

-- 1. Reports are written and amended only by the service role.
drop policy if exists reports_update on underwriting_reports;

-- 2. companies.readiness_score is server-owned: ignore client attempts to set it.
create or replace function protect_readiness_score() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    if tg_op = 'INSERT' then
      new.readiness_score := null;
    else
      new.readiness_score := old.readiness_score;
    end if;
  end if;
  return new;
end $$;

create trigger companies_protect_score
  before insert or update on companies
  for each row execute function protect_readiness_score();
