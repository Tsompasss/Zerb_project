-- =====================================================================
-- Ρύθμιση λογαριασμών: ποιος είναι admin και ποιος πελάτης ποιας εταιρείας.
--
-- ΠΡΙΝ το τρέξετε:
--   1. Τρέξτε πρώτα το 01_auth_roles.sql.
--   2. Φτιάξτε τους χρήστες στο Supabase: Authentication -> Users -> Add user
--      -> Create new user (email + κωδικός, με τσεκαρισμένο το "Auto Confirm User").
--   3. Αλλάξτε παρακάτω τα δύο emails με αυτά που φτιάξατε.
--
-- Μπορεί να ξανατρέξει χωρίς πρόβλημα.
-- =====================================================================


-- 1. Ο λογαριασμός διαχειριστή  >>> ΑΛΛΑΞΤΕ ΤΟ EMAIL <<<
update public.profiles
set role = 'admin',
    company_id = null,
    full_name = 'Διαχειριστής ALFAZER'
where id = (select id from auth.users where email = 'admin@alfazer.gr');


-- 2. Μια εταιρεία-πελάτης
insert into public.companies (name)
select 'Ανώνυμη Εταιρεία'
where not exists (select 1 from public.companies where name = 'Ανώνυμη Εταιρεία');


-- 3. Όσα καταστήματα δεν έχουν ακόμα εταιρεία πάνε σε αυτήν
update public.stores
set company_id = (select id from public.companies where name = 'Ανώνυμη Εταιρεία')
where company_id is null;


-- 4. Ο λογαριασμός πελάτη συνδέεται με την εταιρεία  >>> ΑΛΛΑΞΤΕ ΤΟ EMAIL <<<
update public.profiles
set role = 'client',
    company_id = (select id from public.companies where name = 'Ανώνυμη Εταιρεία')
where id = (select id from auth.users where email = 'pelatis@etaireia.gr');


-- 5. (Προαιρετικό) Για να δείτε ότι ο πελάτης ΔΕΝ βλέπει ξένα καταστήματα:
--    φτιάξτε δεύτερη εταιρεία και μεταφέρετε εκεί μερικά καταστήματα.
--    Βγάλτε τα "--" από τις γραμμές για να τρέξουν.
--
-- insert into public.companies (name)
-- select 'Δεύτερη Εταιρεία'
-- where not exists (select 1 from public.companies where name = 'Δεύτερη Εταιρεία');
--
-- update public.stores
-- set company_id = (select id from public.companies where name = 'Δεύτερη Εταιρεία')
-- where code in ('#087', '#041');


-- Έλεγχος: ποιος λογαριασμός είναι τι
select u.email, p.role, c.name as company
from public.profiles p
join auth.users u on u.id = p.id
left join public.companies c on c.id = p.company_id
order by p.role, u.email;
