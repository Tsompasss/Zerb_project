import { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, NavLink } from 'react-router-dom';
import { LayoutDashboard, Map as MapIcon, Store, ShieldAlert, LogOut, Settings, Menu, X } from 'lucide-react';
import './App.css';
import logo from './assets/alfazer-logo-light.png';
import { supabase } from './supabaseClient';
import Dashboard from './Dashboard';
import Map from './Map';
import Stores from './Stores';
import Login from './Login';
import RiskAnalysis from './RiskAnalysis';
import StoreDetails from './StoreDetails';
import Admin from './Admin';
import SiteFooter from './SiteFooter';

function App() {
  // session: ο συνδεδεμένος χρήστης (null αν δεν έχει συνδεθεί κανείς)
  const [session, setSession] = useState(null);
  // profile: όνομα, ρόλος ('admin' ή 'client') και εταιρεία, από τον πίνακα profiles
  const [profile, setProfile] = useState(null);
  const [isCheckingSession, setIsCheckingSession] = useState(true);
  // Κινητό: το μενού ανοίγει/κλείνει με το κουμπί ☰
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  useEffect(() => {
    // 1. Υπάρχει ήδη σύνδεση; (π.χ. μετά από refresh δεν ξαναζητάμε κωδικό)
    //    Αν το Supabase δεν απαντήσει (π.χ. το project είναι σε παύση), μετά από
    //    8 δευτερόλεπτα δείχνουμε τη σελίδα σύνδεσης αντί για "Φόρτωση..." για πάντα.
    const timeout = setTimeout(() => setIsCheckingSession(false), 8000);
    supabase.auth.getSession()
      .then(({ data }) => setSession(data?.session ?? null))
      .catch((error) => {
        console.error('Supabase getSession error:', error);
        setSession(null);
      })
      .finally(() => {
        clearTimeout(timeout);
        setIsCheckingSession(false);
      });

    // 2. Ακούμε για σύνδεση / αποσύνδεση
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
      if (!newSession) setProfile(null);
    });

    return () => {
      clearTimeout(timeout);
      subscription.unsubscribe();
    };
  }, []);

  const userId = session?.user?.id;

  // Όταν συνδεθεί κάποιος, φέρνουμε το προφίλ του
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;

    async function fetchProfile() {
      // Πρώτα το προφίλ, μετά (χωριστά) το όνομα της επιχείρησης.
      // Δεν τα ζητάμε μαζί, γιατί profiles και companies συνδέονται με δύο τρόπους
      // (company_id και account_id) και το Supabase δεν ξέρει ποιον να διαλέξει.
      const { data, error } = await supabase
        .from('profiles')
        .select('full_name, role, company_id')
        .eq('id', userId)
        .single();
      if (error) console.error('Σφάλμα φόρτωσης προφίλ:', error);

      let companies = null;
      if (data?.company_id) {
        const { data: company } = await supabase
          .from('companies')
          .select('name')
          .eq('id', data.company_id)
          .maybeSingle();
        companies = company || null;
      }
      if (!cancelled) setProfile(error ? null : { ...data, companies });
    }
    fetchProfile();

    return () => { cancelled = true; };
  }, [userId]);

  const handleLogout = async () => {
    await supabase.auth.signOut();
  };

  if (isCheckingSession) {
    return <div className="app-loading">Φόρτωση...</div>;
  }

  if (!session) {
    return <Login />;
  }

  const isAdmin = profile?.role === 'admin';
  const displayName = profile?.full_name || session.user.email;
  let accountInfo = '';
  if (profile) {
    accountInfo = isAdmin
      ? 'Πρόσβαση σε όλους τους πελάτες'
      : (profile.companies?.name || 'Χωρίς εταιρεία');
  }

  const closeMenu = () => setIsMenuOpen(false);
  const navClass = ({ isActive }) => (isActive ? 'active' : '');

  return (
    <BrowserRouter>
      <div className="layout-container">

        {/* Μπάρα για κινητό (στον υπολογιστή δεν φαίνεται) */}
        <header className="mobile-topbar">
          <button type="button" className="mobile-menu-button" onClick={() => setIsMenuOpen(true)} aria-label="Άνοιγμα μενού">
            <Menu size={24} />
          </button>
          <div className="mobile-topbar-logo">
            <img src={logo} alt="ALFAZER" />
          </div>
        </header>

        {isMenuOpen && <div className="sidebar-overlay" onClick={closeMenu} />}

        <aside className={isMenuOpen ? 'sidebar open' : 'sidebar'}>
          <button type="button" className="sidebar-close" onClick={closeMenu} aria-label="Κλείσιμο μενού">
            <X size={22} />
          </button>
          <div className="sidebar-logo">
            <img src={logo} alt="ALFAZER – Pest Control Innovation" />
          </div>
          <nav>
            <ul>
              <li>
                <NavLink to="/" className={navClass} onClick={closeMenu}>
                  <LayoutDashboard size={20} /> Dashboard
                </NavLink>
              </li>
              <li>
                <NavLink to="/map" className={navClass} onClick={closeMenu}>
                  <MapIcon size={20} /> Χάρτης Καταστημάτων
                </NavLink>
              </li>
              <li>
                <NavLink to="/stores" className={navClass} onClick={closeMenu}>
                  <Store size={20} /> Καταστήματα
                </NavLink>
              </li>
              <li>
                <NavLink to="/risk" className={navClass} onClick={closeMenu}>
                  <ShieldAlert size={20} /> Ανάλυση Κινδύνου
                </NavLink>
              </li>
              {/* Μόνο για τον διαχειριστή */}
              {isAdmin && (
                <li>
                  <NavLink to="/admin" className={navClass} onClick={closeMenu}>
                    <Settings size={20} /> Διαχείριση
                  </NavLink>
                </li>
              )}
            </ul>
          </nav>

          {/* Συνδεδεμένος χρήστης + Αποσύνδεση */}
          <div className="sidebar-user">
            <div className="sidebar-user-name" title={displayName}>{displayName}</div>
            {accountInfo && <div className="sidebar-user-meta">{accountInfo}</div>}
            {profile && (
              <span className={isAdmin ? 'role-badge admin' : 'role-badge'}>
                {isAdmin ? 'Διαχειριστής' : 'Πελάτης'}
              </span>
            )}
            <button className="logout-button" onClick={handleLogout}>
              <LogOut size={16} /> Αποσύνδεση
            </button>
          </div>
        </aside>

        <main className="main-content">
          <div className="page-body">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/map" element={<Map />} />
            <Route path="/stores" element={<Stores />} />
            <Route path="/stores/:storeCode" element={<StoreDetails />} />
            <Route path="/risk" element={<RiskAnalysis />} />
            <Route
              path="/admin"
              element={
                !profile ? <div className="app-loading">Φόρτωση...</div>
                  : isAdmin ? <Admin currentUserId={session.user.id} />
                  : <div className="dashboard-content"><h1>Δεν έχετε πρόσβαση σε αυτή τη σελίδα.</h1></div>
              }
            />
          </Routes>
          </div>

          {/* Footer σε όλες τις σελίδες */}
          <SiteFooter />
        </main>

      </div>
    </BrowserRouter>
  );
}

export default App;
