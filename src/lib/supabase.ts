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

function decodeBrowserJwtRole(token: string): string | null {
  if (!token || !token.startsWith('eyJ')) return null;
  const parts = token.split('.');
  if (parts.length !== 3 || !parts[1]) return null;
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const payload = JSON.parse(atob(padded));
    return typeof payload?.role === 'string' ? payload.role.toLowerCase() : null;
  } catch {
    return null;
  }
}

function isValidClientSupabaseUrl(value: string): boolean {
  if (!value || value.includes('your-project') || value.includes('placeholder')) return false;
  return isValidHttpUrl(value);
}

function isValidClientPublicKey(value: string): boolean {
  if (
    !value ||
    /\s/.test(value) ||
    value.includes('your_') ||
    value.includes('placeholder') ||
    value.startsWith('sb_secret_') ||
    isValidHttpUrl(value)
  ) {
    return false;
  }
  return decodeBrowserJwtRole(value) !== 'service_role';
}

const supabaseUrl =
  [import.meta.env.VITE_SUPABASE_URL, (import.meta.env as any).SUPABASE_URL]
    .map(cleanEnvValue)
    .find(isValidClientSupabaseUrl) || '';

const supabaseKey =
  [
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
    import.meta.env.VITE_SUPABASE_ANON_KEY,
    (import.meta.env as any).SUPABASE_PUBLISHABLE_KEY,
    (import.meta.env as any).SUPABASE_ANON_KEY,
  ]
    .map(cleanEnvValue)
    .find(isValidClientPublicKey) || '';

const isPlaceholderUrl = !supabaseUrl;
const isPlaceholderKey = !supabaseKey;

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
