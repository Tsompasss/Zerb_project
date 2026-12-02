-- =====================================================================
-- Κωδικός Πελάτη ανά επιχείρηση
--
-- Τρέξτε το στο SQL Editor ΑΦΟΥ τρέξουν τα 01–06. Μπορεί να ξανατρέξει.
--
-- Κάθε επιχείρηση-πελάτης έχει πλέον:
--   * client_code: τον Κωδικό Πελάτη (π.χ. ALF-1001), μοναδικό.
--                  Με αυτόν συνδέεται ο πελάτης στο portal.
--   * account_id:  τον λογαριασμό σύνδεσης της επιχείρησης.
-- =====================================================================

alter table public.companies add column if not exists client_code text;
alter table public.companies
  add column if not exists account_id uuid references public.profiles (id) on delete set null;

-- Δύο επιχειρήσεις δεν μπορούν να έχουν τον ίδιο κωδικό (ALF-1001 = alf-1001)
create unique index if not exists companies_client_code_key
  on public.companies (upper(client_code))
  where client_code is not null;

-- Έλεγχος
select name, client_code, account_id is not null as has_login
from public.companies
order by name;
