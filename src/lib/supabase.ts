import { createClient, SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl =
  import.meta.env.VITE_SUPABASE_URL ||
  (import.meta.env as any).SUPABASE_URL ||
  '';

const supabaseKey =
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  (import.meta.env as any).SUPABASE_ANON_KEY ||
  (import.meta.env as any).SUPABASE_PUBLISHABLE_KEY ||
  '';

const isPlaceholderUrl = !supabaseUrl || supabaseUrl.includes('your-project') || supabaseUrl.includes('placeholder');
const isPlaceholderKey = !supabaseKey || supabaseKey.includes('your_') || supabaseKey.includes('placeholder');

export const isClientSupabaseConfigured = Boolean(!isPlaceholderUrl && !isPlaceholderKey);

export const supabase: SupabaseClient | null =
  isClientSupabaseConfigured && supabaseUrl && supabaseKey
    ? createClient(supabaseUrl, supabaseKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
          storage: typeof window !== 'undefined' ? window.localStorage : undefined,
        },
      })
    : null;
