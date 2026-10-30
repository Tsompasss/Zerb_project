import { Search } from 'lucide-react';
import { Link } from 'react-router-dom';

function Stores() {
  return (
    <div className="dashboard-content">
      <div className="dashboard-header">
        <h1>Λίστα Καταστημάτων</h1>
        <p>Διαχειριστείτε και δείτε την κατάσταση όλων των σημείων του δικτύου σας.</p>
      </div>

      <div className="stores-container">
        {/* Μπάρα Αναζήτησης */}
        <div className="search-bar">
          <Search size={20} color="#6b778c" />
          <input type="text" placeholder="Αναζήτηση καταστήματος, πόλης ή κωδικού..." />
        </div>

        {/* Πίνακας Δεδομένων */}
        <table className="stores-table">
          <thead>
            <tr>
              <th>ΚΩΔΙΚΟΣ</th>
              <th>ΠΕΡΙΟΧΗ / ΚΑΤΑΣΤΗΜΑ</th>
              <th>ΚΑΤΑΣΤΑΣΗ</th>
              <th>ΤΕΛΕΥΤΑΙΑ ΕΠΙΣΚΕΨΗ</th>
            </tr>
          </thead>
          <tbody>
            
            {/* Κατάστημα #032 */}
            <tr>
              <td>
                <strong>
                  <Link to="/stores/032" style={{ color: '#1a2b4c', textDecoration: 'none' }}>#032</Link>
                </strong>
              </td>
              <td>
                <Link to="/stores/032" style={{ color: '#007a7a', textDecoration: 'none', fontWeight: 600 }}>
                  Αθήνα - Κέντρο
                </Link>
              </td>
              <td><span className="status-badge danger">🔴 Κρίσιμο</span></td>
              <td>Σήμερα</td>
            </tr>

            {/* Κατάστημα #087 */}
            <tr>
              <td>
                <strong>
                  <Link to="/stores/087" style={{ color: '#1a2b4c', textDecoration: 'none' }}>#087</Link>
                </strong>
              </td>
              <td>
                <Link to="/stores/087" style={{ color: '#007a7a', textDecoration: 'none', fontWeight: 600 }}>
                  Θεσσαλονίκη
                </Link>
              </td>
              <td><span className="status-badge success">🟢 Υγιές</span></td>
              <td>Πριν 3 ημέρες</td>
            </tr>

            {/* Κατάστημα #041 */}
            <tr>
              <td>
                <strong>
                  <Link to="/stores/041" style={{ color: '#1a2b4c', textDecoration: 'none' }}>#041</Link>
                </strong>
              </td>
              <td>
                <Link to="/stores/041" style={{ color: '#007a7a', textDecoration: 'none', fontWeight: 600 }}>
                  Πάτρα
                </Link>
              </td>
              <td><span className="status-badge warning">🟠 Προσοχή</span></td>
              <td>Πριν 1 εβδομάδα</td>
            </tr>

            {/* Κατάστημα #015 */}
            <tr>
              <td>
                <strong>
                  <Link to="/stores/015" style={{ color: '#1a2b4c', textDecoration: 'none' }}>#015</Link>
                </strong>
              </td>
              <td>
                <Link to="/stores/015" style={{ color: '#007a7a', textDecoration: 'none', fontWeight: 600 }}>
                  Λάρισα
                </Link>
              </td>
              <td><span className="status-badge warning">🟠 Προσοχή</span></td>
              <td>Πριν 2 εβδομάδες</td>
            </tr>

            {/* Κατάστημα #073 */}
            <tr>
              <td>
                <strong>
                  <Link to="/stores/073" style={{ color: '#1a2b4c', textDecoration: 'none' }}>#073</Link>
                </strong>
              </td>
              <td>
                <Link to="/stores/073" style={{ color: '#007a7a', textDecoration: 'none', fontWeight: 600 }}>
                  Ηράκλειο
                </Link>
              </td>
              <td><span className="status-badge success">🟢 Υγιές</span></td>
              <td>Πριν 1 μήνα</td>
            </tr>

          </tbody>
        </table>
      </div>
    </div>
  );
}

export default Stores;