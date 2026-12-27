import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from '../../router/RouterContext';
import { supabase } from '../../lib/supabase';
import { Badge, Button, Card } from '../../components/portal-ui';
import { ArrowLeft, Inbox, RefreshCw } from 'lucide-react';

type WebsiteSite = {
  id: string;
  client_id: string;
  name: string;
  status?: string | null;
  primary_domain?: string | null;
  client_profiles?: { business_name?: string; email?: string } | null;
};

type WebsiteEnquiry = {
  id: string;
  site_id: string;
  contact_name: string;
  email: string;
  phone?: string | null;
  subject: string;
  message: string;
  source_path?: string | null;
  status: 'new' | 'read' | 'replied' | 'archived' | 'spam';
  created_at: string;
};

async function websiteEnquiryRequest<T>(path: string, isAdmin: boolean, options: RequestInit = {}): Promise<T> {
  if (!supabase) throw new Error('Your AVIO account connection is unavailable. Please sign in again.');
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session?.access_token) throw new Error('Your session has expired. Sign in again to continue.');
  const response = await fetch('/api/portal' + path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + data.session.access_token,
      'X-Portal-Role': isAdmin ? 'admin' : 'client',
      ...(options.headers || {}),
    },
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success) throw new Error(result?.error || 'Unable to complete this website enquiry request.');
  return result as T;
}

const statusTone = (status: WebsiteEnquiry['status']) => {
  if (status === 'new') return 'info';
  if (status === 'replied') return 'success';
  if (status === 'spam') return 'danger';
  if (status === 'archived') return 'neutral';
  return 'warning';
};

export function PortalWebsiteEnquiries() {
  const { path, navigate, getSearchParam } = useRouter();
  const isAdmin = path.startsWith('/admin/');
  const requestedSiteId = getSearchParam('siteId') || '';
  const [sites, setSites] = useState<WebsiteSite[]>([]);
  const [selectedSiteId, setSelectedSiteId] = useState(requestedSiteId);
  const [enquiries, setEnquiries] = useState<WebsiteEnquiry[]>([]);
  const [sitesLoading, setSitesLoading] = useState(true);
  const [enquiriesLoading, setEnquiriesLoading] = useState(false);
  const [updatingId, setUpdatingId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    const loadSites = async () => {
      setSitesLoading(true);
      setError('');
      try {
        const result = await websiteEnquiryRequest<{ sites: WebsiteSite[] }>('/website-builder/sites', isAdmin);
        if (!active) return;
        const available = result.sites || [];
        setSites(available);
        const preferred = requestedSiteId && available.some((site) => site.id === requestedSiteId)
          ? requestedSiteId
          : available[0]?.id || '';
        setSelectedSiteId(preferred);
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Unable to load your websites.');
      } finally {
        if (active) setSitesLoading(false);
      }
    };
    void loadSites();
    return () => { active = false; };
  }, [isAdmin, requestedSiteId]);

  const selectedSite = useMemo(() => sites.find((site) => site.id === selectedSiteId) || null, [sites, selectedSiteId]);

  const loadEnquiries = useCallback(async () => {
    if (!selectedSiteId) {
      setEnquiries([]);
      return;
    }
    setEnquiriesLoading(true);
    setError('');
    try {
      const result = await websiteEnquiryRequest<{ enquiries: WebsiteEnquiry[] }>(
        '/website-builder/sites/' + encodeURIComponent(selectedSiteId) + '/enquiries?limit=100',
        isAdmin,
      );
      setEnquiries(result.enquiries || []);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load website enquiries.');
      setEnquiries([]);
    } finally {
      setEnquiriesLoading(false);
    }
  }, [isAdmin, selectedSiteId]);

  useEffect(() => {
    void loadEnquiries();
  }, [loadEnquiries]);

  const changeSite = (siteId: string) => {
    setSelectedSiteId(siteId);
    setNotice('');
    setError('');
    const route = isAdmin ? '/admin/website-inquiries' : '/portal/website/inquiries';
    navigate(route + (siteId ? '?siteId=' + encodeURIComponent(siteId) : ''));
  };

  const updateStatus = async (enquiryId: string, status: WebsiteEnquiry['status']) => {
    setUpdatingId(enquiryId);
    setError('');
    setNotice('');
    try {
      const result = await websiteEnquiryRequest<{ enquiry: { id: string; status: WebsiteEnquiry['status'] } }>(
        '/website-builder/enquiries/' + encodeURIComponent(enquiryId) + '/status',
        isAdmin,
        { method: 'PATCH', body: JSON.stringify({ status }) },
      );
      setEnquiries((current) => current.map((item) => item.id === enquiryId ? { ...item, status: result.enquiry.status } : item));
      setNotice('Enquiry status updated.');
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : 'Unable to update this enquiry.');
    } finally {
      setUpdatingId('');
    }
  };

  const backPath = isAdmin ? '/admin/websites' : '/portal/website';

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 mb-2">
            <Badge tone="info" size="sm">WEBSITE MANAGEMENT</Badge>
            {selectedSite && <Badge tone={selectedSite.status === 'published' ? 'success' : 'neutral'}>{selectedSite.status || 'draft'}</Badge>}
          </div>
          <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-[var(--portal-text)]">Website enquiries</h2>
          <p className="mt-1 text-sm text-[var(--portal-text-secondary)]">Review messages submitted through your website contact forms.</p>
        </div>
        <Button variant="secondary" size="sm" leftIcon={<ArrowLeft className="w-4 h-4" />} onClick={() => navigate(backPath)}>Back to websites</Button>
      </div>

      <Card padding="md" className="flex flex-col sm:flex-row sm:items-end gap-3">
        <label className="flex-1 min-w-0 flex flex-col gap-1.5">
          <span className="text-xs font-semibold text-[var(--portal-text-secondary)]">Website</span>
          <select
            aria-label="Select website for enquiries"
            value={selectedSiteId}
            onChange={(event) => changeSite(event.target.value)}
            disabled={sitesLoading || sites.length === 0}
            className="h-10 w-full rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface)] px-3 text-sm text-[var(--portal-text)]"
          >
            {sites.map((site) => (
              <option key={site.id} value={site.id}>
                {site.name}{isAdmin && site.client_profiles?.business_name ? ' — ' + site.client_profiles.business_name : ''}
              </option>
            ))}
          </select>
        </label>
        <Button variant="secondary" size="sm" leftIcon={<RefreshCw className={'w-4 h-4' + (enquiriesLoading ? ' animate-spin' : '')} />} onClick={() => void loadEnquiries()} disabled={!selectedSiteId || enquiriesLoading}>Refresh</Button>
      </Card>

      {error && <div role="alert" className="rounded-xl border border-rose-500/25 bg-rose-500/10 px-4 py-3 text-sm text-rose-600">{error}</div>}
      {notice && <div role="status" className="rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700">{notice}</div>}

      {sitesLoading ? (
        <Card padding="lg"><p className="text-sm text-[var(--portal-text-secondary)]">Loading websites…</p></Card>
      ) : sites.length === 0 ? (
        <Card padding="lg" className="flex flex-col items-center text-center gap-2">
          <Inbox className="w-8 h-8 text-[var(--portal-text-muted)]" />
          <h3 className="font-semibold text-[var(--portal-text)]">No websites yet</h3>
          <p className="text-sm text-[var(--portal-text-secondary)]">Create a website before reviewing contact-form enquiries.</p>
        </Card>
      ) : enquiriesLoading && enquiries.length === 0 ? (
        <Card padding="lg"><p className="text-sm text-[var(--portal-text-secondary)]">Loading enquiries…</p></Card>
      ) : enquiries.length === 0 ? (
        <Card padding="lg" className="flex flex-col items-center text-center gap-2">
          <Inbox className="w-8 h-8 text-[var(--portal-text-muted)]" />
          <h3 className="font-semibold text-[var(--portal-text)]">No enquiries yet</h3>
          <p className="text-sm text-[var(--portal-text-secondary)]">New messages submitted through this website will appear here.</p>
        </Card>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm text-[var(--portal-text-secondary)]">{enquiries.length} {enquiries.length === 1 ? 'enquiry' : 'enquiries'} for <strong className="text-[var(--portal-text)]">{selectedSite?.name}</strong></p>
            <Badge tone="info">{enquiries.filter((item) => item.status === 'new').length} new</Badge>
          </div>
          {enquiries.map((item) => (
            <Card key={item.id} padding="md" className="flex flex-col gap-3">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="font-semibold text-[var(--portal-text)]">{item.contact_name}</h3>
                  <p className="text-sm text-[var(--portal-text-secondary)] break-all">{item.email}{item.phone ? ' · ' + item.phone : ''}</p>
                </div>
                <select
                  aria-label={'Status for ' + item.contact_name}
                  value={item.status}
                  onChange={(event) => void updateStatus(item.id, event.target.value as WebsiteEnquiry['status'])}
                  disabled={updatingId === item.id}
                  className="h-9 rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface)] px-2 text-xs text-[var(--portal-text)]"
                >
                  {(['new', 'read', 'replied', 'archived', 'spam'] as const).map((status) => <option key={status} value={status}>{status.charAt(0).toUpperCase() + status.slice(1)}</option>)}
                </select>
              </div>
              <div>
                <p className="font-medium text-sm text-[var(--portal-text)]">{item.subject}</p>
                <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed text-[var(--portal-text-secondary)]">{item.message}</p>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--portal-border)] pt-2 text-xs text-[var(--portal-text-muted)]">
                <span>{new Date(item.created_at).toLocaleString()}</span>
                {item.source_path && <span>Source: {item.source_path}</span>}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
