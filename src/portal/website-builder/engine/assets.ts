import type { AvioAsset, AvioNode, AvioPageDocument, AvioSiteManifest } from './types';

export const AVIO_ASSET_MAX_BYTES = 20 * 1024 * 1024;
export const AVIO_ASSET_ALLOWED_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
  'image/gif',
] as const;

export type AvioAssetValidation = {
  valid: boolean;
  issues: string[];
};

const SAFE_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/;
const SAFE_STORAGE_KEY = /^[A-Za-z0-9][A-Za-z0-9._/-]{0,511}$/;

export function validateAvioAsset(value: unknown): AvioAssetValidation {
  const issues: string[] = [];
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { valid: false, issues: ['An asset must be an object.'] };
  }
  const asset = value as Partial<AvioAsset>;
  if (typeof asset.id !== 'string' || !SAFE_ID.test(asset.id) || ['__proto__', 'prototype', 'constructor', 'toString'].includes(asset.id)) issues.push('Asset ID is invalid.');
  if (typeof asset.siteId !== 'string' || !SAFE_ID.test(asset.siteId) || ['__proto__', 'prototype', 'constructor', 'toString'].includes(asset.siteId)) issues.push('Asset site ID is invalid.');
  if (typeof asset.fileName !== 'string' || asset.fileName.trim().length === 0 || asset.fileName.length > 255 || /[\\/\\\\]/.test(asset.fileName)) issues.push('Asset filename is invalid.');
  if (typeof asset.mimeType !== 'string' || !AVIO_ASSET_ALLOWED_MIME_TYPES.includes(asset.mimeType as typeof AVIO_ASSET_ALLOWED_MIME_TYPES[number])) {
    issues.push('This image format is not supported.');
  }
  if (typeof asset.sizeBytes !== 'number' || !Number.isInteger(asset.sizeBytes) || asset.sizeBytes < 1 || asset.sizeBytes > AVIO_ASSET_MAX_BYTES) {
    issues.push('Asset size exceeds the supported limit.');
  }
  if (typeof asset.storageKey !== 'string' || !SAFE_STORAGE_KEY.test(asset.storageKey) || asset.storageKey.startsWith('/') || (typeof asset.siteId === 'string' && !asset.storageKey.startsWith(asset.siteId + '/')) || asset.storageKey.split('/').some((part) => !part || part === '..' || part === '.')) {
    issues.push('Asset storage key is invalid.');
  }
  if (typeof asset.url !== 'string' || !/^(https:\/\/|\/(?!\/))/i.test(asset.url) || /^(javascript:|data:)/i.test(asset.url)) {
    issues.push('Asset URL must be a trusted HTTPS or relative URL.');
  }
  if (typeof asset.altText !== 'string' || asset.altText.length > 500) issues.push('Alternative text is invalid.');
  if (asset.width !== undefined && (typeof asset.width !== 'number' || !Number.isInteger(asset.width) || asset.width < 1 || asset.width > 20000)) issues.push('Asset width is invalid.');
  if (asset.height !== undefined && (typeof asset.height !== 'number' || !Number.isInteger(asset.height) || asset.height < 1 || asset.height > 20000)) issues.push('Asset height is invalid.');
  return { valid: issues.length === 0, issues };
}

export function hasValidAvioImageSignature(bytes: Uint8Array, mimeType: string): boolean {
  if (!(bytes instanceof Uint8Array) || bytes.byteLength < 8) return false;
  const ascii = (start: number, end: number) => String.fromCharCode(...bytes.slice(start, end));
  switch (mimeType) {
    case 'image/jpeg':
      return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    case 'image/png':
      return bytes[0] === 0x89 && ascii(1, 4) === 'PNG' && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a;
    case 'image/gif':
      return ascii(0, 6) === 'GIF87a' || ascii(0, 6) === 'GIF89a';
    case 'image/webp':
      return ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP';
    case 'image/avif':
      return ascii(4, 8) === 'ftyp' && ['avif', 'avis'].includes(ascii(8, 12));
    default:
      return false;
  }
}

export function validateAvioAssetFile(file: Pick<File, 'type' | 'size' | 'name'>): AvioAssetValidation {
  const issues: string[] = [];
  if (!AVIO_ASSET_ALLOWED_MIME_TYPES.includes(file.type as typeof AVIO_ASSET_ALLOWED_MIME_TYPES[number])) {
    issues.push('Use a JPEG, PNG, WebP, AVIF or GIF image.');
  }
  if (file.size < 1 || file.size > AVIO_ASSET_MAX_BYTES) {
    issues.push('Images must be smaller than 20 MB.');
  }
  if (!file.name || file.name.length > 255) issues.push('The filename is invalid.');
  return { valid: issues.length === 0, issues };
}


/**
 * Checks references across every loaded page and shared site part before an
 * asset is deleted. The caller should pass all available site page documents.
 */
export function isAvioAssetInUse(
  assetId: string,
  pages: readonly AvioPageDocument[],
  siteManifest: AvioSiteManifest,
): boolean {
  if (!assetId) return false;
  const referencesAsset = (node: AvioNode) =>
    (node.type === 'Image' && node.props.assetId === assetId)
    || (node.type === 'Section' && node.props.backgroundAssetId === assetId)
    || (node.type === 'Gallery' && Array.isArray(node.props.images) && node.props.images.some((item) =>
      Boolean(item && typeof item === 'object' && (item as Record<string, unknown>).assetId === assetId),
    ));
  const pageReferences = pages.some((page) => Object.values(page.nodes).some(referencesAsset));
  if (pageReferences) return true;
  return Object.values(siteManifest.globalParts).some((part) =>
    Boolean(part && Object.values(part.nodes).some(referencesAsset)),
  );
}


export type AvioAssetAltFilter = 'all' | 'missing' | 'complete';

/** Search media by filename or alt text and optionally triage accessibility metadata. */
export function filterAvioAssets(
  assets: readonly AvioAsset[],
  search: string,
  altFilter: AvioAssetAltFilter = 'all',
): AvioAsset[] {
  const query = search.trim().toLocaleLowerCase();
  return assets.filter((asset) => {
    const hasAlt = Boolean(asset.altText?.trim());
    const matchesSearch = !query
      || asset.fileName.toLocaleLowerCase().includes(query)
      || asset.altText.toLocaleLowerCase().includes(query);
    return matchesSearch && (
      altFilter === 'all'
      || (altFilter === 'missing' ? !hasAlt : hasAlt)
    );
  });
}
