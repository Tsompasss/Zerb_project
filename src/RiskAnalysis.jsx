import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { AlertTriangle, ShieldCheck, Activity } from 'lucide-react';

function RiskAnalysis() {
  const data = [
    { μήνας: 'Ιαν', συμβάντα: 4 },
    { μήνας: 'Φεβ', συμβάντα: 3 },
    { μήνας: 'Μαρ', συμβάντα: 7 },
    { μήνας: 'Απρ', συμβάντα: 2 },
    { μήνας: 'Μάι', συμβάντα: 5 },
    { μήνας: 'Ιούν', συμβάντα: 1 },
  ];

  return (
    <div className="dashboard-content">
      <div className="dashboard-header">
        <h1>Ανάλυση Κινδύνου</h1>
        <p>Στατιστικά συμβάντων και αξιολόγηση ρίσκου ανά μήνα.</p>
      </div>

      <div style={{ display: 'flex', gap: '20px', marginBottom: '30px' }}>
        <div style={{ flex: 1, padding: '20px', background: 'white', borderRadius: '12px', boxShadow: '0 2px 10px rgba(0,0,0,0.05)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: '#d93025', marginBottom: '10px' }}>
            <AlertTriangle size={24} />
            <h3 style={{ margin: 0 }}>Κρίσιμα Συμβάντα</h3>
          </div>
          <h2 style={{ fontSize: '32px', margin: 0, color: '#1a2b4c' }}>22</h2>
          <p style={{ margin: 0, color: '#6b778c', fontSize: '14px' }}>Τελευταίοι 6 μήνες</p>
        </div>

        <div style={{ flex: 1, padding: '20px', background: 'white', borderRadius: '12px', boxShadow: '0 2px 10px rgba(0,0,0,0.05)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: '#188038', marginBottom: '10px' }}>
            <ShieldCheck size={24} />
            <h3 style={{ margin: 0 }}>Επιτυχείς Αποτροπές</h3>
          </div>
          <h2 style={{ fontSize: '32px', margin: 0, color: '#1a2b4c' }}>94%</h2>
          <p style={{ margin: 0, color: '#6b778c', fontSize: '14px' }}>Μέσος όρος δικτύου</p>
        </div>

        <div style={{ flex: 1, padding: '20px', background: 'white', borderRadius: '12px', boxShadow: '0 2px 10px rgba(0,0,0,0.05)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: '#007a7a', marginBottom: '10px' }}>
            <Activity size={24} />
            <h3 style={{ margin: 0 }}>Επίπεδο Απειλής</h3>
          </div>
          <h2 style={{ fontSize: '32px', margin: 0, color: '#b06000' }}>Μέτριο</h2>
          <p style={{ margin: 0, color: '#6b778c', fontSize: '14px' }}>Πρόσφατη δραστηριότητα</p>
        </div>
      </div>

      <div style={{ background: 'white', padding: '20px', borderRadius: '12px', boxShadow: '0 2px 10px rgba(0,0,0,0.05)' }}>
        <h3 style={{ marginTop: 0, marginBottom: '20px', color: '#1a2b4c' }}>Καταγραφή Συμβάντων (Ανά Μήνα)</h3>
        <div style={{ height: '300px', width: '100%' }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eee" />
              <XAxis dataKey="μήνας" axisLine={false} tickLine={false} />
              <YAxis axisLine={false} tickLine={false} />
              <Tooltip cursor={{fill: '#f5f7fa'}} />
              <Bar dataKey="συμβάντα" fill="#007a7a" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}

export default RiskAnalysis;