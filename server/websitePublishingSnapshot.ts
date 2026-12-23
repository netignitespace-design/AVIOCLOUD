import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { exportAvioSite, type AvioExportAsset } from '../src/portal/website-builder/engine/export.js';
import { validateAvioSiteManifest } from '../src/portal/website-builder/engine/site.js';
import type { AvioPageDocument, AvioSiteManifest } from '../src/portal/website-builder/engine/types.js';

export type WebsitePublishingPageRecord = {
  id: string;
  slug: string;
  title: string;
  is_homepage: boolean;
  sort_order: number;
  draft_data: AvioPageDocument;
};

export type WebsitePublishingAssetRecord = {
  id: string;
  storage_path: string;
  file_name: string;
  mime_type: string;
  size_bytes: number | string;
};

export type WebsitePublishingSnapshot = {
  siteId: string;
  generatedAt: string;
  pageCount: number;
  totalBytes: number;
  exportSha256: string;
  files: Record<string, string | Uint8Array>;
  releaseManifest: Record<string, unknown>;
};

const MAX_PAGES = 100;
const MAX_ASSETS = 250;
const MAX_RELEASE_MANIFEST_BYTES = 2 * 1024 * 1024;
const MAX_EXPORT_BYTES = 100 * 1024 * 1024;
const SHA256_RE = /^[a-f0-9]{64}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function referencedAssetIds(site: AvioSiteManifest, pages: readonly WebsitePublishingPageRecord[]): Set<string> {
  const ids = new Set<string>();
  const collectNodes = (nodes: unknown) => {
    if (!isRecord(nodes)) return;
    for (const node of Object.values(nodes)) {
      if (!isRecord(node) || !isRecord(node.props)) continue;
      const id = node.props.assetId;
      if (typeof id === 'string' && id.trim()) ids.add(id);
    }
  };
  for (const page of pages) collectNodes(page.draft_data?.nodes);
  for (const part of Object.values(site.globalParts || {})) {
    if (part && typeof part === 'object') collectNodes((part as { nodes?: unknown }).nodes);
  }
  const socialImageAssetId = site.settings?.socialImageAssetId;
  if (typeof socialImageAssetId === 'string' && socialImageAssetId.trim()) ids.add(socialImageAssetId);
  return ids;
}

function fileBytes(file: string | Uint8Array): Uint8Array {
  return typeof file === 'string' ? new TextEncoder().encode(file) : file;
}

function sha256(value: Uint8Array): string {
  return createHash('sha256').update(value).digest('hex');
}

function hashExport(files: Record<string, string | Uint8Array>): string {
  const hash = createHash('sha256');
  for (const path of Object.keys(files).sort()) {
    const pathBytes = new TextEncoder().encode(path);
    const bytes = fileBytes(files[path]);
    hash.update(String(pathBytes.byteLength) + ':');
    hash.update(pathBytes);
    hash.update(':');
    hash.update(String(bytes.byteLength) + ':');
    hash.update(bytes);
    hash.update('\n');
  }
  return hash.digest('hex');
}

/**
 * Builds a validated, reproducible export from the persisted Website Studio
 * draft. Private media is read only through the supplied server-side loader.
 */
export async function buildWebsitePublishingSnapshot(input: {
  siteId: string;
  manifest: unknown;
  pages: readonly WebsitePublishingPageRecord[];
  assets: readonly WebsitePublishingAssetRecord[];
  downloadAsset: (storagePath: string) => Promise<Uint8Array>;
  generatedAt?: string;
}): Promise<WebsitePublishingSnapshot> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input.siteId)) {
    throw new Error('A valid website ID is required to build a release.');
  }
  if (!isRecord(input.manifest)) throw new Error('The saved website manifest is missing or invalid.');
  const manifest = input.manifest as unknown as AvioSiteManifest;
  const validation = validateAvioSiteManifest(manifest);
  if (!validation.valid || manifest.siteId !== input.siteId) {
    throw new Error('The saved website manifest failed validation.');
  }
  if (!Array.isArray(input.pages) || input.pages.length < 1 || input.pages.length > MAX_PAGES) {
    throw new Error('A website release must contain between 1 and ' + MAX_PAGES + ' pages.');
  }
  if (input.assets.length > MAX_ASSETS) throw new Error('The website media library exceeds the publishing asset limit.');

  const pageIds = new Set<string>();
  const pages = input.pages.map((page) => {
    if (!page || typeof page.id !== 'string' || pageIds.has(page.id) || !isRecord(page.draft_data)) {
      throw new Error('A saved website page record is invalid.');
    }
    pageIds.add(page.id);
    return {
      id: page.id,
      slug: page.slug,
      title: page.title,
      isHomepage: page.is_homepage === true,
      document: page.draft_data,
    };
  });

  const assetIds = referencedAssetIds(manifest, input.pages);
  const assetRows = new Map<string, WebsitePublishingAssetRecord>();
  for (const asset of input.assets) {
    if (!asset || typeof asset.id !== 'string' || assetRows.has(asset.id)) {
      throw new Error('The website media library contains duplicate or invalid asset metadata.');
    }
    assetRows.set(asset.id, asset);
  }

  const exportAssets: AvioExportAsset[] = [];
  const releaseAssetMetadata: Array<Record<string, unknown>> = [];
  for (const assetId of [...assetIds].sort()) {
    const asset = assetRows.get(assetId);
    if (!asset) throw new Error('A required website image is missing from the private media library.');
    if (!asset.storage_path.startsWith(input.siteId + '/') || asset.storage_path.split('/').length !== 2
      || asset.storage_path.includes('..')) {
      throw new Error('A website image points to an invalid private storage location.');
    }
    const sizeBytes = Number(asset.size_bytes);
    if (!Number.isInteger(sizeBytes) || sizeBytes < 1 || sizeBytes > 20 * 1024 * 1024) {
      throw new Error('A website image has invalid stored size metadata.');
    }
    const bytes = await input.downloadAsset(asset.storage_path);
    if (!(bytes instanceof Uint8Array) || bytes.byteLength !== sizeBytes) {
      throw new Error('A private website image is missing or its stored size does not match its metadata.');
    }
    exportAssets.push({
      id: asset.id,
      fileName: asset.file_name,
      mimeType: asset.mime_type,
      content: bytes,
    });
    releaseAssetMetadata.push({
      id: asset.id,
      fileName: asset.file_name,
      mimeType: asset.mime_type,
      sizeBytes,
      contentSha256: sha256(bytes),
    });
  }

  const generatedAt = input.generatedAt || new Date().toISOString();
  if (!Number.isFinite(Date.parse(generatedAt))) throw new Error('Release generation time is invalid.');
  const output = exportAvioSite(manifest, pages, { generatedAt, assets: exportAssets });
  if (output.totalBytes > MAX_EXPORT_BYTES) throw new Error('The generated website export exceeds the 100 MB release limit.');

  const exportSha256 = hashExport(output.files);
  if (!SHA256_RE.test(exportSha256)) throw new Error('The website export digest could not be generated.');

  const releaseManifest = {
    schemaVersion: 1,
    siteId: input.siteId,
    manifest: JSON.parse(JSON.stringify(manifest)),
    pages: input.pages.map((page) => ({
      id: page.id,
      slug: page.slug,
      title: page.title,
      isHomepage: page.is_homepage === true,
      sortOrder: page.sort_order,
      document: JSON.parse(JSON.stringify(page.draft_data)),
    })),
    assets: releaseAssetMetadata,
    files: Object.keys(output.files).sort().map((path) => ({
      path,
      sizeBytes: fileBytes(output.files[path]).byteLength,
      sha256: sha256(fileBytes(output.files[path])),
    })),
  };
  if (Buffer.byteLength(JSON.stringify(releaseManifest), 'utf8') > MAX_RELEASE_MANIFEST_BYTES) {
    throw new Error('The immutable website release snapshot exceeds the database snapshot limit.');
  }

  return {
    siteId: input.siteId,
    generatedAt,
    pageCount: output.pageCount,
    totalBytes: output.totalBytes,
    exportSha256,
    files: output.files,
    releaseManifest,
  };
}
