// =====================================================================
// Edge Function: manage-users
//
// Φτιάχνει / αλλάζει κωδικό / σβήνει λογαριασμούς πελατών.
// Τρέχει ΜΕΣΑ στο Supabase, οπότε το μυστικό κλειδί (service role)
// δεν φτάνει ποτέ στον browser. Δέχεται αιτήματα ΜΟΝΟ από admin.
//
// Ενέργειες (πεδίο "action" στο body):
//   create          { code, password, company_id, full_name? }
//   reset_password  { user_id, password }
//   delete          { user_id }
// =====================================================================

import { createClient } from 'npm:@supabase/supabase-js@2';

// ΙΔΙΟ με το CLIENT_EMAIL_DOMAIN στο src/Login.jsx
const CLIENT_EMAIL_DOMAIN = 'pelates.alfazer.gr';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const reply = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return reply(405, { error: 'Μόνο POST.' });

  const admin = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );

  // 1. Ποιος κάνει το αίτημα; Πρέπει να είναι συνδεδεμένος admin.
  const token = (req.headers.get('Authorization') || '').replace('Bearer ', '');
  const { data: userData, error: userError } = await admin.auth.getUser(token);
  if (userError || !userData?.user) return reply(401, { error: 'Δεν είστε συνδεδεμένος.' });

  const callerId = userData.user.id;
  const { data: callerProfile } = await admin
    .from('profiles').select('role').eq('id', callerId).maybeSingle();
  if (callerProfile?.role !== 'admin') {
    return reply(403, { error: 'Μόνο ο διαχειριστής μπορεί να διαχειρίζεται λογαριασμούς.' });
  }

  let body: Record<string, string>;
  try {
    body = await req.json();
  } catch {
    return reply(400, { error: 'Μη έγκυρο αίτημα.' });
  }

  const password = String(body.password || '');
  const checkPassword = () =>
    password.length < 8 ? 'Ο κωδικός πρόσβασης πρέπει να έχει τουλάχιστον 8 χαρακτήρες.' : null;

  // 2. Νέος λογαριασμός πελάτη
  if (body.action === 'create') {
    const code = String(body.code || '').trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9._-]{1,40}$/.test(code)) {
      return reply(400, { error: 'Ο Κωδικός Πελάτη μπορεί να έχει λατινικά γράμματα, αριθμούς, παύλα και τελεία (π.χ. ALF-1001).' });
    }
    const passwordProblem = checkPassword();
    if (passwordProblem) return reply(400, { error: passwordProblem });
    if (!body.company_id) return reply(400, { error: 'Διαλέξτε εταιρεία.' });

    const email = `${code}@${CLIENT_EMAIL_DOMAIN}`;
    const fullName = String(body.full_name || '').trim() || code.toUpperCase();

    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true, // χωρίς email επιβεβαίωσης
      user_metadata: { full_name: fullName, client_code: code.toUpperCase() },
    });
    if (createError || !created?.user) {
      const exists = /already|registered|exists/i.test(createError?.message || '');
      return reply(400, {
        error: exists
          ? `Υπάρχει ήδη λογαριασμός με Κωδικό Πελάτη ${code.toUpperCase()}.`
          : `Αποτυχία δημιουργίας: ${createError?.message}`,
      });
    }

    // Το προφίλ το φτιάχνει ο trigger. Εδώ ορίζουμε ρόλο + εταιρεία.
    const { error: profileError } = await admin.from('profiles').upsert({
      id: created.user.id,
      full_name: fullName,
      role: 'client',
      company_id: body.company_id,
    });
    if (profileError) {
      await admin.auth.admin.deleteUser(created.user.id); // καθαρισμός αν κάτι πήγε στραβά
      return reply(400, { error: `Αποτυχία ρύθμισης προφίλ: ${profileError.message}` });
    }

    return reply(200, { user_id: created.user.id, client_code: code.toUpperCase(), email });
  }

  // 3. Νέος κωδικός πρόσβασης
  if (body.action === 'reset_password') {
    if (!body.user_id) return reply(400, { error: 'Λείπει ο χρήστης.' });
    const passwordProblem = checkPassword();
    if (passwordProblem) return reply(400, { error: passwordProblem });
    const { error } = await admin.auth.admin.updateUserById(body.user_id, { password });
    if (error) return reply(400, { error: `Αποτυχία: ${error.message}` });
    return reply(200, { ok: true });
  }

  // 4. Διαγραφή λογαριασμού
  if (body.action === 'delete') {
    if (!body.user_id) return reply(400, { error: 'Λείπει ο χρήστης.' });
    if (body.user_id === callerId) return reply(400, { error: 'Δεν μπορείτε να σβήσετε τον δικό σας λογαριασμό.' });
    const { error } = await admin.auth.admin.deleteUser(body.user_id); // το προφίλ σβήνεται μαζί
    if (error) return reply(400, { error: `Αποτυχία: ${error.message}` });
    return reply(200, { ok: true });
  }

  return reply(400, { error: 'Άγνωστη ενέργεια.' });
});
