// Φωτογραφίες επίσκεψης: ανέβασμα (admin), προβολή (admin + πελάτης), διαγραφή (admin).
// Αποθηκεύονται στο ιδιωτικό Storage bucket "visit-photos".
// Πριν ανέβουν, μικραίνουν αυτόματα (έως 1600px, JPEG) ώστε να μη γεμίζει ο χώρος.
import { supabase } from './supabaseClient';

const BUCKET = 'visit-photos';
export const MAX_PHOTOS_PER_VISIT = 8;
const MAX_SIDE = 1600;
const JPEG_QUALITY = 0.82;

const friendly = (message) => ({ friendly: true, message });

// Μικραίνει μια εικόνα και τη μετατρέπει σε JPEG
async function compressImage(file) {
  if (!file.type.startsWith('image/')) {
    throw friendly(`Το «${file.name}» δεν είναι εικόνα.`);
  }
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close?.();
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY));
    if (blob) return blob;
  } catch {
    // ο browser δεν μπόρεσε να τη διαβάσει (π.χ. HEIC σε υπολογιστή)
  }
  if (['image/jpeg', 'image/png', 'image/webp'].includes(file.type) && file.size <= 5 * 1024 * 1024) {
    return file; // ανεβαίνει όπως είναι
  }
  throw friendly(`Η φωτογραφία «${file.name}» δεν υποστηρίζεται. Χρησιμοποιήστε JPG ή PNG.`);
}

// Ανεβάζει μία ή περισσότερες φωτογραφίες και τις συνδέει με την επίσκεψη
export async function uploadVisitPhotos(visit, fileList) {
  const files = Array.from(fileList || []);
  if (files.length === 0) return { error: friendly('Δεν επιλέχθηκαν φωτογραφίες.') };

  const existing = visit.photo_paths || [];
  if (existing.length + files.length > MAX_PHOTOS_PER_VISIT) {
    return {
      error: friendly(`Μέχρι ${MAX_PHOTOS_PER_VISIT} φωτογραφίες ανά επίσκεψη (υπάρχουν ήδη ${existing.length}).`),
    };
  }

  const folder = `${String(visit.store_code || '').replace('#', '')}/${visit.id}`;
  const uploaded = [];
  try {
    for (const [index, file] of files.entries()) {
      const image = await compressImage(file);
      const extension = image.type === 'image/png' ? 'png' : image.type === 'image/webp' ? 'webp' : 'jpg';
      const path = `${folder}/${Date.now()}-${index}.${extension}`;
      const { error } = await supabase.storage
        .from(BUCKET)
        .upload(path, image, { contentType: image.type || 'image/jpeg' });
      if (error) throw friendly(`Αποτυχία ανεβάσματος: ${error.message}`);
      uploaded.push(path);
    }
  } catch (error) {
    // ό,τι πρόλαβε να ανέβει πριν το λάθος, σβήνεται για να μη μείνει "ορφανό"
    if (uploaded.length) await supabase.storage.from(BUCKET).remove(uploaded);
    return { error: error.friendly ? error : friendly(String(error.message || error)) };
  }

  return supabase
    .from('visits')
    .update({ photo_paths: [...existing, ...uploaded] })
    .eq('id', visit.id);
}

export async function removeVisitPhoto(visit, path) {
  const { error } = await supabase.storage.from(BUCKET).remove([path]);
  if (error) return { error: friendly(`Αποτυχία διαγραφής: ${error.message}`) };
  return supabase
    .from('visits')
    .update({ photo_paths: (visit.photo_paths || []).filter((p) => p !== path) })
    .eq('id', visit.id);
}

// Προσωρινοί σύνδεσμοι (1 ώρα) για να εμφανιστούν οι φωτογραφίες: { path: url }
export async function getPhotoUrls(paths) {
  if (!paths.length) return {};
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(paths, 3600);
  if (error || !data) return {};
  const urls = {};
  for (const item of data) {
    if (item.signedUrl) urls[item.path] = item.signedUrl;
  }
  return urls;
}
