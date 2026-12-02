-- =====================================================================
-- ALFAZER Portal: εταιρείες, χρήστες, ρόλοι και κανόνες πρόσβασης (RLS)
--
-- Πώς το τρέχετε: Supabase -> SQL Editor -> New query -> επικόλληση -> Run.
-- Μπορεί να ξανατρέξει χωρίς πρόβλημα, δεν σβήνει δεδομένα.
--
-- Μετά από αυτό:
--   * Τα δεδομένα ΔΕΝ διαβάζονται πια χωρίς σύνδεση.
--   * Ο πελάτης βλέπει μόνο τα καταστήματα (και τα συμβάντα) της εταιρείας του.
--   * Ο διαχειριστής (admin) βλέπει και αλλάζει τα πάντα.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. Πίνακες
-- ---------------------------------------------------------------------

-- Εταιρείες-πελάτες
create table if not exists public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);

-- Ένα προφίλ για κάθε λογαριασμό του Supabase Auth
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  role text not null default 'client' check (role in ('admin', 'client')),
  company_id uuid references public.companies (id) on delete set null,
  created_at timestamptz not null default now()
);

-- Κάθε κατάστημα ανήκει σε μία εταιρεία
alter table public.stores
  add column if not exists company_id uuid references public.companies (id) on delete set null;

create index if not exists stores_company_id_idx on public.stores (company_id);
create index if not exists stores_code_idx on public.stores (code);
create index if not exists profiles_company_id_idx on public.profiles (company_id);


-- ---------------------------------------------------------------------
-- 2. Βοηθητικές συναρτήσεις για τους κανόνες
--    (security definer = διαβάζουν το profiles χωρίς να "κολλήσουν"
--     στους κανόνες RLS του ίδιου του profiles)
-- ---------------------------------------------------------------------

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

create or replace function public.my_company_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select company_id from public.profiles where id = auth.uid();
$$;


-- ---------------------------------------------------------------------
-- 3. Αυτόματο προφίλ όταν δημιουργείται νέος χρήστης
--    (ξεκινάει πάντα ως 'client' χωρίς εταιρεία = δεν βλέπει τίποτα
--     μέχρι να τον συνδέσει ο admin με μια εταιρεία)
-- ---------------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', new.email))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Προφίλ και για όσους λογαριασμούς υπάρχουν ήδη
insert into public.profiles (id, full_name)
select id, email from auth.users
on conflict (id) do nothing;


-- ---------------------------------------------------------------------
-- 4. Κανόνες πρόσβασης (Row Level Security)
-- ---------------------------------------------------------------------

alter table public.companies enable row level security;
alter table public.profiles  enable row level security;
alter table public.stores    enable row level security;
alter table public.events    enable row level security;

grant select, insert, update, delete
  on public.companies, public.profiles, public.stores, public.events
  to authenticated;

-- Σβήνουμε ΟΛΟΥΣ τους παλιούς κανόνες σε αυτούς τους πίνακες.
-- Αν είχε μείνει κάποιος τύπου "Enable read access for all users",
-- τα δεδομένα θα συνέχιζαν να φαίνονται σε όλους.
do $$
declare
  p record;
begin
  for p in
    select policyname, tablename
    from pg_policies
    where schemaname = 'public'
      and tablename in ('companies', 'profiles', 'stores', 'events')
  loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop;
end $$;

-- Εταιρείες: ο πελάτης βλέπει τη δική του, ο admin όλες
create policy companies_select on public.companies
  for select to authenticated
  using (public.is_admin() or id = public.my_company_id());

create policy companies_admin_write on public.companies
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Προφίλ: ο καθένας βλέπει το δικό του, ο admin όλα.
-- Μόνο ο admin αλλάζει προφίλ (αλλιώς ένας πελάτης θα έκανε τον εαυτό του admin).
create policy profiles_select on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.is_admin());

create policy profiles_admin_write on public.profiles
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Καταστήματα: ο πελάτης βλέπει της εταιρείας του, ο admin όλα
create policy stores_select on public.stores
  for select to authenticated
  using (public.is_admin() or company_id = public.my_company_id());

create policy stores_admin_write on public.stores
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Συμβάντα: ο πελάτης βλέπει όσα αφορούν καταστήματα της εταιρείας του
create policy events_select on public.events
  for select to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.stores s
      where s.code = events.store_code
        and s.company_id = public.my_company_id()
    )
  );

create policy events_admin_write on public.events
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());
