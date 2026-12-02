import { Fragment, useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2, Store as StoreIcon, CalendarCheck, AlertTriangle, Plus, Check, X, Trash2,
  FileText, Upload, Camera, Search, Wrench,
} from 'lucide-react';
import { supabase } from './supabaseClient';
import { uploadVisitReport, removeVisitReport, openVisitReport } from './visitReports';
import { uploadVisitPhotos, MAX_PHOTOS_PER_VISIT } from './visitPhotos';
import './Admin.css';

// Σελίδα Διαχείρισης: φαίνεται μόνο στον admin.
// Ακόμα κι αν κάποιος πελάτης βρει τη διεύθυνση /admin, η βάση (RLS)
// δεν του επιτρέπει να αλλάξει τίποτα.

const STATUSES = ['Υγιές', 'Προσοχή', 'Κρίσιμο'];
const SERVICE_TYPES = [
  'IPM – Ολοκληρωμένη Διαχείριση Παρασίτων',
  'Απεντόμωση',
  'Μυοκτονία',
  'Απεντόμωση & Μυοκτονία',
];
const CATEGORIES = ['Έντομα', 'Τρωκτικά', 'Παγίδες & Σταθμοί', 'Υγιεινή Χώρου', 'Υγρασία', 'Πτηνά', 'Λοιπά'];

const TABS = [
  { id: 'clients', label: 'Πελάτες', icon: Building2 },
  { id: 'stores', label: 'Καταστήματα', icon: StoreIcon },
  { id: 'visits', label: 'Επισκέψεις', icon: CalendarCheck },
  { id: 'events', label: 'Συμβάντα', icon: AlertTriangle },
  { id: 'technicians', label: 'Τεχνικοί', icon: Wrench },
];

const storePath = (code) => `/stores/${String(code || '').replace('#', '')}`;

const formatDateTime = (value) =>
  new Date(value).toLocaleString('el-GR', {
    day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });

const byCode = (a, b) => String(a.code).localeCompare(String(b.code), 'el', { numeric: true });

// Μετατρέπει τα μηνύματα λάθους της βάσης σε κάτι κατανοητό
function friendlyError(error) {
  if (!error) return '';
  if (error.friendly) return error.message;
  if (error.code === '23505') return 'Υπάρχει ήδη εγγραφή με αυτά τα στοιχεία (π.χ. ίδιος Κωδικός Πελάτη ή κωδικός καταστήματος).';
  if (error.code === '42501') return 'Δεν έχετε δικαίωμα για αυτή την ενέργεια.';
  if (error.code === '23502') return `Λείπει υποχρεωτικό πεδίο: ${error.message}`;
  if (error.code === '42P01') return 'Λείπει πίνακας στη βάση. Έχουν τρέξει όλα τα αρχεία SQL (01–07);';
  if (error.code === '42703' || error.code === 'PGRST204') return 'Λείπει στήλη στη βάση. Έχει τρέξει το 07_company_client_code.sql;';
  return `Σφάλμα: ${error.message}`;
}

// =====================================================================
// Κοινό κομμάτι: επιλογή Επιχείρηση → Κατάστημα
// =====================================================================

// Δύο λίστες: πρώτα επιχείρηση, μετά κατάστημα της επιχείρησης
function CompanyStorePicker({ companies, stores, companyId, storeCode, onChange, required = false }) {
  const companyStores = stores.filter((s) => s.company_id === companyId).sort(byCode);
  return (
    <>
      <label>Επιχείρηση {required && '*'}
        <select
          required={required}
          value={companyId}
          onChange={(e) => onChange({ companyId: e.target.value, storeCode: '' })}
        >
          <option value="">— Επιλέξτε επιχείρηση —</option>
          {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </label>
      <label>Κατάστημα {required && '*'}
        <select
          required={required}
          value={storeCode}
          disabled={!companyId}
          onChange={(e) => onChange({ companyId, storeCode: e.target.value })}
        >
          <option value="">
            {companyId ? `— Επιλέξτε κατάστημα (${companyStores.length}) —` : '— Πρώτα επιλέξτε επιχείρηση —'}
          </option>
          {companyStores.map((s) => <option key={s.code} value={s.code}>{s.code} – {s.name}</option>)}
        </select>
      </label>
    </>
  );
}

// =====================================================================
// Η σελίδα
// =====================================================================
function Admin({ currentUserId }) {
  const [activeTab, setActiveTab] = useState('clients');
  const [companies, setCompanies] = useState([]);
  const [profiles, setProfiles] = useState([]);
  const [stores, setStores] = useState([]);
  const [technicians, setTechnicians] = useState([]);
  const [upcomingVisits, setUpcomingVisits] = useState([]);
  const [completedVisits, setCompletedVisits] = useState([]);
  const [recentEvents, setRecentEvents] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [message, setMessage] = useState(null); // { type: 'success' | 'error', text }
  const [companyFilter, setCompanyFilter] = useState(''); // '' = όλες οι επιχειρήσεις

  const loadData = useCallback(async () => {
    const [
      companiesRes, profilesRes, storesRes, techniciansRes, visitsRes, eventsRes, completedRes,
    ] = await Promise.all([
      supabase.from('companies').select('*').order('name'),
      supabase.from('profiles').select('*').order('full_name'),
      supabase.from('stores').select('*').order('code'),
      supabase.from('technicians').select('*').order('full_name'),
      supabase
        .from('visits')
        .select('*')
        .eq('status', 'Προγραμματισμένη')
        .order('scheduled_at', { ascending: true })
        .limit(300),
      supabase.from('events').select('*').order('created_at', { ascending: false }).limit(300),
      supabase
        .from('visits')
        .select('*')
        .eq('status', 'Ολοκληρώθηκε')
        .order('scheduled_at', { ascending: false })
        .limit(300),
    ]);
    setCompanies(companiesRes.data || []);
    setProfiles(profilesRes.data || []);
    setStores(storesRes.data || []);
    setTechnicians(techniciansRes.data || []);
    setUpcomingVisits(visitsRes.data || []);
    setCompletedVisits(completedRes.data || []);
    setRecentEvents(eventsRes.data || []);
    setIsLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Μήνυμα επιτυχίας/λάθους που σβήνει μόνο του
  useEffect(() => {
    if (!message) return undefined;
    const timer = setTimeout(() => setMessage(null), message.type === 'error' ? 8000 : 4000);
    return () => clearTimeout(timer);
  }, [message]);

  // Τρέχει μια αλλαγή στη βάση, δείχνει μήνυμα και ξαναφορτώνει τα δεδομένα
  const runAction = async (action, successText) => {
    const { error } = await action;
    if (error) {
      setMessage({ type: 'error', text: friendlyError(error) });
      return false;
    }
    setMessage({ type: 'success', text: successText });
    await loadData();
    return true;
  };

  const companyName = (id) => companies.find((c) => c.id === id)?.name || '—';
  const technicianName = (id) => technicians.find((t) => t.id === id)?.full_name || '—';
  const storeByCode = (code) => stores.find((s) => s.code === code);

  // --- Ό,τι φαίνεται, ανάλογα με την επιλεγμένη επιχείρηση ---
  const scopedStores = companyFilter ? stores.filter((s) => s.company_id === companyFilter) : stores;
  const scopedCodes = new Set(scopedStores.map((s) => s.code));
  const inScope = (item) => !companyFilter || scopedCodes.has(item.store_code);
  const scoped = {
    stores: scopedStores,
    upcomingVisits: upcomingVisits.filter(inScope),
    completedVisits: completedVisits.filter(inScope),
    events: recentEvents.filter(inScope),
  };

  const shared = { companies, stores, companyName, technicianName, storeByCode, runAction, companyFilter };

  return (
    <div className="dashboard-content ad-page">
      <div className="dashboard-header">
        <h1>Διαχείριση</h1>
        <p>Πελάτες, χρήστες, καταστήματα, επισκέψεις και συμβάντα. Ορατή μόνο στους διαχειριστές.</p>
      </div>

      {/* Επιλογή επιχείρησης: φιλτράρει όλες τις καρτέλες */}
      <div className="ad-scope">
        <Building2 size={18} />
        <label>
          <span>Επιχείρηση</span>
          <select value={companyFilter} onChange={(e) => setCompanyFilter(e.target.value)}>
            <option value="">Όλες οι επιχειρήσεις ({stores.length} καταστήματα)</option>
            {companies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({stores.filter((s) => s.company_id === c.id).length} καταστήματα)
              </option>
            ))}
          </select>
        </label>
        {companyFilter && (
          <button type="button" className="ad-button small ghost" onClick={() => setCompanyFilter('')}>
            <X size={14} /> Όλες
          </button>
        )}
      </div>

      <div className="ad-tabs">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              className={activeTab === tab.id ? 'ad-tab active' : 'ad-tab'}
              onClick={() => setActiveTab(tab.id)}
            >
              <Icon size={16} /> {tab.label}
            </button>
          );
        })}
      </div>

      {message && <div className={`ad-message ${message.type}`}>{message.text}</div>}

      {isLoading ? (
        <div className="ad-card">Φόρτωση...</div>
      ) : (
        <>
          {activeTab === 'clients' && (
            <ClientsTab
              key={companyFilter}
              {...shared}
              allProfiles={profiles}
              currentUserId={currentUserId}
              onSelectCompany={setCompanyFilter}
            />
          )}
          {activeTab === 'stores' && (
            <StoresTab key={companyFilter} {...shared} scopedStores={scoped.stores} technicians={technicians} />
          )}
          {activeTab === 'visits' && (
            <VisitsTab
              key={companyFilter}
              {...shared}
              technicians={technicians}
              upcomingVisits={scoped.upcomingVisits}
              completedVisits={scoped.completedVisits}
            />
          )}
          {activeTab === 'events' && <EventsTab key={companyFilter} {...shared} recentEvents={scoped.events} />}
          {activeTab === 'technicians' && <TechniciansTab technicians={technicians} stores={stores} runAction={runAction} />}
        </>
      )}
    </div>
  );
}

// =====================================================================
// 1. Πελάτες (κάθε πελάτης = μία επιχείρηση με Κωδικό Πελάτη και σύνδεση)
// =====================================================================
// Καλεί την Edge Function "manage-users" (τρέχει στο Supabase με το μυστικό κλειδί)
async function callManageUsers(body) {
  const { data, error } = await supabase.functions.invoke('manage-users', { body });
  if (!error) return { data, error: null };
  let text = 'Η λειτουργία διαχείρισης λογαριασμών δεν απάντησε. Έχει ανέβει η Edge Function "manage-users";';
  try {
    const details = await error.context?.json();
    if (details?.error) text = details.error;
  } catch {
    // κρατάμε το γενικό μήνυμα
  }
  return { data: null, error: { friendly: true, message: text } };
}

// Τυχαίος κωδικός πρόσβασης 10 χαρακτήρων (χωρίς μπερδευτικά: 0/O, 1/l/I)
function generatePassword() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  const values = new Uint32Array(10);
  crypto.getRandomValues(values);
  return Array.from(values, (v) => chars[v % chars.length]).join('');
}

const cleanCode = (value) => value.toUpperCase().replace(/\s/g, '');
const EMPTY_CLIENT = { name: '', code: '', password: '' };
const fail = (message) => Promise.resolve({ error: { friendly: true, message } });

function ClientsTab({
  companies, stores, allProfiles, currentUserId, companyName, runAction, companyFilter, onSelectCompany,
}) {
  const [form, setForm] = useState(EMPTY_CLIENT);
  const [isCreating, setIsCreating] = useState(false);
  const [createdClient, setCreatedClient] = useState(null); // στοιχεία για να τα δώσετε στον πελάτη
  const [search, setSearch] = useState('');
  const [openRow, setOpenRow] = useState(null); // { id, mode: 'password' | 'rename' | 'login' }
  const [draft, setDraft] = useState({ value: '', code: '', password: '' });
  const [resettingProfileId, setResettingProfileId] = useState(null);
  const [newPassword, setNewPassword] = useState('');

  const storeCount = (companyId) => stores.filter((s) => s.company_id === companyId).length;

  // Ένα βήμα: επιχείρηση + σύνδεση με τον Κωδικό Πελάτη
  const createClient = async (e) => {
    e.preventDefault();
    const name = form.name.trim();
    const code = cleanCode(form.code);
    setIsCreating(true);

    // 1. Η επιχείρηση με τον κωδικό της
    const { data: company, error: companyError } = await supabase
      .from('companies')
      .insert({ name, client_code: code })
      .select()
      .single();
    if (companyError) {
      await runAction(Promise.resolve({ error: companyError }), '');
      setIsCreating(false);
      return;
    }

    // 2. Ο λογαριασμός σύνδεσης (αν αποτύχει, σβήνουμε και την επιχείρηση)
    const result = await callManageUsers({
      action: 'create', code, password: form.password, company_id: company.id, full_name: name,
    });
    if (result.error) {
      await supabase.from('companies').delete().eq('id', company.id);
      await runAction(Promise.resolve(result), '');
      setIsCreating(false);
      return;
    }

    // 3. Σύνδεση λογαριασμού με την επιχείρηση
    const ok = await runAction(
      supabase.from('companies').update({ account_id: result.data.user_id }).eq('id', company.id),
      `Ο πελάτης «${name}» δημιουργήθηκε με Κωδικό Πελάτη ${code}.`
    );
    if (ok) {
      setCreatedClient({ name, code, password: form.password });
      setForm(EMPTY_CLIENT);
    }
    setIsCreating(false);
  };

  const openAction = (company, mode) => {
    if (openRow?.id === company.id && openRow.mode === mode) {
      setOpenRow(null);
      return;
    }
    setOpenRow({ id: company.id, mode });
    setDraft({ value: company.name, code: company.client_code || '', password: generatePassword() });
  };

  // Νέος κωδικός πρόσβασης για τη σύνδεση της επιχείρησης
  const resetCompanyPassword = async (company) => {
    const ok = await runAction(
      callManageUsers({ action: 'reset_password', user_id: company.account_id, password: draft.password }),
      `Νέος κωδικός πρόσβασης για ${company.client_code}: ${draft.password}`
    );
    if (ok) setOpenRow(null);
  };

  // Μετονομασία (αλλάζει και το όνομα που φαίνεται στο μενού του πελάτη)
  const renameCompany = async (company) => {
    const name = draft.value.trim();
    if (!name) return;
    const action = supabase
      .from('companies')
      .update({ name })
      .eq('id', company.id)
      .then((res) =>
        res.error || !company.account_id
          ? res
          : supabase.from('profiles').update({ full_name: name }).eq('id', company.account_id)
      );
    const ok = await runAction(action, `Η επιχείρηση μετονομάστηκε σε «${name}».`);
    if (ok) setOpenRow(null);
  };

  // Για επιχειρήσεις που φτιάχτηκαν πριν υπάρξει ο Κωδικός Πελάτη
  const createLogin = async (company) => {
    const code = cleanCode(draft.code);
    if (!code) {
      await runAction(fail('Συμπληρώστε Κωδικό Πελάτη.'), '');
      return;
    }
    const { error: codeError } = await supabase.from('companies').update({ client_code: code }).eq('id', company.id);
    if (codeError) {
      await runAction(Promise.resolve({ error: codeError }), '');
      return;
    }
    const result = await callManageUsers({
      action: 'create', code, password: draft.password, company_id: company.id, full_name: company.name,
    });
    if (result.error) {
      await supabase.from('companies').update({ client_code: company.client_code }).eq('id', company.id);
      await runAction(Promise.resolve(result), '');
      return;
    }
    const ok = await runAction(
      supabase.from('companies').update({ account_id: result.data.user_id }).eq('id', company.id),
      `Η σύνδεση για «${company.name}» δημιουργήθηκε.`
    );
    if (ok) {
      setCreatedClient({ name: company.name, code, password: draft.password });
      setOpenRow(null);
    }
  };

  // Διαγραφή: μόνο επιχείρηση χωρίς καταστήματα (για να μη χαθούν δεδομένα κατά λάθος)
  const deleteCompany = async (company) => {
    const count = storeCount(company.id);
    if (count > 0) {
      await runAction(
        fail(`Η «${company.name}» έχει ${count} καταστήματα. Μεταφέρετέ τα σε άλλη επιχείρηση ή σβήστε τα πρώτα.`),
        ''
      );
      return;
    }
    if (!window.confirm(`Οριστική διαγραφή της επιχείρησης «${company.name}» και της σύνδεσής της;`)) return;
    if (company.account_id) {
      const result = await callManageUsers({ action: 'delete', user_id: company.account_id });
      if (result.error) {
        await runAction(Promise.resolve(result), '');
        return;
      }
    }
    if (companyFilter === company.id) onSelectCompany('');
    await runAction(
      supabase.from('companies').delete().eq('id', company.id),
      `Η επιχείρηση «${company.name}» διαγράφηκε.`
    );
  };

  // --- Λοιποί λογαριασμοί (π.χ. διαχειριστές) ---
  const updateProfile = (profile, changes, text) =>
    runAction(supabase.from('profiles').update(changes).eq('id', profile.id), text);

  const resetProfilePassword = async (profile) => {
    const ok = await runAction(
      callManageUsers({ action: 'reset_password', user_id: profile.id, password: newPassword }),
      `Ο κωδικός πρόσβασης του ${profile.full_name} άλλαξε σε: ${newPassword}`
    );
    if (ok) setResettingProfileId(null);
  };

  const deleteProfile = (profile) => {
    if (!window.confirm(`Οριστική διαγραφή του λογαριασμού «${profile.full_name}»; Δεν θα μπορεί πια να συνδεθεί.`)) return;
    runAction(callManageUsers({ action: 'delete', user_id: profile.id }), `Ο λογαριασμός ${profile.full_name} διαγράφηκε.`);
  };

  const term = search.trim().toLowerCase();
  const visibleCompanies = companies.filter(
    (c) => !term || `${c.name} ${c.client_code || ''}`.toLowerCase().includes(term)
  );

  return (
    <div className="ad-stack">
      {/* ---------- Νέος πελάτης ---------- */}
      <div className="ad-card">
        <h3>Νέος Πελάτης</h3>
        <p className="ad-hint">
          Φτιάχνει την επιχείρηση και τη σύνδεσή της μαζί. Ο πελάτης μπαίνει στο portal με τον
          <strong> Κωδικό Πελάτη</strong> και τον <strong>κωδικό πρόσβασης</strong>, και βλέπει όλα τα καταστήματα
          που θα προσθέσετε μετά στην επιχείρηση (καρτέλα «Καταστήματα»).
        </p>
        <form className="ad-form" onSubmit={createClient}>
          <label>Όνομα επιχείρησης *
            <input
              required
              placeholder="π.χ. Σούπερ Μάρκετ Παπαδάκης Α.Ε."
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </label>
          <label>Κωδικός Πελάτη *
            <input
              required
              placeholder="π.χ. ALF-1001"
              value={form.code}
              onChange={(e) => setForm({ ...form, code: cleanCode(e.target.value) })}
            />
          </label>
          <label>Κωδικός πρόσβασης * (τουλάχιστον 8 χαρακτήρες)
            <div className="ad-password-row">
              <input
                required
                minLength={8}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
              />
              <button type="button" className="ad-button small ghost" onClick={() => setForm({ ...form, password: generatePassword() })}>
                Δημιουργία
              </button>
            </div>
          </label>
          <div className="ad-form-actions">
            <span />
            <button type="submit" className="ad-button" disabled={isCreating}>
              <Plus size={16} /> {isCreating ? 'Δημιουργία...' : 'Δημιουργία Πελάτη'}
            </button>
          </div>
        </form>

        {createdClient && (
          <div className="ad-credentials">
            <div>
              <strong>Στοιχεία σύνδεσης για «{createdClient.name}»</strong>
              <div>Κωδικός Πελάτη: <code>{createdClient.code}</code></div>
              <div>Κωδικός πρόσβασης: <code>{createdClient.password}</code></div>
              <small>Σημειώστε τα τώρα: ο κωδικός πρόσβασης δεν θα ξαναεμφανιστεί.</small>
            </div>
            <div className="ad-actions">
              <button
                type="button"
                className="ad-button small"
                onClick={() => navigator.clipboard?.writeText(
                  `Κωδικός Πελάτη: ${createdClient.code}\nΚωδικός πρόσβασης: ${createdClient.password}`
                )}
              >
                Αντιγραφή
              </button>
              <button type="button" className="ad-button small ghost" onClick={() => setCreatedClient(null)}>
                <X size={14} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ---------- Πελάτες ---------- */}
      <div className="ad-card">
        <div className="ad-card-head">
          <h3>Πελάτες ({companies.length})</h3>
          <div className="ad-search-box">
            <Search size={14} />
            <input placeholder="Αναζήτηση ονόματος ή Κωδικού Πελάτη..." value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
        </div>
        <p className="ad-hint">Πατήστε σε μια επιχείρηση για να δείτε μόνο τα δικά της σε όλες τις καρτέλες.</p>
        <div className="ad-table-wrap">
          <table className="ad-table">
            <thead>
              <tr>
                <th>Κωδικός Πελάτη</th><th>Επιχείρηση</th><th className="num">Καταστήματα</th><th>Σύνδεση</th><th />
              </tr>
            </thead>
            <tbody>
              {visibleCompanies.map((company) => {
                const isOpen = openRow?.id === company.id;
                const selected = companyFilter === company.id;
                return (
                  <Fragment key={company.id}>
                    <tr className={selected ? 'ad-row-selected ad-clickable' : 'ad-clickable'} onClick={() => onSelectCompany(selected ? '' : company.id)}>
                      <td>{company.client_code ? <code className="ad-code">{company.client_code}</code> : <span className="ad-muted">—</span>}</td>
                      <td><strong>{company.name}</strong></td>
                      <td className="num">{storeCount(company.id)}</td>
                      <td>
                        {company.account_id
                          ? <span className="ad-login-ok"><Check size={13} /> Ενεργή</span>
                          : <span className="ad-muted">Χωρίς σύνδεση</span>}
                      </td>
                      <td className="ad-actions" onClick={(e) => e.stopPropagation()}>
                        {company.account_id ? (
                          <button type="button" className="ad-button small ghost" onClick={() => openAction(company, 'password')}>
                            Κωδικός πρόσβασης
                          </button>
                        ) : (
                          <button type="button" className="ad-button small" onClick={() => openAction(company, 'login')}>
                            <Plus size={14} /> Δημιουργία σύνδεσης
                          </button>
                        )}
                        <button type="button" className="ad-button small ghost" onClick={() => openAction(company, 'rename')}>
                          Μετονομασία
                        </button>
                        <button type="button" className="ad-icon-button" title="Διαγραφή επιχείρησης" onClick={() => deleteCompany(company)}>
                          <Trash2 size={15} />
                        </button>
                      </td>
                    </tr>
                    {isOpen && (
                      <tr className="ad-expand-row">
                        <td colSpan="5">
                          {openRow.mode === 'password' && (
                            <div className="ad-password-row">
                              <span className="ad-hint" style={{ margin: 0 }}>Νέος κωδικός πρόσβασης για {company.client_code}:</span>
                              <input value={draft.password} minLength={8} onChange={(e) => setDraft({ ...draft, password: e.target.value })} />
                              <button type="button" className="ad-button small" onClick={() => resetCompanyPassword(company)}>
                                <Check size={14} /> Αλλαγή
                              </button>
                              <button type="button" className="ad-button small ghost" onClick={() => setOpenRow(null)}>Άκυρο</button>
                            </div>
                          )}
                          {openRow.mode === 'rename' && (
                            <div className="ad-password-row">
                              <span className="ad-hint" style={{ margin: 0 }}>Νέο όνομα:</span>
                              <input value={draft.value} onChange={(e) => setDraft({ ...draft, value: e.target.value })} />
                              <button type="button" className="ad-button small" onClick={() => renameCompany(company)}>
                                <Check size={14} /> Αποθήκευση
                              </button>
                              <button type="button" className="ad-button small ghost" onClick={() => setOpenRow(null)}>Άκυρο</button>
                            </div>
                          )}
                          {openRow.mode === 'login' && (
                            <div className="ad-form ad-form-compact">
                              <label>Κωδικός Πελάτη *
                                <input
                                  placeholder="π.χ. ALF-1001"
                                  value={draft.code}
                                  onChange={(e) => setDraft({ ...draft, code: cleanCode(e.target.value) })}
                                />
                              </label>
                              <label className="ad-span-2">Κωδικός πρόσβασης *
                                <input value={draft.password} minLength={8} onChange={(e) => setDraft({ ...draft, password: e.target.value })} />
                              </label>
                              <div className="ad-form-actions">
                                <span />
                                <div className="ad-actions">
                                  <button type="button" className="ad-button small ghost" onClick={() => setOpenRow(null)}>Άκυρο</button>
                                  <button type="button" className="ad-button small" onClick={() => createLogin(company)}>
                                    <Check size={14} /> Δημιουργία σύνδεσης
                                  </button>
                                </div>
                              </div>
                            </div>
                          )}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
              {visibleCompanies.length === 0 && (
                <tr><td colSpan="5" className="ad-muted">Δεν βρέθηκαν πελάτες.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ---------- Όλοι οι λογαριασμοί σύνδεσης ---------- */}
      <div className="ad-card">
        <h3>Λογαριασμοί σύνδεσης ({allProfiles.length})</h3>
        <p className="ad-hint">
          Όλοι οι λογαριασμοί που μπαίνουν στο portal. Εδώ ορίζετε π.χ. νέο διαχειριστή ή σβήνετε παλιούς δοκιμαστικούς λογαριασμούς.
        </p>
        <div className="ad-table-wrap">
          <table className="ad-table">
            <thead>
              <tr><th>Λογαριασμός</th><th>Ρόλος</th><th>Επιχείρηση</th><th /></tr>
            </thead>
            <tbody>
              {allProfiles.map((profile) => {
                const isMe = profile.id === currentUserId;
                const isResetting = resettingProfileId === profile.id;
                return (
                  <Fragment key={profile.id}>
                    <tr>
                      <td>
                        <strong>{profile.full_name || '—'}</strong>
                        {isMe && <span className="ad-me">εσείς</span>}
                      </td>
                      <td>
                        <select
                          value={profile.role}
                          disabled={isMe}
                          title={isMe ? 'Δεν μπορείτε να αλλάξετε τον δικό σας ρόλο' : ''}
                          onChange={(e) =>
                            updateProfile(
                              profile,
                              { role: e.target.value, ...(e.target.value === 'admin' ? { company_id: null } : {}) },
                              `Ο ρόλος του ${profile.full_name} άλλαξε.`
                            )
                          }
                        >
                          <option value="client">Πελάτης</option>
                          <option value="admin">Διαχειριστής</option>
                        </select>
                      </td>
                      <td>
                        {profile.role === 'admin' ? (
                          <span className="ad-muted">Όλες</span>
                        ) : (
                          <select
                            value={profile.company_id || ''}
                            onChange={(e) =>
                              updateProfile(
                                profile,
                                { company_id: e.target.value || null },
                                `Ο ${profile.full_name} συνδέθηκε με: ${companyName(e.target.value || null)}.`
                              )
                            }
                          >
                            <option value="">— Χωρίς επιχείρηση —</option>
                            {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                          </select>
                        )}
                      </td>
                      <td className="ad-actions">
                        {!isMe && (
                          <>
                            <button
                              type="button"
                              className="ad-button small ghost"
                              onClick={() => { setResettingProfileId(isResetting ? null : profile.id); setNewPassword(generatePassword()); }}
                            >
                              Κωδικός
                            </button>
                            <button type="button" className="ad-icon-button" title="Διαγραφή λογαριασμού" onClick={() => deleteProfile(profile)}>
                              <Trash2 size={15} />
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                    {isResetting && (
                      <tr className="ad-expand-row">
                        <td colSpan="4">
                          <div className="ad-password-row">
                            <span className="ad-hint" style={{ margin: 0 }}>Νέος κωδικός:</span>
                            <input value={newPassword} minLength={8} onChange={(e) => setNewPassword(e.target.value)} />
                            <button type="button" className="ad-button small" onClick={() => resetProfilePassword(profile)}>
                              <Check size={14} /> Αλλαγή
                            </button>
                            <button type="button" className="ad-button small ghost" onClick={() => setResettingProfileId(null)}>Άκυρο</button>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// =====================================================================
// 2. Καταστήματα
// =====================================================================
const EMPTY_STORE = {
  code: '', name: '', company_id: '', technician_id: '', service_type: SERVICE_TYPES[0],
  status: 'Υγιές', address: '', lat: '', lng: '',
};

function StoresTab({ companies, scopedStores, technicians, runAction, companyFilter, companyName }) {
  const [form, setForm] = useState({ ...EMPTY_STORE, company_id: companyFilter });
  const [filter, setFilter] = useState('');

  const setField = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  const addStore = async (e) => {
    e.preventDefault();
    let code = form.code.trim();
    if (code && !code.startsWith('#')) code = `#${code}`;
    const lat = parseFloat(String(form.lat).replace(',', '.'));
    const lng = parseFloat(String(form.lng).replace(',', '.'));
    const ok = await runAction(
      supabase.from('stores').insert({
        code,
        name: form.name.trim(),
        company_id: form.company_id || null,
        technician_id: form.technician_id || null,
        service_type: form.service_type,
        status: form.status,
        address: form.address.trim() || null,
        lat: Number.isFinite(lat) ? lat : null,
        lng: Number.isFinite(lng) ? lng : null,
      }),
      `Το κατάστημα ${code} δημιουργήθηκε.`
    );
    if (ok) setForm({ ...EMPTY_STORE, company_id: form.company_id });
  };

  const updateStore = (store, changes) =>
    runAction(supabase.from('stores').update(changes).eq('code', store.code), `Το ${store.code} ενημερώθηκε.`);

  const term = filter.trim().toLowerCase();
  const visibleStores = scopedStores
    .filter((s) => !term || `${s.code} ${s.name} ${s.address || ''}`.toLowerCase().includes(term))
    .sort(byCode);

  return (
    <div className="ad-stack">
      <div className="ad-card">
        <h3>Νέο Κατάστημα</h3>
        <form className="ad-form" onSubmit={addStore}>
          <label>Επιχείρηση *
            <select required value={form.company_id} onChange={setField('company_id')}>
              <option value="">— Επιλέξτε επιχείρηση —</option>
              {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label>Κωδικός *<input required placeholder="#123" value={form.code} onChange={setField('code')} /></label>
          <label>Όνομα *<input required placeholder="Πόλη - Περιοχή" value={form.name} onChange={setField('name')} /></label>
          <label>Τεχνικός
            <select value={form.technician_id} onChange={setField('technician_id')}>
              <option value="">— Κανένας —</option>
              {technicians.map((t) => <option key={t.id} value={t.id}>{t.full_name}</option>)}
            </select>
          </label>
          <label>Υπηρεσία
            <select value={form.service_type} onChange={setField('service_type')}>
              {SERVICE_TYPES.map((s) => <option key={s}>{s}</option>)}
            </select>
          </label>
          <label>Κατάσταση
            <select value={form.status} onChange={setField('status')}>
              {STATUSES.map((s) => <option key={s}>{s}</option>)}
            </select>
          </label>
          <label className="ad-span-2">Διεύθυνση<input placeholder="Οδός αριθμός, ΤΚ Πόλη" value={form.address} onChange={setField('address')} /></label>
          <label>Γεωγρ. πλάτος (lat) *<input required inputMode="decimal" placeholder="37.9838" value={form.lat} onChange={setField('lat')} /></label>
          <label>Γεωγρ. μήκος (lng) *<input required inputMode="decimal" placeholder="23.7275" value={form.lng} onChange={setField('lng')} /></label>
          <div className="ad-form-actions">
            <span className="ad-hint">Τις συντεταγμένες τις βρίσκετε στο Google Maps: δεξί κλικ στο σημείο → αντιγραφή αριθμών.</span>
            <button type="submit" className="ad-button"><Plus size={16} /> Δημιουργία</button>
          </div>
        </form>
      </div>

      <div className="ad-card">
        <div className="ad-card-head">
          <h3>
            {companyFilter ? `Καταστήματα – ${companyName(companyFilter)}` : 'Όλα τα Καταστήματα'} ({scopedStores.length})
          </h3>
          <div className="ad-search-box">
            <Search size={14} />
            <input placeholder="Αναζήτηση κωδικού, ονόματος, διεύθυνσης..." value={filter} onChange={(e) => setFilter(e.target.value)} />
          </div>
        </div>
        <div className="ad-table-wrap">
          <table className="ad-table">
            <thead>
              <tr><th>Κατάστημα</th><th>Επιχείρηση</th><th>Κατάσταση</th><th>Τεχνικός</th></tr>
            </thead>
            <tbody>
              {visibleStores.map((store) => (
                <tr key={store.id ?? store.code}>
                  <td>
                    <Link to={storePath(store.code)} className="ad-link">{store.code} – {store.name}</Link>
                  </td>
                  <td>
                    <select value={store.company_id || ''} onChange={(e) => updateStore(store, { company_id: e.target.value || null })}>
                      <option value="">— Καμία —</option>
                      {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </td>
                  <td>
                    <select value={store.status || ''} onChange={(e) => updateStore(store, { status: e.target.value })}>
                      {STATUSES.map((s) => <option key={s}>{s}</option>)}
                    </select>
                  </td>
                  <td>
                    <select value={store.technician_id || ''} onChange={(e) => updateStore(store, { technician_id: e.target.value || null })}>
                      <option value="">— Κανένας —</option>
                      {technicians.map((t) => <option key={t.id} value={t.id}>{t.full_name}</option>)}
                    </select>
                  </td>
                </tr>
              ))}
              {visibleStores.length === 0 && (
                <tr><td colSpan="4" className="ad-muted">Δεν βρέθηκαν καταστήματα.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// =====================================================================
// 3. Επισκέψεις
// =====================================================================
const EMPTY_RESULT = { result: 'Υγιές', compliance: '', notes: '', file: null, photos: [] };

function VisitsTab({
  companies, stores, technicians, upcomingVisits, completedVisits, storeByCode, technicianName, runAction,
  companyFilter,
}) {
  const emptyForm = { company_id: companyFilter, store_code: '', technician_id: '', scheduled_at: '', visit_type: 'Προγραμματισμένη' };
  const [form, setForm] = useState(emptyForm);
  const [completing, setCompleting] = useState(null); // id επίσκεψης που καταχωρείται
  const [result, setResult] = useState(EMPTY_RESULT);
  const [isSaving, setIsSaving] = useState(false);
  const [listSearch, setListSearch] = useState('');

  const chooseStore = ({ companyId, storeCode }) => {
    const store = storeByCode(storeCode);
    // ο τεχνικός του καταστήματος προεπιλέγεται
    setForm({ ...form, company_id: companyId, store_code: storeCode, technician_id: store?.technician_id || '' });
  };

  const scheduleVisit = async (e) => {
    e.preventDefault();
    const ok = await runAction(
      supabase.from('visits').insert({
        store_code: form.store_code,
        technician_id: form.technician_id || null,
        scheduled_at: new Date(form.scheduled_at).toISOString(),
        visit_type: form.visit_type,
        status: 'Προγραμματισμένη',
      }),
      `Η επίσκεψη στο ${form.store_code} προγραμματίστηκε.`
    );
    if (ok) setForm({ ...emptyForm, company_id: form.company_id });
  };

  const startCompleting = (visit) => {
    setCompleting(visit.id);
    setResult(EMPTY_RESULT);
  };

  const completeVisit = async (visit) => {
    setIsSaving(true);
    const compliance = result.compliance === '' ? null : Math.min(100, Math.max(0, Number(result.compliance)));
    // 1. Η επίσκεψη γίνεται "Ολοκληρώθηκε" με αποτέλεσμα και παρατηρήσεις
    // 2. Η κατάσταση του καταστήματος ακολουθεί το αποτέλεσμα της τελευταίας επίσκεψης
    // 3. PDF και φωτογραφίες (αν επιλέχθηκαν) ανεβαίνουν και συνδέονται με την επίσκεψη
    const action = supabase
      .from('visits')
      .update({
        status: 'Ολοκληρώθηκε',
        result: result.result,
        compliance,
        notes: result.notes.trim() || null,
      })
      .eq('id', visit.id)
      .then((response) =>
        response.error
          ? response
          : supabase.from('stores').update({ status: result.result }).eq('code', visit.store_code)
      )
      .then((response) =>
        response.error || !result.file ? response : uploadVisitReport(visit, result.file)
      )
      .then((response) =>
        response.error || result.photos.length === 0 ? response : uploadVisitPhotos(visit, result.photos)
      );
    const ok = await runAction(
      action,
      `Η επίσκεψη καταχωρήθηκε. Η κατάσταση του ${visit.store_code} έγινε «${result.result}».`
    );
    setIsSaving(false);
    if (ok) setCompleting(null);
  };

  const cancelVisit = (visit) =>
    runAction(
      supabase.from('visits').update({ status: 'Ακυρώθηκε' }).eq('id', visit.id),
      `Η επίσκεψη στο ${visit.store_code} ακυρώθηκε.`
    );

  const term = listSearch.trim().toLowerCase();
  const matches = (visit) => {
    if (!term) return true;
    const store = storeByCode(visit.store_code);
    return `${visit.store_code} ${store?.name || ''}`.toLowerCase().includes(term);
  };
  const shownUpcoming = upcomingVisits.filter(matches);
  const shownCompleted = completedVisits.filter(matches).slice(0, 30);

  return (
    <div className="ad-stack">
      <div className="ad-card">
        <h3>Προγραμματισμός Επίσκεψης</h3>
        <form className="ad-form" onSubmit={scheduleVisit}>
          <CompanyStorePicker
            companies={companies}
            stores={stores}
            companyId={form.company_id}
            storeCode={form.store_code}
            onChange={chooseStore}
            required
          />
          <label>Τεχνικός
            <select value={form.technician_id} onChange={(e) => setForm({ ...form, technician_id: e.target.value })}>
              <option value="">— Κανένας —</option>
              {technicians.map((t) => <option key={t.id} value={t.id}>{t.full_name}</option>)}
            </select>
          </label>
          <label>Ημερομηνία &amp; ώρα *
            <input
              required
              type="datetime-local"
              value={form.scheduled_at}
              onChange={(e) => setForm({ ...form, scheduled_at: e.target.value })}
            />
          </label>
          <label>Τύπος
            <select value={form.visit_type} onChange={(e) => setForm({ ...form, visit_type: e.target.value })}>
              <option>Προγραμματισμένη</option>
              <option>Έκτακτη</option>
            </select>
          </label>
          <div className="ad-form-actions">
            <span />
            <button type="submit" className="ad-button"><Plus size={16} /> Προγραμματισμός</button>
          </div>
        </form>
      </div>

      <div className="ad-search-box ad-search-wide">
        <Search size={14} />
        <input
          placeholder="Αναζήτηση επισκέψεων ανά κατάστημα (κωδικός ή όνομα)..."
          value={listSearch}
          onChange={(e) => setListSearch(e.target.value)}
        />
      </div>

      <div className="ad-card">
        <h3>Προγραμματισμένες Επισκέψεις ({shownUpcoming.length})</h3>
        <p className="ad-hint">Όταν γίνει μια επίσκεψη, πατήστε «Καταχώριση» για να περάσετε αποτέλεσμα, παρατηρήσεις, PDF και φωτογραφίες.</p>
        <div className="ad-table-wrap">
          <table className="ad-table">
            <thead>
              <tr><th>Ημερομηνία</th><th>Κατάστημα</th><th>Τεχνικός</th><th>Τύπος</th><th /></tr>
            </thead>
            <tbody>
              {shownUpcoming.map((visit) => {
                const store = storeByCode(visit.store_code);
                const isOpen = completing === visit.id;
                return (
                  <Fragment key={visit.id}>
                    <tr>
                      <td>{formatDateTime(visit.scheduled_at)}</td>
                      <td>{visit.store_code}{store ? ` – ${store.name}` : ''}</td>
                      <td>{technicianName(visit.technician_id)}</td>
                      <td>{visit.visit_type}</td>
                      <td className="ad-actions">
                        {!isOpen && (
                          <>
                            <button type="button" className="ad-button small" onClick={() => startCompleting(visit)}>
                              <Check size={14} /> Καταχώριση
                            </button>
                            <button type="button" className="ad-button small ghost" onClick={() => cancelVisit(visit)}>
                              <X size={14} /> Ακύρωση
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                    {isOpen && (
                      <tr className="ad-expand-row">
                        <td colSpan="5">
                          <div className="ad-form ad-form-compact">
                            <label>Αποτέλεσμα
                              <select value={result.result} onChange={(e) => setResult({ ...result, result: e.target.value })}>
                                {STATUSES.map((s) => <option key={s}>{s}</option>)}
                              </select>
                            </label>
                            <label>Συμμόρφωση (%)
                              <input
                                type="number" min="0" max="100" placeholder="π.χ. 85"
                                value={result.compliance}
                                onChange={(e) => setResult({ ...result, compliance: e.target.value })}
                              />
                            </label>
                            <label className="ad-span-2">Παρατηρήσεις τεχνικού
                              <textarea
                                rows="2"
                                value={result.notes}
                                onChange={(e) => setResult({ ...result, notes: e.target.value })}
                              />
                            </label>
                            <label className="ad-span-2">Αναφορά τεχνικού (PDF, προαιρετικό)
                              <input
                                type="file"
                                accept="application/pdf,.pdf"
                                onChange={(e) => setResult({ ...result, file: e.target.files[0] || null })}
                              />
                            </label>
                            <label className="ad-span-2">Φωτογραφίες (προαιρετικό, έως {MAX_PHOTOS_PER_VISIT})
                              <input
                                type="file"
                                accept="image/*"
                                multiple
                                onChange={(e) => setResult({ ...result, photos: Array.from(e.target.files || []) })}
                              />
                            </label>
                            <div className="ad-form-actions">
                              <span className="ad-muted">
                                {result.photos.length > 0 && `${result.photos.length} φωτογραφίες επιλέχθηκαν`}
                              </span>
                              <div className="ad-actions">
                                <button type="button" className="ad-button small ghost" onClick={() => setCompleting(null)}>Άκυρο</button>
                                <button type="button" className="ad-button small" disabled={isSaving} onClick={() => completeVisit(visit)}>
                                  <Check size={14} /> {isSaving ? 'Αποθήκευση...' : 'Ολοκλήρωση επίσκεψης'}
                                </button>
                              </div>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
              {shownUpcoming.length === 0 && (
                <tr><td colSpan="5" className="ad-muted">Δεν υπάρχουν προγραμματισμένες επισκέψεις.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="ad-card">
        <h3>Πρόσφατες Ολοκληρωμένες Επισκέψεις</h3>
        <p className="ad-hint">
          Εδώ επισυνάπτετε PDF και φωτογραφίες και σε επισκέψεις που έχουν ήδη καταχωριστεί.
          Τις φωτογραφίες τις βλέπετε (και τις σβήνετε) στις Λεπτομέρειες του καταστήματος.
        </p>
        <div className="ad-table-wrap">
          <table className="ad-table">
            <thead>
              <tr><th>Ημερομηνία</th><th>Κατάστημα</th><th>Τεχνικός</th><th>Αποτέλεσμα</th><th>Αναφορά PDF</th><th>Φωτογραφίες</th></tr>
            </thead>
            <tbody>
              {shownCompleted.map((visit) => {
                const store = storeByCode(visit.store_code);
                const tone = visit.result === 'Κρίσιμο' ? 'danger' : visit.result === 'Προσοχή' ? 'warning' : 'success';
                const photoCount = visit.photo_paths?.length || 0;
                return (
                  <tr key={visit.id}>
                    <td>{formatDateTime(visit.scheduled_at)}</td>
                    <td>
                      <Link to={storePath(visit.store_code)} className="ad-link">
                        {visit.store_code}{store ? ` – ${store.name}` : ''}
                      </Link>
                    </td>
                    <td>{technicianName(visit.technician_id)}</td>
                    <td>{visit.result && <span className={`status-badge ${tone}`}>{visit.result}</span>}</td>
                    <td>
                      <div className="ad-actions" style={{ justifyContent: 'flex-start' }}>
                        {visit.report_path && (
                          <button type="button" className="ad-button small ghost" onClick={() => openVisitReport(visit.report_path)}>
                            <FileText size={14} /> Άνοιγμα
                          </button>
                        )}
                        <label className="ad-button small ghost" style={{ cursor: 'pointer' }}>
                          <Upload size={14} /> {visit.report_path ? 'Αλλαγή' : 'Επισύναψη'}
                          <input
                            type="file"
                            accept="application/pdf,.pdf"
                            hidden
                            onChange={(e) => {
                              const file = e.target.files[0];
                              e.target.value = '';
                              if (file) runAction(uploadVisitReport(visit, file), `Η αναφορά PDF ανέβηκε για το ${visit.store_code}.`);
                            }}
                          />
                        </label>
                        {visit.report_path && (
                          <button
                            type="button"
                            className="ad-icon-button"
                            title="Διαγραφή PDF"
                            onClick={() => {
                              if (window.confirm('Διαγραφή της PDF αναφοράς;')) {
                                runAction(removeVisitReport(visit), 'Η αναφορά PDF διαγράφηκε.');
                              }
                            }}
                          >
                            <Trash2 size={15} />
                          </button>
                        )}
                      </div>
                    </td>
                    <td>
                      <div className="ad-actions" style={{ justifyContent: 'flex-start' }}>
                        <span className="ad-photo-count"><Camera size={14} /> {photoCount}</span>
                        {photoCount < MAX_PHOTOS_PER_VISIT && (
                          <label className="ad-button small ghost" style={{ cursor: 'pointer' }}>
                            <Plus size={14} /> Προσθήκη
                            <input
                              type="file"
                              accept="image/*"
                              multiple
                              hidden
                              onChange={(e) => {
                                const files = Array.from(e.target.files || []);
                                e.target.value = '';
                                if (files.length) {
                                  runAction(uploadVisitPhotos(visit, files), `${files.length} φωτογραφίες ανέβηκαν για το ${visit.store_code}.`);
                                }
                              }}
                            />
                          </label>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {shownCompleted.length === 0 && (
                <tr><td colSpan="6" className="ad-muted">Δεν υπάρχουν ολοκληρωμένες επισκέψεις.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// =====================================================================
// 4. Συμβάντα
// =====================================================================
function EventsTab({ companies, stores, recentEvents, storeByCode, runAction, companyFilter }) {
  const emptyForm = { company_id: companyFilter, store_code: '', severity: 'Προσοχή', category: CATEGORIES[0], description: '' };
  const [form, setForm] = useState(emptyForm);
  const [listSearch, setListSearch] = useState('');

  const addEvent = async (e) => {
    e.preventDefault();
    const ok = await runAction(
      supabase.from('events').insert({
        store_code: form.store_code,
        severity: form.severity,
        category: form.category,
        description: form.description.trim(),
        created_at: new Date().toISOString(),
      }),
      `Το συμβάν καταχωρήθηκε στο ${form.store_code}.`
    );
    if (ok) setForm({ ...form, description: '' });
  };

  const deleteEvent = (event) => {
    if (!window.confirm(`Διαγραφή του συμβάντος «${event.description}»;`)) return;
    runAction(supabase.from('events').delete().eq('id', event.id), 'Το συμβάν διαγράφηκε.');
  };

  const term = listSearch.trim().toLowerCase();
  const shownEvents = recentEvents
    .filter((event) => {
      if (!term) return true;
      const store = storeByCode(event.store_code);
      return `${event.store_code} ${store?.name || ''} ${event.description || ''}`.toLowerCase().includes(term);
    })
    .slice(0, 30);

  return (
    <div className="ad-stack">
      <div className="ad-card">
        <h3>Καταχώριση Συμβάντος</h3>
        <form className="ad-form" onSubmit={addEvent}>
          <CompanyStorePicker
            companies={companies}
            stores={stores}
            companyId={form.company_id}
            storeCode={form.store_code}
            onChange={({ companyId, storeCode }) => setForm({ ...form, company_id: companyId, store_code: storeCode })}
            required
          />
          <label>Σοβαρότητα
            <select value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value })}>
              <option>Προσοχή</option>
              <option>Κρίσιμο</option>
            </select>
          </label>
          <label>Κατηγορία
            <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
              {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <label className="ad-span-2">Περιγραφή *
            <input
              required
              placeholder="π.χ. Αυξημένη δραστηριότητα εντόμων στην κουζίνα"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </label>
          <div className="ad-form-actions">
            <span />
            <button type="submit" className="ad-button"><Plus size={16} /> Καταχώριση</button>
          </div>
        </form>
      </div>

      <div className="ad-card">
        <div className="ad-card-head">
          <h3>Πρόσφατα Συμβάντα</h3>
          <div className="ad-search-box">
            <Search size={14} />
            <input placeholder="Αναζήτηση καταστήματος ή περιγραφής..." value={listSearch} onChange={(e) => setListSearch(e.target.value)} />
          </div>
        </div>
        <div className="ad-table-wrap">
          <table className="ad-table">
            <thead>
              <tr><th>Ημερομηνία</th><th>Κατάστημα</th><th>Περιγραφή</th><th>Κατηγορία</th><th>Σοβαρότητα</th><th /></tr>
            </thead>
            <tbody>
              {shownEvents.map((event) => {
                const store = storeByCode(event.store_code);
                const tone = event.severity === 'Κρίσιμο' ? 'danger' : event.severity === 'Προσοχή' ? 'warning' : 'success';
                return (
                  <tr key={event.id}>
                    <td>{formatDateTime(event.created_at)}</td>
                    <td>{event.store_code}{store ? ` – ${store.name}` : ''}</td>
                    <td>{event.description}</td>
                    <td>{event.category || 'Λοιπά'}</td>
                    <td><span className={`status-badge ${tone}`}>{event.severity}</span></td>
                    <td className="ad-actions">
                      <button type="button" className="ad-icon-button" title="Διαγραφή" onClick={() => deleteEvent(event)}>
                        <Trash2 size={15} />
                      </button>
                    </td>
                  </tr>
                );
              })}
              {shownEvents.length === 0 && (
                <tr><td colSpan="6" className="ad-muted">Δεν υπάρχουν συμβάντα.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// =====================================================================
// 5. Τεχνικοί
// =====================================================================
const EMPTY_TECHNICIAN = { full_name: '', phone: '', email: '' };

function TechniciansTab({ technicians, stores, runAction }) {
  const [form, setForm] = useState(EMPTY_TECHNICIAN);
  const [editingId, setEditingId] = useState(null);
  const [draft, setDraft] = useState(EMPTY_TECHNICIAN);

  const storesOf = (id) => stores.filter((s) => s.technician_id === id);

  const clean = (t) => ({
    full_name: t.full_name.trim(),
    phone: t.phone.trim() || null,
    email: t.email.trim() || null,
  });

  const addTechnician = async (e) => {
    e.preventDefault();
    const ok = await runAction(
      supabase.from('technicians').insert(clean(form)),
      `Ο τεχνικός ${form.full_name.trim()} προστέθηκε.`
    );
    if (ok) setForm(EMPTY_TECHNICIAN);
  };

  const startEditing = (technician) => {
    setEditingId(technician.id);
    setDraft({ full_name: technician.full_name || '', phone: technician.phone || '', email: technician.email || '' });
  };

  const saveTechnician = async (technician) => {
    if (!draft.full_name.trim()) return;
    const ok = await runAction(
      supabase.from('technicians').update(clean(draft)).eq('id', technician.id),
      `Τα στοιχεία του ${draft.full_name.trim()} ενημερώθηκαν.`
    );
    if (ok) setEditingId(null);
  };

  const deleteTechnician = (technician) => {
    const count = storesOf(technician.id).length;
    const warning = count
      ? `\n\nΕίναι υπεύθυνος σε ${count} καταστήματα: θα μείνουν χωρίς τεχνικό μέχρι να ορίσετε άλλον.`
      : '';
    if (!window.confirm(`Διαγραφή του τεχνικού «${technician.full_name}»;${warning}`)) return;
    runAction(
      supabase.from('technicians').delete().eq('id', technician.id),
      `Ο τεχνικός ${technician.full_name} διαγράφηκε.`
    );
  };

  return (
    <div className="ad-stack">
      <div className="ad-card">
        <h3>Νέος Τεχνικός</h3>
        <p className="ad-hint">
          Οι τεχνικοί εμφανίζονται στις επιλογές «Τεχνικός» των καταστημάτων και των επισκέψεων.
          Ο πελάτης βλέπει όνομα και τηλέφωνο του υπεύθυνου τεχνικού στις Λεπτομέρειες καταστήματος.
        </p>
        <form className="ad-form" onSubmit={addTechnician}>
          <label>Ονοματεπώνυμο *
            <input required placeholder="π.χ. Γιάννης Παπαδόπουλος" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
          </label>
          <label>Τηλέφωνο
            <input type="tel" placeholder="π.χ. 698 123 4567" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </label>
          <label>Email
            <input type="email" placeholder="π.χ. g.papadopoulos@alfazer.gr" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </label>
          <div className="ad-form-actions">
            <span />
            <button type="submit" className="ad-button"><Plus size={16} /> Προσθήκη Τεχνικού</button>
          </div>
        </form>
      </div>

      <div className="ad-card">
        <h3>Τεχνικοί ({technicians.length})</h3>
        <div className="ad-table-wrap">
          <table className="ad-table">
            <thead>
              <tr><th>Ονοματεπώνυμο</th><th>Τηλέφωνο</th><th>Email</th><th className="num">Καταστήματα</th><th /></tr>
            </thead>
            <tbody>
              {technicians.map((technician) =>
                editingId === technician.id ? (
                  <tr key={technician.id} className="ad-expand-row">
                    <td><input value={draft.full_name} onChange={(e) => setDraft({ ...draft, full_name: e.target.value })} /></td>
                    <td><input type="tel" value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} /></td>
                    <td><input type="email" value={draft.email} onChange={(e) => setDraft({ ...draft, email: e.target.value })} /></td>
                    <td className="num">{storesOf(technician.id).length}</td>
                    <td className="ad-actions">
                      <button type="button" className="ad-button small ghost" onClick={() => setEditingId(null)}>Άκυρο</button>
                      <button type="button" className="ad-button small" onClick={() => saveTechnician(technician)}>
                        <Check size={14} /> Αποθήκευση
                      </button>
                    </td>
                  </tr>
                ) : (
                  <tr key={technician.id}>
                    <td><strong>{technician.full_name}</strong></td>
                    <td>{technician.phone || <span className="ad-muted">—</span>}</td>
                    <td>{technician.email || <span className="ad-muted">—</span>}</td>
                    <td className="num">{storesOf(technician.id).length}</td>
                    <td className="ad-actions">
                      <button type="button" className="ad-button small ghost" onClick={() => startEditing(technician)}>Επεξεργασία</button>
                      <button type="button" className="ad-icon-button" title="Διαγραφή τεχνικού" onClick={() => deleteTechnician(technician)}>
                        <Trash2 size={15} />
                      </button>
                    </td>
                  </tr>
                )
              )}
              {technicians.length === 0 && (
                <tr><td colSpan="5" className="ad-muted">Δεν υπάρχουν τεχνικοί ακόμα. Προσθέστε τον πρώτο παραπάνω.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default Admin;