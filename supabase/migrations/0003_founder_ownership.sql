-- Dilution modeling needs the founders' current ownership.
alter table companies
  add column founder_ownership_pct numeric
  check (founder_ownership_pct is null or (founder_ownership_pct > 0 and founder_ownership_pct <= 100));
