import { createClient, SupabaseClient } from '@supabase/supabase-js';

let supabaseServiceClient: SupabaseClient | null = null;
let supabaseAnonClient: SupabaseClient | null = null;

function resolveCredentials() {
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const anonOrPublishableKey =
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY;

  return { supabaseUrl, serviceRoleKey, anonOrPublishableKey };
}

export function isSupabaseConfigured(): boolean {
  const { supabaseUrl, serviceRoleKey, anonOrPublishableKey } = resolveCredentials();
  return Boolean(supabaseUrl && (serviceRoleKey || anonOrPublishableKey));
}

/**
 * Returns a Supabase client with administrative / service-role capabilities if available,
 * or falls back to the public / anon key client if only the publishable key was provided.
 */
export function getSupabaseAdmin(): SupabaseClient | null {
  const { supabaseUrl, serviceRoleKey, anonOrPublishableKey } = resolveCredentials();
  if (!supabaseUrl) return null;

  const keyToUse = serviceRoleKey || anonOrPublishableKey;
  if (!keyToUse) return null;

  if (!supabaseServiceClient) {
    supabaseServiceClient = createClient(supabaseUrl, keyToUse, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }
  return supabaseServiceClient;
}

/**
 * Returns a standard Supabase client initialized with the public / anon / publishable key.
 */
export function getSupabaseClient(): SupabaseClient | null {
  const { supabaseUrl, serviceRoleKey, anonOrPublishableKey } = resolveCredentials();
  const keyToUse = anonOrPublishableKey || serviceRoleKey;
  if (!supabaseUrl || !keyToUse) {
    return null;
  }
  if (!supabaseAnonClient) {
    supabaseAnonClient = createClient(supabaseUrl, keyToUse);
  }
  return supabaseAnonClient;
}
