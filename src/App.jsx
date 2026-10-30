
import { useState } from 'react';
import { BrowserRouter, Routes, Route, NavLink } from 'react-router-dom';
import { LayoutDashboard, Map as MapIcon, Store, ShieldAlert } from 'lucide-react';
import './App.css';
import Dashboard from './Dashboard';
import Map from './Map';
import Stores from './Stores';
import Login from './Login';
import RiskAnalysis from './RiskAnalysis';
import StoreDetails from './StoreDetails';

function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  if (!isAuthenticated) {
    return <Login onLogin={() => setIsAuthenticated(true)} />;
  }

  return (
    <BrowserRouter>
      <div className="layout-container">
        
        <aside className="sidebar">
          <h2>ALFAZER</h2>
          <nav>
            <ul>
              <li>
                <NavLink to="/" className={({isActive}) => isActive ? "active" : ""}>
                  <LayoutDashboard size={20} /> Dashboard
                </NavLink>
              </li>
              <li>
                <NavLink to="/map" className={({isActive}) => isActive ? "active" : ""}>
                  <MapIcon size={20} /> Χάρτης Καταστημάτων
                </NavLink>
              </li>
              <li>
                <NavLink to="/stores" className={({isActive}) => isActive ? "active" : ""}>
                  <Store size={20} /> Καταστήματα
                </NavLink>
              </li>
              <li>
                <NavLink to="/risk" className={({isActive}) => isActive ? "active" : ""}>
                  <ShieldAlert size={20} /> Ανάλυση Κινδύνου
                </NavLink>
              </li>
            </ul>
          </nav>
        </aside>

        <main className="main-content">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/map" element={<Map />} />
            <Route path="/stores" element={<Stores />} />
            
            {/* ΕΔΩ ΜΠΗΚΕ Η ΝΕΑ ΣΕΛΙΔΑ! */}
            <Route path="/stores/:storeCode" element={<StoreDetails />} />
            
            <Route path="/risk" element={<RiskAnalysis />} />
          </Routes>
        </main>

      </div>
    </BrowserRouter>
  );
}

export default App;