import assert from 'node:assert/strict';
import fs from 'node:fs';

const app = fs.readFileSync('src/App.tsx', 'utf8');
const auth = fs.readFileSync('src/context/PortalAuthContext.tsx', 'utf8');

assert.ok(!app.includes("from 'motion/react'"), 'The app shell must not eagerly import the motion runtime.');
assert.ok(app.includes('app-route-enter'), 'Public route transitions must remain available through the lightweight CSS animation.');
assert.ok(!auth.includes("from '../lib/supabase'"), 'The auth context must not statically import the Supabase browser SDK.');
assert.ok(auth.includes("import('../lib/supabase')"), 'The Supabase browser SDK must load through the lazy import boundary.');
assert.ok(auth.includes('isAuthBootstrapRoute(path)'), 'Protected and authentication routes must still initialize session recovery.');
assert.ok(auth.includes('hasStoredSupabaseSession()'), 'Legacy persisted Supabase sessions must still trigger session recovery.');

console.log('Public entry bundle boundary checks passed.');
