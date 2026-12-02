import { useState, useEffect } from 'react';
import { Search, X } from 'lucide-react';
import { supabase } from './supabaseClient';
import { getRegion } from './riskStats';

// Πόλη -> Περιφέρεια (για το φίλτρο "Περιφέρεια").
// Αν μια πόλη δεν είναι εδώ, εμφανίζεται με το όνομά της.
const CITY_TO_PERIFEREIA = {
  'Αθήνα': 'Αττική',
  'Πειραιάς': 'Αττική',
  'Δυτική Αττική': 'Αττική',
  'Θεσσαλονίκη': 'Κεντρική Μακεδονία',
  'Πάτρα': 'Δυτική Ελλάδα',
  'Λάρισα': 'Θεσσαλία',
  'Βόλος': 'Θεσσαλία',
  'Ιωάννινα': 'Ήπειρος',
  'Καβάλα': 'Αν. Μακεδονία & Θράκη',
  'Αλεξανδρούπολη': 'Αν. Μακεδονία & Θράκη',
  'Ηράκλειο': 'Κρήτη',
  'Χανιά': 'Κρήτη',
  'Τρίπολη': 'Πελοπόννησος',
  'Καλαμάτα': 'Πελοπόννησος',
  'Ρόδος': 'Νότιο Αιγαίο',
  'Κέρκυρα': 'Ιόνια Νησιά',
  'Κοζάνη': 'Δυτική Μακεδονία',
  'Χαλκίδα': 'Στερεά Ελλάδα',
};

export const getPerifereia = (store) =>
  store.perifereia || CITY_TO_PERIFEREIA[getRegion(store)] || getRegion(store);

export const EMPTY_FILTERS = { search: '', company: '', perifereia: '', status: '', service: '' };

// Εφαρμόζει τα φίλτρα σε μια λίστα καταστημάτων
export function applyStoreFilters(stores, filters) {
  const term = filters.search.trim().toLowerCase();
  return stores.filter((store) => {
    if (filters.company && store.company_id !== filters.company) return false;
    if (filters.perifereia && getPerifereia(store) !== filters.perifereia) return false;
    if (filters.status && store.status !== filters.status) return false;
    if (filters.service && store.service_type !== filters.service) return false;
    if (term) {
      const text = `${store.code || ''} ${store.name || ''} ${getRegion(store)}`.toLowerCase();
      if (!text.includes(term)) return false;
    }
    return true;
  });
}

const uniqueSorted = (values) =>
  [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b, 'el'));

// Η μπάρα με αναζήτηση + 3 λίστες επιλογής
function StoreFilters({ stores, filters, onChange, resultCount }) {
  // Επιχειρήσεις: ο admin βλέπει όλες, ο πελάτης μόνο τη δική του (τότε το φίλτρο κρύβεται)
  const [companies, setCompanies] = useState([]);
  useEffect(() => {
    let cancelled = false;
    supabase.from('companies').select('id, name').order('name').then(({ data }) => {
      if (!cancelled) setCompanies(data || []);
    });
    return () => { cancelled = true; };
  }, []);

  // Οι υπόλοιπες λίστες δείχνουν μόνο ό,τι υπάρχει στην επιλεγμένη επιχείρηση
  const companyStores = filters.company ? stores.filter((s) => s.company_id === filters.company) : stores;
  const perifereies = uniqueSorted(companyStores.map(getPerifereia));
  const services = uniqueSorted(companyStores.map((s) => s.service_type));
  const set = (field) => (e) => onChange({ ...filters, [field]: e.target.value });
  const isFiltered = Object.values(filters).some(Boolean);

  return (
    <div className="store-filters">
      <div className="store-filters-search">
        <Search size={18} color="#6b778c" />
        <input
          type="text"
          placeholder="Αναζήτηση καταστήματος..."
          value={filters.search}
          onChange={set('search')}
        />
      </div>

      {companies.length > 1 && (
        <label className="store-filter">
          <span>Επιχείρηση</span>
          <select
            value={filters.company}
            onChange={(e) => onChange({ ...filters, company: e.target.value, perifereia: '', service: '' })}
          >
            <option value="">Όλες</option>
            {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
      )}

      <label className="store-filter">
        <span>Περιφέρεια</span>
        <select value={filters.perifereia} onChange={set('perifereia')}>
          <option value="">Όλες</option>
          {perifereies.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
      </label>

      <label className="store-filter">
        <span>Κατάσταση</span>
        <select value={filters.status} onChange={set('status')}>
          <option value="">Όλες</option>
          <option value="Κρίσιμο">Κρίσιμο</option>
          <option value="Προσοχή">Προσοχή</option>
          <option value="Υγιές">Υγιές</option>
        </select>
      </label>

      <label className="store-filter">
        <span>Τύπος Υπηρεσίας</span>
        <select value={filters.service} onChange={set('service')}>
          <option value="">Όλες</option>
          {services.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </label>

      {isFiltered && (
        <button type="button" className="store-filters-clear" onClick={() => onChange(EMPTY_FILTERS)}>
          <X size={14} /> Καθαρισμός
          {resultCount !== undefined && <small>({resultCount} αποτελέσματα)</small>}
        </button>
      )}
    </div>
  );
}

export default StoreFilters;
