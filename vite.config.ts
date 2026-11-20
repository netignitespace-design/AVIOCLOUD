import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig, loadEnv } from 'vite';

const rootDir = typeof import.meta.dirname === 'string' ? import.meta.dirname : path.dirname(fileURLToPath(import.meta.url));

function cleanViteEnv(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.trim().replace(/^['"]+|['"]+$/g, '').trim();
}

function isValidViteSupabaseUrl(value: string): boolean {
  if (!value || value.includes('your-project') || value.includes('placeholder')) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function isValidVitePublicSupabaseKey(value: string): boolean {
  if (
    !value ||
    /\s/.test(value) ||
    value.includes('your_') ||
    value.includes('placeholder') ||
    value.startsWith('sb_secret_') ||
    isValidViteSupabaseUrl(value)
  ) {
    return false;
  }
  if (value.startsWith('eyJ')) {
    const parts = value.split('.');
    if (parts.length === 3 && parts[1]) {
      try {
        const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
        if (String(payload?.role || '').toLowerCase() === 'service_role') {
          return false;
        }
      } catch {
        // Ignore non-JSON payloads
      }
    }
  }
  return true;
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const supabaseUrl =
    [env.VITE_SUPABASE_URL, env.SUPABASE_URL, process.env.VITE_SUPABASE_URL, process.env.SUPABASE_URL]
      .map(cleanViteEnv)
      .find(isValidViteSupabaseUrl) || '';

  const supabaseKey =
    [
      env.VITE_SUPABASE_PUBLISHABLE_KEY,
      env.SUPABASE_PUBLISHABLE_KEY,
      env.VITE_SUPABASE_ANON_KEY,
      env.SUPABASE_ANON_KEY,
      process.env.VITE_SUPABASE_PUBLISHABLE_KEY,
      process.env.SUPABASE_PUBLISHABLE_KEY,
      process.env.VITE_SUPABASE_ANON_KEY,
      process.env.SUPABASE_ANON_KEY,
    ]
      .map(cleanViteEnv)
      .find(isValidVitePublicSupabaseKey) || '';

  return {
    define: {
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(supabaseUrl),
      'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify(supabaseKey),
      'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify(supabaseKey),
    },
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(rootDir, '.'),
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
