import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search } from 'lucide-react';
import { supabase } from './supabaseClient';
import { getRegion } from './riskStats';

const DAY = 24 * 60 * 60 * 1000;

const STATUS_TONE = { 'Κρίσιμο': 'danger', 'Προσοχή': 'warning', 'Υγιές': 'success' };
const STATUS_ORDER = { 'Κρίσιμο': 0, 'Προσοχή': 1, 'Υγιές': 2 };

const storePath = (code) => `/stores/${String(code || '').replace('#', '')}`;

const formatDate = (value) => {
  if (!value) return '–';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value); // π.χ. αν η στήλη last_visit είναι κείμενο
  return date.toLocaleDateString('el-GR', { day: 'numeric', month: 'short', year: 'numeric' });
};

function Stores() {
  const navigate = useNavigate();
  const [stores, setStores] = useState([]);
  const [lastVisitByStore, setLastVisitByStore] = useState({});
  const [eventsByStore, setEventsByStore] = useState({});
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('Όλες');
  const [companies, setCompanies] = useState([]);
  const [companyFilter, setCompanyFilter] = useState('');

  useEffect(() => {
    let cancelled = false;

    async function fetchData() {
      // Καταστήματα (+ τεχνικός, αν υπάρχει ο πίνακας technicians)
      let storesResult = await supabase.from('stores').select('*, technicians(full_name)');
      if (storesResult.error) {
        storesResult = await supabase.from('stores').select('*');
      }

      const since = new Date(Date.now() - 30 * DAY).toISOString();
      const [visitsResult, eventsResult, companiesResult] = await Promise.all([
        supabase
          .from('visits')
          .select('store_code, scheduled_at')
          .eq('status', 'Ολοκληρώθηκε')
          .order('scheduled_at', { ascending: false }),
        supabase.from('events').select('store_code').gte('created_at', since),
        supabase.from('companies').select('id, name').order('name'),
      ]);
      if (cancelled) return;

      // Τελευταία επίσκεψη ανά κατάστημα
      const lastVisits = {};
      for (const visit of visitsResult.data || []) {
        if (!lastVisits[visit.store_code]) lastVisits[visit.store_code] = visit.scheduled_at;
      }

      // Συμβάντα 30 ημερών ανά κατάστημα
      const eventCounts = {};
      for (const event of eventsResult.data || []) {
        eventCounts[event.store_code] = (eventCounts[event.store_code] || 0) + 1;
      }

      setStores(storesResult.data || []);
      setLastVisitByStore(lastVisits);
      setEventsByStore(eventCounts);
      setCompanies(companiesResult.data || []);
      setIsLoading(false);
    }

    fetchData();
    return () => { cancelled = true; };
  }, []);

  // Αναζήτηση + φίλτρο κατάστασης, ταξινόμηση: πρώτα τα κρίσιμα
  const term = searchTerm.trim().toLowerCase();
  // Ο admin βλέπει πολλές επιχειρήσεις: πρώτα επιλέγει επιχείρηση, μετά ψάχνει κατάστημα
  const showCompanies = companies.length > 1;
  const companyName = (id) => companies.find((c) => c.id === id)?.name || '–';
  const companyStores = companyFilter ? stores.filter((s) => s.company_id === companyFilter) : stores;
  const visibleStores = companyStores
    .filter((store) => statusFilter === 'Όλες' || store.status === statusFilter)
    .filter((store) => {
      if (!term) return true;
      return [store.code, store.name, getRegion(store), store.technicians?.full_name, store.service_type, store.address]
        .some((value) => String(value || '').toLowerCase().includes(term));
    })
    .sort((a, b) =>
      (STATUS_ORDER[a.status] ?? 3) - (STATUS_ORDER[b.status] ?? 3)
      || String(a.code).localeCompare(String(b.code))
    );

  const countByStatus = (status) => companyStores.filter((s) => s.status === status).length;

  return (
    <div className="dashboard-content">
      <div className="dashboard-header">
        <h1>Λίστα Καταστημάτων</h1>
        <p>Διαχειριστείτε και δείτε την κατάσταση όλων των σημείων του δικτύου σας.</p>
      </div>

      <div className="stores-container">
        <div className="stores-toolbar">
          {showCompanies && (
            <select
              className="stores-company-select"
              value={companyFilter}
              onChange={(e) => setCompanyFilter(e.target.value)}
              aria-label="Επιχείρηση"
            >
              <option value="">Όλες οι επιχειρήσεις</option>
              {companies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({stores.filter((s) => s.company_id === c.id).length})
                </option>
              ))}
            </select>
          )}
          <div className="search-bar">
            <Search size={20} color="#6b778c" />
            <input
              type="text"
              placeholder="Αναζήτηση καταστήματος, πόλης, κωδικού ή τεχνικού..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          <div className="status-filters">
            {['Όλες', 'Κρίσιμο', 'Προσοχή', 'Υγιές'].map((status) => (
              <button
                key={status}
                type="button"
                className={statusFilter === status ? 'status-filter active' : 'status-filter'}
                onClick={() => setStatusFilter(status)}
              >
                {status === 'Όλες' ? `Όλα (${companyStores.length})` : `${status} (${countByStatus(status)})`}
              </button>
            ))}
          </div>
        </div>

        <div className="table-scroll">
        <table className="stores-table">
          <thead>
            <tr>
              <th>ΚΩΔΙΚΟΣ</th>
              <th>ΚΑΤΑΣΤΗΜΑ</th>
              {showCompanies && <th>ΕΠΙΧΕΙΡΗΣΗ</th>}
              <th>ΠΕΡΙΟΧΗ</th>
              <th>ΚΑΤΑΣΤΑΣΗ</th>
              <th>ΥΠΗΡΕΣΙΑ</th>
              <th>ΤΕΧΝΙΚΟΣ</th>
              <th>ΤΕΛΕΥΤΑΙΑ ΕΠΙΣΚΕΨΗ</th>
              <th className="num">ΣΥΜΒΑΝΤΑ (30 ΗΜ.)</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr><td colSpan="9">Φόρτωση...</td></tr>
            ) : visibleStores.length === 0 ? (
              <tr><td colSpan="9" style={{ color: '#6b778c' }}>Δεν βρέθηκαν καταστήματα.</td></tr>
            ) : (
              visibleStores.map((store) => (
                <tr key={store.id ?? store.code} className="clickable-row" onClick={() => navigate(storePath(store.code))}>
                  <td><strong>{store.code}</strong></td>
                  <td>
                    <Link
                      to={storePath(store.code)}
                      onClick={(e) => e.stopPropagation()}
                      style={{ color: '#007a7a', textDecoration: 'none', fontWeight: 600 }}
                    >
                      {store.name}
                    </Link>
                  </td>
                  {showCompanies && <td>{companyName(store.company_id)}</td>}
                  <td>{getRegion(store)}</td>
                  <td><span className={`status-badge ${STATUS_TONE[store.status] || 'success'}`}>{store.status}</span></td>
                  <td>{store.service_type || '–'}</td>
                  <td>{store.technicians?.full_name || '–'}</td>
                  <td>{formatDate(lastVisitByStore[store.code] || store.last_visit)}</td>
                  <td className="num">{eventsByStore[store.code] || 0}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        </div>
      </div>
    </div>
  );
}

export default Stores;
