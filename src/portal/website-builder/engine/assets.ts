import type { AvioAsset } from './types';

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
