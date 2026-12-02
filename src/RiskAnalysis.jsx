import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { MapContainer, TileLayer, Marker, Tooltip as MapTooltip } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import {
  LineChart, Line, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts';
import {
  Bell, ShieldCheck, AlertTriangle, ShieldAlert, Target, Lightbulb, Activity,
  ArrowUp, ArrowDown, RefreshCw, ArrowRight, Maximize2,
} from 'lucide-react';
import { supabase } from './supabaseClient';
import { DAY, RISK_LEVELS, getRiskLevel, computeRiskStats, formatNumber } from './riskStats';
import './RiskAnalysis.css';

const PERIODS = [
  { days: 30, label: 'Τελευταίες 30 ημέρες' },
  { days: 90, label: 'Τελευταίες 90 ημέρες' },
  { days: 365, label: 'Τελευταίο έτος' },
];

const TABS = [
  { id: 'overview', label: 'Επισκόπηση' },
  { id: 'heatmap', label: 'Heatmap' },
  { id: 'regions', label: 'Κίνδυνος ανά Περιοχή' },
];

// ---------------------------------------------------------------------
// Heatmap: κάθε κατάστημα γίνεται μια θολή "κηλίδα" χρώματος.
// Όσο μεγαλύτερος ο κίνδυνος, τόσο πιο μεγάλη και πιο κόκκινη.
// ---------------------------------------------------------------------
const heatIconCache = {};
function getHeatIcon(color, size) {
  const key = `${color}-${size}`;
  if (!heatIconCache[key]) {
    const r = parseInt(color.slice(1, 3), 16);
    const g = parseInt(color.slice(3, 5), 16);
    const b = parseInt(color.slice(5, 7), 16);
    heatIconCache[key] = L.divIcon({
      className: 'heat-blob',
      html: `<div style="position:relative;width:${size}px;height:${size}px;border-radius:50%;background:radial-gradient(circle, rgba(${r},${g},${b},0.85) 0%, rgba(${r},${g},${b},0.5) 25%, rgba(${r},${g},${b},0.15) 50%, rgba(${r},${g},${b},0) 70%);">`
        + `<span style="position:absolute;left:50%;top:50%;width:8px;height:8px;margin:-4px 0 0 -4px;border-radius:50%;background:${color};border:2px solid #fff;box-shadow:0 0 2px rgba(0,0,0,0.4);"></span></div>`,
      iconSize: [size, size],
      iconAnchor: [size / 2, size / 2],
    });
  }
  return heatIconCache[key];
}

function RiskHeatmap({ stores, height, onExpand }) {
  const points = stores.filter((s) => s.lat != null && s.lng != null);
  // Πρώτα οι χαμηλοί κίνδυνοι, για να ζωγραφίζονται οι κόκκινοι από πάνω
  const ordered = [...points].sort((a, b) => a.score - b.score);

  // Ο χάρτης ανοίγει έτσι ώστε να χωράνε όλα τα καταστήματα
  const bounds = points.length > 1
    ? L.latLngBounds(points.map((s) => [s.lat, s.lng])).pad(0.08)
    : null;

  return (
    <div className="ra-map" style={{ height }}>
      <MapContainer
        {...(bounds ? { bounds } : { center: [38.6, 23.6], zoom: 6 })}
        zoomSnap={0.25}
        style={{ height: '100%', width: '100%', zIndex: 0 }}
      >
        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; OpenStreetMap contributors'
        />
        {ordered.map((store) => {
          const level = getRiskLevel(store.score);
          const size = Math.round(30 + store.score * 0.5);
          return (
            <Marker
              key={store.id ?? store.code}
              position={[store.lat, store.lng]}
              icon={getHeatIcon(level.color, size)}
            >
              <MapTooltip direction="top" offset={[0, -size / 4]}>
                <strong>{store.code} – {store.name}</strong><br />
                Δείκτης κινδύνου: <strong>{store.score}/100</strong> ({level.label})<br />
                Συμβάντα περιόδου: {store.eventCount}
              </MapTooltip>
            </Marker>
          );
        })}
      </MapContainer>

      <div className="ra-map-legend">
        <div className="ra-map-legend-title">Επίπεδο Κινδύνου</div>
        {RISK_LEVELS.map((level) => (
          <div key={level.label} className="ra-legend-row">
            <span className="ra-dot" style={{ backgroundColor: level.color }} />
            {level.label}
          </div>
        ))}
      </div>

      {onExpand && (
        <button type="button" className="ra-map-expand" onClick={onExpand}>
          Προβολή πλήρους χάρτη <Maximize2 size={14} />
        </button>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------
// Μικρά κομμάτια της σελίδας
// ---------------------------------------------------------------------
function ChangeLine({ change, goodWhenDown = true }) {
  if (change === null || change === undefined) {
    return <div className="ra-kpi-sub">Χωρίς δεδομένα προηγ. περιόδου</div>;
  }
  if (Math.abs(change) < 0.05) {
    return <div className="ra-kpi-change">Σταθερά σε σχέση με την προηγ. περίοδο</div>;
  }
  const isUp = change >= 0;
  const isGood = goodWhenDown ? !isUp : isUp;
  return (
    <div className={`ra-kpi-change ${isGood ? 'good' : 'bad'}`}>
      {isUp ? <ArrowUp size={14} /> : <ArrowDown size={14} />}
      <strong>{formatNumber(Math.abs(change), 1)}%</strong>&nbsp;από την προηγ. περίοδο
    </div>
  );
}

function KpiCard({ icon, tone, title, children }) {
  return (
    <div className="ra-card ra-kpi">
      <div className={`ra-kpi-icon ${tone}`}>{icon}</div>
      <div>
        <div className="ra-kpi-title">{title}</div>
        {children}
      </div>
    </div>
  );
}

function Donut({ data, centerValue, centerLabel }) {
  const hasData = data.some((d) => d.value > 0);
  return (
    <div className="ra-donut">
      <div className="ra-donut-chart">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={hasData ? data : [{ name: '-', value: 1, color: '#e2e8f0' }]}
              dataKey="value"
              nameKey="name"
              innerRadius="62%"
              outerRadius="100%"
              paddingAngle={hasData ? 2 : 0}
              stroke="none"
              isAnimationActive={false}
            >
              {(hasData ? data : [{ color: '#e2e8f0' }]).map((d, i) => (
                <Cell key={i} fill={d.color} />
              ))}
            </Pie>
            {hasData && <Tooltip formatter={(value, name) => [value, name]} />}
          </PieChart>
        </ResponsiveContainer>
        <div className="ra-donut-center">
          <strong>{centerValue}</strong>
          <span>{centerLabel}</span>
        </div>
      </div>
      <ul className="ra-donut-legend">
        {data.map((d) => (
          <li key={d.name}>
            <span className="ra-dot" style={{ backgroundColor: d.color }} />
            <span className="ra-donut-name">{d.name}</span>
            <span className="ra-donut-value">
              {formatNumber(d.value)} <small>({formatNumber(d.percent, 1)}%)</small>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function StatusBadge({ status }) {
  const tone = status === 'Κρίσιμο' ? 'danger' : status === 'Προσοχή' ? 'warning' : 'success';
  return <span className={`status-badge ${tone}`}>{status}</span>;
}

const storeLink = (code) => `/stores/${String(code || '').replace('#', '')}`;

const formatDate = (time) =>
  time ? new Date(time).toLocaleDateString('el-GR', { day: 'numeric', month: 'short', year: 'numeric' }) : '–';

// ---------------------------------------------------------------------
// Η σελίδα
// ---------------------------------------------------------------------
function RiskAnalysis() {
  const [stores, setStores] = useState([]);
  const [events, setEvents] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [loadedAt, setLoadedAt] = useState(null);
  const [periodDays, setPeriodDays] = useState(30);
  const [activeTab, setActiveTab] = useState('overview');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function fetchData() {
      // Φέρνουμε 2 περιόδους: την τρέχουσα και την προηγούμενη (για τις συγκρίσεις %)
      const since = new Date(Date.now() - 2 * periodDays * DAY).toISOString();
      const [storesResult, eventsResult] = await Promise.all([
        supabase.from('stores').select('*'),
        supabase
          .from('events')
          .select('*')
          .gte('created_at', since)
          .order('created_at', { ascending: true }),
      ]);
      if (cancelled) return;

      if (storesResult.error || eventsResult.error) {
        setLoadError('Δεν ήταν δυνατή η φόρτωση των δεδομένων. Δοκιμάστε ανανέωση.');
      } else {
        setLoadError('');
        setStores(storesResult.data || []);
        setEvents(eventsResult.data || []);
      }
      setLoadedAt(Date.now());
      setIsLoading(false);
    }

    fetchData();
    return () => { cancelled = true; };
  }, [periodDays, reloadKey]);

  const stats = useMemo(
    () => (loadedAt ? computeRiskStats(stores, events, periodDays, loadedAt) : null),
    [stores, events, periodDays, loadedAt]
  );

  const changePeriod = (e) => {
    setIsLoading(true);
    setPeriodDays(Number(e.target.value));
  };

  const refresh = () => {
    setIsLoading(true);
    setReloadKey((k) => k + 1);
  };

  // --- Βασικά ευρήματα (κανόνες πάνω στα δεδομένα) ---
  const findings = [];
  let recommendation = '';
  if (stats && stats.totalStores > 0) {
    const topRegions = stats.regions.slice(0, 2).map((r) => r.name);
    if (topRegions.length) {
      findings.push({
        icon: <Target size={20} color="#d93025" />,
        text: `Μεγαλύτερη συγκέντρωση κινδύνου παρατηρείται σε ${topRegions.join(' και ')}.`,
      });
    }
    if (stats.categories.length) {
      const top = stats.categories[0];
      findings.push({
        icon: <Lightbulb size={20} color="#f2b600" />,
        text: `Συχνότερη κατηγορία συμβάντων: ${top.name} (${formatNumber(top.percent, 1)}% του συνόλου).`,
      });
    }
    findings.push({
      icon: <Activity size={20} color="#0f766e" />,
      text: stats.eventsChange === null
        ? `Καταγράφηκαν ${stats.eventsCount} συμβάντα στην επιλεγμένη περίοδο.`
        : Math.abs(stats.eventsChange) < 0.05
        ? `Τα συμβάντα παρέμειναν σταθερά (${stats.eventsCount}) σε σχέση με την προηγούμενη περίοδο.`
        : `Τα συμβάντα ${stats.eventsChange >= 0 ? 'αυξήθηκαν' : 'μειώθηκαν'} κατά ${formatNumber(Math.abs(stats.eventsChange), 1)}% σε σχέση με την προηγούμενη περίοδο.`,
    });

    recommendation = stats.highPriorityRegions.length
      ? `Αυξήστε τις προληπτικές επισκέψεις στις περιοχές ${stats.highPriorityRegions.slice(0, 3).map((r) => r.name).join(', ')} και δώστε προτεραιότητα στα ${stats.critical} καταστήματα σε κρίσιμη κατάσταση.`
      : 'Το δίκτυο βρίσκεται σε καλή κατάσταση. Συνεχίστε το τρέχον πρόγραμμα προληπτικών επισκέψεων.';
  }

  const top5Regions = stats ? stats.regions.slice(0, 5) : [];

  return (
    <div className="dashboard-content ra-page">
      {/* Επικεφαλίδα */}
      <div className="ra-header">
        <h1>Ανάλυση Κινδύνου &amp; Heatmap</h1>
        <div className="ra-header-actions">
          <select className="ra-select" value={periodDays} onChange={changePeriod}>
            {PERIODS.map((p) => (
              <option key={p.days} value={p.days}>{p.label}</option>
            ))}
          </select>
          <button type="button" className="ra-icon-button" onClick={refresh} title="Ανανέωση">
            <RefreshCw size={16} className={isLoading ? 'ra-spin' : ''} />
          </button>
        </div>
      </div>

      {/* Καρτέλες */}
      <div className="ra-tabs">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={activeTab === tab.id ? 'ra-tab active' : 'ra-tab'}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loadError && <div className="ra-error">{loadError}</div>}

      {!stats ? (
        <div className="ra-card ra-empty">Φόρτωση δεδομένων...</div>
      ) : stats.totalStores === 0 ? (
        <div className="ra-card ra-empty">Δεν υπάρχουν καταστήματα συνδεδεμένα με αυτόν τον λογαριασμό.</div>
      ) : (
        <div className={isLoading ? 'ra-content ra-loading' : 'ra-content'}>
          {/* ======================= ΕΠΙΣΚΟΠΗΣΗ ======================= */}
          {activeTab === 'overview' && (
            <>
              <div className="ra-kpis">
                <KpiCard icon={<Bell size={22} />} tone="red" title="Συνολικά Συμβάντα">
                  <div className="ra-kpi-value">{formatNumber(stats.eventsCount)}</div>
                  <div className="ra-kpi-sub">σε {formatNumber(stats.totalStores)} καταστήματα</div>
                  <ChangeLine change={stats.eventsChange} />
                </KpiCard>

                <KpiCard icon={<ShieldAlert size={22} />} tone="blue" title="Δείκτης Κινδύνου">
                  <div className="ra-kpi-value">
                    {stats.riskIndex}<span className="ra-kpi-of">/100</span>
                    <span
                      className="ra-level-chip"
                      style={{ color: stats.riskLevel.color, backgroundColor: `${stats.riskLevel.color}1a` }}
                    >
                      {stats.riskLevel.label}
                    </span>
                  </div>
                  <div className="ra-kpi-sub">μέσος όρος όλων των καταστημάτων</div>
                </KpiCard>

                <KpiCard icon={<AlertTriangle size={22} />} tone="orange" title="Περιοχές Υψηλής Προτεραιότητας">
                  <div className="ra-kpi-value">{stats.highPriorityRegions.length}</div>
                  <div className="ra-kpi-sub">από {stats.regions.length} περιοχές συνολικά</div>
                  <div className="ra-kpi-sub">{stats.critical} καταστήματα σε κρίσιμη κατάσταση</div>
                </KpiCard>

                <KpiCard icon={<ShieldCheck size={22} />} tone="green" title="Ποσοστό Συμμόρφωσης">
                  <div className="ra-kpi-value">{formatNumber(stats.compliance, 1)}%</div>
                  <div className="ra-kpi-sub">{stats.healthy} από {stats.totalStores} καταστήματα υγιή</div>
                </KpiCard>
              </div>

              <div className="ra-main-grid">
                <div className="ra-card ra-card-flush">
                  <RiskHeatmap stores={stats.scoredStores} height={420} onExpand={() => setActiveTab('heatmap')} />
                </div>

                <div className="ra-card">
                  <h3 className="ra-card-title">Βασικά Ευρήματα</h3>
                  <ul className="ra-findings">
                    {findings.map((f, i) => (
                      <li key={i}>
                        <span className="ra-finding-icon">{f.icon}</span>
                        <span>{f.text}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="ra-recommendation">
                    <div className="ra-recommendation-title">
                      <ShieldCheck size={18} /> Σύσταση
                    </div>
                    <p>{recommendation}</p>
                    <Link to="/map" className="ra-primary-button">
                      Προβολή στον Χάρτη <ArrowRight size={16} />
                    </Link>
                  </div>
                </div>
              </div>

              <div className="ra-charts">
                {/* Τάση Συμβάντων */}
                <div className="ra-card">
                  <div className="ra-card-head">
                    <h3 className="ra-card-title">Τάση Συμβάντων</h3>
                    {stats.eventsChange !== null && Math.abs(stats.eventsChange) >= 0.05 && (
                      <span className={`ra-pill ${stats.eventsChange <= 0 ? 'good' : 'bad'}`}>
                        {stats.eventsChange <= 0 ? <ArrowDown size={12} /> : <ArrowUp size={12} />}
                        {formatNumber(Math.abs(stats.eventsChange), 1)}%
                      </span>
                    )}
                  </div>
                  <div className="ra-legend-inline">
                    <span><i style={{ background: '#2563eb' }} /> Συνολικά</span>
                    <span><i style={{ background: '#d93025' }} /> Κρίσιμα</span>
                  </div>
                  <div className="ra-chart-box">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={stats.trend} margin={{ top: 5, right: 8, left: -24, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#edf0f4" />
                        <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#6b778c' }} tickLine={false} axisLine={false} minTickGap={24} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#6b778c' }} tickLine={false} axisLine={false} />
                        <Tooltip />
                        <Line type="monotone" dataKey="total" name="Συνολικά" stroke="#2563eb" strokeWidth={2} dot={false} />
                        <Line type="monotone" dataKey="serious" name="Κρίσιμα" stroke="#d93025" strokeWidth={2} dot={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Κατάταξη Περιοχών */}
                <div className="ra-card">
                  <h3 className="ra-card-title">Κατάταξη Περιοχών <small>(Δείκτης Κινδύνου)</small></h3>
                  <div className="ra-chart-box">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={top5Regions} layout="vertical" margin={{ top: 5, right: 16, left: 0, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#edf0f4" />
                        <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11, fill: '#6b778c' }} tickLine={false} axisLine={false} />
                        <YAxis type="category" dataKey="name" width={110} tick={{ fontSize: 12, fill: '#1a2b4c' }} tickLine={false} axisLine={false} />
                        <Tooltip formatter={(value) => [`${value}/100`, 'Δείκτης']} />
                        <Bar dataKey="score" radius={[0, 4, 4, 0]} barSize={12}>
                          {top5Regions.map((r) => (
                            <Cell key={r.name} fill={getRiskLevel(r.score).color} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Κατηγορίες */}
                <div className="ra-card">
                  <h3 className="ra-card-title">Συμβάντα ανά Κατηγορία</h3>
                  <Donut data={stats.categories} centerValue={formatNumber(stats.eventsCount)} centerLabel="Σύνολο" />
                </div>

                {/* Κατάσταση Καταστημάτων */}
                <div className="ra-card">
                  <h3 className="ra-card-title">Κατάσταση Καταστημάτων</h3>
                  <Donut data={stats.statusBreakdown} centerValue={formatNumber(stats.totalStores)} centerLabel="Σύνολο" />
                </div>
              </div>

              {/* Καταστήματα με τα περισσότερα συμβάντα */}
              <div className="ra-card">
                <h3 className="ra-card-title">Καταστήματα με τα Περισσότερα Συμβάντα</h3>
                {stats.topStores.length === 0 ? (
                  <div className="ra-kpi-sub">Δεν καταγράφηκαν συμβάντα στην επιλεγμένη περίοδο.</div>
                ) : (
                  <table className="ra-table">
                    <thead>
                      <tr>
                        <th>Κατάστημα</th>
                        <th>Περιοχή</th>
                        <th>Κατάσταση</th>
                        <th className="num">Συμβάντα</th>
                        <th className="num">Κρίσιμα</th>
                        <th>Τελευταίο συμβάν</th>
                        <th>Δείκτης Κινδύνου</th>
                      </tr>
                    </thead>
                    <tbody>
                      {stats.topStores.map((store) => {
                        const level = getRiskLevel(store.score);
                        return (
                          <tr key={store.id ?? store.code}>
                            <td>
                              <Link to={storeLink(store.code)} className="ra-store-link">
                                {store.code} – {store.name}
                              </Link>
                            </td>
                            <td>{store.region}</td>
                            <td><StatusBadge status={store.status} /></td>
                            <td className="num">{store.eventCount}</td>
                            <td className="num">{store.seriousCount}</td>
                            <td>{formatDate(store.lastEventAt)}</td>
                            <td>
                              <div className="ra-score">
                                <div className="ra-score-bar">
                                  <div style={{ width: `${store.score}%`, backgroundColor: level.color }} />
                                </div>
                                <span>{store.score}</span>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </>
          )}

          {/* ======================= HEATMAP ======================= */}
          {activeTab === 'heatmap' && (
            <div className="ra-card ra-card-flush">
              <RiskHeatmap stores={stats.scoredStores} height="calc(100vh - 230px)" />
            </div>
          )}

          {/* ======================= ΠΕΡΙΟΧΕΣ ======================= */}
          {activeTab === 'regions' && (
            <div className="ra-card">
              <h3 className="ra-card-title">Κίνδυνος ανά Περιοχή</h3>
              <table className="ra-table">
                <thead>
                  <tr>
                    <th>Περιοχή</th>
                    <th className="num">Καταστήματα</th>
                    <th className="num">Κρίσιμα</th>
                    <th className="num">Συμβάντα περιόδου</th>
                    <th>Επίπεδο</th>
                    <th>Δείκτης Κινδύνου</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.regions.map((region) => {
                    const level = getRiskLevel(region.score);
                    return (
                      <tr key={region.name}>
                        <td><strong>{region.name}</strong></td>
                        <td className="num">{region.stores}</td>
                        <td className="num">{region.critical}</td>
                        <td className="num">{region.events}</td>
                        <td>
                          <span className="ra-level-chip" style={{ color: level.color, backgroundColor: `${level.color}1a` }}>
                            {level.label}
                          </span>
                        </td>
                        <td>
                          <div className="ra-score">
                            <div className="ra-score-bar">
                              <div style={{ width: `${region.score}%`, backgroundColor: level.color }} />
                            </div>
                            <span>{region.score}</span>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default RiskAnalysis;
