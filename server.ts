import express from 'express';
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

async function startServer() {
  const app = createExpressApp();
  const PORT = parseInt(process.env.PORT || '3000', 10);

  if (process.env.NODE_ENV === 'production') {
    app.use(express.static(path.join(__dirname, 'dist')));
    app.get('*', (req, res) => {
      res.sendFile(path.join(__dirname, 'dist', 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AVIO CLOUD server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
