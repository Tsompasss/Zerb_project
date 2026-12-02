// Υπολογισμοί για τη σελίδα "Ανάλυση Κινδύνου".
// Παίρνει τα καταστήματα και τα συμβάντα όπως έρχονται από το Supabase
// και βγάζει όλα τα νούμερα που δείχνουν οι κάρτες και τα γραφήματα.

export const DAY = 24 * 60 * 60 * 1000;

// Επίπεδα κινδύνου (0-100) με τα χρώματά τους
export const RISK_LEVELS = [
  { min: 80, label: 'Πολύ Υψηλό', color: '#d93025' },
  { min: 60, label: 'Υψηλό', color: '#f97316' },
  { min: 40, label: 'Μέτριο', color: '#f2b600' },
  { min: 20, label: 'Χαμηλό', color: '#188038' },
  { min: 0, label: 'Πολύ Χαμηλό', color: '#2563eb' },
];

export const getRiskLevel = (score) =>
  RISK_LEVELS.find((level) => score >= level.min) || RISK_LEVELS[RISK_LEVELS.length - 1];

// Από πού ξεκινάει ο κίνδυνος ενός καταστήματος, ανάλογα με την κατάστασή του
const STATUS_BASE = { 'Κρίσιμο': 60, 'Προσοχή': 35, 'Υγιές': 10 };

const CATEGORY_COLORS = ['#0f766e', '#2563eb', '#f97316', '#f2b600', '#8b5cf6', '#94a3b8'];

// Η περιοχή βγαίνει από στήλη region αν υπάρχει,
// αλλιώς από το όνομα: "Αθήνα - Κέντρο" -> "Αθήνα"
export const getRegion = (store) =>
  (store.region || (store.name || 'Άγνωστη').split(/\s[-–]\s/)[0]).trim();

const toTime = (event) => new Date(event.created_at).getTime();
const isSerious = (event) => event.severity === 'Κρίσιμο';

const percentChange = (current, previous) =>
  previous > 0 ? ((current - previous) / previous) * 100 : null;

export function computeRiskStats(stores, events, periodDays, now) {
  const periodStart = now - periodDays * DAY;
  const previousStart = now - 2 * periodDays * DAY;

  const currentEvents = events.filter((e) => toTime(e) >= periodStart && toTime(e) <= now);
  const previousEvents = events.filter((e) => toTime(e) >= previousStart && toTime(e) < periodStart);

  // --- Συμβάντα ανά κατάστημα (τρέχουσα περίοδος) ---
  const eventsByStore = {};
  for (const event of currentEvents) {
    if (!eventsByStore[event.store_code]) {
      eventsByStore[event.store_code] = { total: 0, serious: 0, last: 0 };
    }
    const entry = eventsByStore[event.store_code];
    entry.total += 1;
    if (isSerious(event)) entry.serious += 1;
    entry.last = Math.max(entry.last, toTime(event));
  }

  // --- Βαθμός κινδύνου κάθε καταστήματος (0-100) ---
  const scoredStores = stores.map((store) => {
    const counts = eventsByStore[store.code] || { total: 0, serious: 0, last: 0 };
    const base = STATUS_BASE[store.status] ?? 20;
    const score = Math.min(100, Math.round(base + counts.total * 2.5 + counts.serious * 3));
    return {
      ...store,
      region: getRegion(store),
      score,
      eventCount: counts.total,
      seriousCount: counts.serious,
      lastEventAt: counts.last || null,
    };
  });

  const totalStores = scoredStores.length;
  const healthy = scoredStores.filter((s) => s.status === 'Υγιές').length;
  const warning = scoredStores.filter((s) => s.status === 'Προσοχή').length;
  const critical = scoredStores.filter((s) => s.status === 'Κρίσιμο').length;

  const riskIndex = totalStores
    ? Math.round(scoredStores.reduce((sum, s) => sum + s.score, 0) / totalStores)
    : 0;
  const compliance = totalStores ? (healthy / totalStores) * 100 : 0;

  // --- Περιοχές ---
  const regionMap = {};
  for (const store of scoredStores) {
    if (!regionMap[store.region]) {
      regionMap[store.region] = { name: store.region, stores: 0, scoreSum: 0, events: 0, critical: 0 };
    }
    const region = regionMap[store.region];
    region.stores += 1;
    region.scoreSum += store.score;
    region.events += store.eventCount;
    if (store.status === 'Κρίσιμο') region.critical += 1;
  }
  const regions = Object.values(regionMap)
    .map((r) => ({ ...r, score: Math.round(r.scoreSum / r.stores) }))
    .sort((a, b) => b.score - a.score || b.events - a.events);
  const highPriorityRegions = regions.filter((r) => r.score >= 60);

  // --- Τάση συμβάντων (ανά ημέρα / εβδομάδα / μήνα, ανάλογα με την περίοδο) ---
  const bucketDays = periodDays <= 30 ? 1 : periodDays <= 90 ? 7 : 30;
  const bucketCount = Math.ceil(periodDays / bucketDays);
  const trend = Array.from({ length: bucketCount }, (_, i) => {
    const start = periodStart + i * bucketDays * DAY;
    return {
      label: new Date(start).toLocaleDateString('el-GR', { day: 'numeric', month: 'short' }),
      total: 0,
      serious: 0,
    };
  });
  for (const event of currentEvents) {
    const index = Math.min(bucketCount - 1, Math.floor((toTime(event) - periodStart) / (bucketDays * DAY)));
    trend[index].total += 1;
    if (isSerious(event)) trend[index].serious += 1;
  }

  // --- Κατηγορίες συμβάντων ---
  const categoryCounts = {};
  for (const event of currentEvents) {
    const name = event.category || 'Λοιπά';
    categoryCounts[name] = (categoryCounts[name] || 0) + 1;
  }
  // Κρατάμε τις 5 συχνότερες, όλες οι άλλες πάνε στο "Λοιπά"
  const otherCount = categoryCounts['Λοιπά'] || 0;
  delete categoryCounts['Λοιπά'];
  const sortedCategories = Object.entries(categoryCounts)
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value);
  let categories = sortedCategories.slice(0, 5);
  const restCount = otherCount + sortedCategories.slice(5).reduce((sum, c) => sum + c.value, 0);
  if (restCount > 0) categories.push({ name: 'Λοιπά', value: restCount });
  categories = categories.map((c, i) => ({
    ...c,
    color: CATEGORY_COLORS[i % CATEGORY_COLORS.length],
    percent: currentEvents.length ? (c.value / currentEvents.length) * 100 : 0,
  }));

  // --- Κατάσταση καταστημάτων (donut) ---
  const statusBreakdown = [
    { name: 'Υγιή', value: healthy, color: '#188038' },
    { name: 'Σε Προσοχή', value: warning, color: '#f2b600' },
    { name: 'Κρίσιμα', value: critical, color: '#d93025' },
  ].map((s) => ({ ...s, percent: totalStores ? (s.value / totalStores) * 100 : 0 }));

  // --- Καταστήματα με τα περισσότερα συμβάντα ---
  const topStores = scoredStores
    .filter((s) => s.eventCount > 0)
    .sort((a, b) => b.eventCount - a.eventCount || b.score - a.score)
    .slice(0, 6);

  const seriousCurrent = currentEvents.filter(isSerious).length;
  const seriousPrevious = previousEvents.filter(isSerious).length;

  return {
    totalStores,
    healthy,
    warning,
    critical,
    riskIndex,
    riskLevel: getRiskLevel(riskIndex),
    compliance,
    eventsCount: currentEvents.length,
    eventsChange: percentChange(currentEvents.length, previousEvents.length),
    seriousCount: seriousCurrent,
    seriousChange: percentChange(seriousCurrent, seriousPrevious),
    scoredStores,
    regions,
    highPriorityRegions,
    trend,
    categories,
    statusBreakdown,
    topStores,
  };
}

// Αριθμοί με ελληνική μορφή: 93,6 αντί για 93.6
export const formatNumber = (value, decimals = 0) =>
  Number(value).toLocaleString('el-GR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
