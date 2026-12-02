import { useState, useEffect } from 'react';
import { Store, AlertCircle, CalendarClock, ShieldCheck, Maximize2 } from 'lucide-react';
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { Link } from 'react-router-dom';
import { supabase } from './supabaseClient';
import StoreFilters, { applyStoreFilters, EMPTY_FILTERS } from './StoreFilters';

// Προσαρμοσμένα εικονίδια
const createDotIcon = (color) => L.divIcon({
  className: 'custom-dot',
  html: `<div style="background-color: ${color}; width: 14px; height: 14px; border-radius: 50%; border: 2px solid white; box-shadow: 0 1px 3px rgba(0,0,0,0.4);"></div>`,
  iconSize: [14, 14],
  iconAnchor: [7, 7]
});

const redDot = createDotIcon('#d93025');
const orangeDot = createDotIcon('#f29900');
const greenDot = createDotIcon('#188038');

function Dashboard() {
  const centerOfGreece = [39.0742, 21.8243];
  
  // -- States --
  const [stores, setStores] = useState([]);
  const [events, setEvents] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [upcomingVisits, setUpcomingVisits] = useState(null);
  const [filters, setFilters] = useState(EMPTY_FILTERS);

  // -- Fetch Δεδομένων --
  useEffect(() => {
    async function fetchData() {
      // 1. Τραβάμε τα Καταστήματα
      const { data: storesData, error: storesError } = await supabase.from('stores').select('*');
      if (!storesError) setStores(storesData || []);

      // 2. Τραβάμε τα Συμβάντα (ταξινομημένα από το πιο πρόσφατο)
      const { data: eventsData, error: eventsError } = await supabase
        .from('events')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(50);
      if (!eventsError) setEvents(eventsData || []);

      // 3. Πόσες επισκέψεις είναι προγραμματισμένες τις επόμενες 7 ημέρες
      const now = new Date();
      const inSevenDays = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
      const { count, error: visitsError } = await supabase
        .from('visits')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'Προγραμματισμένη')
        .gte('scheduled_at', now.toISOString())
        .lte('scheduled_at', inSevenDays.toISOString());
      if (!visitsError) setUpcomingVisits(count ?? 0);

      setIsLoading(false);
    }
    fetchData();
  }, []);

  // -- Φίλτρα: όλα τα νούμερα, ο χάρτης και οι λίστες δείχνουν μόνο τα επιλεγμένα καταστήματα --
  const filteredStores = applyStoreFilters(stores, filters);
  const filteredCodes = new Set(filteredStores.map(s => s.code));
  const filteredEvents = events.filter(e => filteredCodes.has(e.store_code));

  // -- Υπολογισμοί Στατιστικών --
  const totalStores = filteredStores.length;
  const criticalStores = filteredStores.filter(s => s.status === 'Κρίσιμο');
  const warningStores = filteredStores.filter(s => s.status === 'Προσοχή');
  const healthyStores = filteredStores.filter(s => s.status === 'Υγιές');
  
  const issuesCount = criticalStores.length + warningStores.length;
  const issuesPercentage = totalStores > 0 ? ((issuesCount / totalStores) * 100).toFixed(1) : 0;
  const compliancePercentage = totalStores > 0 ? ((healthyStores.length / totalStores) * 100).toFixed(1) : 0;

  const getMarkerIcon = (status) => {
    if (status === 'Κρίσιμο') return redDot;
    if (status === 'Προσοχή') return orangeDot;
    return greenDot;
  };

  return (
    <div className="dashboard-content" style={{ width: '100%', maxWidth: '1600px', margin: '0 auto' }}>
      
      {/* Επικεφαλίδα */}
      <div className="dashboard-header dash-header" style={{ marginBottom: '24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h1 style={{ margin: '0 0 8px 0', color: '#1a2b4c' }}>Επισκόπηση Δικτύου</h1>
          <p style={{ margin: 0, color: '#6b778c' }}>Παρακολουθήστε όλα τα καταστήματά σας σε πραγματικό χρόνο.</p>
        </div>
        <div style={{ color: '#6b778c', fontSize: '14px', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <div style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: isLoading ? '#f29900' : '#188038' }}></div>
          {isLoading ? 'Φόρτωση δεδομένων...' : 'Τελευταία ενημέρωση: Live'}
        </div>
      </div>

      {/* KPIs */}
      <div className="kpi-container" style={{ display: 'flex', gap: '20px', marginBottom: '30px', flexWrap: 'wrap' }}>
        <div className="kpi-card" style={{ flex: 1, padding: '20px', background: 'white', borderRadius: '8px', boxShadow: '0 1px 4px rgba(0,0,0,0.05)', minWidth: '200px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: '#007a7a', marginBottom: '5px' }}>
            <Store size={24} />
            <span style={{ fontWeight: 600, fontSize: '14px', color: '#1a2b4c' }}>Σύνολο Καταστημάτων</span>
          </div>
          <h2 style={{ fontSize: '28px', margin: '5px 0', color: '#1a2b4c' }}>{isLoading ? '...' : totalStores}</h2>
          <small style={{ color: '#6b778c' }}>Ενεργά στο δίκτυο</small>
        </div>

        <div className="kpi-card danger" style={{ flex: 1, padding: '20px', background: 'white', borderRadius: '8px', boxShadow: '0 1px 4px rgba(0,0,0,0.05)', minWidth: '200px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: '#d93025', marginBottom: '5px' }}>
            <AlertCircle size={24} />
            <span style={{ fontWeight: 600, fontSize: '14px', color: '#1a2b4c' }}>Καταστήματα με Θέμα</span>
          </div>
          <h2 style={{ fontSize: '28px', margin: '5px 0', color: '#1a2b4c' }}>{isLoading ? '...' : issuesCount}</h2>
          <small style={{ color: '#f29900' }}>{issuesPercentage}% του συνόλου</small>
        </div>

        <div className="kpi-card warning" style={{ flex: 1, padding: '20px', background: 'white', borderRadius: '8px', boxShadow: '0 1px 4px rgba(0,0,0,0.05)', minWidth: '200px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: '#2563eb', marginBottom: '5px' }}>
            <CalendarClock size={24} />
            <span style={{ fontWeight: 600, fontSize: '14px', color: '#1a2b4c' }}>Επόμενες Επισκέψεις</span>
          </div>
          <h2 style={{ fontSize: '28px', margin: '5px 0', color: '#1a2b4c' }}>{isLoading ? '...' : (upcomingVisits ?? '–')}</h2>
          <small style={{ color: '#6b778c' }}>τις επόμενες 7 ημέρες</small>
        </div>

        <div className="kpi-card success" style={{ flex: 1, padding: '20px', background: 'white', borderRadius: '8px', boxShadow: '0 1px 4px rgba(0,0,0,0.05)', minWidth: '200px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: '#188038', marginBottom: '5px' }}>
            <ShieldCheck size={24} />
            <span style={{ fontWeight: 600, fontSize: '14px', color: '#1a2b4c' }}>Ποσοστό Συμμόρφωσης</span>
          </div>
          <h2 style={{ fontSize: '28px', margin: '5px 0', color: '#1a2b4c' }}>{isLoading ? '...' : `${compliancePercentage}%`}</h2>
          <small style={{ color: '#188038' }}>Βάσει υγιών καταστημάτων</small>
        </div>
      </div>

      {/* Φίλτρα */}
      <StoreFilters
        stores={stores}
        filters={filters}
        onChange={setFilters}
        resultCount={filteredStores.length}
      />

      {/* Grid: Χάρτης & Λίστες */}
      <div className="content-grid" style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '24px' }}>
        
        {/* Αριστερή Στήλη: Χάρτης */}
        <div className="left-column" style={{ display: 'flex', flexDirection: 'column' }}>
          <div className="dash-map" style={{ background: 'white', borderRadius: '8px', overflow: 'hidden', boxShadow: '0 1px 4px rgba(0,0,0,0.05)', height: '600px', width: '100%', position: 'relative' }}>
            
            <MapContainer center={centerOfGreece} zoom={6} style={{ height: '100%', width: '100%', zIndex: 0 }}>
              <TileLayer
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                attribution='&copy; OpenStreetMap contributors'
              />
              
              {!isLoading && filteredStores.filter(s => s.lat != null && s.lng != null).map((store) => (
                <Marker key={store.id} position={[store.lat, store.lng]} icon={getMarkerIcon(store.status)}>
                  <Popup>
                    <strong>{store.code}</strong> - {store.name} <br/>
                    Κατάσταση: <strong>{store.status}</strong><br/>
                    <Link to={`/stores/${String(store.code).replace('#', '')}`} style={{ color: '#007a7a', fontWeight: 600 }}>
                      Λεπτομέρειες &rarr;
                    </Link>
                  </Popup>
                </Marker>
              ))}
            </MapContainer>

            {/* Υπόμνημα (Legend) */}
            <div className="dash-legend" style={{ position: 'absolute', bottom: '20px', left: '20px', backgroundColor: 'white', padding: '16px', borderRadius: '8px', boxShadow: '0 2px 10px rgba(0,0,0,0.15)', zIndex: 1000, minWidth: '240px' }}>
              <div style={{ display: 'flex', alignItems: 'center', marginBottom: '12px', fontSize: '14px', color: '#4a5568', fontWeight: 500 }}>
                <div style={{ width: '12px', height: '12px', borderRadius: '50%', backgroundColor: '#188038', marginRight: '12px' }}></div> 
                Υγιή Καταστήματα 
                <span style={{ marginLeft: 'auto', fontWeight: 600, color: '#1a2b4c' }}>{healthyStores.length}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', marginBottom: '12px', fontSize: '14px', color: '#4a5568', fontWeight: 500 }}>
                <div style={{ width: '12px', height: '12px', borderRadius: '50%', backgroundColor: '#f29900', marginRight: '12px' }}></div> 
                Καταστήματα σε Προσοχή 
                <span style={{ marginLeft: 'auto', fontWeight: 600, color: '#1a2b4c' }}>{warningStores.length}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', fontSize: '14px', color: '#4a5568', fontWeight: 500 }}>
                <div style={{ width: '12px', height: '12px', borderRadius: '50%', backgroundColor: '#d93025', marginRight: '12px' }}></div> 
                Καταστήματα σε Κρίσιμο 
                <span style={{ marginLeft: 'auto', fontWeight: 600, color: '#1a2b4c' }}>{criticalStores.length}</span>
              </div>
            </div>
            <Link to="/map" className="dash-map-link" style={{ position: 'absolute', bottom: '20px', right: '20px', backgroundColor: 'white', padding: '10px 15px', borderRadius: '8px', boxShadow: '0 2px 10px rgba(0,0,0,0.1)', zIndex: 1000, display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: 600, color: '#1a2b4c', textDecoration: 'none' }}>
              Προβολή πλήρους χάρτη <Maximize2 size={14} />
            </Link>
          </div>
        </div>

        {/* Δεξιά Στήλη */}
        <div className="right-column" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          
          <div className="list-box" style={{ background: 'white', padding: '24px', borderRadius: '8px', boxShadow: '0 1px 4px rgba(0,0,0,0.05)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px' }}>
              <h3 style={{ margin: 0, fontSize: '16px', color: '#1a2b4c' }}>Καταστήματα με Θέμα</h3>
              <Link to="/stores" style={{ fontSize: '13px', color: '#007a7a', textDecoration: 'none', fontWeight: 500 }}>Προβολή όλων &rarr;</Link>
            </div>
            
            <table style={{ width: '100%', fontSize: '13px', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ color: '#6b778c', borderBottom: '1px solid #eee', textAlign: 'left' }}>
                  <th style={{ paddingBottom: '10px', fontWeight: 500 }}>ΚΑΤΑΣΤΗΜΑ</th>
                  <th style={{ paddingBottom: '10px', fontWeight: 500, textAlign: 'right' }}>ΚΑΤΑΣΤΑΣΗ</th>
                </tr>
              </thead>
              <tbody>
                {isLoading ? (
                  <tr><td colSpan="2" style={{ padding: '12px 0' }}>Φόρτωση...</td></tr>
                ) : (
                  [...criticalStores, ...warningStores].slice(0, 4).map((store) => (
                    <tr key={store.id}>
                      <td style={{ padding: '12px 0', borderBottom: '1px solid #f9f9f9', color: '#1a2b4c' }}>
                        {store.code} - {store.name}
                      </td>
                      <td style={{ padding: '12px 0', borderBottom: '1px solid #f9f9f9', textAlign: 'right', color: store.status === 'Κρίσιμο' ? '#d93025' : '#f29900' }}>
                        {store.status === 'Κρίσιμο' ? '🔴 Κρίσιμο' : '🟠 Προσοχή'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Πρόσφατα Συμβάντα (ΤΩΡΑ ΔΥΝΑΜΙΚΑ!) */}
          <div className="list-box" style={{ background: 'white', padding: '24px', borderRadius: '8px', boxShadow: '0 1px 4px rgba(0,0,0,0.05)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px' }}>
              <h3 style={{ margin: 0, fontSize: '16px', color: '#1a2b4c' }}>Πρόσφατα Συμβάντα</h3>
              <Link to="/risk" style={{ fontSize: '13px', color: '#007a7a', textDecoration: 'none', fontWeight: 500 }}>Προβολή όλων &rarr;</Link>
            </div>
            <ul style={{ listStyle: 'none', padding: 0, margin: 0, fontSize: '13px' }}>
              {isLoading ? (
                <li style={{ padding: '12px 0' }}>Φόρτωση συμβάντων...</li>
              ) : filteredEvents.length === 0 ? (
                <li style={{ padding: '12px 0', color: '#6b778c' }}>Κανένα πρόσφατο συμβάν.</li>
              ) : (
                filteredEvents.slice(0, 5).map((event) => {
                  // Βρίσκουμε το όνομα του καταστήματος για να το δείξουμε
                  const storeInfo = stores.find(s => s.code === event.store_code);
                  
                  return (
                    <li key={event.id} style={{ padding: '12px 0', display: 'flex', alignItems: 'flex-start', gap: '10px', borderBottom: '1px solid #f9f9f9' }}>
                      <AlertCircle 
                        size={16} 
                        color={event.severity === 'Κρίσιμο' ? '#d93025' : event.severity === 'Προσοχή' ? '#f29900' : '#188038'} 
                        style={{ marginTop: '2px' }} 
                      />
                      <div>
                        <div style={{ fontWeight: 600, color: '#1a2b4c' }}>{event.description}</div>
                        <div style={{ color: '#6b778c', fontSize: '12px', marginTop: '2px' }}>
                          {event.store_code} {storeInfo ? `– ${storeInfo.name}` : ''}
                        </div>
                      </div>
                      <div style={{ marginLeft: 'auto', color: '#a0aabf', fontSize: '11px', textAlign: 'right' }}>
                        {new Date(event.created_at).toLocaleTimeString('el-GR', { hour: '2-digit', minute: '2-digit' })}
                      </div>
                    </li>
                  )
                })
              )}
            </ul>
          </div>
          
        </div>
      </div>
    </div>
  );
}

export default Dashboard;