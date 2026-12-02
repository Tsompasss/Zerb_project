// PDF αναφορές τεχνικού: ανέβασμα (admin), άνοιγμα (admin + πελάτης), διαγραφή (admin).
// Τα αρχεία είναι στο ιδιωτικό Storage bucket "visit-reports".
import { supabase } from './supabaseClient';

const BUCKET = 'visit-reports';
const MAX_SIZE = 10 * 1024 * 1024; // 10 MB

// π.χ. #032 + id -> "032/<id>.pdf"
export const reportPathFor = (visit) =>
  `${String(visit.store_code || '').replace('#', '')}/${visit.id}.pdf`;

export async function uploadVisitReport(visit, file) {
  if (!file) return { error: { friendly: true, message: 'Δεν επιλέχθηκε αρχείο.' } };
  const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  if (!isPdf) return { error: { friendly: true, message: 'Επιτρέπονται μόνο αρχεία PDF.' } };
  if (file.size > MAX_SIZE) return { error: { friendly: true, message: 'Το αρχείο ξεπερνά τα 10 MB.' } };

  const path = reportPathFor(visit);
  const { error: uploadError } = await supabase.storage
    .from(BUCKET)
    .upload(path, file, { upsert: true, contentType: 'application/pdf' });
  if (uploadError) {
    return { error: { friendly: true, message: `Αποτυχία ανεβάσματος: ${uploadError.message}` } };
  }

  return supabase.from('visits').update({ report_path: path }).eq('id', visit.id);
}

export async function removeVisitReport(visit) {
  if (!visit.report_path) return { error: null };
  const { error } = await supabase.storage.from(BUCKET).remove([visit.report_path]);
  if (error) return { error: { friendly: true, message: `Αποτυχία διαγραφής: ${error.message}` } };
  return supabase.from('visits').update({ report_path: null }).eq('id', visit.id);
}

// Ανοίγει το PDF σε νέα καρτέλα με προσωρινό σύνδεσμο (ισχύει 5 λεπτά)
export async function openVisitReport(path) {
  // Η καρτέλα ανοίγει αμέσως, αλλιώς ο browser μπορεί να τη μπλοκάρει ως pop-up
  const newTab = window.open('', '_blank');
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 300);
  if (error || !data?.signedUrl) {
    if (newTab) newTab.close();
    window.alert('Δεν ήταν δυνατό το άνοιγμα της αναφοράς.');
    return;
  }
  if (newTab) newTab.location.href = data.signedUrl;
  else window.location.href = data.signedUrl;
}
