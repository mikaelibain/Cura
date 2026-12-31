// Both values are public by design: they ship in the website's code. The database rules protect the data.
// The secret key, the database password and the Google secret must never be put here.
const env = (import.meta as { env?: Record<string, string | undefined> }).env ?? {};
export const SUPABASE_URL = env.VITE_SUPABASE_URL || 'https://zxflvnrubwsgkpdvbivk.supabase.co';
export const SUPABASE_KEY = env.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_F2nzSGYEpLj-m1P0bAANyg_gJLQloBU';
// Cloudflare Turnstile, the bot check on the email form. Empty means off. This is the public "site key"; the secret key goes only into Supabase.
export const TURNSTILE_SITE_KEY = env.VITE_TURNSTILE_SITE_KEY || '';
export const MAX_CANVASES = 5; // Same number as in database/03-multiple-canvases.sql.
