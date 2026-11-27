export type WebsiteLifecycleAction = 'edit' | 'preview_draft' | 'publish' | 'restore_revision';

export class WebsiteSiteLifecycleError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly details?: Record<string, unknown>;

  constructor(
    statusCode: number,
    code: string,
    message: string,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'WebsiteSiteLifecycleError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function isMissingExtensionTableError(error: any): boolean {
  const code = String(error?.code || '');
  return code === '42P01' || code === 'PGRST205';
}

export function isMissingColumnError(error: any): boolean {
  const code = String(error?.code || '');
  return code === '42703' || code === 'PGRST204';
}

export function isSiteArchived(site: { status?: string | null } | null | undefined): boolean {
  return String(site?.status || '').trim().toLowerCase() === 'archived';
}

export function assertSiteNotArchived(
  site: { status?: string | null } | null | undefined,
  action: WebsiteLifecycleAction,
): void {
  if (!isSiteArchived(site)) return;

  switch (action) {
    case 'preview_draft':
      throw new WebsiteSiteLifecycleError(
        409,
        'WEBSITE_ARCHIVED',
        'This website is archived and cannot be previewed as a draft. Restore the website first to preview or edit drafts.',
      );
    case 'publish':
      throw new WebsiteSiteLifecycleError(
        409,
        'WEBSITE_ARCHIVED',
        'This website is archived and cannot be published. Restore the website first before publishing.',
      );
    case 'restore_revision':
      throw new WebsiteSiteLifecycleError(
        409,
        'WEBSITE_ARCHIVED',
        'This website is archived and page revisions cannot be restored. Restore the website first.',
      );
    case 'edit':
    default:
      throw new WebsiteSiteLifecycleError(
        409,
        'WEBSITE_ARCHIVED',
        'This website is archived and read-only. Restore the website first to edit pages, design tokens, or media.',
      );
  }
}

export async function countSitePublishingHistory(
  supabase: any,
  siteId: string,
): Promise<{ releaseCount: number; deploymentCount: number }> {
  const [releaseRes, deploymentRes] = await Promise.all([
    supabase.from('website_releases').select('id', { count: 'exact', head: true }).eq('site_id', siteId),
    supabase.from('website_deployments').select('id', { count: 'exact', head: true }).eq('site_id', siteId),
  ]);

  let releaseCount = 0;
  if (releaseRes.error) {
    if (!isMissingExtensionTableError(releaseRes.error)) throw releaseRes.error;
  } else {
    releaseCount = Number(releaseRes.count ?? 0);
  }

  let deploymentCount = 0;
  if (deploymentRes.error) {
    if (!isMissingExtensionTableError(deploymentRes.error)) throw deploymentRes.error;
  } else {
    deploymentCount = Number(deploymentRes.count ?? 0);
  }

  return { releaseCount, deploymentCount };
}

export async function archiveWebsiteSite(
  supabase: any,
  params: { siteId: string; actorId: string; nowIso?: string },
): Promise<{
  site: any;
  archivedReleaseCount: number;
  preservedDeployments: number;
  alreadyArchived: boolean;
}> {
  const nowIso = params.nowIso || new Date().toISOString();
  const { data: existing, error: fetchError } = await supabase
    .from('website_sites')
    .select('*')
    .eq('id', params.siteId)
    .maybeSingle();

  if (fetchError) throw fetchError;
  if (!existing) {
    throw new WebsiteSiteLifecycleError(404, 'WEBSITE_NOT_FOUND', 'Website not found.');
  }

  const alreadyArchived = isSiteArchived(existing);
  let archivedSite = existing;

  if (!alreadyArchived) {
    const withTimestampPayload = {
      status: 'archived',
      archived_at: nowIso,
      updated_by: params.actorId,
      updated_at: nowIso,
    };
    const updateRes = await supabase
      .from('website_sites')
      .update(withTimestampPayload)
      .eq('id', params.siteId)
      .select('*')
      .single();

    if (updateRes.error) {
      if (!isMissingColumnError(updateRes.error)) throw updateRes.error;
      // Compatibility fallback when unapplied 20261126010200 archived_at column is absent;
      // 20261126010146 website_sites.status already enforces ('draft', 'published', 'archived').
      const fallbackRes = await supabase
        .from('website_sites')
        .update({
          status: 'archived',
          updated_by: params.actorId,
          updated_at: nowIso,
        })
        .eq('id', params.siteId)
        .select('*')
        .single();
      if (fallbackRes.error) throw fallbackRes.error;
      archivedSite = fallbackRes.data;
    } else {
      archivedSite = updateRes.data;
    }
  }

  // Transition release lifecycle metadata only (`status`, `archived_at`), never modifying
  // immutable snapshot fields protected by `trg_website_releases_immutable`.
  let archivedReleaseCount = 0;
  const releaseRes = await supabase
    .from('website_releases')
    .update({ status: 'archived', archived_at: nowIso })
    .eq('site_id', params.siteId)
    .neq('status', 'archived')
    .select('id');

  if (releaseRes.error) {
    if (!isMissingExtensionTableError(releaseRes.error)) throw releaseRes.error;
  } else {
    archivedReleaseCount = Array.isArray(releaseRes.data) ? releaseRes.data.length : 0;
  }

  // Preserve deployment history untouched for historical auditability.
  const history = await countSitePublishingHistory(supabase, params.siteId);

  return {
    site: archivedSite,
    archivedReleaseCount,
    preservedDeployments: history.deploymentCount,
    alreadyArchived,
  };
}

export async function restoreWebsiteSite(
  supabase: any,
  params: { siteId: string; actorId: string; nowIso?: string },
): Promise<{ site: any; alreadyActive: boolean }> {
  const nowIso = params.nowIso || new Date().toISOString();
  const { data: existing, error: fetchError } = await supabase
    .from('website_sites')
    .select('*')
    .eq('id', params.siteId)
    .maybeSingle();

  if (fetchError) throw fetchError;
  if (!existing) {
    throw new WebsiteSiteLifecycleError(404, 'WEBSITE_NOT_FOUND', 'Website not found.');
  }

  if (!isSiteArchived(existing)) {
    return { site: existing, alreadyActive: true };
  }

  const restoreRes = await supabase
    .from('website_sites')
    .update({
      status: 'draft',
      archived_at: null,
      updated_by: params.actorId,
      updated_at: nowIso,
    })
    .eq('id', params.siteId)
    .select('*')
    .single();

  if (restoreRes.error) {
    if (!isMissingColumnError(restoreRes.error)) throw restoreRes.error;
    const fallbackRes = await supabase
      .from('website_sites')
      .update({
        status: 'draft',
        updated_by: params.actorId,
        updated_at: nowIso,
      })
      .eq('id', params.siteId)
      .select('*')
      .single();
    if (fallbackRes.error) throw fallbackRes.error;
    return { site: fallbackRes.data, alreadyActive: false };
  }

  return { site: restoreRes.data, alreadyActive: false };
}

export async function deleteEmptyDraftWebsiteSite(
  supabase: any,
  params: { siteId: string },
): Promise<{ deletedSiteId: string }> {
  const { data: existing, error: fetchError } = await supabase
    .from('website_sites')
    .select('id, status')
    .eq('id', params.siteId)
    .maybeSingle();

  if (fetchError) throw fetchError;
  if (!existing) {
    throw new WebsiteSiteLifecycleError(404, 'WEBSITE_NOT_FOUND', 'Website not found.');
  }

  const history = await countSitePublishingHistory(supabase, params.siteId);
  if (history.releaseCount > 0 || history.deploymentCount > 0) {
    throw new WebsiteSiteLifecycleError(
      409,
      'SITE_REQUIRES_ARCHIVE',
      'Websites with release or deployment history cannot be deleted. Archive this website instead to preserve immutable release and deployment history.',
      {
        archiveRecommended: true,
        releaseCount: history.releaseCount,
        deploymentCount: history.deploymentCount,
      },
    );
  }

  const { data: assetRows, error: assetsError } = await supabase
    .from('website_assets')
    .select('storage_path')
    .eq('site_id', params.siteId);
  if (assetsError) throw assetsError;

  const storagePaths = (assetRows || [])
    .map((row: any) => row?.storage_path)
    .filter((path: unknown): path is string => typeof path === 'string' && path.length > 0);

  if (storagePaths.length > 0) {
    const { error: removeError } = await supabase.storage.from('website-assets').remove(storagePaths);
    if (removeError && removeError.code !== 'NoSuchBucket' && removeError.statusCode !== 404) {
      throw removeError;
    }
  }

  const { error: deleteError } = await supabase
    .from('website_sites')
    .delete()
    .eq('id', params.siteId);

  if (deleteError) {
    if (String(deleteError.code || '') === '23503') {
      throw new WebsiteSiteLifecycleError(
        409,
        'SITE_REQUIRES_ARCHIVE',
        'Websites with release or deployment history cannot be deleted. Archive this website instead.',
        { archiveRecommended: true },
      );
    }
    throw deleteError;
  }

  return { deletedSiteId: params.siteId };
}

export async function assertSitePublishable(
  supabase: any,
  params: { siteId: string },
): Promise<any> {
  const { data: site, error: fetchError } = await supabase
    .from('website_sites')
    .select('*')
    .eq('id', params.siteId)
    .maybeSingle();

  if (fetchError) throw fetchError;
  if (!site) {
    throw new WebsiteSiteLifecycleError(404, 'WEBSITE_NOT_FOUND', 'Website not found.');
  }

  assertSiteNotArchived(site, 'publish');
  return site;
}
