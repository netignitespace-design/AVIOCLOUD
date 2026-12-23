import React, { useEffect, useMemo, useState } from 'react';
import { Badge, Button, Card } from '../../components/portal-ui';
import { supabase } from '../../lib/supabase';
import {
  ArrowLeftRight, ArrowRight, CheckCircle2, Clock3, Cloud,
  Globe, LockKeyhole, Plus, RefreshCw, Search, Server, ShieldCheck,
  UploadCloud,
} from 'lucide-react';

type DomainRecord = {
  id: string;
  siteId: string;
  siteName: string;
  domain: string;
  verificationStatus: string;
  sslStatus: string;
  verifiedAt?: string | null;
  createdAt?: string | null;
};

type WebsiteOption = { id: string; name: string };
type ClientOption = { id: string; businessName: string; status?: string };
type DomainAction = 'buy' | 'connect' | 'transfer' | null;
type DomainDetailTab = 'overview' | 'dns' | 'nameservers' | 'ssl' | 'activity';

async function domainRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  if (!supabase) throw new Error('Your AVIO account connection is unavailable. Please sign in again.');
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session?.access_token) throw new Error('Your session has expired. Sign in again to continue.');
  const response = await fetch('/api/portal' + path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + data.session.access_token,
      'X-Portal-Role': typeof window !== 'undefined' && window.location.pathname.startsWith('/admin/') ? 'admin' : 'client',
      ...(options.headers || {}),
    },
  });
  const result = await response.json();
  if (!response.ok || !result?.success) {
    const failure = new Error(result?.error || 'Domain management request failed.') as Error & { status?: number };
    failure.status = response.status;
    throw failure;
  }
  return result as T;
}

function statusTone(value?: string): 'success' | 'warning' | 'danger' | 'neutral' {
  const status = String(value || '').toLowerCase();
  if (['active', 'verified', 'issued', 'ready', 'valid'].includes(status)) return 'success';
  if (['failed', 'error', 'expired', 'invalid'].includes(status)) return 'danger';
  if (['pending', 'awaiting', 'provisioning', 'processing'].includes(status)) return 'warning';
  return 'neutral';
}

function readableStatus(value?: string): string {
  if (!value) return 'Not connected';
  return value.replace(/[_-]+/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function PortalDomainManager() {
  const isAdminPortal = typeof window !== 'undefined' && window.location.pathname.startsWith('/admin/');
  const [clients, setClients] = useState<ClientOption[]>([]);
  const [selectedClientId, setSelectedClientId] = useState('');
  const [domains, setDomains] = useState<DomainRecord[]>([]);
  const [websites, setWebsites] = useState<WebsiteOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [selectedDomainId, setSelectedDomainId] = useState('');
  const [detailTab, setDetailTab] = useState<DomainDetailTab>('overview');
  const [action, setAction] = useState<DomainAction>(null);
  const [buyDomain, setBuyDomain] = useState('');
  const [connectDomain, setConnectDomain] = useState('');
  const [connectSiteId, setConnectSiteId] = useState('');
  const [transferDomain, setTransferDomain] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const selectedDomain = useMemo(
    () => domains.find((domain) => domain.id === selectedDomainId) || domains[0] || null,
    [domains, selectedDomainId],
  );

  const loadDomains = async () => {
    if (isAdminPortal && !selectedClientId) {
      setDomains([]);
      setWebsites([]);
      return;
    }
    setLoading(true);
    setLoadError('');
    try {
      const query = isAdminPortal ? '?clientId=' + encodeURIComponent(selectedClientId) : '';
      const result = await domainRequest<{ domains: DomainRecord[]; websites: WebsiteOption[] }>('/domains' + query);
      setDomains(result.domains || []);
      setWebsites(result.websites || []);
      setSelectedDomainId(result.domains?.[0]?.id || '');
      setConnectSiteId(result.websites?.[0]?.id || '');
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Unable to load your domains.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setLoadError('');
      try {
        if (isAdminPortal) {
          const result = await domainRequest<{ clients: ClientOption[] }>('/domains/clients');
          if (!active) return;
          setClients(result.clients || []);
          if (!result.clients?.length) {
            setSelectedClientId('');
            setDomains([]);
            setWebsites([]);
          } else {
            setSelectedClientId((current) => current || result.clients[0].id);
          }
        } else {
          const result = await domainRequest<{ domains: DomainRecord[]; websites: WebsiteOption[] }>('/domains');
          if (!active) return;
          setDomains(result.domains || []);
          setWebsites(result.websites || []);
          if (result.domains?.[0]) setSelectedDomainId((current) => current || result.domains[0].id);
          if (result.websites?.[0]) setConnectSiteId((current) => current || result.websites[0].id);
        }
      } catch (error) {
        if (active) setLoadError(error instanceof Error ? error.message : 'Unable to load your domains.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => { active = false; };
  }, [isAdminPortal]);

  useEffect(() => {
    if (!isAdminPortal || !selectedClientId) return;
    let active = true;
    const load = async () => {
      setLoading(true);
      setLoadError('');
      setDomains([]);
      setWebsites([]);
      setSelectedDomainId('');
      setConnectSiteId('');
      try {
        const result = await domainRequest<{ domains: DomainRecord[]; websites: WebsiteOption[] }>('/domains?clientId=' + encodeURIComponent(selectedClientId));
        if (!active) return;
        setDomains(result.domains || []);
        setWebsites(result.websites || []);
        setSelectedDomainId(result.domains?.[0]?.id || '');
        setConnectSiteId(result.websites?.[0]?.id || '');
      } catch (error) {
        if (active) setLoadError(error instanceof Error ? error.message : 'Unable to load this client’s domains.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => { active = false; };
  }, [isAdminPortal, selectedClientId]);

  const submitBuySearch = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setNotice('');
    try {
      const result = await domainRequest<{ message?: string }>('/domains/search', {
        method: 'POST',
        body: JSON.stringify({ domain: buyDomain, clientId: isAdminPortal ? selectedClientId : undefined }),
      });
      setNotice(result.message || 'Availability search completed.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Domain search is not available yet.');
    } finally {
      setBusy(false);
    }
  };

  const submitConnect = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setNotice('');
    try {
      const result = await domainRequest<{ message?: string }>('/domains/connect', {
        method: 'POST',
        body: JSON.stringify({ domain: connectDomain, siteId: connectSiteId, clientId: isAdminPortal ? selectedClientId : undefined }),
      });
      setNotice(result.message || 'Domain connection started.');
      await loadDomains();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Domain connection is not available yet.');
    } finally {
      setBusy(false);
    }
  };

  const submitTransferCheck = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setNotice('');
    try {
      const result = await domainRequest<{ message?: string }>('/domains/transfer', {
        method: 'POST',
        body: JSON.stringify({ domain: transferDomain, clientId: isAdminPortal ? selectedClientId : undefined }),
      });
      setNotice(result.message || 'Transfer eligibility checked.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Registrar transfers are not available yet.');
    } finally {
      setBusy(false);
    }
  };

  const actions: Array<{ id: Exclude<DomainAction, null>; title: string; detail: string; icon: React.ReactNode }> = [
    { id: 'buy', title: 'Find a new domain', detail: 'Search availability and compare registration pricing.', icon: <Search className="w-4 h-4" /> },
    { id: 'connect', title: 'Connect an existing domain', detail: 'Bring a domain from another registrar or hosting company.', icon: <UploadCloud className="w-4 h-4" /> },
    { id: 'transfer', title: 'Transfer a domain to AVIO', detail: 'Move registrar management while keeping ownership in your name.', icon: <ArrowLeftRight className="w-4 h-4" /> },
  ];

  const detailTabs: Array<{ id: DomainDetailTab; label: string }> = [
    { id: 'overview', label: 'Overview' },
    { id: 'dns', label: 'DNS records' },
    { id: 'nameservers', label: 'Nameservers' },
    { id: 'ssl', label: 'SSL & security' },
    { id: 'activity', label: 'Activity' },
  ];

  return (
    <div className="flex flex-col gap-5">
      <Card padding="lg" className="overflow-hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-col gap-2 max-w-2xl">
            <div className="flex items-center gap-2 flex-wrap">
              <Badge tone="info" size="sm">DOMAIN WORKSPACE</Badge>
              <Badge tone="warning" size="sm">Provider setup pending</Badge>
            </div>
            <h3 className="text-lg sm:text-xl font-semibold text-[var(--portal-text)]">Domains, DNS and website connections.</h3>
            <p className="text-sm leading-relaxed text-[var(--portal-text-secondary)]">Register a new domain, connect one you already own, or manage DNS and SSL from one place. Your domain remains yours; AVIO manages the service.</p>
          </div>
          <div className="flex flex-col sm:flex-row sm:items-end gap-2">
            {isAdminPortal && <label className="flex flex-col gap-1 text-xs text-[var(--portal-text-secondary)]">Client account
              <select value={selectedClientId} onChange={(event) => { setSelectedClientId(event.target.value); setDomains([]); setWebsites([]); setSelectedDomainId(''); setConnectSiteId(''); setAction(null); setNotice(''); }} className="h-10 min-w-56 rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface)] px-3 text-sm text-[var(--portal-text)] outline-none focus:border-[var(--portal-accent)]">
                <option value="">Choose a client</option>
                {clients.map((client) => <option key={client.id} value={client.id}>{client.businessName}</option>)}
              </select>
            </label>}
            <Button variant="secondary" size="sm" leftIcon={<RefreshCw className="w-4 h-4" />} onClick={() => void loadDomains()} disabled={loading || (isAdminPortal && !selectedClientId)}>Refresh domains</Button>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {actions.map((item) => (
          <button key={item.id} type="button" onClick={() => { setAction(action === item.id ? null : item.id); setNotice(''); }} disabled={isAdminPortal && !selectedClientId}
            className={`text-left rounded-xl border p-4 transition-colors ${action === item.id ? 'border-[var(--portal-accent)] bg-[var(--portal-surface-subtle)]' : 'border-[var(--portal-border)] bg-[var(--portal-surface)] hover:border-[var(--portal-border-strong)]'}`}>
            <div className="flex items-center justify-between gap-3">
              <span className="w-9 h-9 rounded-lg bg-[var(--portal-surface-subtle)] flex items-center justify-center text-[var(--portal-text-secondary)]">{item.icon}</span>
              <ArrowRight className="w-4 h-4 text-[var(--portal-text-muted)]" />
            </div>
            <p className="mt-3 text-sm font-semibold text-[var(--portal-text)]">{item.title}</p>
            <p className="mt-1 text-xs leading-relaxed text-[var(--portal-text-secondary)]">{item.detail}</p>
          </button>
        ))}
      </div>

      {action && (
        <Card padding="lg" className="flex flex-col gap-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-wide text-[var(--portal-text-muted)]">Domain setup</p>
              <h4 className="mt-1 text-base font-semibold text-[var(--portal-text)]">{action === 'buy' ? 'Find a domain' : action === 'connect' ? 'Connect an existing domain' : 'Transfer a domain'}</h4>
            </div>
            <Button size="sm" variant="secondary" onClick={() => setAction(null)}>Close</Button>
          </div>

          {action === 'buy' && (
            <form onSubmit={submitBuySearch} className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-3">
              <label className="flex flex-col gap-1.5 text-xs text-[var(--portal-text-secondary)]">Domain name
                <input value={buyDomain} onChange={(event) => setBuyDomain(event.target.value)} placeholder="yourbusiness.co.za" className="h-11 rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface)] px-3 text-sm text-[var(--portal-text)] outline-none focus:border-[var(--portal-accent)]" required />
              </label>
              <div className="flex items-end"><Button type="submit" variant="primary" disabled={busy || !buyDomain.trim()} leftIcon={<Search className="w-4 h-4" />}>Check availability</Button></div>
            </form>
          )}

          {action === 'connect' && (
            <form onSubmit={submitConnect} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex flex-col gap-1.5 text-xs text-[var(--portal-text-secondary)]">Existing domain
                <input value={connectDomain} onChange={(event) => setConnectDomain(event.target.value)} placeholder="yourbusiness.co.za" className="h-11 rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface)] px-3 text-sm text-[var(--portal-text)] outline-none focus:border-[var(--portal-accent)]" required />
              </label>
              <label className="flex flex-col gap-1.5 text-xs text-[var(--portal-text-secondary)]">Website to connect
                <select value={connectSiteId} onChange={(event) => setConnectSiteId(event.target.value)} className="h-11 rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface)] px-3 text-sm text-[var(--portal-text)] outline-none focus:border-[var(--portal-accent)]" required>
                  <option value="">Choose a website</option>
                  {websites.map((website) => <option key={website.id} value={website.id}>{website.name}</option>)}
                </select>
              </label>
              <div className="sm:col-span-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs text-[var(--portal-text-muted)]">Connecting is not the same as transferring. Your current registrar remains unchanged. When DNS import is enabled, AVIO will scan your current records and ask you to review them before any nameserver switch; existing email records are not removed automatically.</p>
                <Button type="submit" variant="primary" disabled={busy || !connectDomain.trim() || !connectSiteId}>Start connection</Button>
              </div>
            </form>
          )}

          {action === 'transfer' && (
            <form onSubmit={submitTransferCheck} className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-3">
              <label className="flex flex-col gap-1.5 text-xs text-[var(--portal-text-secondary)]">Domain to transfer
                <input value={transferDomain} onChange={(event) => setTransferDomain(event.target.value)} placeholder="yourbusiness.co.za" className="h-11 rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface)] px-3 text-sm text-[var(--portal-text)] outline-none focus:border-[var(--portal-accent)]" required />
              </label>
              <div className="flex items-end"><Button type="submit" variant="secondary" disabled={busy || !transferDomain.trim()}>Check transfer readiness</Button></div>
              <p className="sm:col-span-2 text-xs text-[var(--portal-text-muted)]">The EPP authorisation code is not requested or collected yet. Registrar credentials and transfer safeguards must be enabled first.</p>
            </form>
          )}

          {notice && <div role="status" className="rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface-subtle)] px-3 py-2.5 text-xs text-[var(--portal-text-secondary)]">{notice}</div>}
        </Card>
      )}

      <Card padding="lg" className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div><h4 className="text-sm font-semibold text-[var(--portal-text)]">Your domains</h4><p className="mt-1 text-xs text-[var(--portal-text-secondary)]">Domains connected to your AVIO websites.</p></div>
          <Badge tone={domains.length ? 'success' : 'neutral'}>{domains.length} connected</Badge>
        </div>

        {isAdminPortal && !selectedClientId ? (
          <div className="py-10 text-center text-xs text-[var(--portal-text-muted)]">Choose a client account to view its websites and domains.</div>
        ) : loading ? (
          <div className="py-10 text-center text-xs text-[var(--portal-text-muted)]">Loading domain inventory…</div>
        ) : loadError ? (
          <div className="rounded-lg border border-amber-500/20 bg-amber-500/5 px-4 py-3 text-xs text-[var(--portal-text-secondary)]" role="alert">{loadError}</div>
        ) : domains.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--portal-border-strong)] p-7 flex flex-col items-center text-center gap-2">
            <Globe className="w-7 h-7 text-[var(--portal-text-muted)]" />
            <p className="text-sm font-semibold text-[var(--portal-text)]">No domains connected yet</p>
            <p className="max-w-lg text-xs leading-relaxed text-[var(--portal-text-secondary)]">You can buy a new domain, connect one from another registrar, or transfer it to AVIO. DNS and nameserver changes will only happen after ownership verification and your confirmation.</p>
            <Button size="sm" variant="primary" onClick={() => setAction('connect')} leftIcon={<UploadCloud className="w-4 h-4" />}>Connect an existing domain</Button>
          </div>
        ) : (
          <div className="flex flex-col divide-y divide-[var(--portal-border)]">
            {domains.map((domain) => (
              <button key={domain.id} type="button" onClick={() => { setSelectedDomainId(domain.id); setDetailTab('overview'); }}
                className={`w-full py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-left rounded-lg px-2 ${selectedDomain?.id === domain.id ? 'bg-[var(--portal-surface-subtle)]' : 'hover:bg-[var(--portal-surface-subtle)]'}`}>
                <div className="min-w-0 flex items-center gap-3">
                  <span className="w-9 h-9 rounded-lg bg-[var(--portal-surface-subtle)] flex items-center justify-center"><Globe className="w-4 h-4 text-[var(--portal-text-secondary)]" /></span>
                  <div className="min-w-0"><p className="text-sm font-semibold text-[var(--portal-text)] truncate">{domain.domain}</p><p className="text-[11px] text-[var(--portal-text-muted)] mt-0.5">{domain.siteName}</p></div>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <Badge tone={statusTone(domain.verificationStatus)}>{readableStatus(domain.verificationStatus)}</Badge>
                  <Badge tone={statusTone(domain.sslStatus)}>SSL {readableStatus(domain.sslStatus)}</Badge>
                </div>
              </button>
            ))}
          </div>
        )}
      </Card>

      {selectedDomain && (
        <Card padding="lg" className="flex flex-col gap-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div><p className="text-xs text-[var(--portal-text-muted)]">Selected domain</p><h4 className="mt-1 text-base font-semibold text-[var(--portal-text)]">{selectedDomain.domain}</h4><p className="mt-1 text-xs text-[var(--portal-text-secondary)]">Connected to {selectedDomain.siteName}</p></div>
            <Badge tone={statusTone(selectedDomain.verificationStatus)}>{readableStatus(selectedDomain.verificationStatus)}</Badge>
          </div>
          <div className="flex items-center gap-1 border-b border-[var(--portal-border)] overflow-x-auto">
            {detailTabs.map((item) => <button key={item.id} type="button" onClick={() => setDetailTab(item.id)} className={`px-3 py-2.5 text-xs font-semibold whitespace-nowrap border-b-2 ${detailTab === item.id ? 'border-[var(--portal-accent)] text-[var(--portal-text)]' : 'border-transparent text-[var(--portal-text-muted)] hover:text-[var(--portal-text)]'}`}>{item.label}</button>)}
          </div>

          {detailTab === 'overview' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="rounded-xl border border-[var(--portal-border)] p-4"><p className="text-[11px] text-[var(--portal-text-muted)]">Website</p><p className="mt-1 text-sm font-semibold text-[var(--portal-text)]">{selectedDomain.siteName}</p></div>
              <div className="rounded-xl border border-[var(--portal-border)] p-4"><p className="text-[11px] text-[var(--portal-text-muted)]">Ownership verification</p><p className="mt-1 text-sm font-semibold text-[var(--portal-text)]">{readableStatus(selectedDomain.verificationStatus)}</p></div>
              <div className="rounded-xl border border-[var(--portal-border)] p-4"><p className="text-[11px] text-[var(--portal-text-muted)]">SSL certificate</p><p className="mt-1 text-sm font-semibold text-[var(--portal-text)]">{readableStatus(selectedDomain.sslStatus)}</p></div>
            </div>
          )}

          {detailTab === 'dns' && (
            <div className="rounded-xl border border-dashed border-[var(--portal-border-strong)] p-6 flex flex-col items-center text-center gap-2">
              <Server className="w-6 h-6 text-[var(--portal-text-muted)]" />
              <p className="text-sm font-semibold text-[var(--portal-text)]">DNS records</p>
              <p className="max-w-lg text-xs text-[var(--portal-text-secondary)]">A, AAAA, CNAME, MX, TXT, CAA and other supported records will be editable here once AVIO-managed Cloudflare DNS is connected.</p>
              <Button size="sm" variant="secondary" disabled leftIcon={<Plus className="w-4 h-4" />}>Add DNS record</Button>
              <p className="text-[10px] text-[var(--portal-text-muted)]">No DNS changes can be made from this workspace yet.</p>
            </div>
          )}

          {detailTab === 'nameservers' && (
            <div className="rounded-xl border border-[var(--portal-border)] p-5 flex flex-col gap-3">
              <div className="flex items-center gap-2"><Globe className="w-4 h-4 text-[var(--portal-text-secondary)]" /><p className="text-sm font-semibold text-[var(--portal-text)]">Nameserver configuration</p></div>
              <p className="text-xs leading-relaxed text-[var(--portal-text-secondary)]">AVIO will show the exact nameservers assigned by Cloudflare after a DNS zone is created. You can copy them and update them at your registrar. AVIO will never silently change nameservers.</p>
              <Badge tone="warning">No managed DNS zone connected</Badge>
            </div>
          )}

          {detailTab === 'ssl' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="rounded-xl border border-[var(--portal-border)] p-4 flex items-start gap-3"><ShieldCheck className="w-5 h-5 text-[var(--portal-text-secondary)]" /><div><p className="text-xs font-semibold text-[var(--portal-text)]">Ownership verification</p><p className="mt-1 text-xs text-[var(--portal-text-secondary)]">{readableStatus(selectedDomain.verificationStatus)}</p></div></div>
              <div className="rounded-xl border border-[var(--portal-border)] p-4 flex items-start gap-3"><LockKeyhole className="w-5 h-5 text-[var(--portal-text-secondary)]" /><div><p className="text-xs font-semibold text-[var(--portal-text)]">TLS / SSL</p><p className="mt-1 text-xs text-[var(--portal-text-secondary)]">{readableStatus(selectedDomain.sslStatus)}</p></div></div>
            </div>
          )}

          {detailTab === 'activity' && (
            <div className="rounded-xl border border-dashed border-[var(--portal-border-strong)] p-6 flex flex-col items-center text-center gap-2">
              <Clock3 className="w-6 h-6 text-[var(--portal-text-muted)]" />
              <p className="text-sm font-semibold text-[var(--portal-text)]">Domain activity</p>
              <p className="text-xs text-[var(--portal-text-secondary)]">Registration, transfers, DNS edits, nameserver changes and SSL events will be recorded here.</p>
            </div>
          )}
        </Card>
      )}

      <Card padding="md" className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="flex items-start gap-3"><ShieldCheck className="w-4 h-4 mt-0.5 text-emerald-600 shrink-0" /><div><p className="text-xs font-semibold text-[var(--portal-text)]">Client-owned domains</p><p className="mt-1 text-[11px] text-[var(--portal-text-secondary)]">Registration and renewal ownership remains with the client.</p></div></div>
        <div className="flex items-start gap-3"><Cloud className="w-4 h-4 mt-0.5 text-[var(--portal-text-secondary)] shrink-0" /><div><p className="text-xs font-semibold text-[var(--portal-text)]">Managed DNS</p><p className="mt-1 text-[11px] text-[var(--portal-text-secondary)]">DNS editing is available only when AVIO controls the authoritative zone.</p></div></div>
        <div className="flex items-start gap-3"><CheckCircle2 className="w-4 h-4 mt-0.5 text-[var(--portal-text-secondary)] shrink-0" /><div><p className="text-xs font-semibold text-[var(--portal-text)]">Safe domain changes</p><p className="mt-1 text-[11px] text-[var(--portal-text-secondary)]">Ownership checks and change previews come before DNS or nameserver updates.</p></div></div>
      </Card>

      <p className="text-[10px] leading-relaxed text-[var(--portal-text-muted)]">Registrar integration: HOSTAFRICA Domain Reseller is the current candidate, pending technical confirmation and credentials. DNS and customer-site hosting are planned around Cloudflare. No domain availability lookup, purchase, transfer or DNS mutation is active in this release.</p>
    </div>
  );
}
