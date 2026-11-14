import express from 'express';
import http from 'http';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { createExpressApp } from './server/app.js';

dotenv.config();

// Auto-sync Supabase environment variables so the user never has to enter duplicate credentials
const resolvedSupabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
if (resolvedSupabaseUrl) {
  process.env.VITE_SUPABASE_URL = resolvedSupabaseUrl;
  process.env.SUPABASE_URL = resolvedSupabaseUrl;
}

const resolvedSupabaseKey =
  process.env.VITE_SUPABASE_ANON_KEY ||
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  process.env.SUPABASE_PUBLISHABLE_KEY;

if (resolvedSupabaseKey) {
  process.env.VITE_SUPABASE_ANON_KEY = resolvedSupabaseKey;
  process.env.SUPABASE_ANON_KEY = resolvedSupabaseKey;
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY = resolvedSupabaseKey;
  process.env.SUPABASE_PUBLISHABLE_KEY = resolvedSupabaseKey;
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
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: { server },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  server.on('error', (err: any) => {
    console.error('AVIO CLOUD server runtime error:', err);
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
