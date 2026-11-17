import { createClient, SupabaseClient } from '@supabase/supabase-js';

let supabaseServiceClient: SupabaseClient | null = null;
let supabaseAnonClient: SupabaseClient | null = null;
let testSupabaseAdminOverride: SupabaseClient | null = null;

export function setSupabaseAdminOverrideForTests(client: any): void {
  if (process.env.NODE_ENV !== 'test') {
    throw new Error('setSupabaseAdminOverrideForTests may only be used when NODE_ENV === "test".');
  }
  testSupabaseAdminOverride = client || null;
}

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

function resolveCredentials() {
  const supabaseUrl = cleanEnvValue(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL);
  const serviceRoleKey = cleanEnvValue(process.env.SUPABASE_SERVICE_ROLE_KEY);
  const anonOrPublishableKey = cleanEnvValue(
    process.env.SUPABASE_ANON_KEY ||
      process.env.VITE_SUPABASE_ANON_KEY ||
      process.env.SUPABASE_PUBLISHABLE_KEY ||
      process.env.VITE_SUPABASE_PUBLISHABLE_KEY
  );

  return { supabaseUrl, serviceRoleKey, anonOrPublishableKey };
}

export function isSupabaseConfigured(): boolean {
  if (process.env.NODE_ENV === 'test' && testSupabaseAdminOverride) {
    return true;
  }
  const { supabaseUrl, serviceRoleKey, anonOrPublishableKey } = resolveCredentials();
  if (
    !supabaseUrl ||
    supabaseUrl.includes('your-project') ||
    supabaseUrl.includes('placeholder') ||
    !isValidHttpUrl(supabaseUrl)
  ) {
    return false;
  }
  const keyToUse = serviceRoleKey || anonOrPublishableKey;
  if (!keyToUse || keyToUse.includes('your_') || keyToUse.includes('placeholder')) {
    return false;
  }
  return true;
}

/**
 * Returns true if both Supabase URL and privileged service-role key are configured.
 */
export function isSupabasePrivilegedConfigured(): boolean {
  if (process.env.NODE_ENV === 'test' && testSupabaseAdminOverride) {
    return true;
  }
  const { supabaseUrl, serviceRoleKey } = resolveCredentials();
  if (
    !supabaseUrl ||
    supabaseUrl.includes('your-project') ||
    supabaseUrl.includes('placeholder') ||
    !isValidHttpUrl(supabaseUrl)
  ) {
    return false;
  }
  if (!serviceRoleKey || serviceRoleKey.includes('your_') || serviceRoleKey.includes('placeholder')) {
    return false;
  }
  return true;
}

/**
 * Returns a Supabase client initialized strictly with the privileged service_role key.
 * Never silently substitutes public anonymous or publishable keys.
 * Returns null if the service-role key is not configured on the server.
 */
export function getSupabaseAdmin(): SupabaseClient | null {
  if (process.env.NODE_ENV === 'test' && testSupabaseAdminOverride) {
    return testSupabaseAdminOverride;
  }
  const { supabaseUrl, serviceRoleKey } = resolveCredentials();
  if (!supabaseUrl || !serviceRoleKey || !isValidHttpUrl(supabaseUrl)) return null;
  if (serviceRoleKey.includes('your_') || serviceRoleKey.includes('placeholder')) return null;

  if (!supabaseServiceClient) {
    try {
      supabaseServiceClient = createClient(supabaseUrl, serviceRoleKey, {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      });
    } catch (err) {
      console.warn('Invalid server Supabase admin configuration:', err);
      return null;
    }
  }
  return supabaseServiceClient;
}

/**
 * Returns a Supabase client with administrative / service-role capabilities,
 * or throws an explicit, actionable error if SUPABASE_SERVICE_ROLE_KEY is missing.
 */
export function requireSupabaseAdmin(): SupabaseClient {
  const admin = getSupabaseAdmin();
  if (!admin) {
    throw new Error(
      'Privileged Supabase operation failed: SUPABASE_SERVICE_ROLE_KEY is missing or invalid on the server. Public anonymous keys cannot be substituted for administrative operations.'
    );
  }
  return admin;
}

/**
 * Returns a standard Supabase client initialized with the public / anon / publishable key.
 */
export function getSupabaseClient(): SupabaseClient | null {
  const { supabaseUrl, anonOrPublishableKey } = resolveCredentials();
  if (!supabaseUrl || !anonOrPublishableKey || !isValidHttpUrl(supabaseUrl)) {
    return null;
  }
  if (anonOrPublishableKey.includes('your_') || anonOrPublishableKey.includes('placeholder')) {
    return null;
  }
  if (!supabaseAnonClient) {
    try {
      supabaseAnonClient = createClient(supabaseUrl, anonOrPublishableKey);
    } catch (err) {
      console.warn('Invalid server Supabase client configuration:', err);
      return null;
    }
  }
  return supabaseAnonClient;
}

/**
 * Returns a fresh, non-persistent public Auth client for credential verification.
 * A new instance avoids mutating the shared browser-style server client session.
 */
export function getSupabaseAuthClient(): SupabaseClient | null {
  const { supabaseUrl, anonOrPublishableKey } = resolveCredentials();
  if (!supabaseUrl || !anonOrPublishableKey || !isValidHttpUrl(supabaseUrl)) return null;
  if (anonOrPublishableKey.includes('your_') || anonOrPublishableKey.includes('placeholder')) return null;
  try {
    return createClient(supabaseUrl, anonOrPublishableKey, {
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    });
  } catch (err) {
    console.warn('Invalid server Supabase Auth verification configuration:', err);
    return null;
  }
}

/**
 * Returns a standard Supabase client scoped to the caller's Bearer JWT so RLS auth.uid() evaluates accurately.
 */
export function getSupabaseUserClient(token: string): SupabaseClient | null {
  const { supabaseUrl, anonOrPublishableKey } = resolveCredentials();
  if (!supabaseUrl || !anonOrPublishableKey || !token || !isValidHttpUrl(supabaseUrl)) {
    return null;
  }
  if (anonOrPublishableKey.includes('your_') || anonOrPublishableKey.includes('placeholder')) {
    return null;
  }
  try {
    return createClient(supabaseUrl, anonOrPublishableKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
      global: {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
    });
  } catch (err) {
    console.warn('Invalid server Supabase user client configuration:', err);
    return null;
  }
}

