import fs from 'node:fs/promises';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const inputDir = path.resolve(process.env.BACKUP_ASSET_DIR || 'backup-assets');
if (!supabaseUrl || !serviceRoleKey) throw new Error('Local Supabase URL and service-role key are required.');

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const buckets = JSON.parse(await fs.readFile(path.join(inputDir, 'storage-buckets.json'), 'utf8'));
const objects = JSON.parse(await fs.readFile(path.join(inputDir, 'storage-objects.json'), 'utf8'));

for (const bucket of buckets) {
  const { error } = await supabase.storage.createBucket(bucket.name, {
    public: bucket.public,
    fileSizeLimit: bucket.fileSizeLimit ?? undefined,
    allowedMimeTypes: bucket.allowedMimeTypes ?? undefined,
  });
  if (error && !/already exists/i.test(error.message)) {
    throw new Error(`Could not restore storage bucket ${bucket.name}: ${error.message}`);
  }
}

for (const item of objects) {
  const filePath = path.resolve(inputDir, item.file);
  const root = path.resolve(inputDir, 'storage') + path.sep;
  if (!filePath.startsWith(root)) throw new Error('Backup manifest contains an unsafe storage path.');
  const bytes = await fs.readFile(filePath);
  if (bytes.byteLength !== item.size) throw new Error(`Storage file size mismatch for ${item.bucket}/${item.key}`);
  const { error } = await supabase.storage.from(item.bucket).upload(item.key, bytes, {
    upsert: true,
    contentType: item.contentType || 'application/octet-stream',
    cacheControl: item.cacheControl || '3600',
  });
  if (error) throw new Error(`Could not restore ${item.bucket}/${item.key}: ${error.message}`);
}

console.log(`Restored ${buckets.length} storage buckets and ${objects.length} storage objects into the isolated local Supabase stack.`);
