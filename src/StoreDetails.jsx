import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom'; // Χρησιμοποιούμε το Router για να διαβάζουμε το URL
import { AlertCircle, Calendar, User, ShieldCheck, Download, CalendarPlus, Shield } from 'lucide-react';
import { supabase } from './supabaseClient';

function StoreDetails() {
  // Παίρνουμε τον κωδικό του καταστήματος από το URL (π.χ. αν το URL είναι /stores/032)
  const { storeCode } = useParams();
  
  const [store, setStore] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    async function fetchStoreDetails() {
      // Ψάχνουμε στο Supabase το συγκεκριμένο κατάστημα
      const { data, error } = await supabase
        .from('stores')
        .select('*')
        .eq('code', `#${storeCode}`) // Προσαρμόζουμε το format αν χρειάζεται
        .single();
        
      if (!error && data) {
        setStore(data);
      }
      setIsLoading(false);
    }
    fetchStoreDetails();
  }, [storeCode]);

  if (isLoading) return <div style={{ padding: '40px' }}>Φόρτωση δεδομένων καταστήματος...</div>;
  if (!store) return <div style={{ padding: '40px' }}>Το κατάστημα δεν βρέθηκε.</div>;

  return (
    <div style={{ padding: '20px', maxWidth: '1600px', margin: '0 auto' }}>
      
      {/* Breadcrumb & Top Actions */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '24px' }}>
        <div>
          <div style={{ fontSize: '13px', color: '#6b778c', marginBottom: '8px' }}>
            <Link to="/stores" style={{ color: '#007a7a', textDecoration: 'none' }}>Καταστήματα</Link> &gt; Κατάστημα {store.code}
          </div>
          <h1 style={{ margin: '0 0 5px 0', color: '#1a2b4c', fontSize: '24px' }}>Λεπτομέρειες Καταστήματος</h1>
          <p style={{ margin: 0, color: '#6b778c', fontSize: '15px' }}>{store.code} – {store.name}</p>
        </div>
        
        <div style={{ display: 'flex', gap: '10px' }}>
          <button style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 16px', background: 'white', border: '1px solid #007a7a', color: '#007a7a', borderRadius: '6px', cursor: 'pointer', fontWeight: 500 }}>
            <Download size={16} /> Λήψη Αναφοράς
          </button>
          <button style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 16px', background: '#007a7a', border: 'none', color: 'white', borderRadius: '6px', cursor: 'pointer', fontWeight: 500 }}>
            <CalendarPlus size={16} /> Νέα Επίσκεψη
          </button>
        </div>
      </div>

      {/* 5 Πάνω Κουτιά (KPIs) */}
      <div style={{ display: 'flex', gap: '15px', marginBottom: '30px', flexWrap: 'wrap' }}>
        
        {/* 1. Κατάσταση */}
        <div style={{ flex: 1, padding: '20px', background: 'white', borderRadius: '8px', boxShadow: '0 1px 4px rgba(0,0,0,0.05)', minWidth: '180px', borderLeft: store.status === 'Κρίσιμο' ? '4px solid #d93025' : store.status === 'Προσοχή' ? '4px solid #f29900' : '4px solid #188038' }}>
          <div style={{ color: '#6b778c', fontSize: '12px', marginBottom: '10px' }}>Κατάσταση</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: store.status === 'Κρίσιμο' ? '#d93025' : store.status === 'Προσοχή' ? '#f29900' : '#188038', fontWeight: 600, fontSize: '16px' }}>
            <AlertCircle size={20} />
            <span style={{ padding: '4px 12px', borderRadius: '20px', backgroundColor: store.status === 'Κρίσιμο' ? '#fee2e2' : store.status === 'Προσοχή' ? '#fef3c7' : '#dcfce7' }}>
              {store.status}
            </span>
          </div>
        </div>

        {/* 2. Τύπος Υπηρεσίας */}
        <div style={{ flex: 1, padding: '20px', background: 'white', borderRadius: '8px', boxShadow: '0 1px 4px rgba(0,0,0,0.05)', minWidth: '180px' }}>
          <div style={{ color: '#6b778c', fontSize: '12px', marginBottom: '10px' }}>Τύπος Υπηρεσίας</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#1a2b4c', fontWeight: 600, fontSize: '15px' }}>
            <Shield size={20} color="#2563eb" />
            IPM – Ολοκληρωμένη Διαχείριση
          </div>
        </div>

        {/* 3. Επόμενη Επίσκεψη */}
        <div style={{ flex: 1, padding: '20px', background: 'white', borderRadius: '8px', boxShadow: '0 1px 4px rgba(0,0,0,0.05)', minWidth: '180px' }}>
          <div style={{ color: '#6b778c', fontSize: '12px', marginBottom: '10px' }}>Επόμενη Επίσκεψη</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#1a2b4c', fontWeight: 600, fontSize: '15px' }}>
            <Calendar size={20} color="#6b778c" />
            22 Μαΐου 2025
          </div>
          <div style={{ fontSize: '12px', color: '#6b778c', marginTop: '4px', marginLeft: '28px' }}>σε 7 ημέρες</div>
        </div>

        {/* 4. Υπεύθυνος Τεχνικός */}
        <div style={{ flex: 1, padding: '20px', background: 'white', borderRadius: '8px', boxShadow: '0 1px 4px rgba(0,0,0,0.05)', minWidth: '180px' }}>
          <div style={{ color: '#6b778c', fontSize: '12px', marginBottom: '10px' }}>Υπεύθυνος Τεχνικός</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#1a2b4c', fontWeight: 600, fontSize: '15px' }}>
            <User size={20} color="#6b778c" />
            Γιάννης Παπαδόπουλος
          </div>
          <div style={{ fontSize: '12px', color: '#6b778c', marginTop: '4px', marginLeft: '28px' }}>698 123 4567</div>
        </div>

        {/* 5. Συμμόρφωση */}
        <div style={{ flex: 1, padding: '20px', background: 'white', borderRadius: '8px', boxShadow: '0 1px 4px rgba(0,0,0,0.05)', minWidth: '180px' }}>
          <div style={{ color: '#6b778c', fontSize: '12px', marginBottom: '10px' }}>Ποσοστό Συμμόρφωσης</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#188038', fontWeight: 700, fontSize: '24px' }}>
            <ShieldCheck size={28} />
            76%
          </div>
        </div>

      </div>

      <div style={{ height: '300px', background: 'white', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#6b778c', border: '2px dashed #eee' }}>
        Εδώ θα μπουν τα γραφήματα, το ιστορικό και ο μίνι χάρτης...
      </div>
{/* Κύριο Περιεχόμενο (Grid) */}
      <div style={{ display: 'grid', gridTemplateColumns: '2.5fr 1fr', gap: '24px' }}>
        
        {/* Αριστερή Στήλη (Ιστορικό & Παρατηρήσεις) */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          
          {/* Section: Ιστορικό, Alerts, Παρατηρήσεις */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1.5fr', gap: '20px' }}>
            
            <div style={{ background: 'white', padding: '20px', borderRadius: '8px', boxShadow: '0 1px 4px rgba(0,0,0,0.05)' }}>
              <h3 style={{ margin: '0 0 15px 0', fontSize: '15px', color: '#1a2b4c' }}>Ιστορικό Επισκέψεων</h3>
              <ul style={{ listStyle: 'none', padding: 0, margin: 0, fontSize: '13px' }}>
                <li style={{ paddingBottom: '15px', borderBottom: '1px solid #eee', marginBottom: '15px' }}>
                  <div style={{ color: '#1a2b4c', fontWeight: 600 }}>15 Μαΐ 2025</div>
                  <div style={{ color: '#6b778c' }}>Γιάννης Παπαδόπουλος</div>
                  <div style={{ color: '#d93025', marginTop: '4px', fontSize: '12px', fontWeight: 500 }}>Κρίσιμο &rarr;</div>
                </li>
                <li style={{ paddingBottom: '15px', borderBottom: '1px solid #eee', marginBottom: '15px' }}>
                  <div style={{ color: '#1a2b4c', fontWeight: 600 }}>1 Μαΐ 2025</div>
                  <div style={{ color: '#6b778c' }}>Γιάννης Παπαδόπουλος</div>
                  <div style={{ color: '#f29900', marginTop: '4px', fontSize: '12px', fontWeight: 500 }}>Προσοχή &rarr;</div>
                </li>
                <li style={{ paddingBottom: '15px', borderBottom: '1px solid #eee' }}>
                  <div style={{ color: '#1a2b4c', fontWeight: 600 }}>17 Απρ 2025</div>
                  <div style={{ color: '#6b778c' }}>Γιάννης Παπαδόπουλος</div>
                  <div style={{ color: '#188038', marginTop: '4px', fontSize: '12px', fontWeight: 500 }}>Υγιές &rarr;</div>
                </li>
              </ul>
              <div style={{ marginTop: '15px', fontSize: '13px', color: '#007a7a', cursor: 'pointer', fontWeight: 500 }}>Προβολή πλήρους ιστορικού &rarr;</div>
            </div>

            <div style={{ background: 'white', padding: '20px', borderRadius: '8px', boxShadow: '0 1px 4px rgba(0,0,0,0.05)' }}>
              <h3 style={{ margin: '0 0 15px 0', fontSize: '15px', color: '#1a2b4c' }}>Συμβάντα & Alerts</h3>
              
              <div style={{ display: 'flex', gap: '10px', padding: '12px', background: '#fef2f2', borderRadius: '6px', marginBottom: '10px', border: '1px solid #fee2e2' }}>
                <AlertCircle size={16} color="#d93025" style={{ marginTop: '2px', flexShrink: 0 }}/>
                <div>
                  <div style={{ fontSize: '13px', fontWeight: 600, color: '#1a2b4c', marginBottom: '4px' }}>Αυξημένη δραστηριότητα εντόμων</div>
                  <div style={{ fontSize: '11px', color: '#6b778c' }}>Καταγράφηκε: 15 Μαΐ 2025</div>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '10px', padding: '12px', background: '#fffbeb', borderRadius: '6px', marginBottom: '10px', border: '1px solid #fef3c7' }}>
                <AlertCircle size={16} color="#f29900" style={{ marginTop: '2px', flexShrink: 0 }}/>
                <div>
                  <div style={{ fontSize: '13px', fontWeight: 600, color: '#1a2b4c', marginBottom: '4px' }}>Μη συμμόρφωση παγίδων</div>
                  <div style={{ fontSize: '11px', color: '#6b778c' }}>Καταγράφηκε: 1 Μαΐ 2025</div>
                </div>
              </div>
              <div style={{ marginTop: '15px', fontSize: '13px', color: '#007a7a', cursor: 'pointer', fontWeight: 500 }}>Προβολή όλων των συμβάντων &rarr;</div>
            </div>

            <div style={{ background: 'white', padding: '20px', borderRadius: '8px', boxShadow: '0 1px 4px rgba(0,0,0,0.05)' }}>
              <h3 style={{ margin: '0 0 15px 0', fontSize: '15px', color: '#1a2b4c' }}>Παρατηρήσεις Τεχνικού</h3>
              <div style={{ fontSize: '13px', color: '#4a5568', lineHeight: '1.6', marginBottom: '15px', paddingBottom: '15px', borderBottom: '1px solid #eee' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                  <strong style={{ color: '#1a2b4c' }}>15 Μαΐ 2025</strong>
                  <span style={{ color: '#d93025', fontWeight: 500 }}>Κρίσιμο</span>
                </div>
                Αυξημένη δραστηριότητα κατσαρίδων κυρίως στην κουζίνα, και πίσω από τον εξοπλισμό ψύξης. Αντικαταστάθηκαν 3 δολωματικοί σταθμοί και έγινε έλεγχος στα φρεάτια. Συνιστάται συχνότερη παρακολούθηση στην αποθήκη.
              </div>
              <div style={{ fontSize: '13px', color: '#4a5568', lineHeight: '1.6' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                  <strong style={{ color: '#1a2b4c' }}>1 Μαΐ 2025</strong>
                  <span style={{ color: '#f29900', fontWeight: 500 }}>Προσοχή</span>
                </div>
                Μερική μη συμμόρφωση παγίδων στη ζώνη προετοιμασίας. Επανατοποθετήθηκαν παγίδες στις σωστές θέσεις.
              </div>
            </div>

          </div>
        </div>

        {/* Δεξιά Στήλη (Χάρτης & Ενέργειες) */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          
          {/* Τοποθεσία (Χάρτης) - Πάνω Δεξιά */}
          <div style={{ background: 'white', padding: '20px', borderRadius: '8px', boxShadow: '0 1px 4px rgba(0,0,0,0.05)' }}>
            <h3 style={{ margin: '0 0 15px 0', fontSize: '15px', color: '#1a2b4c' }}>Τοποθεσία Καταστήματος</h3>
            <div style={{ height: '180px', background: '#e2e8f0', borderRadius: '6px', marginBottom: '15px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#6b778c' }}>
              [Μικρός Χάρτης Leaflet]
            </div>
            <div style={{ fontSize: '14px', color: '#4a5568', fontWeight: 500 }}>
              Ερμού 45, 105 63<br/>Αθήνα, Ελλάδα
            </div>
            <button style={{ width: '100%', marginTop: '15px', padding: '8px', background: 'white', border: '1px solid #cbd5e1', borderRadius: '6px', color: '#475569', cursor: 'pointer', fontWeight: 500 }}>
              Οδηγίες ↗
            </button>
          </div>

          {/* Γρήγορες Ενέργειες */}
          <div style={{ background: 'white', padding: '20px', borderRadius: '8px', boxShadow: '0 1px 4px rgba(0,0,0,0.05)' }}>
            <h3 style={{ margin: '0 0 15px 0', fontSize: '15px', color: '#1a2b4c' }}>Γρήγορες Ενέργειες</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <button style={{ padding: '12px', textAlign: 'left', background: 'white', border: '1px solid #e2e8f0', borderRadius: '6px', fontSize: '13px', cursor: 'pointer', color: '#1a2b4c', fontWeight: 500, transition: 'all 0.2s' }}>
                Καταχώριση Συμβάντος
              </button>
              <button style={{ padding: '12px', textAlign: 'left', background: 'white', border: '1px solid #e2e8f0', borderRadius: '6px', fontSize: '13px', cursor: 'pointer', color: '#1a2b4c', fontWeight: 500, transition: 'all 0.2s' }}>
                Προσθήκη Παρατήρησης
              </button>
              <button style={{ padding: '12px', textAlign: 'left', background: 'white', border: '1px solid #e2e8f0', borderRadius: '6px', fontSize: '13px', cursor: 'pointer', color: '#1a2b4c', fontWeight: 500, transition: 'all 0.2s' }}>
                Αίτημα Έκτακτης Επίσκεψης
              </button>
            </div>
          </div>

        </div>

      </div>
    </div>
  );
}

export default StoreDetails;