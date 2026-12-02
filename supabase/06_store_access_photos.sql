-- =====================================================================
-- 1) Πρόσβαση ανά κατάστημα  2) Φωτογραφίες στις παρατηρήσεις τεχνικού
--
-- Τρέξτε το στο SQL Editor ΑΦΟΥ τρέξουν τα 01–05. Μπορεί να ξανατρέξει.
--
-- 1) Ένας λογαριασμός πελάτη ανήκει σε μία επιχείρηση και βλέπει:
--      * ΟΛΑ τα καταστήματα της επιχείρησης (προεπιλογή), ή
--      * ΜΟΝΟ συγκεκριμένα καταστήματα της επιχείρησης
--        (π.χ. ο υπεύθυνος ενός καταστήματος).
--    Τα "συγκεκριμένα" αποθηκεύονται στον πίνακα profile_stores.
--    Αν ένας λογαριασμός δεν έχει καμία γραμμή εκεί = βλέπει όλα.
--
-- 2) Φωτογραφίες επίσκεψης: στήλη visits.photo_paths και ιδιωτικός
--    χώρος αποθήκευσης "visit-photos" (μόνο εικόνες, έως 5 MB η καθεμία).
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. Πρόσβαση ανά κατάστημα
-- ---------------------------------------------------------------------

create table if not exists public.profile_stores (
  profile_id uuid not null references public.profiles (id) on delete cascade,
  store_code text not null,
  created_at timestamptz not null default now(),
  primary key (profile_id, store_code)
);

alter table public.profile_stores enable row level security;
grant select, insert, update, delete on public.profile_stores to authenticated;

drop policy if exists profile_stores_select on public.profile_stores;
drop policy if exists profile_stores_admin_write on public.profile_stores;

create policy profile_stores_select on public.profile_stores
  for select to authenticated
  using (profile_id = auth.uid() or public.is_admin());

create policy profile_stores_admin_write on public.profile_stores
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Μία συνάρτηση που απαντά: "μπορεί ο συνδεδεμένος χρήστης να δει αυτό το κατάστημα;"
-- Τη χρησιμοποιούν όλοι οι κανόνες παρακάτω (καταστήματα, συμβάντα, επισκέψεις, αρχεία).
create or replace function public.can_access_store(p_store_code text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_admin() or exists (
    select 1
    from public.stores s
    join public.profiles p on p.id = auth.uid()
    where s.code = p_store_code
      and s.company_id is not null
      and s.company_id = p.company_id
      and (
        -- καμία επιλογή καταστημάτων = όλα της επιχείρησης
        not exists (select 1 from public.profile_stores ps where ps.profile_id = p.id)
        or exists (
          select 1 from public.profile_stores ps
          where ps.profile_id = p.id and ps.store_code = s.code
        )
      )
  );
$$;

-- Οι κανόνες ανάγνωσης περνάνε πλέον από την can_access_store
drop policy if exists stores_select on public.stores;
create policy stores_select on public.stores
  for select to authenticated
  using (public.can_access_store(code));

drop policy if exists events_select on public.events;
create policy events_select on public.events
  for select to authenticated
  using (public.can_access_store(store_code));

drop policy if exists visits_select on public.visits;
create policy visits_select on public.visits
  for select to authenticated
  using (public.can_access_store(store_code));

drop policy if exists technicians_select on public.technicians;
create policy technicians_select on public.technicians
  for select to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.stores s
      where s.technician_id = technicians.id
        and public.can_access_store(s.code)
    )
  );

-- PDF αναφορές: ίδιος κανόνας (το αρχείο 032/... ανήκει στο κατάστημα #032)
drop policy if exists visit_reports_select on storage.objects;
create policy visit_reports_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'visit-reports'
    and public.can_access_store('#' || (storage.foldername(objects.name))[1])
  );


-- ---------------------------------------------------------------------
-- 2. Φωτογραφίες επίσκεψης
-- ---------------------------------------------------------------------

alter table public.visits add column if not exists photo_paths text[] not null default '{}';

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('visit-photos', 'visit-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Τα αρχεία: <κωδικός χωρίς #>/<id επίσκεψης>/<όνομα>.jpg
drop policy if exists visit_photos_select on storage.objects;
drop policy if exists visit_photos_admin_insert on storage.objects;
drop policy if exists visit_photos_admin_update on storage.objects;
drop policy if exists visit_photos_admin_delete on storage.objects;

create policy visit_photos_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'visit-photos'
    and public.can_access_store('#' || (storage.foldername(objects.name))[1])
  );

create policy visit_photos_admin_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'visit-photos' and public.is_admin());

create policy visit_photos_admin_update on storage.objects
  for update to authenticated
  using (bucket_id = 'visit-photos' and public.is_admin())
  with check (bucket_id = 'visit-photos' and public.is_admin());

create policy visit_photos_admin_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'visit-photos' and public.is_admin());


-- Έλεγχος
select id, public, file_size_limit, allowed_mime_types
from storage.buckets
where id in ('visit-reports', 'visit-photos');
