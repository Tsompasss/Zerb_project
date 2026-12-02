import { Phone, Mail, MapPin, Clock } from 'lucide-react';
import logoLight from './assets/alfazer-logo-light.png';
import './SiteFooter.css';

// Footer ίδιο με του alfazer.gr (components/Footer.tsx + data/site.ts του site).
// Αν αλλάξουν στοιχεία επικοινωνίας στο site, άλλαξέ τα και εδώ.
const SITE_URL = 'https://www.alfazer.gr';

const contact = {
  phone: '210 5230767',
  phoneHref: '+302105230767',
  email: 'alfa@alfazer.gr',
  address: 'Σατωβριάνδου 47, 104 37 Αθήνα',
  hours: 'Δευ – Παρ: 07:00 – 18:00',
};

const services = [
  { slug: 'apentomoseis', title: 'Απεντομώσεις' },
  { slug: 'myoktonies', title: 'Μυοκτονίες' },
  { slug: 'ypokapnismoi-fosfini', title: 'Υποκαπνισμοί & Εφαρμογές Φωσφίνης' },
  { slug: 'kounoupoktonies', title: 'Κουνουποκτονίες' },
  { slug: 'meletes-plithysmon', title: 'Μελέτες Πληθυσμών' },
];

const YEARS_IN_BUSINESS = 40;

function SiteFooter() {
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(contact.address)}`;

  return (
    <footer className="site-footer">
      <div className="site-footer-grid">
        <div>
          <a href={SITE_URL} target="_blank" rel="noopener noreferrer" aria-label="alfazer.gr">
            <img src={logoLight} alt="ALFAZER — Pest Control Innovation" className="site-footer-logo" />
          </a>
          <p className="site-footer-about">
            {YEARS_IN_BUSINESS} χρόνια δίπλα σας με γνώση, εμπειρία και τεχνολογία
            για ένα υγιεινό και ασφαλές περιβάλλον.
          </p>
        </div>

        <div>
          <h4 className="site-footer-heading">Επικοινωνία</h4>
          <ul className="site-footer-list">
            <li>
              <Phone size={19} className="site-footer-icon" />
              <a href={`tel:${contact.phoneHref}`}>{contact.phone}</a>
            </li>
            <li>
              <Mail size={19} className="site-footer-icon" />
              <a href={`mailto:${contact.email}`}>{contact.email}</a>
            </li>
            <li>
              <MapPin size={19} className="site-footer-icon" />
              <a href={mapsUrl} target="_blank" rel="noopener noreferrer">{contact.address}</a>
            </li>
            <li>
              <Clock size={19} className="site-footer-icon" />
              <span>{contact.hours}</span>
            </li>
          </ul>
        </div>

        <div>
          <h4 className="site-footer-heading">Γρήγοροι Σύνδεσμοι</h4>
          <ul className="site-footer-links">
            {services.map((s) => (
              <li key={s.slug}>
                <a href={`${SITE_URL}/ypiresies/${s.slug}`} target="_blank" rel="noopener noreferrer">
                  {s.title}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="site-footer-bottom">
        © {new Date().getFullYear()} ALFAZER. Όλα τα δικαιώματα κατοχυρωμένα.
        {' · '}
        <a href={SITE_URL} target="_blank" rel="noopener noreferrer">alfazer.gr</a>
      </div>
    </footer>
  );
}

export default SiteFooter;
