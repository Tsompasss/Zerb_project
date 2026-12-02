-- =====================================================================
-- PDF αναφορές τεχνικού στις επισκέψεις
--
-- Τρέξτε το στο SQL Editor ΑΦΟΥ τρέξει το 04. Μπορεί να ξανατρέξει.
--
-- Φτιάχνει:
--   * στήλη visits.report_path: πού είναι αποθηκευμένο το PDF της επίσκεψης
--   * "κουβά" αρχείων (Storage bucket) visit-reports, ΙΔΙΩΤΙΚΟ
--   * κανόνες: ο admin ανεβάζει/σβήνει, ο πελάτης κατεβάζει ΜΟΝΟ
--     τα PDF των δικών του καταστημάτων
-- =====================================================================

alter table public.visits add column if not exists report_path text;

-- Ιδιωτικός κουβάς, μόνο PDF, έως 10 MB το αρχείο
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('visit-reports', 'visit-reports', false, 10485760, array['application/pdf'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Τα αρχεία αποθηκεύονται ως: <κωδικός καταστήματος χωρίς #>/<id επίσκεψης>.pdf
-- π.χ. 032/5b1c...pdf  -> ανήκει στο κατάστημα #032

drop policy if exists visit_reports_select on storage.objects;
drop policy if exists visit_reports_admin_insert on storage.objects;
drop policy if exists visit_reports_admin_update on storage.objects;
drop policy if exists visit_reports_admin_delete on storage.objects;

create policy visit_reports_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'visit-reports'
    and (
      public.is_admin()
      or exists (
        select 1 from public.stores s
        where s.code = '#' || (storage.foldername(objects.name))[1]  -- objects.name: το όνομα του ΑΡΧΕΙΟΥ
          and s.company_id = public.my_company_id()
      )
    )
  );

create policy visit_reports_admin_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'visit-reports' and public.is_admin());

create policy visit_reports_admin_update on storage.objects
  for update to authenticated
  using (bucket_id = 'visit-reports' and public.is_admin())
  with check (bucket_id = 'visit-reports' and public.is_admin());

create policy visit_reports_admin_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'visit-reports' and public.is_admin());

-- Έλεγχος
select id, public, file_size_limit, allowed_mime_types from storage.buckets where id = 'visit-reports';
