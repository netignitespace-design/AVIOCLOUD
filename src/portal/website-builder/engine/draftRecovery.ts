import { validateAvioPageDocument } from './document.js';
import { validateAvioSiteManifest } from './site.js';
import type { AvioPageDocument, AvioSiteManifest } from './types.js';

export type AvioLocalDraftSnapshot = {
  schemaVersion: 1;
  siteId: string;
  pageId: string;
  pageRevision?: number;
  manifestRevision?: number;
  document: AvioPageDocument;
  siteManifest: AvioSiteManifest;
  updatedAt: string;
};

export type AvioDraftRecoveryEvaluation = {
  recoverable: boolean;
  isRevisionConflict: boolean;
  reason?: string;
};

export function buildAvioDraftStorageKey(siteId: string, pageId: string): string {
  return 'avio:website-builder:draft:' + siteId + ':' + pageId;
}

export function serializeAvioLocalDraft(snapshot: AvioLocalDraftSnapshot): string {
  return JSON.stringify(snapshot);
}

export function parseAvioLocalDraft(
  raw: string | null | undefined,
  expectedSiteId: string,
  expectedPageId: string,
): AvioLocalDraftSnapshot | null {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const parsed = JSON.parse(raw) as Partial<AvioLocalDraftSnapshot>;
    if (
      !parsed
      || typeof parsed !== 'object'
      || parsed.schemaVersion !== 1
      || parsed.siteId !== expectedSiteId
      || parsed.pageId !== expectedPageId
      || typeof parsed.updatedAt !== 'string'
      || !parsed.document
      || !parsed.siteManifest
    ) {
      return null;
    }
    if (parsed.document.pageId !== expectedPageId || parsed.siteManifest.siteId !== expectedSiteId) {
      return null;
    }
    if (!validateAvioPageDocument(parsed.document).valid) return null;
    if (!validateAvioSiteManifest(parsed.siteManifest).valid) return null;
    return parsed as AvioLocalDraftSnapshot;
  } catch {
    return null;
  }
}

export function evaluateAvioLocalDraftRecovery(
  draft: AvioLocalDraftSnapshot | null,
  serverPageRevision: number | undefined,
  serverDocument: AvioPageDocument,
  serverSiteManifest: AvioSiteManifest,
): AvioDraftRecoveryEvaluation {
  if (!draft) return { recoverable: false, isRevisionConflict: false };

  const sameDocument = JSON.stringify(draft.document) === JSON.stringify(serverDocument);
  const sameSite = JSON.stringify(draft.siteManifest) === JSON.stringify(serverSiteManifest);
  if (sameDocument && sameSite) {
    return { recoverable: false, isRevisionConflict: false };
  }

  if (
    typeof serverPageRevision === 'number'
    && typeof draft.pageRevision === 'number'
    && draft.pageRevision < serverPageRevision
  ) {
    return {
      recoverable: true,
      isRevisionConflict: true,
      reason: `A newer version was saved on the server (revision ${serverPageRevision}). Review before restoring your local draft from revision ${draft.pageRevision}.`,
    };
  }

  return {
    recoverable: true,
    isRevisionConflict: false,
  };
}
