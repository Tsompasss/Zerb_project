-- =====================================================================
-- Τεχνικοί και Επισκέψεις (+ δοκιμαστικά δεδομένα)
--
-- Τρέξτε το στο SQL Editor ΑΦΟΥ τρέξουν τα 01, 02 και 03.
-- Μπορεί να ξανατρέξει: τα δοκιμαστικά δεδομένα ξαναφτιάχνονται,
-- τα πραγματικά δεν αγγίζονται.
--
-- Τι προσθέτει:
--   * technicians: οι τεχνικοί (όνομα, τηλέφωνο)
--   * visits:      οι επισκέψεις (ημερομηνία, τεχνικός, αποτέλεσμα,
--                  ποσοστό συμμόρφωσης, παρατηρήσεις τεχνικού)
--   * στα καταστήματα: υπεύθυνος τεχνικός, τύπος υπηρεσίας, διεύθυνση
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. Πίνακες
-- ---------------------------------------------------------------------

create table if not exists public.technicians (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  phone text,
  email text,
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.stores add column if not exists technician_id uuid references public.technicians (id) on delete set null;
alter table public.stores add column if not exists service_type text;
alter table public.stores add column if not exists address text;

create table if not exists public.visits (
  id uuid primary key default gen_random_uuid(),
  store_code text not null,
  technician_id uuid references public.technicians (id) on delete set null,
  scheduled_at timestamptz not null,
  status text not null default 'Προγραμματισμένη'
    check (status in ('Προγραμματισμένη', 'Ολοκληρώθηκε', 'Ακυρώθηκε')),
  visit_type text not null default 'Προγραμματισμένη',   -- ή 'Έκτακτη'
  result text check (result in ('Υγιές', 'Προσοχή', 'Κρίσιμο')),
  compliance numeric check (compliance between 0 and 100),  -- ποσοστό συμμόρφωσης της επίσκεψης
  notes text,                                               -- παρατηρήσεις τεχνικού
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists visits_store_code_idx on public.visits (store_code, scheduled_at desc);


-- ---------------------------------------------------------------------
-- 2. Κανόνες πρόσβασης (ίδια λογική με τα καταστήματα)
-- ---------------------------------------------------------------------

alter table public.technicians enable row level security;
alter table public.visits enable row level security;

grant select, insert, update, delete on public.technicians, public.visits to authenticated;

drop policy if exists technicians_select on public.technicians;
drop policy if exists technicians_admin_write on public.technicians;
drop policy if exists visits_select on public.visits;
drop policy if exists visits_admin_write on public.visits;

-- Ο πελάτης βλέπει μόνο τους τεχνικούς που εξυπηρετούν τα καταστήματά του
create policy technicians_select on public.technicians
  for select to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.stores s
      where s.technician_id = technicians.id
        and s.company_id = public.my_company_id()
    )
  );

create policy technicians_admin_write on public.technicians
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Ο πελάτης βλέπει τις επισκέψεις στα καταστήματα της εταιρείας του
create policy visits_select on public.visits
  for select to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.stores s
      where s.code = visits.store_code
        and s.company_id = public.my_company_id()
    )
  );

create policy visits_admin_write on public.visits
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());


-- ---------------------------------------------------------------------
-- 3. Δοκιμαστικά δεδομένα
-- ---------------------------------------------------------------------

-- Τεχνικοί
insert into public.technicians (full_name, phone, email, is_demo)
select v.full_name, v.phone, v.email, true
from (values
  ('Γιάννης Παπαδόπουλος', '698 123 4567', 'g.papadopoulos@alfazer.gr'),
  ('Μαρία Κωνσταντίνου',  '697 234 5678', 'm.konstantinou@alfazer.gr'),
  ('Νίκος Αλεξίου',       '694 345 6789', 'n.alexiou@alfazer.gr'),
  ('Ελένη Δημητρίου',     '695 456 7890', 'e.dimitriou@alfazer.gr')
) as v(full_name, phone, email)
where not exists (select 1 from public.technicians t where t.full_name = v.full_name);

-- Κάθε κατάστημα χωρίς τεχνικό παίρνει έναν
with t as (
  select array_agg(id order by full_name) as ids from public.technicians where is_demo
)
update public.stores s
set technician_id = t.ids[1 + abs(hashtext(s.code)) % array_length(t.ids, 1)]
from t
where s.technician_id is null;

-- Τύπος υπηρεσίας όπου λείπει
update public.stores
set service_type = (array[
  'IPM – Ολοκληρωμένη Διαχείριση Παρασίτων',
  'Απεντόμωση',
  'Μυοκτονία',
  'Απεντόμωση & Μυοκτονία'
])[1 + abs(hashtext(code || '-service')) % 4]
where service_type is null;

-- Το #032 όπως στο mockup
update public.stores
set technician_id = (select id from public.technicians where full_name = 'Γιάννης Παπαδόπουλος'),
    service_type = 'IPM – Ολοκληρωμένη Διαχείριση Παρασίτων',
    address = coalesce(address, 'Ερμού 45, 105 63 Αθήνα')
where code = '#032';


-- Επισκέψεις: 9 ολοκληρωμένες (μία κάθε ~2 εβδομάδες) + 1 προγραμματισμένη
delete from public.visits where is_demo;

select setseed(0.7);

-- Ολοκληρωμένες επισκέψεις
insert into public.visits (store_code, technician_id, scheduled_at, status, visit_type, result, compliance, notes, is_demo)
select
  s.code,
  s.technician_id,
  date_trunc('day', now())
    - ((g.n * 14 + 1 + floor(random() * 3)) * interval '1 day')
    + interval '8 hours' + floor(random() * 12) * interval '15 minutes',
  'Ολοκληρώθηκε',
  case when random() < 0.12 then 'Έκτακτη' else 'Προγραμματισμένη' end,
  r.result,
  case r.result
    when 'Υγιές'   then round(86 + random() * 13)
    when 'Προσοχή' then round(68 + random() * 15)
    else                round(50 + random() * 17)
  end,
  case r.result
    when 'Υγιές' then (array[
      'Δεν εντοπίστηκε δραστηριότητα. Όλοι οι σταθμοί σε καλή κατάσταση.',
      'Έλεγχος όλων των σημείων χωρίς ευρήματα. Ανανεώθηκαν δολώματα στην αποθήκη.',
      'Καθαρός χώρος, σωστή τοποθέτηση παγίδων. Καμία ενέργεια δεν απαιτείται.'
    ])[1 + floor(random() * 3)::int]
    when 'Προσοχή' then (array[
      'Μερική μη συμμόρφωση παγίδων στη ζώνη προετοιμασίας. Επανατοποθετήθηκαν παγίδες στις σωστές θέσεις.',
      'Ενδείξεις τρωκτικών κοντά στη ράμπα φόρτωσης. Προστέθηκαν 2 δολωματικοί σταθμοί.',
      'Αυξημένη υγρασία στο υπόγειο. Συστήνεται έλεγχος από το συνεργείο συντήρησης.'
    ])[1 + floor(random() * 3)::int]
    else (array[
      'Αυξημένη δραστηριότητα κατσαρίδων κυρίως στην κουζίνα και πίσω από τον εξοπλισμό ψύξης. Αντικαταστάθηκαν 3 δολωματικοί σταθμοί και έγινε έλεγχος στα φρεάτια. Συνιστάται συχνότερη παρακολούθηση στην αποθήκη.',
      'Ενεργή δραστηριότητα τρωκτικών στην αποθήκη. Σφραγίστηκαν ανοίγματα και προστέθηκαν σταθμοί. Απαιτείται επανέλεγχος σε 7 ημέρες.',
      'Εντοπίστηκαν έντομα σε χώρο αποθήκευσης τροφίμων. Έγινε στοχευμένη εφαρμογή και ενημερώθηκε ο υπεύθυνος καταστήματος.'
    ])[1 + floor(random() * 3)::int]
  end,
  true
from public.stores s
cross join generate_series(0, 8) as g(n)
cross join lateral (
  select case
    -- η πιο πρόσφατη επίσκεψη συμφωνεί με την τωρινή κατάσταση του καταστήματος
    when g.n = 0 then coalesce(s.status, 'Υγιές')
    when random() < case s.status when 'Κρίσιμο' then 0.35 when 'Προσοχή' then 0.15 else 0.03 end then 'Κρίσιμο'
    when random() < case s.status when 'Υγιές' then 0.15 else 0.40 end then 'Προσοχή'
    else 'Υγιές'
  end as result
) as r;

-- Επόμενη προγραμματισμένη επίσκεψη για κάθε κατάστημα
insert into public.visits (store_code, technician_id, scheduled_at, status, visit_type, is_demo)
select
  s.code,
  s.technician_id,
  date_trunc('day', now())
    + ((1 + floor(random() * 10)) * interval '1 day')
    + interval '9 hours' + floor(random() * 8) * interval '15 minutes',
  'Προγραμματισμένη',
  'Προγραμματισμένη',
  true
from public.stores s;


-- Έλεγχος
select
  (select count(*) from public.technicians) as technicians,
  (select count(*) from public.visits where status = 'Ολοκληρώθηκε') as completed_visits,
  (select count(*) from public.visits
     where status = 'Προγραμματισμένη'
       and scheduled_at between now() and now() + interval '7 days') as visits_next_7_days;


-- =====================================================================
-- Για να ΣΒΗΣΕΤΕ τα δοκιμαστικά δεδομένα αυτού του αρχείου (χωρίς τα "--"):
--
-- delete from public.visits where is_demo;
-- update public.stores set technician_id = null
--   where technician_id in (select id from public.technicians where is_demo);
-- delete from public.technicians where is_demo;
-- =====================================================================
