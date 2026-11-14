import { createClient, SupabaseClient } from '@supabase/supabase-js';

function cleanEnvValue(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.trim().replace(/^['"]+|['"]+$/g, '').trim();
}

function isValidHttpUrl(value: string): boolean {
  if (!value) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

const supabaseUrl = cleanEnvValue(
  import.meta.env.VITE_SUPABASE_URL ||
    (import.meta.env as any).SUPABASE_URL ||
    ''
);

const supabaseKey = cleanEnvValue(
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    (import.meta.env as any).SUPABASE_ANON_KEY ||
    (import.meta.env as any).SUPABASE_PUBLISHABLE_KEY ||
    ''
);

const isPlaceholderUrl =
  !supabaseUrl ||
  supabaseUrl.includes('your-project') ||
  supabaseUrl.includes('placeholder') ||
  !isValidHttpUrl(supabaseUrl);
const isPlaceholderKey =
  !supabaseKey ||
  supabaseKey.includes('your_') ||
  supabaseKey.includes('placeholder');

function createSafeSupabaseClient(): SupabaseClient | null {
  if (isPlaceholderUrl || isPlaceholderKey) {
    return null;
  }
  try {
    return createClient(supabaseUrl, supabaseKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storage: typeof window !== 'undefined' ? window.localStorage : undefined,
      },
    });
  } catch (err) {
    console.warn('Invalid client Supabase configuration:', err);
    return null;
  }
}

export const supabase: SupabaseClient | null = createSafeSupabaseClient();
export const isClientSupabaseConfigured = Boolean(supabase);
