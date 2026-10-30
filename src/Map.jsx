import { useState, useEffect } from 'react';
import { Search, ChevronDown, Filter, Map as MapIcon, BarChart2 } from 'lucide-react';
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { supabase } from './supabaseClient'; // Βεβαιώσου ότι το path είναι σωστό
import { Link } from 'react-router-dom';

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

function StoreMap() {
  const centerOfGreece = [39.0742, 21.8243];
  
  const [stores, setStores] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    async function fetchStores() {
      const { data, error } = await supabase.from('stores').select('*');
      if (!error) {
        setStores(data || []);
      }
      setIsLoading(false);
    }
    fetchStores();
  }, []);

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

  // Φιλτράρισμα βάσει αναζήτησης
  const filteredStores = stores.filter(store => 
    store.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
    store.code.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div style={{ width: '100%', height: 'calc(100vh - 40px)', display: 'flex', flexDirection: 'column' }}>
      
      {/* Top Header / Filters */}
      <div style={{ display: 'flex', gap: '15px', marginBottom: '20px', background: 'white', padding: '15px 20px', borderRadius: '8px', boxShadow: '0 1px 4px rgba(0,0,0,0.05)', alignItems: 'center', flexWrap: 'wrap' }}>
        <h2 style={{ margin: '0 20px 0 0', color: '#1a2b4c', fontSize: '20px', borderRight: '1px solid #eee', paddingRight: '20px' }}>Χάρτης Καταστημάτων</h2>
        
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', borderRight: '1px solid #eee', paddingRight: '15px', minWidth: '250px' }}>
          <Search size={18} color="#6b778c" />
          <input 
            type="text" 
            placeholder="Αναζήτηση καταστήματος..." 
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            style={{ border: 'none', outline: 'none', width: '100%', fontSize: '14px' }} 
          />
        </div>
        
        {['Περιφέρεια', 'Κατάσταση', 'Υπηρεσία'].map((filter, i) => (
          <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '15px', borderRight: '1px solid #eee', paddingRight: '15px', cursor: 'pointer' }}>
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: '11px', color: '#6b778c' }}>{filter}</span>
              <span style={{ fontSize: '14px', fontWeight: 500, color: '#1a2b4c' }}>Όλες</span>
            </div>
            <ChevronDown size={16} color="#6b778c" />
          </div>
        ))}
      </div>

      {/* Main Content: Sidebar + Map */}
      <div style={{ display: 'flex', gap: '20px', flex: 1, overflow: 'hidden' }}>
        
        {/* Αριστερή Στήλη: Λίστα Καταστημάτων */}
        <div style={{ width: '350px', background: 'white', borderRadius: '8px', boxShadow: '0 1px 4px rgba(0,0,0,0.05)', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          <div style={{ padding: '15px 20px', borderBottom: '1px solid #eee', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontWeight: 600, color: '#1a2b4c' }}>Επιλεγμένα Καταστήματα ({filteredStores.length})</span>
          </div>
          
          <div style={{ overflowY: 'auto', flex: 1, padding: '10px' }}>
            {isLoading ? (
              <div style={{ padding: '20px', textAlign: 'center', color: '#6b778c' }}>Φόρτωση...</div>
            ) : (
              filteredStores.map(store => (
                <div key={store.id} style={{ display: 'flex', alignItems: 'flex-start', padding: '12px 10px', borderBottom: '1px solid #f9f9f9', gap: '12px' }}>
                  <input type="checkbox" defaultChecked style={{ marginTop: '4px', cursor: 'pointer' }} />
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                      <span style={{ fontWeight: 600, color: '#1a2b4c', fontSize: '14px' }}>{store.code} - {store.name}</span>
                      <span style={{ 
                        fontSize: '11px', 
                        padding: '2px 8px', 
                        borderRadius: '12px', 
                        backgroundColor: getStatusColor(store.status).bg, 
                        color: getStatusColor(store.status).text,
                        fontWeight: 600
                      }}>
                        {store.status}
                      </span>
                    </div>
                    <div style={{ color: '#6b778c', fontSize: '12px', marginTop: '4px' }}>Τελευταία επίσκεψη: {store.last_visit || 'Άγνωστη'}</div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Δεξιά Στήλη: Χάρτης */}
        <div style={{ flex: 1, background: 'white', borderRadius: '8px', boxShadow: '0 1px 4px rgba(0,0,0,0.05)', position: 'relative', overflow: 'hidden' }}>
          <MapContainer center={centerOfGreece} zoom={6} style={{ height: '100%', width: '100%', zIndex: 0 }}>
            <TileLayer
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              attribution='&copy; OpenStreetMap contributors'
            />
            
            {!isLoading && filteredStores.map((store) => (
              <Marker 
                key={store.id} 
                position={[store.lat, store.lng]} 
                icon={getMarkerIcon(store.status)}
              >
               <Popup>
  <div style={{ minWidth: '150px' }}>
    <h4 style={{ margin: '0 0 5px 0', color: '#1a2b4c' }}>{store.code}</h4>
    <p style={{ margin: '0 0 10px 0', fontSize: '13px' }}>{store.name}</p>
    
    {/* ΑΥΤΟ ΑΛΛΑΞΕ */}
    <Link to={`/stores/${store.code.replace('#', '')}`} style={{ fontSize: '13px', color: '#007a7a', textDecoration: 'none', fontWeight: 600 }}>
      Προβολή λεπτομερειών &rarr;
    </Link>
    
  </div>
</Popup>
              </Marker>
            ))}
          </MapContainer>
        </div>

      </div>
    </div>
  );
}

export default StoreMap;