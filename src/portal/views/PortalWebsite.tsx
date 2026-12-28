import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from '../../router/RouterContext';
import { supabase } from '../../lib/supabase';
import { Badge, Button, Card } from '../../components/portal-ui';
import {
  ArrowRight, Clock3, Globe, LayoutGrid, LifeBuoy,
  Plus, RefreshCw, Search, ShieldCheck, WandSparkles, CircleAlert, Inbox,
} from 'lucide-react';

type WebsiteSite = {
  id: string;
  client_id: string;
  name: string;
  status?: string | null;
  primary_domain?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  archived_at?: string | null;
  manifest_revision?: number | null;
  platform?: 'avio' | 'wordpress' | null;
};

type DomainRecord = {
  id: string;
  siteId: string;
  siteName: string;
  domain: string;
  verificationStatus: string;
  sslStatus: string;
  verifiedAt?: string | null;
};

type WebsiteFilter = 'all' | 'published' | 'draft' | 'archived';

async function websiteRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  if (!supabase) throw new Error('Your AVIO account connection is unavailable. Please sign in again.');
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session?.access_token) throw new Error('Your session has expired. Sign in again to continue.');
  const response = await fetch('/api/portal' + path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + data.session.access_token,
      'X-Portal-Role': 'client',
      ...(options.headers || {}),
    },
  });
  const raw = await response.text();
  let result: any = null;
  try {
    result = raw ? JSON.parse(raw) : null;
  } catch {
    throw new Error('AVIO returned an unreadable response. Please retry.');
  }
  if (!response.ok || !result?.success) {
    throw new Error(result?.error || 'Unable to complete this website request.');
  }
  return result as T;
}

function statusTone(status?: string | null): 'success' | 'warning' | 'danger' | 'neutral' {
  const value = String(status || '').toLowerCase();
  if (['published', 'active', 'verified', 'issued'].includes(value)) return 'success';
  if (['draft', 'pending', 'provisioning', 'processing'].includes(value)) return 'warning';
  if (['failed', 'error', 'expired', 'archived'].includes(value)) return value === 'archived' ? 'neutral' : 'danger';
  return 'neutral';
}

function statusLabel(status?: string | null): string {
  if (!status) return 'Not published';
  return status.replace(/[_-]+/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatUpdatedAt(value?: string | null): string {
  if (!value) return 'Not available';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return 'Not available';
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

export function PortalWebsite() {
  const { navigate, getSearchParam } = useRouter();
  const requestedSiteId = getSearchParam('siteId') || '';
  const [sites, setSites] = useState<WebsiteSite[]>([]);
  const [domains, setDomains] = useState<DomainRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [domainWarning, setDomainWarning] = useState('');
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<WebsiteFilter>('all');

  const loadWebsites = async (quiet = false) => {
    if (quiet) setRefreshing(true);
    else setLoading(true);
    setError('');
    setDomainWarning('');
    try {
      const result = await websiteRequest<{ sites: WebsiteSite[] }>('/website-builder/sites');
      setSites(Array.isArray(result.sites) ? result.sites : []);
      try {
        const domainResult = await websiteRequest<{ domains: DomainRecord[] }>('/domains');
        setDomains(Array.isArray(domainResult.domains) ? domainResult.domains : []);
      } catch (domainError) {
        setDomains([]);
        setDomainWarning(domainError instanceof Error ? domainError.message : 'Domain status could not be loaded.');
      }
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load your websites.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    void loadWebsites();
  }, []);

  const filteredSites = useMemo(() => {
    const query = search.trim().toLowerCase();
    return sites.filter((site) => {
      const status = String(site.status || 'draft').toLowerCase();
      if (filter !== 'all' && status !== filter) return false;
      const linkedDomain = domains.find((item) => item.siteId === site.id)?.domain || site.primary_domain || '';
      return !query || site.name.toLowerCase().includes(query) || linkedDomain.toLowerCase().includes(query);
    });
  }, [sites, domains, search, filter]);

  const publishedCount = sites.filter((site) => String(site.status || '').toLowerCase() === 'published').length;
  const verifiedDomainCount = domains.filter((domain) => domain.verificationStatus === 'verified').length;

  const openStudio = (site: WebsiteSite) => {
    navigate('/portal/website/studio?siteId=' + encodeURIComponent(site.id));
  };

  const openDomainWorkspace = (site: WebsiteSite) => {
    const domain = domains.find((item) => item.siteId === site.id);
    const query = new URLSearchParams({ siteId: site.id });
    if (domain) query.set('domainId', domain.id);
    else query.set('action', 'connect');
    navigate('/portal/domains?' + query.toString());
  };

  return (
    <div className="flex flex-col gap-6">
      <Card padding="lg" className="overflow-hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex flex-col gap-2 max-w-2xl">
            <div className="flex items-center gap-2 flex-wrap">
              <Badge tone="info" size="sm">WEBSITE WORKSPACE</Badge>
              <span className="text-[11px] uppercase tracking-wider text-[var(--portal-text-muted)]">Your sites, in one place</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-[var(--portal-text)]">My Websites</h2>
            <p className="text-sm leading-relaxed text-[var(--portal-text-secondary)]">
              Choose a website to edit, check its current status, or manage the domain connected to it.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button variant="secondary" size="sm" leftIcon={<RefreshCw className={'w-4 h-4' + (refreshing ? ' animate-spin' : '')} />} onClick={() => void loadWebsites(true)} disabled={loading || refreshing}>Refresh</Button>
            <Button variant="primary" size="sm" leftIcon={<Plus className="w-4 h-4" />} onClick={() => navigate('/portal/website/studio?new=1')}>Create website</Button>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Card padding="md" className="flex items-center gap-3">
          <span className="w-10 h-10 rounded-xl bg-[var(--portal-surface-subtle)] flex items-center justify-center"><LayoutGrid className="w-5 h-5 text-[var(--portal-text-secondary)]" /></span>
          <div><p className="text-[11px] text-[var(--portal-text-muted)]">Your websites</p><p className="text-xl font-semibold tabular-nums text-[var(--portal-text)]">{sites.length}</p></div>
        </Card>
        <Card padding="md" className="flex items-center gap-3">
          <span className="w-10 h-10 rounded-xl bg-[var(--portal-surface-subtle)] flex items-center justify-center"><Globe className="w-5 h-5 text-[var(--portal-text-secondary)]" /></span>
          <div><p className="text-[11px] text-[var(--portal-text-muted)]">Published</p><p className="text-xl font-semibold tabular-nums text-[var(--portal-text)]">{publishedCount}</p></div>
        </Card>
        <Card padding="md" className="flex items-center gap-3">
          <span className="w-10 h-10 rounded-xl bg-[var(--portal-surface-subtle)] flex items-center justify-center"><ShieldCheck className="w-5 h-5 text-[var(--portal-text-secondary)]" /></span>
          <div><p className="text-[11px] text-[var(--portal-text-muted)]">Verified domains</p><p className="text-xl font-semibold tabular-nums text-[var(--portal-text)]">{verifiedDomainCount}</p></div>
        </Card>
      </div>

      {domainWarning && (
        <div role="status" className="flex items-start gap-2 rounded-xl border border-amber-500/25 bg-amber-500/5 px-4 py-3 text-xs text-[var(--portal-text-secondary)]">
          <CircleAlert className="w-4 h-4 mt-0.5 shrink-0 text-amber-600" />
          <span>Website details loaded, but domain information is unavailable: {domainWarning}</span>
        </div>
      )}
      {error && (
        <div role="alert" className="rounded-xl border border-red-500/25 bg-red-500/5 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-sm text-[var(--portal-text-secondary)]">{error}</p>
          <Button variant="secondary" size="sm" onClick={() => void loadWebsites()}>Try again</Button>
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-3 sm:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--portal-text-muted)]" />
          <input aria-label="Search websites" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by website or domain" className="w-full h-10 pl-9 pr-3 rounded-xl border border-[var(--portal-border)] bg-[var(--portal-surface)] text-sm text-[var(--portal-text)] outline-none focus:border-[var(--portal-accent)]" />
        </div>
        <div className="flex items-center gap-1 rounded-xl border border-[var(--portal-border)] bg-[var(--portal-surface)] p-1 overflow-x-auto">
          {([
            ['all', 'All'],
            ['published', 'Published'],
            ['draft', 'Drafts'],
            ['archived', 'Archived'],
          ] as Array<[WebsiteFilter, string]>).map(([value, label]) => (
            <button key={value} type="button" onClick={() => setFilter(value)} aria-pressed={filter === value} className={'px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ' + (filter === value ? 'bg-[var(--portal-accent)] text-[#071426]' : 'text-[var(--portal-text-secondary)] hover:bg-[var(--portal-surface-subtle)]')}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {[0, 1].map((item) => <Card key={item} padding="lg" className="animate-pulse"><div className="h-4 w-2/5 rounded bg-[var(--portal-surface-subtle)]" /><div className="mt-4 h-3 w-3/5 rounded bg-[var(--portal-surface-subtle)]" /><div className="mt-8 h-9 rounded bg-[var(--portal-surface-subtle)]" /></Card>)}
        </div>
      ) : sites.length === 0 ? (
        <Card padding="lg" className="flex flex-col items-center text-center gap-3">
          <span className="w-12 h-12 rounded-2xl bg-[var(--portal-surface-subtle)] flex items-center justify-center"><Globe className="w-6 h-6 text-[var(--portal-text-secondary)]" /></span>
          <h3 className="text-base font-semibold text-[var(--portal-text)]">Your first website starts here</h3>
          <p className="max-w-lg text-sm text-[var(--portal-text-secondary)]">Create a website workspace, then build your pages in AVIO Website Studio. You can connect a domain when you're ready.</p>
          <Button variant="primary" onClick={() => navigate('/portal/website/studio')} leftIcon={<WandSparkles className="w-4 h-4" />}>Open Website Studio</Button>
          <Button variant="ghost" size="sm" onClick={() => navigate('/portal/support')} leftIcon={<LifeBuoy className="w-4 h-4" />}>Ask AVIO for help</Button>
        </Card>
      ) : filteredSites.length === 0 ? (
        <Card padding="lg" className="text-center">
          <p className="text-sm font-semibold text-[var(--portal-text)]">No websites match those filters</p>
          <p className="mt-1 text-xs text-[var(--portal-text-secondary)]">Try a different search or status filter.</p>
          <Button variant="ghost" size="sm" onClick={() => { setSearch(''); setFilter('all'); }}>Clear filters</Button>
        </Card>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {filteredSites.map((site) => {
            const domain = domains.find((item) => item.siteId === site.id && item.domain === site.primary_domain)
              || domains.find((item) => item.siteId === site.id && item.verificationStatus === 'verified')
              || domains.find((item) => item.siteId === site.id);
            const primaryDomain = domain?.domain || site.primary_domain || '';
            const isArchived = String(site.status || '').toLowerCase() === 'archived';
            const isHighlighted = requestedSiteId === site.id;
            return (
              <Card key={site.id} padding="lg" className={'flex flex-col gap-4 ' + (isHighlighted ? 'border-[var(--portal-accent)] shadow-[0_0_0_1px_var(--portal-accent)]' : '')}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-base font-semibold text-[var(--portal-text)] truncate">{site.name}</h3>
                      <Badge tone={site.platform === 'wordpress' ? 'info' : 'neutral'}>{site.platform === 'wordpress' ? 'WordPress' : 'AVIO Studio'}</Badge>
                      <Badge tone={statusTone(site.status)}>{statusLabel(site.status || 'draft')}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-[var(--portal-text-muted)]">Website workspace</p>
                  </div>
                  <span className="w-10 h-10 rounded-xl bg-[var(--portal-surface-subtle)] flex items-center justify-center shrink-0"><Globe className="w-5 h-5 text-[var(--portal-text-secondary)]" /></span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-xl border border-[var(--portal-border)] p-3 min-w-0">
                    <p className="text-[10px] uppercase tracking-wide text-[var(--portal-text-muted)]">{site.primary_domain && domain?.domain === site.primary_domain ? 'Primary domain' : site.primary_domain && !domain ? 'Primary domain' : 'Connected domain'}</p>
                    <p className="mt-1 text-sm font-medium text-[var(--portal-text)] truncate">{primaryDomain || 'No domain connected'}</p>
                    {domain ? <div className="mt-1 flex items-center gap-1.5 flex-wrap"><Badge tone={statusTone(domain.verificationStatus)}>{statusLabel(domain.verificationStatus)}</Badge><Badge tone={statusTone(domain.sslStatus)}>SSL {statusLabel(domain.sslStatus)}</Badge></div> : primaryDomain ? <p className="mt-1 text-[11px] text-amber-600">Not verified in AVIO yet</p> : <p className="mt-1 text-[11px] text-[var(--portal-text-muted)]">Connect a domain to use your own web address.</p>}
                  </div>
                  <div className="rounded-xl border border-[var(--portal-border)] p-3">
                    <p className="text-[10px] uppercase tracking-wide text-[var(--portal-text-muted)]">Last updated</p>
                    <p className="mt-1 flex items-center gap-1.5 text-sm font-medium text-[var(--portal-text)]"><Clock3 className="w-3.5 h-3.5 text-[var(--portal-text-muted)]" />{formatUpdatedAt(site.updated_at)}</p>
                    <p className="mt-1 text-[11px] text-[var(--portal-text-muted)]">{site.manifest_revision ? 'Site structure saved' : 'Website content workspace'}</p>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-2 pt-1">
                  <Button variant="primary" size="sm" fullWidth onClick={() => openStudio(site)} leftIcon={<WandSparkles className="w-4 h-4" />}>{isArchived ? 'Manage archived site' : 'Edit website'}</Button>
                  <Button variant="secondary" size="sm" fullWidth onClick={() => openDomainWorkspace(site)} leftIcon={<Globe className="w-4 h-4" />}>Manage domain</Button>
                  <Button variant="secondary" size="sm" fullWidth onClick={() => navigate('/portal/website/inquiries?siteId=' + encodeURIComponent(site.id))} leftIcon={<Inbox className="w-4 h-4" />}>Website enquiries</Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Card padding="md" className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div><p className="text-sm font-semibold text-[var(--portal-text)]">Need help with hosting or your service plan?</p><p className="mt-1 text-xs text-[var(--portal-text-secondary)]">Your service agreements and maintenance information are kept separately from website editing.</p></div>
        <Button variant="secondary" size="sm" onClick={() => navigate('/portal/website/services')} rightIcon={<ArrowRight className="w-4 h-4" />}>View service agreements</Button>
      </Card>
    </div>
  );
}
