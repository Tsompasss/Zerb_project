import { useState, useEffect } from 'react';
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { Link } from 'react-router-dom';
import { supabase } from './supabaseClient';
import StoreFilters, { applyStoreFilters, EMPTY_FILTERS, getPerifereia } from './StoreFilters';

// Προσαρμοσμένα εικονίδια χάρτη
const createMapIcon = (color) => L.divIcon({
  className: 'custom-dot',
  html: `<div style="background-color: ${color}; width: 16px; height: 16px; border-radius: 50%; border: 2px solid white; box-shadow: 0 2px 4px rgba(0,0,0,0.3);"></div>`,
  iconSize: [16, 16],
  iconAnchor: [8, 8]
});

const redIcon = createMapIcon('#d93025');
const orangeIcon = createMapIcon('#f29900');
const greenIcon = createMapIcon('#188038');

const getMarkerIcon = (status) => {
  if (status === 'Κρίσιμο') return redIcon;
  if (status === 'Προσοχή') return orangeIcon;
  return greenIcon;
};

const getStatusColor = (status) => {
  if (status === 'Κρίσιμο') return { bg: '#fee2e2', text: '#d93025' };
  if (status === 'Προσοχή') return { bg: '#fef3c7', text: '#f29900' };
  return { bg: '#dcfce7', text: '#188038' };
};

const formatDate = (value) => {
  if (!value) return 'Άγνωστη';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? String(value)
    : date.toLocaleDateString('el-GR', { day: 'numeric', month: 'short', year: 'numeric' });
};

function StoreMap() {
  const centerOfGreece = [38.6, 23.6];

  const [stores, setStores] = useState([]);
  const [lastVisitByStore, setLastVisitByStore] = useState({});
  const [isLoading, setIsLoading] = useState(true);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [hiddenCodes, setHiddenCodes] = useState(() => new Set()); // καταστήματα με ξετσεκαρισμένο κουτάκι

  useEffect(() => {
    async function fetchStores() {
      const [storesResult, visitsResult] = await Promise.all([
        supabase.from('stores').select('*').order('code'),
        supabase
          .from('visits')
          .select('store_code, scheduled_at')
          .eq('status', 'Ολοκληρώθηκε')
          .order('scheduled_at', { ascending: false }),
      ]);
      if (!storesResult.error) setStores(storesResult.data || []);

      const lastVisits = {};
      for (const visit of visitsResult.data || []) {
        if (!lastVisits[visit.store_code]) lastVisits[visit.store_code] = visit.scheduled_at;
      }
      setLastVisitByStore(lastVisits);
      setIsLoading(false);
    }
    fetchStores();
  }, []);

  const filteredStores = applyStoreFilters(stores, filters);
  const visibleOnMap = filteredStores.filter(
    (s) => !hiddenCodes.has(s.code) && s.lat != null && s.lng != null
  );

  const toggleStore = (code) => {
    setHiddenCodes((previous) => {
      const next = new Set(previous);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  };

  const selectAll = () => setHiddenCodes(new Set());
  const clearAll = () => setHiddenCodes(new Set(filteredStores.map((s) => s.code)));

  const countBy = (status) => visibleOnMap.filter((s) => s.status === status).length;

  return (
    <div className="map-page" style={{ width: '100%', height: 'calc(100vh - 60px)', display: 'flex', flexDirection: 'column' }}>

      <h1 style={{ margin: '0 0 16px', fontSize: '24px', color: '#1a2b4c' }}>Χάρτης Καταστημάτων</h1>

      <StoreFilters
        stores={stores}
        filters={filters}
        onChange={setFilters}
        resultCount={filteredStores.length}
      />

      {/* Λίστα + Χάρτης */}
      <div className="map-layout" style={{ display: 'flex', gap: '20px', flex: 1, minHeight: 0 }}>

        {/* Αριστερή Στήλη: Λίστα Καταστημάτων */}
        <div className="map-list" style={{ width: '350px', flexShrink: 0, background: 'white', borderRadius: '8px', boxShadow: '0 1px 4px rgba(0,0,0,0.05)', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          <div style={{ padding: '15px 20px', borderBottom: '1px solid #eee' }}>
            <div style={{ fontWeight: 600, color: '#1a2b4c' }}>
              Επιλεγμένα Καταστήματα ({visibleOnMap.length})
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '6px', fontSize: '13px' }}>
              <button type="button" onClick={selectAll} style={{ background: 'none', border: 'none', padding: 0, color: '#007a7a', cursor: 'pointer', fontWeight: 600 }}>Επιλογή όλων</button>
              <button type="button" onClick={clearAll} style={{ background: 'none', border: 'none', padding: 0, color: '#6b778c', cursor: 'pointer' }}>Καθαρισμός</button>
            </div>
          </div>

          <div style={{ overflowY: 'auto', flex: 1, padding: '10px' }}>
            {isLoading ? (
              <div style={{ padding: '20px', textAlign: 'center', color: '#6b778c' }}>Φόρτωση...</div>
            ) : filteredStores.length === 0 ? (
              <div style={{ padding: '20px', textAlign: 'center', color: '#6b778c' }}>Δεν βρέθηκαν καταστήματα.</div>
            ) : (
              filteredStores.map(store => (
                <label key={store.id ?? store.code} style={{ display: 'flex', alignItems: 'flex-start', padding: '12px 10px', borderBottom: '1px solid #f4f4f4', gap: '12px', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={!hiddenCodes.has(store.code)}
                    onChange={() => toggleStore(store.code)}
                    style={{ marginTop: '4px', cursor: 'pointer', accentColor: '#007a7a' }}
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                      <span style={{ fontWeight: 600, color: '#1a2b4c', fontSize: '14px' }}>{store.code} – {store.name}</span>
                      <span style={{
                        fontSize: '11px',
                        padding: '2px 8px',
                        borderRadius: '12px',
                        backgroundColor: getStatusColor(store.status).bg,
                        color: getStatusColor(store.status).text,
                        fontWeight: 600,
                        whiteSpace: 'nowrap'
                      }}>
                        {store.status}
                      </span>
                    </div>
                    <div style={{ color: '#6b778c', fontSize: '12px', marginTop: '4px' }}>
                      {getPerifereia(store)} · Τελ. επίσκεψη: {formatDate(lastVisitByStore[store.code] || store.last_visit)}
                    </div>
                  </div>
                </label>
              ))
            )}
          </div>
        </div>

        {/* Δεξιά Στήλη: Χάρτης */}
        <div className="map-area" style={{ flex: 1, background: 'white', borderRadius: '8px', boxShadow: '0 1px 4px rgba(0,0,0,0.05)', position: 'relative', overflow: 'hidden' }}>
          <MapContainer center={centerOfGreece} zoom={6.5} zoomSnap={0.5} style={{ height: '100%', width: '100%', zIndex: 0 }}>
            <TileLayer
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              attribution='&copy; OpenStreetMap contributors'
            />

            {!isLoading && visibleOnMap.map((store) => (
              <Marker
                key={store.id ?? store.code}
                position={[store.lat, store.lng]}
                icon={getMarkerIcon(store.status)}
              >
                <Popup>
                  <div style={{ minWidth: '180px' }}>
                    <h4 style={{ margin: '0 0 4px 0', color: '#1a2b4c' }}>Κατάστημα {store.code}</h4>
                    <p style={{ margin: '0 0 8px 0', fontSize: '13px', color: '#6b778c' }}>{store.name}, {getPerifereia(store)}</p>
                    <p style={{ margin: '0 0 4px 0', fontSize: '13px' }}>Κατάσταση: <strong style={{ color: getStatusColor(store.status).text }}>{store.status}</strong></p>
                    {store.service_type && <p style={{ margin: '0 0 4px 0', fontSize: '13px' }}>Υπηρεσία: {store.service_type}</p>}
                    <p style={{ margin: '0 0 10px 0', fontSize: '13px' }}>Τελ. επίσκεψη: {formatDate(lastVisitByStore[store.code] || store.last_visit)}</p>
                    <Link to={`/stores/${String(store.code).replace('#', '')}`} style={{ fontSize: '13px', color: '#007a7a', textDecoration: 'none', fontWeight: 600 }}>
                      Προβολή λεπτομερειών &rarr;
                    </Link>
                  </div>
                </Popup>
              </Marker>
            ))}
          </MapContainer>

          {/* Υπόμνημα */}
          <div className="map-legend" style={{ position: 'absolute', bottom: '20px', right: '20px', backgroundColor: 'white', padding: '12px 16px', borderRadius: '8px', boxShadow: '0 2px 10px rgba(0,0,0,0.15)', zIndex: 1000, fontSize: '13px', color: '#4a5568', minWidth: '170px' }}>
            {[['Κρίσιμο', '#d93025'], ['Προσοχή', '#f29900'], ['Υγιές', '#188038']].map(([status, color]) => (
              <div key={status} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '3px 0' }}>
                <span style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: color }} />
                {status}
                <strong style={{ marginLeft: 'auto', color: '#1a2b4c' }}>{countBy(status)}</strong>
              </div>
            ))}
          </div>
        </div>

      </div>
    </div>
  );
}

export default StoreMap;
