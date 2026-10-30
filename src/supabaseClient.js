import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://zohwhsfktfveqaewmgec.supabase.co';
const supabaseKey = 'sb_publishable_if3w0tLzeb5cEYJPpAbBKA_nJfG1PrP';

export const supabase = createClient(supabaseUrl, supabaseKey);