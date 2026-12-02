import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { MapContainer, TileLayer, Marker } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import {
  LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts';
import {
  AlertCircle, AlertTriangle, Calendar, User, ShieldCheck, Shield, Printer, Navigation,
  ArrowUp, ArrowDown, ChevronRight, Phone, FileText, Upload, Trash2, Camera,
} from 'lucide-react';
import { supabase } from './supabaseClient';
import { uploadVisitReport, removeVisitReport, openVisitReport } from './visitReports';
import { uploadVisitPhotos, removeVisitPhoto, getPhotoUrls, MAX_PHOTOS_PER_VISIT } from './visitPhotos';
import PhotoGallery from './PhotoGallery';
import './StoreDetails.css';

const DAY = 24 * 60 * 60 * 1000;

const STATUS_STYLE = {
  'Κρίσιμο': { color: '#d93025', bg: '#fce8e6', tone: 'danger' },
  'Προσοχή': { color: '#e8710a', bg: '#fef3e2', tone: 'warning' },
  'Υγιές': { color: '#188038', bg: '#e6f4ea', tone: 'success' },
};
const statusStyle = (status) => STATUS_STYLE[status] || STATUS_STYLE['Υγιές'];

const pinIcon = L.divIcon({
  className: 'sd-pin',
  html: '<div style="width:18px;height:18px;border-radius:50% 50% 50% 0;background:#d93025;transform:rotate(-45deg);border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,0.4);"></div>',
  iconSize: [18, 18],
  iconAnchor: [9, 18],
});

const formatDate = (value, withTime = false) => {
  if (!value) return '–';
  const options = { day: 'numeric', month: 'short', year: 'numeric' };
  if (withTime) Object.assign(options, { hour: '2-digit', minute: '2-digit' });
  return new Date(value).toLocaleString('el-GR', options);
};

const formatShortDate = (value) =>
  new Date(value).toLocaleDateString('el-GR', { day: 'numeric', month: 'short' });

function StatusBadge({ status }) {
  if (!status) return null;
  return <span className={`status-badge ${statusStyle(status).tone}`}>{status}</span>;
}

// Οι 3 πιο πρόσφατες ολοκληρωμένες επισκέψεις που έχουν παρατηρήσεις, PDF ή φωτογραφίες
const getTechnicianNotes = (visits) =>
  visits
    .filter((v) => v.status === 'Ολοκληρώθηκε' && (v.notes || v.report_path || v.photo_paths?.length))
    .sort((a, b) => new Date(b.scheduled_at) - new Date(a.scheduled_at))
    .slice(0, 3);

function StoreDetails() {
  // Ο κωδικός του καταστήματος από το URL (π.χ. /stores/032 -> #032)
  const { storeCode } = useParams();
  const code = `#${storeCode}`;

  const [store, setStore] = useState(null);
  const [visits, setVisits] = useState([]);
  const [events, setEvents] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadedAt, setLoadedAt] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [reportMessage, setReportMessage] = useState('');
  const [uploadingId, setUploadingId] = useState(null);
  const [uploadingPhotosId, setUploadingPhotosId] = useState(null);
  const [photoUrls, setPhotoUrls] = useState({});

  useEffect(() => {
    let cancelled = false;

    async function fetchStoreDetails() {
      // Κατάστημα + υπεύθυνος τεχνικός
      let storeResult = await supabase
        .from('stores')
        .select('*, technicians(full_name, phone)')
        .eq('code', code)
        .maybeSingle();
      if (storeResult.error) {
        // Αν δεν έχει τρέξει ακόμα το 04_technicians_visits.sql
        storeResult = await supabase.from('stores').select('*').eq('code', code).maybeSingle();
      }

      const [visitsResult, eventsResult, adminResult] = await Promise.all([
        supabase
          .from('visits')
          .select('*, technicians(full_name)')
          .eq('store_code', code)
          .order('scheduled_at', { ascending: false }),
        supabase
          .from('events')
          .select('*')
          .eq('store_code', code)
          .order('created_at', { ascending: false })
          .limit(200),
        supabase.rpc('is_admin'), // ο admin βλέπει και κουμπιά για ανέβασμα PDF
      ]);

      if (cancelled) return;
      setStore(storeResult.data || null);
      setVisits(visitsResult.error ? [] : visitsResult.data || []);
      setEvents(eventsResult.error ? [] : eventsResult.data || []);
      setIsAdmin(adminResult.data === true);
      setLoadedAt(Date.now());
      setIsLoading(false);
    }

    fetchStoreDetails();
    return () => { cancelled = true; };
  }, [code, reloadKey]);

  // Προσωρινοί σύνδεσμοι για τις φωτογραφίες των παρατηρήσεων
  const notePhotoKey = getTechnicianNotes(visits).flatMap((v) => v.photo_paths || []).join('|');
  useEffect(() => {
    if (!notePhotoKey) return undefined;
    let cancelled = false;
    getPhotoUrls(notePhotoKey.split('|')).then((urls) => {
      if (!cancelled) setPhotoUrls(urls);
    });
    return () => { cancelled = true; };
  }, [notePhotoKey]);

  if (isLoading) return <div className="sd-message">Φόρτωση δεδομένων καταστήματος...</div>;
  if (!store) {
    return (
      <div className="sd-message">
        Το κατάστημα {code} δεν βρέθηκε. <Link to="/stores">Επιστροφή στα καταστήματα</Link>
      </div>
    );
  }

  // --- Υπολογισμοί ---
  const now = loadedAt;
  const completedVisits = visits
    .filter((v) => v.status === 'Ολοκληρώθηκε')
    .sort((a, b) => new Date(b.scheduled_at) - new Date(a.scheduled_at));
  const nextVisit = visits
    .filter((v) => v.status === 'Προγραμματισμένη' && new Date(v.scheduled_at).getTime() >= now)
    .sort((a, b) => new Date(a.scheduled_at) - new Date(b.scheduled_at))[0];
  const daysToNextVisit = nextVisit
    ? Math.max(0, Math.ceil((new Date(nextVisit.scheduled_at).getTime() - now) / DAY))
    : null;

  const lastWithCompliance = completedVisits.filter((v) => v.compliance !== null && v.compliance !== undefined);
  const compliance = lastWithCompliance[0] ? Number(lastWithCompliance[0].compliance) : null;
  const previousCompliance = lastWithCompliance[1] ? Number(lastWithCompliance[1].compliance) : null;
  const complianceDelta = compliance !== null && previousCompliance !== null ? compliance - previousCompliance : null;

  const complianceTrend = lastWithCompliance
    .slice(0, 10)
    .reverse()
    .map((v) => ({ label: formatShortDate(v.scheduled_at), compliance: Number(v.compliance) }));

  const technicianNotes = getTechnicianNotes(visits);

  // --- PDF αναφορές (μόνο admin ανεβάζει/σβήνει) ---
  const handleUpload = async (visit, file) => {
    setUploadingId(visit.id);
    setReportMessage('');
    const { error } = await uploadVisitReport(visit, file);
    setUploadingId(null);
    if (error) setReportMessage(error.message);
    else setReloadKey((k) => k + 1);
  };

  // --- Φωτογραφίες (μόνο admin ανεβάζει/σβήνει) ---
  const handlePhotoUpload = async (visit, files) => {
    setUploadingPhotosId(visit.id);
    setReportMessage('');
    const { error } = await uploadVisitPhotos(visit, files);
    setUploadingPhotosId(null);
    if (error) setReportMessage(error.message);
    else setReloadKey((k) => k + 1);
  };

  const handlePhotoDelete = async (visit, path) => {
    if (!window.confirm('Διαγραφή αυτής της φωτογραφίας;')) return;
    const { error } = await removeVisitPhoto(visit, path);
    if (error) setReportMessage(error.message);
    else setReloadKey((k) => k + 1);
  };

  const handleRemove = async (visit) => {
    if (!window.confirm('Διαγραφή της PDF αναφοράς αυτής της επίσκεψης;')) return;
    const { error } = await removeVisitReport(visit);
    if (error) setReportMessage(error.message);
    else setReloadKey((k) => k + 1);
  };

  // Συμβάντα ανά εβδομάδα (τελευταίες 12 εβδομάδες)
  const weeks = Array.from({ length: 12 }, (_, i) => {
    const start = now - (12 - i) * 7 * DAY;
    return { start, label: formatShortDate(start), Κρίσιμα: 0, Προσοχή: 0 };
  });
  for (const event of events) {
    const time = new Date(event.created_at).getTime();
    const index = Math.floor((time - (now - 12 * 7 * DAY)) / (7 * DAY));
    if (index >= 0 && index < 12) {
      if (event.severity === 'Κρίσιμο') weeks[index].Κρίσιμα += 1;
      else weeks[index].Προσοχή += 1;
    }
  }
  const eventsLast30 = events.filter((e) => new Date(e.created_at).getTime() >= now - 30 * DAY).length;

  const style = statusStyle(store.status);
  const technician = store.technicians;
  const hasLocation = store.lat != null && store.lng != null;
  const directionsUrl = hasLocation
    ? `https://www.google.com/maps/dir/?api=1&destination=${store.lat},${store.lng}`
    : null;

  return (
    <div className="sd-page">
      {/* Breadcrumb, τίτλος, κουμπιά */}
      <div className="sd-header">
        <div>
          <div className="sd-breadcrumb">
            <Link to="/stores">Καταστήματα</Link> <ChevronRight size={14} /> Κατάστημα {store.code}
          </div>
          <h1>Λεπτομέρειες Καταστήματος</h1>
          <p>{store.code} – {store.name}</p>
        </div>
        <button type="button" className="sd-outline-button" onClick={() => window.print()}>
          <Printer size={16} /> Εκτύπωση Αναφοράς
        </button>
      </div>

      {/* 5 κάρτες */}
      <div className="sd-kpis">
        <div className="sd-card sd-kpi" style={{ borderLeft: `4px solid ${style.color}` }}>
          <div className="sd-kpi-label">Κατάσταση</div>
          <div className="sd-kpi-row">
            <AlertTriangle size={24} color={style.color} />
            <StatusBadge status={store.status} />
          </div>
        </div>

        <div className="sd-card sd-kpi">
          <div className="sd-kpi-label">Τύπος Υπηρεσίας</div>
          <div className="sd-kpi-row">
            <Shield size={22} color="#2563eb" />
            <strong>{store.service_type || '–'}</strong>
          </div>
        </div>

        <div className="sd-card sd-kpi">
          <div className="sd-kpi-label">Επόμενη Προγραμματισμένη Επίσκεψη</div>
          <div className="sd-kpi-row">
            <Calendar size={22} color="#0f766e" />
            <div>
              <strong>{nextVisit ? formatDate(nextVisit.scheduled_at) : 'Δεν έχει οριστεί'}</strong>
              {nextVisit && (
                <div className="sd-kpi-sub">
                  {daysToNextVisit === 0 ? 'σήμερα' : daysToNextVisit === 1 ? 'αύριο' : `σε ${daysToNextVisit} ημέρες`}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="sd-card sd-kpi">
          <div className="sd-kpi-label">Υπεύθυνος Τεχνικός</div>
          <div className="sd-kpi-row">
            <User size={22} color="#6b778c" />
            <div>
              <strong>{technician?.full_name || '–'}</strong>
              {technician?.phone && <div className="sd-kpi-sub">{technician.phone}</div>}
            </div>
          </div>
        </div>

        <div className="sd-card sd-kpi">
          <div className="sd-kpi-label">Ποσοστό Συμμόρφωσης</div>
          <div className="sd-kpi-row">
            <ShieldCheck size={26} color="#188038" />
            <div>
              <span className="sd-kpi-big">{compliance !== null ? `${Math.round(compliance)}%` : '–'}</span>
              {complianceDelta !== null && (
                <div className={`sd-delta ${complianceDelta >= 0 ? 'good' : 'bad'}`}>
                  {complianceDelta >= 0 ? <ArrowUp size={12} /> : <ArrowDown size={12} />}
                  {Math.abs(Math.round(complianceDelta))}% από την προηγ. αξιολόγηση
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="sd-layout">
        {/* ===== Κύρια στήλη ===== */}
        <div className="sd-main">
          <div className="sd-row-2">
            {/* Τάση Συμμόρφωσης */}
            <div className="sd-card">
              <h3>Τάση Συμμόρφωσης <small>(τελευταίες επισκέψεις)</small></h3>
              {complianceTrend.length < 2 ? (
                <div className="sd-empty">Δεν υπάρχουν αρκετές αξιολογήσεις ακόμα.</div>
              ) : (
                <div className="sd-chart">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={complianceTrend} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#edf0f4" />
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#6b778c' }} tickLine={false} axisLine={false} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#6b778c' }} tickLine={false} axisLine={false} unit="%" />
                      <Tooltip formatter={(value) => [`${value}%`, 'Συμμόρφωση']} />
                      <Line type="monotone" dataKey="compliance" stroke="#0f766e" strokeWidth={2} dot={{ r: 3 }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            {/* Ιστορικό Επισκέψεων */}
            <div className="sd-card">
              <h3>Ιστορικό Επισκέψεων</h3>
              {completedVisits.length === 0 ? (
                <div className="sd-empty">Δεν έχουν καταγραφεί επισκέψεις.</div>
              ) : (
                <ul className="sd-timeline">
                  {completedVisits.slice(0, 5).map((visit) => (
                    <li key={visit.id}>
                      <span className="sd-timeline-dot"><Calendar size={12} /></span>
                      <div className="sd-timeline-body">
                        <div className="sd-timeline-date">{formatDate(visit.scheduled_at, true)}</div>
                        <div className="sd-muted">
                          {visit.visit_type === 'Έκτακτη' ? 'Έκτακτη Επίσκεψη' : 'Προγραμματισμένη Επίσκεψη'}
                          {visit.technicians?.full_name ? ` · ${visit.technicians.full_name}` : ''}
                        </div>
                      </div>
                      <StatusBadge status={visit.result} />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div className="sd-row-2">
            {/* Συμβάντα & Alerts */}
            <div className="sd-card">
              <h3>Συμβάντα &amp; Alerts</h3>
              {events.length === 0 ? (
                <div className="sd-empty">Κανένα συμβάν για αυτό το κατάστημα.</div>
              ) : (
                <ul className="sd-alerts">
                  {events.slice(0, 5).map((event) => {
                    const eventStyle = statusStyle(event.severity);
                    return (
                      <li key={event.id}>
                        <AlertCircle size={18} color={eventStyle.color} />
                        <div>
                          <div className="sd-alert-title">{event.description}</div>
                          <div className="sd-muted">
                            {formatDate(event.created_at)}
                            {event.category ? ` · ${event.category}` : ''}
                          </div>
                        </div>
                        <StatusBadge status={event.severity} />
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* Παρατηρήσεις Τεχνικού */}
            <div className="sd-card">
              <h3>Παρατηρήσεις Τεχνικού</h3>
              {reportMessage && <div className="sd-report-error">{reportMessage}</div>}
              {technicianNotes.length === 0 ? (
                <div className="sd-empty">Δεν υπάρχουν παρατηρήσεις.</div>
              ) : (
                technicianNotes.map((visit) => (
                  <div key={visit.id} className="sd-note">
                    <div className="sd-note-head">
                      <strong>{formatDate(visit.scheduled_at)}</strong>
                      <span className="sd-muted">{visit.technicians?.full_name}</span>
                      <StatusBadge status={visit.result} />
                    </div>
                    {visit.notes && <p>{visit.notes}</p>}

                    <PhotoGallery
                      paths={visit.photo_paths || []}
                      urls={photoUrls}
                      canDelete={isAdmin}
                      onDelete={(path) => handlePhotoDelete(visit, path)}
                    />

                    <div className="sd-report-row">
                      {visit.report_path && (
                        <button type="button" className="sd-report-link" onClick={() => openVisitReport(visit.report_path)}>
                          <FileText size={15} /> Αναφορά επίσκεψης (PDF)
                        </button>
                      )}
                      {isAdmin && (
                        <>
                          <label className="sd-report-upload">
                            <Upload size={13} />
                            {uploadingId === visit.id ? 'Ανέβασμα...' : visit.report_path ? 'Αντικατάσταση PDF' : 'Επισύναψη PDF'}
                            <input
                              type="file"
                              accept="application/pdf,.pdf"
                              hidden
                              disabled={uploadingId === visit.id}
                              onChange={(e) => { handleUpload(visit, e.target.files[0]); e.target.value = ''; }}
                            />
                          </label>
                          {visit.report_path && (
                            <button type="button" className="sd-report-remove" title="Διαγραφή PDF" onClick={() => handleRemove(visit)}>
                              <Trash2 size={13} />
                            </button>
                          )}
                          {(visit.photo_paths?.length || 0) < MAX_PHOTOS_PER_VISIT && (
                            <label className="sd-report-upload">
                              <Camera size={13} />
                              {uploadingPhotosId === visit.id ? 'Ανέβασμα...' : 'Προσθήκη φωτογραφιών'}
                              <input
                                type="file"
                                accept="image/*"
                                multiple
                                hidden
                                disabled={uploadingPhotosId === visit.id}
                                onChange={(e) => { handlePhotoUpload(visit, e.target.files); e.target.value = ''; }}
                              />
                            </label>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Τάση Συμβάντων */}
          <div className="sd-card">
            <div className="sd-card-head">
              <h3>Τάση Συμβάντων <small>(12 εβδομάδες)</small></h3>
              <div className="sd-legend">
                <span><i style={{ background: '#d93025' }} /> Κρίσιμα</span>
                <span><i style={{ background: '#f2b600' }} /> Προσοχή</span>
              </div>
            </div>
            <div className="sd-chart">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weeks} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#edf0f4" />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#6b778c' }} tickLine={false} axisLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#6b778c' }} tickLine={false} axisLine={false} />
                  <Tooltip />
                  <Bar dataKey="Κρίσιμα" stackId="a" fill="#d93025" />
                  <Bar dataKey="Προσοχή" stackId="a" fill="#f2b600" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* ===== Δεξιά στήλη ===== */}
        <div className="sd-side">
          <div className="sd-card">
            <h3>Τοποθεσία Καταστήματος</h3>
            {hasLocation ? (
              <div className="sd-minimap">
                <MapContainer
                  center={[store.lat, store.lng]}
                  zoom={14}
                  scrollWheelZoom={false}
                  style={{ height: '100%', width: '100%', zIndex: 0 }}
                >
                  <TileLayer
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                    attribution='&copy; OpenStreetMap contributors'
                  />
                  <Marker position={[store.lat, store.lng]} icon={pinIcon} />
                </MapContainer>
              </div>
            ) : (
              <div className="sd-empty">Δεν έχουν οριστεί συντεταγμένες.</div>
            )}
            <div className="sd-address">
              {store.address || store.name}
              <br />
              <span className="sd-muted">Ελλάδα</span>
            </div>
            {directionsUrl && (
              <a href={directionsUrl} target="_blank" rel="noreferrer" className="sd-outline-button sd-full">
                <Navigation size={14} /> Οδηγίες
              </a>
            )}
          </div>

          <div className="sd-card">
            <h3>Σύνοψη</h3>
            <div className="sd-summary">
              <div><span>Επισκέψεις (σύνολο)</span><strong>{completedVisits.length}</strong></div>
              <div><span>Τελευταία επίσκεψη</span><strong>{completedVisits[0] ? formatDate(completedVisits[0].scheduled_at) : '–'}</strong></div>
              <div><span>Συμβάντα (30 ημέρες)</span><strong>{eventsLast30}</strong></div>
              <div><span>Συμβάντα (σύνολο)</span><strong>{events.length}</strong></div>
            </div>
          </div>

          {technician && (
            <div className="sd-card">
              <h3>Επικοινωνία με Τεχνικό</h3>
              <div className="sd-contact">
                <div className="sd-avatar">
                  {technician.full_name.split(' ').map((part) => part[0]).join('').slice(0, 2)}
                </div>
                <div>
                  <strong>{technician.full_name}</strong>
                  {technician.phone && (
                    <a href={`tel:${technician.phone.replace(/\s/g, '')}`} className="sd-phone">
                      <Phone size={13} /> {technician.phone}
                    </a>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default StoreDetails;
