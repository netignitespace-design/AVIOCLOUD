import express from 'express';
import http from 'http';
import fs from 'fs';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { createExpressApp } from './server/app.js';

dotenv.config({ quiet: true });

// Do not continue serving requests after an uncaught exception or unhandled rejection.
// The process may be in an inconsistent state; let the platform restart a clean instance.
process.on('uncaughtException', (err) => {
  console.error('AVIO CLOUD fatal uncaught exception; terminating process:', err);
  process.exit(1);
});

process.on('unhandledRejection', (reason) => {
  console.error('AVIO CLOUD fatal unhandled rejection; terminating process:', reason);
  process.exit(1);
});

// Auto-sync validated public Supabase environment variables without overwriting with misconfigured or secret values
function cleanServerEnv(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.trim().replace(/^['"]+|['"]+$/g, '').trim();
}

function isValidServerSupabaseUrl(value: string): boolean {
  if (!value || value.includes('your-project') || value.includes('placeholder')) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function isValidServerPublicSupabaseKey(value: string): boolean {
  if (
    !value ||
    /\s/.test(value) ||
    value.includes('your_') ||
    value.includes('placeholder') ||
    value.startsWith('sb_secret_') ||
    isValidServerSupabaseUrl(value)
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

const resolvedSupabaseUrl =
  [process.env.VITE_SUPABASE_URL, process.env.SUPABASE_URL]
    .map(cleanServerEnv)
    .find(isValidServerSupabaseUrl) || '';

if (resolvedSupabaseUrl) {
  process.env.VITE_SUPABASE_URL = resolvedSupabaseUrl;
  process.env.SUPABASE_URL = resolvedSupabaseUrl;
}

const resolvedSupabaseKey =
  [
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY,
    process.env.SUPABASE_PUBLISHABLE_KEY,
    process.env.VITE_SUPABASE_ANON_KEY,
    process.env.SUPABASE_ANON_KEY,
  ]
    .map(cleanServerEnv)
    .find(isValidServerPublicSupabaseKey) || '';

if (resolvedSupabaseKey) {
  process.env.VITE_SUPABASE_ANON_KEY = resolvedSupabaseKey;
  process.env.SUPABASE_ANON_KEY = resolvedSupabaseKey;
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY = resolvedSupabaseKey;
  process.env.SUPABASE_PUBLISHABLE_KEY = resolvedSupabaseKey;
} else {
  if (!isValidServerPublicSupabaseKey(cleanServerEnv(process.env.VITE_SUPABASE_ANON_KEY))) {
    delete process.env.VITE_SUPABASE_ANON_KEY;
  }
  if (!isValidServerPublicSupabaseKey(cleanServerEnv(process.env.VITE_SUPABASE_PUBLISHABLE_KEY))) {
    delete process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  }
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function resolveServerPort(): number {
  // Check CLI arguments for --port or -p
  for (let i = 0; i < process.argv.length; i++) {
    if (process.argv[i] === '--port' || process.argv[i] === '-p') {
      const parsed = parseInt(process.argv[i + 1], 10);
      if (!isNaN(parsed) && parsed > 0) return parsed;
    }
  }
  // Check DEFAULT_APP_PORT from container environment (AI Studio dev server uses 3000)
  if (process.env.DEFAULT_APP_PORT) {
    const parsed = parseInt(process.env.DEFAULT_APP_PORT, 10);
    if (!isNaN(parsed) && parsed > 0) return parsed;
  }
  // In AI Studio / Cloud Run, PORT is often set to 8080 (which is used by Nginx proxy).
  // The dev server must bind to port 3000.
  if (process.env.PORT && process.env.PORT !== '8080') {
    const parsed = parseInt(process.env.PORT, 10);
    if (!isNaN(parsed) && parsed > 0) return parsed;
  }
  return 3000;
}

async function startServer() {
  const app = createExpressApp();
  const PORT = resolveServerPort();
  const server = http.createServer(app);

  if (process.env.NODE_ENV === 'production') {
    app.use(express.static(path.join(__dirname, 'dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(__dirname, 'dist', 'index.html'));
    });
  } else {
    const isHmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: isHmrDisabled ? false : { server },
        watch: isHmrDisabled ? null : undefined,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);

    // Development SPA fallback for unmatched non-API routes
    app.use('*', async (req, res, next) => {
      if (req.originalUrl.startsWith('/api')) {
        return next();
      }
      try {
        const url = req.originalUrl;
        let template = await fs.promises.readFile(path.resolve(__dirname, 'index.html'), 'utf-8');
        template = await vite.transformIndexHtml(url, template);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(template);
      } catch (e) {
        vite.ssrFixStacktrace(e as Error);
        next(e);
      }
    });
  }

  let listenRetries = 0;
  server.on('error', (err: any) => {
    if (err.code === 'EADDRINUSE' && listenRetries < 3) {
      listenRetries += 1;
      console.warn(`AVIO CLOUD notice: Port ${PORT} transitioning, retrying (${listenRetries}/3)...`);
      setTimeout(() => {
        server.listen(PORT, '0.0.0.0');
      }, 500);
    } else {
      console.error('AVIO CLOUD server runtime error:', err);
      process.exit(1);
    }
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`AVIO CLOUD server running on http://0.0.0.0:${PORT}`);
  });

  const handleShutdown = (signal: string) => {
    console.log(`Received ${signal}, closing server...`);
    server.close(() => {
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => handleShutdown('SIGTERM'));
  process.on('SIGINT', () => handleShutdown('SIGINT'));
}

startServer().catch((err) => {
  console.error('Fatal error starting AVIO CLOUD server:', err);
  process.exit(1);
});
