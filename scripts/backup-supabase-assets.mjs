import fs from 'node:fs/promises';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const outputDir = path.resolve(process.env.BACKUP_ASSET_DIR || 'backup-assets');

if (!supabaseUrl || !serviceRoleKey) {
  throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required for the encrypted backup.');
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

await fs.rm(outputDir, { recursive: true, force: true });
await fs.mkdir(outputDir, { recursive: true });

const { data: buckets, error: bucketError } = await supabase.storage.listBuckets();
if (bucketError) throw bucketError;

const bucketManifest = [];
const objectManifest = [];

function safeOutputPath(bucket, objectKey) {
  const normalized = path.posix.normalize(objectKey).split('/').filter(Boolean).join('/');
  if (!normalized || normalized === '.' || normalized.startsWith('../') || normalized.includes('/../')) {
    throw new Error('Storage returned an unsafe object path; backup aborted.');
  }
  const target = path.resolve(outputDir, 'storage', bucket, ...normalized.split('/'));
  const root = path.resolve(outputDir, 'storage', bucket) + path.sep;
  if (!target.startsWith(root)) throw new Error('Storage object path escaped the backup directory.');
  return target;
}

async function exportFolder(bucketName, prefix = '') {
  let offset = 0;
  const pageSize = 100;
  while (true) {
    const { data, error } = await supabase.storage.from(bucketName).list(prefix, {
      limit: pageSize,
      offset,
      sortBy: { column: 'name', order: 'asc' },
    });
    if (error) throw new Error(`Storage listing failed for bucket ${bucketName}: ${error.message}`);
    const entries = data || [];
    for (const entry of entries) {
      const key = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.id == null && entry.metadata == null) {
        await exportFolder(bucketName, key);
        continue;
      }
      const { data: blob, error: downloadError } = await supabase.storage.from(bucketName).download(key);
      if (downloadError || !blob) {
        throw new Error(`Storage download failed for ${bucketName}/${key}: ${downloadError?.message || 'empty response'}`);
      }
      const target = safeOutputPath(bucketName, key);
      await fs.mkdir(path.dirname(target), { recursive: true });
      await fs.writeFile(target, Buffer.from(await blob.arrayBuffer()));
      objectManifest.push({
        bucket: bucketName,
        key,
        file: path.relative(outputDir, target).split(path.sep).join('/'),
        size: Number(entry.metadata?.size ?? blob.size),
        contentType: entry.metadata?.mimetype || 'application/octet-stream',
        cacheControl: entry.metadata?.cacheControl || '3600',
        updatedAt: entry.updated_at || null,
      });
    }
    if (entries.length < pageSize) break;
    offset += pageSize;
  }
}

for (const bucket of buckets || []) {
  bucketManifest.push({
    id: bucket.id,
    name: bucket.name,
    public: Boolean(bucket.public),
    fileSizeLimit: bucket.file_size_limit ?? null,
    allowedMimeTypes: bucket.allowed_mime_types ?? null,
  });
  await exportFolder(bucket.name);
}

await fs.writeFile(path.join(outputDir, 'storage-buckets.json'), JSON.stringify(bucketManifest, null, 2), { mode: 0o600 });
await fs.writeFile(path.join(outputDir, 'storage-objects.json'), JSON.stringify(objectManifest, null, 2), { mode: 0o600 });
await fs.writeFile(path.join(outputDir, 'manifest.json'), JSON.stringify({
  createdAt: new Date().toISOString(),
  bucketCount: bucketManifest.length,
  objectCount: objectManifest.length,
  objectBytes: objectManifest.reduce((sum, item) => sum + item.size, 0),
  authData: 'auth.users, auth.identities and auth.mfa_factors are exported separately from PostgreSQL as encrypted SQL',
  sessions: 'Auth sessions and refresh tokens are intentionally not backed up; users must reauthenticate after recovery.',
}, null, 2), { mode: 0o600 });

console.log(`Exported ${objectManifest.length} storage objects across ${bucketManifest.length} buckets.`);
