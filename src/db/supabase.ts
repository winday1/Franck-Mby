import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://xifjvazmwursycldeuiq.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_rAeoCi9LRMj3bqhmgZu2fw_7BZqG181';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
