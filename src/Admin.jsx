import { Fragment, useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2, Store as StoreIcon, CalendarCheck, AlertTriangle, Plus, Check, X, Trash2,
  FileText, Upload, Camera, Search,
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
  { id: 'clients', label: 'Πελάτες & Χρήστες', icon: Building2 },
  { id: 'stores', label: 'Καταστήματα', icon: StoreIcon },
  { id: 'visits', label: 'Επισκέψεις', icon: CalendarCheck },
  { id: 'events', label: 'Συμβάντα', icon: AlertTriangle },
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
  if (error.code === '23505') return 'Υπάρχει ήδη εγγραφή με αυτά τα στοιχεία (π.χ. ίδιος κωδικός καταστήματος).';
  if (error.code === '42501') return 'Δεν έχετε δικαίωμα για αυτή την ενέργεια.';
  if (error.code === '23502') return `Λείπει υποχρεωτικό πεδίο: ${error.message}`;
  if (error.code === '42P01') return 'Λείπει πίνακας στη βάση. Έχει τρέξει το 06_store_access_photos.sql;';
  return `Σφάλμα: ${error.message}`;
}

// =====================================================================
// Κοινά κομμάτια: επιλογή Επιχείρηση → Κατάστημα, λίστα καταστημάτων με κουτάκια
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

// Λίστα καταστημάτων με κουτάκια + αναζήτηση (για πρόσβαση λογαριασμού)
function StoreChecklist({ stores, selected, onChange }) {
  const [term, setTerm] = useState('');
  const search = term.trim().toLowerCase();
  const visible = stores
    .filter((s) => !search || `${s.code} ${s.name}`.toLowerCase().includes(search))
    .sort(byCode);

  const toggle = (code) =>
    onChange(selected.includes(code) ? selected.filter((c) => c !== code) : [...selected, code]);

  if (stores.length === 0) {
    return <div className="ad-hint">Η επιχείρηση δεν έχει ακόμα καταστήματα.</div>;
  }

  return (
    <div className="ad-checklist">
      <div className="ad-checklist-head">
        <div className="ad-search-box">
          <Search size={14} />
          <input placeholder="Αναζήτηση καταστήματος..." value={term} onChange={(e) => setTerm(e.target.value)} />
        </div>
        <button type="button" className="ad-text-button" onClick={() => onChange(stores.map((s) => s.code))}>Όλα</button>
        <button type="button" className="ad-text-button" onClick={() => onChange([])}>Κανένα</button>
        <span className="ad-muted">{selected.length} επιλεγμένα</span>
      </div>
      <div className="ad-checklist-items">
        {visible.map((store) => (
          <label key={store.code} className="ad-check">
            <input type="checkbox" checked={selected.includes(store.code)} onChange={() => toggle(store.code)} />
            <span><strong>{store.code}</strong> – {store.name}</span>
          </label>
        ))}
        {visible.length === 0 && <div className="ad-muted">Κανένα αποτέλεσμα.</div>}
      </div>
    </div>
  );
}

// Επιλογή "όλα τα καταστήματα" / "συγκεκριμένα" + λίστα
function StoreAccessEditor({ stores, mode, selected, onModeChange, onSelectedChange }) {
  return (
    <div className="ad-access">
      <div className="ad-radio-row">
        <label className="ad-radio">
          <input type="radio" checked={mode === 'all'} onChange={() => onModeChange('all')} />
          Όλα τα καταστήματα της επιχείρησης ({stores.length})
        </label>
        <label className="ad-radio">
          <input type="radio" checked={mode === 'specific'} onChange={() => onModeChange('specific')} />
          Μόνο συγκεκριμένα καταστήματα
        </label>
      </div>
      {mode === 'specific' && (
        <StoreChecklist stores={stores} selected={selected} onChange={onSelectedChange} />
      )}
    </div>
  );
}

// =====================================================================
// Η σελίδα
// =====================================================================
function Admin({ currentUserId }) {
  const [activeTab, setActiveTab] = useState('clients');
  const [companies, setCompanies] = useState([]);
  const [profiles, setProfiles] = useState([]);
  const [profileStores, setProfileStores] = useState([]); // { profile_id, store_code }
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
      companiesRes, profilesRes, storesRes, techniciansRes, visitsRes, eventsRes, completedRes, accessRes,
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
      supabase.from('profile_stores').select('profile_id, store_code'),
    ]);
    setCompanies(companiesRes.data || []);
    setProfiles(profilesRes.data || []);
    setStores(storesRes.data || []);
    setTechnicians(techniciansRes.data || []);
    setUpcomingVisits(visitsRes.data || []);
    setCompletedVisits(completedRes.data || []);
    setRecentEvents(eventsRes.data || []);
    setProfileStores(accessRes.error ? [] : accessRes.data || []);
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
    profiles: companyFilter ? profiles.filter((p) => p.company_id === companyFilter) : profiles,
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
              profiles={scoped.profiles}
              allProfiles={profiles}
              profileStores={profileStores}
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
        </>
      )}
    </div>
  );
}

// =====================================================================
// 1. Πελάτες & Χρήστες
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

// Αποθηκεύει σε ποια καταστήματα έχει πρόσβαση ένας λογαριασμός
// (κενή λίστα = όλα τα καταστήματα της επιχείρησης)
async function saveStoreAccess(profileId, storeCodes) {
  const { error } = await supabase.from('profile_stores').delete().eq('profile_id', profileId);
  if (error) return { error };
  if (storeCodes.length === 0) return { error: null };
  return supabase
    .from('profile_stores')
    .insert(storeCodes.map((code) => ({ profile_id: profileId, store_code: code })));
}

// Τυχαίος κωδικός πρόσβασης 10 χαρακτήρων (χωρίς μπερδευτικά: 0/O, 1/l/I)
function generatePassword() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  const values = new Uint32Array(10);
  crypto.getRandomValues(values);
  return Array.from(values, (v) => chars[v % chars.length]).join('');
}

const EMPTY_ACCOUNT = { code: '', full_name: '', password: '', company_id: '', mode: 'all', store_codes: [] };

function ClientsTab({
  companies, stores, profiles, allProfiles, profileStores, currentUserId, companyName, runAction,
  companyFilter, onSelectCompany,
}) {
  const [newCompany, setNewCompany] = useState('');
  const [account, setAccount] = useState({ ...EMPTY_ACCOUNT, company_id: companyFilter });
  const [isCreating, setIsCreating] = useState(false);
  const [createdAccount, setCreatedAccount] = useState(null); // στοιχεία για να τα δώσετε στον πελάτη
  const [resettingId, setResettingId] = useState(null);
  const [newPassword, setNewPassword] = useState('');
  const [editingAccessId, setEditingAccessId] = useState(null);
  const [accessDraft, setAccessDraft] = useState({ mode: 'all', store_codes: [] });

  const storesOf = (companyId) => stores.filter((s) => s.company_id === companyId);
  const accessOf = (profileId) => profileStores.filter((a) => a.profile_id === profileId).map((a) => a.store_code);

  const addCompany = async (e) => {
    e.preventDefault();
    const name = newCompany.trim();
    if (!name) return;
    const ok = await runAction(
      supabase.from('companies').insert({ name }),
      `Η επιχείρηση «${name}» δημιουργήθηκε.`
    );
    if (ok) setNewCompany('');
  };

  const createAccount = async (e) => {
    e.preventDefault();
    if (account.mode === 'specific' && account.store_codes.length === 0) {
      await runAction(
        Promise.resolve({ error: { friendly: true, message: 'Επιλέξτε τουλάχιστον ένα κατάστημα, ή «Όλα τα καταστήματα».' } }),
        ''
      );
      return;
    }
    setIsCreating(true);
    const result = await callManageUsers({
      action: 'create',
      code: account.code,
      password: account.password,
      company_id: account.company_id,
      full_name: account.full_name,
    });
    // Αν επιλέχθηκαν συγκεκριμένα καταστήματα, τα αποθηκεύουμε στον νέο λογαριασμό
    const withAccess = result.error || account.mode === 'all'
      ? result
      : await saveStoreAccess(result.data.user_id, account.store_codes);
    const ok = await runAction(
      Promise.resolve(withAccess),
      `Ο λογαριασμός ${account.code.toUpperCase()} δημιουργήθηκε.`
    );
    if (ok) {
      setCreatedAccount({
        code: result.data.client_code,
        password: account.password,
        company: companyName(account.company_id),
        access: account.mode === 'all'
          ? 'Όλα τα καταστήματα'
          : `${account.store_codes.length} καταστήματα: ${account.store_codes.join(', ')}`,
      });
      setAccount({ ...EMPTY_ACCOUNT, company_id: companyFilter });
    }
    setIsCreating(false);
  };

  const resetPassword = async (profile) => {
    const ok = await runAction(
      callManageUsers({ action: 'reset_password', user_id: profile.id, password: newPassword }),
      `Ο κωδικός πρόσβασης του ${profile.full_name} άλλαξε σε: ${newPassword}`
    );
    if (ok) {
      setResettingId(null);
      setNewPassword('');
    }
  };

  const deleteAccount = (profile) => {
    if (!window.confirm(`Οριστική διαγραφή του λογαριασμού «${profile.full_name}»; Δεν θα μπορεί πια να συνδεθεί.`)) return;
    runAction(
      callManageUsers({ action: 'delete', user_id: profile.id }),
      `Ο λογαριασμός ${profile.full_name} διαγράφηκε.`
    );
  };

  const updateProfile = (profile, changes, text) =>
    runAction(supabase.from('profiles').update(changes).eq('id', profile.id), text);

  // Αλλαγή επιχείρησης: τα καταστήματα της παλιάς δεν ισχύουν πια
  const changeCompany = (profile, companyId) =>
    runAction(
      supabase
        .from('profiles')
        .update({ company_id: companyId || null })
        .eq('id', profile.id)
        .then((res) => (res.error ? res : saveStoreAccess(profile.id, []))),
      `Ο ${profile.full_name} συνδέθηκε με: ${companyName(companyId || null)} (όλα τα καταστήματα).`
    );

  const startEditingAccess = (profile) => {
    const current = accessOf(profile.id);
    setEditingAccessId(profile.id);
    setAccessDraft({ mode: current.length ? 'specific' : 'all', store_codes: current });
  };

  const saveAccess = async (profile) => {
    if (accessDraft.mode === 'specific' && accessDraft.store_codes.length === 0) {
      await runAction(
        Promise.resolve({ error: { friendly: true, message: 'Επιλέξτε τουλάχιστον ένα κατάστημα, ή «Όλα τα καταστήματα».' } }),
        ''
      );
      return;
    }
    const ok = await runAction(
      saveStoreAccess(profile.id, accessDraft.mode === 'all' ? [] : accessDraft.store_codes),
      `Η πρόσβαση του ${profile.full_name} ενημερώθηκε.`
    );
    if (ok) setEditingAccessId(null);
  };

  const accountStores = storesOf(account.company_id);

  return (
    <div className="ad-stack">
      {/* ---------- Νέος λογαριασμός πελάτη ---------- */}
      <div className="ad-card">
        <h3>Νέος Λογαριασμός Πελάτη</h3>
        <p className="ad-hint">
          Ο πελάτης συνδέεται με τον <strong>Κωδικό Πελάτη</strong> και τον <strong>κωδικό πρόσβασης</strong> που ορίζετε εδώ.
          Διαλέξτε πρώτα την επιχείρηση και μετά αν θα βλέπει όλα τα καταστήματά της ή μόνο κάποια
          (π.χ. ο υπεύθυνος ενός καταστήματος).
        </p>
        <form className="ad-form" onSubmit={createAccount}>
          <label>1. Επιχείρηση *
            <select
              required
              value={account.company_id}
              onChange={(e) => setAccount({ ...account, company_id: e.target.value, mode: 'all', store_codes: [] })}
            >
              <option value="">— Επιλέξτε επιχείρηση —</option>
              {companies.map((c) => (
                <option key={c.id} value={c.id}>{c.name} ({storesOf(c.id).length} καταστήματα)</option>
              ))}
            </select>
          </label>
          <label>Κωδικός Πελάτη *
            <input
              required
              placeholder="π.χ. ALF-1001"
              value={account.code}
              onChange={(e) => setAccount({ ...account, code: e.target.value.toUpperCase().replace(/\s/g, '') })}
            />
          </label>
          <label>Όνομα (εμφανίζεται στο μενού)
            <input
              placeholder="π.χ. Γιώργος Παπαδάκης"
              value={account.full_name}
              onChange={(e) => setAccount({ ...account, full_name: e.target.value })}
            />
          </label>

          <div className="ad-span-full">
            <div className="ad-field-label">2. Καταστήματα που θα βλέπει</div>
            {account.company_id ? (
              <StoreAccessEditor
                stores={accountStores}
                mode={account.mode}
                selected={account.store_codes}
                onModeChange={(mode) => setAccount({ ...account, mode })}
                onSelectedChange={(store_codes) => setAccount({ ...account, store_codes })}
              />
            ) : (
              <div className="ad-hint" style={{ margin: 0 }}>Διαλέξτε πρώτα επιχείρηση.</div>
            )}
          </div>

          <label className="ad-span-2">3. Κωδικός πρόσβασης * (τουλάχιστον 8 χαρακτήρες)
            <div className="ad-password-row">
              <input
                required
                minLength={8}
                value={account.password}
                onChange={(e) => setAccount({ ...account, password: e.target.value })}
              />
              <button type="button" className="ad-button small ghost" onClick={() => setAccount({ ...account, password: generatePassword() })}>
                Δημιουργία
              </button>
            </div>
          </label>
          <div className="ad-form-actions">
            <span className="ad-hint">Δεν υπάρχει η επιχείρηση; Φτιάξτε την πρώτα στο «Επιχειρήσεις-Πελάτες» παρακάτω.</span>
            <button type="submit" className="ad-button" disabled={isCreating}>
              <Plus size={16} /> {isCreating ? 'Δημιουργία...' : 'Δημιουργία Λογαριασμού'}
            </button>
          </div>
        </form>

        {createdAccount && (
          <div className="ad-credentials">
            <div>
              <strong>Στοιχεία σύνδεσης για τον πελάτη ({createdAccount.company})</strong>
              <div>Κωδικός Πελάτη: <code>{createdAccount.code}</code></div>
              <div>Κωδικός πρόσβασης: <code>{createdAccount.password}</code></div>
              <div className="ad-muted">Πρόσβαση: {createdAccount.access}</div>
              <small>Σημειώστε τα τώρα: ο κωδικός πρόσβασης δεν θα ξαναεμφανιστεί.</small>
            </div>
            <div className="ad-actions">
              <button
                type="button"
                className="ad-button small"
                onClick={() => navigator.clipboard?.writeText(
                  `Κωδικός Πελάτη: ${createdAccount.code}\nΚωδικός πρόσβασης: ${createdAccount.password}`
                )}
              >
                Αντιγραφή
              </button>
              <button type="button" className="ad-button small ghost" onClick={() => setCreatedAccount(null)}>
                <X size={14} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ---------- Επιχειρήσεις ---------- */}
      <div className="ad-card">
        <h3>Επιχειρήσεις-Πελάτες</h3>
        <form className="ad-inline-form" onSubmit={addCompany}>
          <input
            type="text"
            placeholder="Όνομα νέας επιχείρησης"
            value={newCompany}
            onChange={(e) => setNewCompany(e.target.value)}
          />
          <button type="submit" className="ad-button"><Plus size={16} /> Προσθήκη</button>
        </form>
        <p className="ad-hint">Πατήστε σε μια επιχείρηση για να δείτε μόνο τα δικά της σε όλες τις καρτέλες.</p>
        <div className="ad-table-wrap">
          <table className="ad-table">
            <thead>
              <tr><th>Επιχείρηση</th><th className="num">Καταστήματα</th><th className="num">Λογαριασμοί</th></tr>
            </thead>
            <tbody>
              {companies.map((company) => (
                <tr
                  key={company.id}
                  className={companyFilter === company.id ? 'ad-row-selected ad-clickable' : 'ad-clickable'}
                  onClick={() => onSelectCompany(companyFilter === company.id ? '' : company.id)}
                >
                  <td><strong>{company.name}</strong></td>
                  <td className="num">{storesOf(company.id).length}</td>
                  <td className="num">{allProfiles.filter((p) => p.company_id === company.id).length}</td>
                </tr>
              ))}
              {companies.length === 0 && (
                <tr><td colSpan="3" className="ad-muted">Δεν υπάρχουν επιχειρήσεις ακόμα.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ---------- Λογαριασμοί ---------- */}
      <div className="ad-card">
        <h3>Λογαριασμοί {companyFilter ? `– ${companyName(companyFilter)}` : 'Χρηστών'} ({profiles.length})</h3>
        <div className="ad-table-wrap">
          <table className="ad-table">
            <thead>
              <tr><th>Χρήστης</th><th>Ρόλος</th><th>Επιχείρηση</th><th>Καταστήματα</th><th /></tr>
            </thead>
            <tbody>
              {profiles.map((profile) => {
                const isMe = profile.id === currentUserId;
                const isResetting = resettingId === profile.id;
                const isEditingAccess = editingAccessId === profile.id;
                const access = accessOf(profile.id);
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
                          <select value={profile.company_id || ''} onChange={(e) => changeCompany(profile, e.target.value)}>
                            <option value="">— Χωρίς επιχείρηση —</option>
                            {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                          </select>
                        )}
                      </td>
                      <td>
                        {profile.role === 'admin' ? (
                          <span className="ad-muted">Όλα</span>
                        ) : !profile.company_id ? (
                          <span className="ad-muted">—</span>
                        ) : (
                          <button
                            type="button"
                            className="ad-access-button"
                            onClick={() => (isEditingAccess ? setEditingAccessId(null) : startEditingAccess(profile))}
                            title="Αλλαγή καταστημάτων"
                          >
                            {access.length ? `${access.length} καταστήματα` : 'Όλα'} ▾
                          </button>
                        )}
                      </td>
                      <td className="ad-actions">
                        {!isMe && (
                          <>
                            <button
                              type="button"
                              className="ad-button small ghost"
                              title="Νέος κωδικός πρόσβασης"
                              onClick={() => { setResettingId(isResetting ? null : profile.id); setNewPassword(generatePassword()); }}
                            >
                              Κωδικός
                            </button>
                            <button type="button" className="ad-icon-button" title="Διαγραφή λογαριασμού" onClick={() => deleteAccount(profile)}>
                              <Trash2 size={15} />
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                    {isEditingAccess && (
                      <tr className="ad-expand-row">
                        <td colSpan="5">
                          <div className="ad-field-label">Καταστήματα που βλέπει ο {profile.full_name}</div>
                          <StoreAccessEditor
                            stores={storesOf(profile.company_id)}
                            mode={accessDraft.mode}
                            selected={accessDraft.store_codes}
                            onModeChange={(mode) => setAccessDraft({ ...accessDraft, mode })}
                            onSelectedChange={(store_codes) => setAccessDraft({ ...accessDraft, store_codes })}
                          />
                          <div className="ad-actions" style={{ marginTop: 10 }}>
                            <button type="button" className="ad-button small ghost" onClick={() => setEditingAccessId(null)}>Άκυρο</button>
                            <button type="button" className="ad-button small" onClick={() => saveAccess(profile)}>
                              <Check size={14} /> Αποθήκευση
                            </button>
                          </div>
                        </td>
                      </tr>
                    )}
                    {isResetting && (
                      <tr className="ad-expand-row">
                        <td colSpan="5">
                          <div className="ad-password-row">
                            <span className="ad-hint" style={{ margin: 0 }}>Νέος κωδικός:</span>
                            <input value={newPassword} minLength={8} onChange={(e) => setNewPassword(e.target.value)} />
                            <button type="button" className="ad-button small" onClick={() => resetPassword(profile)}>
                              <Check size={14} /> Αλλαγή
                            </button>
                            <button type="button" className="ad-button small ghost" onClick={() => setResettingId(null)}>Άκυρο</button>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
              {profiles.length === 0 && (
                <tr><td colSpan="5" className="ad-muted">Δεν υπάρχουν λογαριασμοί για αυτή την επιχείρηση.</td></tr>
              )}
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

export default Admin;
