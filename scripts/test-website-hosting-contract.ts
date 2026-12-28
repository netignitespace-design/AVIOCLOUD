import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  canTransitionHostingOperation,
  isValidHostingIdempotencyKey,
  isWebsiteHostingProvider,
  isWebsitePlatform,
} from '../server/websiteHostingContracts.js';

const migration = readFileSync(
  new URL('../supabase/migrations/20261229000000_website_hosting_foundation.sql', import.meta.url),
  'utf8',
);
const routes = readFileSync(new URL('../server/websiteBuilderRoutes.ts', import.meta.url), 'utf8');
const contracts = readFileSync(new URL('../server/websiteHostingContracts.ts', import.meta.url), 'utf8');

assert.equal(isWebsitePlatform('avio'), true);
assert.equal(isWebsitePlatform('wordpress'), true);
assert.equal(isWebsitePlatform('shopify'), false);
assert.equal(isWebsiteHostingProvider('hostafrica'), true);
assert.equal(isWebsiteHostingProvider('unverified-provider'), false);

assert.equal(isValidHostingIdempotencyKey('wordpress-provision-123456'), true);
assert.equal(isValidHostingIdempotencyKey('short'), false);
assert.equal(isValidHostingIdempotencyKey('contains spaces 123456'), false);

assert.equal(canTransitionHostingOperation('queued', 'running'), true);
assert.equal(canTransitionHostingOperation('queued', 'cancelled'), true);
assert.equal(canTransitionHostingOperation('running', 'succeeded'), true);
assert.equal(canTransitionHostingOperation('running', 'failed'), true);
assert.equal(canTransitionHostingOperation('succeeded', 'running'), false);
assert.equal(canTransitionHostingOperation('failed', 'succeeded'), false);
assert.equal(canTransitionHostingOperation('cancelled', 'running'), false);

assert.match(migration, /add column if not exists platform text not null default 'avio'/i);
assert.match(migration, /check \(platform in \('avio', 'wordpress'\)\)/i);
assert.match(migration, /create table if not exists public\.website_hosting_instances/i);
assert.match(migration, /create table if not exists public\.website_hosting_operations/i);
assert.match(migration, /idx_website_hosting_operations_one_active_per_site/i);
assert.match(migration, /unique \(site_id, idempotency_key\)/i);
assert.match(migration, /enable row level security/i);
assert.match(migration, /force row level security/i);
assert.match(migration, /revoke all on table public\.website_hosting_instances from public, anon, authenticated/i);
assert.match(migration, /revoke all on table public\.website_hosting_operations from public, anon, authenticated/i);
assert.match(migration, /grant all on table public\.website_hosting_instances to service_role/i);
assert.match(migration, /grant all on table public\.website_hosting_operations to service_role/i);
assert.match(migration, /default 'avio'/i);
assert.doesNotMatch(migration, /provider_api_token|database_password|ssh_private_key|root_password/i);

assert.ok(contracts.includes('Never return root') && contracts.includes('database passwords or provider API tokens'), 'Provider adapter contract must prohibit returning credentials.');
assert.match(routes, /insert\(\{ client_id: clientId, name, primary_domain: primaryDomain \|\| null/);
assert.doesNotMatch(routes, /platform:\s*req\.body\.platform/, 'Native Website Studio creation must not let clients silently switch engines.');

console.log('Managed WordPress hosting foundation contracts passed.');
