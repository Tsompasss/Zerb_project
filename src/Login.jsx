import { useState } from 'react';
import logo from './assets/alfazer-logo.png';
import SiteFooter from './SiteFooter';
import { supabase } from './supabaseClient';

// Οι πελάτες συνδέονται με "Κωδικό Πελάτη" (π.χ. ALF-1001) αντί για email.
// Στο Supabase ο λογαριασμός τους φτιάχνεται ως: alf-1001@<CLIENT_EMAIL_DOMAIN>
// Βάλτε εδώ ένα domain που ανήκει στην εταιρεία (δεν στέλνεται κανένα email εκεί).
export const CLIENT_EMAIL_DOMAIN = 'pelates.alfazer.gr';

// "ALF-1001" -> "alf-1001@pelates.alfazer.gr",  "admin@site.gr" -> ίδιο
export const toLoginEmail = (value) => {
  const text = value.trim().toLowerCase();
  return text.includes('@') ? text : `${text}@${CLIENT_EMAIL_DOMAIN}`;
};

function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Τρέχει όταν ο χρήστης πατάει "Σύνδεση"
  const handleSubmit = async (e) => {
    e.preventDefault(); // Σταματάει τη σελίδα από το να κάνει refresh
    setErrorMessage('');
    setIsSubmitting(true);

    // Το Supabase ελέγχει email και κωδικό
    const { error } = await supabase.auth.signInWithPassword({
      email: toLoginEmail(email),
      password,
    });

    if (error) {
      if (error.code === 'invalid_credentials' || error.message === 'Invalid login credentials') {
        setErrorMessage('Λάθος κωδικός πελάτη ή κωδικός πρόσβασης.');
      } else if (error.code === 'email_not_confirmed') {
        setErrorMessage('Ο λογαριασμός δεν έχει επιβεβαιωθεί ακόμα.');
      } else {
        setErrorMessage('Η σύνδεση απέτυχε. Δοκιμάστε ξανά σε λίγο.');
      }
      setIsSubmitting(false);
    }
    // Αν πετύχει, το App.jsx το καταλαβαίνει μόνο του (onAuthStateChange)
    // και δείχνει το portal.
  };

  return (
    <div className="login-page">
    <div className="login-container">
      <div className="login-card">
        <div className="login-logo">
          <img src={logo} alt="ALFAZER – Pest Control Innovation" className="login-logo-img" />
          <p>Portal Πελατών</p>
        </div>

        <form onSubmit={handleSubmit} className="login-form">
          {errorMessage && <div className="login-error">{errorMessage}</div>}

          <div className="input-group">
            <label htmlFor="email">Κωδικός Πελάτη ή Email</label>
            <input
              id="email"
              type="text"
              placeholder="π.χ. ALF-1001"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <div className="input-group">
            <label htmlFor="password">Κωδικός Πρόσβασης</label>
            <input
              id="password"
              type="password"
              placeholder="••••••••"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          <button type="submit" className="login-button" disabled={isSubmitting}>
            {isSubmitting ? 'Σύνδεση...' : 'Ασφαλής Σύνδεση'}
          </button>
        </form>
      </div>
    </div>
    <SiteFooter />
    </div>
  );
}

export default Login;
