import React, { useEffect, useMemo, useState } from 'react';
import { Badge, Button, Card } from '../../components/portal-ui';
import { useRouter } from '../../router/RouterContext';
import { supabase } from '../../lib/supabase';
import {
  ArrowLeftRight, ArrowRight, CheckCircle2, Clock3, Cloud,
  Globe, LockKeyhole, Pencil, Plus, RefreshCw, Search, Server, ShieldCheck,
  Trash2, UploadCloud,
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
type DnsRecord = { id: string; type: string; name: string; content: string; ttl: number; proxied: boolean; priority?: number };
type DnsScanRecord = DnsRecord;
type DnsDraft = { id?: string; type: 'A' | 'AAAA' | 'CNAME' | 'MX' | 'TXT'; name: string; content: string; ttl: string; proxied: boolean; priority: string };
type DomainVerificationChallenge = { domainId: string; challenge: { type: string; name: string; value: string } };
type DomainProviderStatus = { dnsReady: boolean; registrarConfigured: boolean; registrarReady: boolean };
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
  const { navigate, getSearchParam } = useRouter();
  const requestedSiteId = getSearchParam('siteId') || '';
  const requestedClientId = getSearchParam('clientId') || '';
  const requestedDomainId = getSearchParam('domainId') || '';
  const requestedAction = getSearchParam('action') || '';
  const isAdminPortal = typeof window !== 'undefined' && window.location.pathname.startsWith('/admin/');
  const [clients, setClients] = useState<ClientOption[]>([]);
  const [selectedClientId, setSelectedClientId] = useState(requestedClientId);
  const [domains, setDomains] = useState<DomainRecord[]>([]);
  const [websites, setWebsites] = useState<WebsiteOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [selectedDomainId, setSelectedDomainId] = useState(requestedDomainId);
  const [detailTab, setDetailTab] = useState<DomainDetailTab>('overview');
  const [action, setAction] = useState<DomainAction>(requestedAction === 'connect' ? 'connect' : null);
  const [buyDomain, setBuyDomain] = useState('');
  const [connectDomain, setConnectDomain] = useState('');
  const [connectSiteId, setConnectSiteId] = useState(requestedSiteId);
  const [transferDomain, setTransferDomain] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [connectChallenge, setConnectChallenge] = useState<DomainVerificationChallenge | null>(null);
  const [verificationNameservers, setVerificationNameservers] = useState<string[]>([]);
  const [providerStatus, setProviderStatus] = useState<DomainProviderStatus>({ dnsReady: false, registrarConfigured: false, registrarReady: false });
  const [dnsRecords, setDnsRecords] = useState<DnsRecord[]>([]);
  const [dnsLoading, setDnsLoading] = useState(false);
  const [dnsError, setDnsError] = useState('');
  const [dnsNotice, setDnsNotice] = useState('');
  const [dnsSaving, setDnsSaving] = useState(false);
  const [dnsRefresh, setDnsRefresh] = useState(0);
  const [dnsScanRecords, setDnsScanRecords] = useState<DnsScanRecord[]>([]);
  const [dnsScanSelected, setDnsScanSelected] = useState<string[]>([]);
  const [dnsEditor, setDnsEditor] = useState<DnsDraft | null>(null);
  const [nameservers, setNameservers] = useState<string[]>([]);
  const [nameserverStatus, setNameserverStatus] = useState('');
  const [nameserverError, setNameserverError] = useState('');

  const selectedDomain = useMemo(() => {
    const explicitSelection = domains.find((domain) => domain.id === selectedDomainId);
    if (explicitSelection) return explicitSelection;
    if (requestedSiteId) return domains.find((domain) => domain.siteId === requestedSiteId) || null;
    return domains[0] || null;
  }, [domains, selectedDomainId, requestedSiteId]);
  const canManageDns = Boolean(providerStatus.dnsReady && selectedDomain?.verificationStatus === 'verified');

  const loadDomains = async (preferredDomainId?: string) => {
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
      const nextDomains = result.domains || [];
      const nextWebsites = result.websites || [];
      setDomains(nextDomains);
      setWebsites(nextWebsites);
      setSelectedDomainId((current) => {
        if (preferredDomainId && nextDomains.some((item) => item.id === preferredDomainId)) return preferredDomainId;
        if (current && nextDomains.some((item) => item.id === current)) return current;
        const requestedDomain = nextDomains.find((item) => item.id === requestedDomainId);
        if (requestedDomain) return requestedDomain.id;
        const requestedSiteDomain = nextDomains.find((item) => item.siteId === requestedSiteId);
        if (requestedSiteDomain) return requestedSiteDomain.id;
        return requestedSiteId ? '' : nextDomains[0]?.id || '';
      });
      setConnectSiteId((current) => nextWebsites.some((item) => item.id === current)
        ? current
        : nextWebsites.find((item) => item.id === requestedSiteId)?.id
          || nextWebsites[0]?.id
          || '');
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Unable to load your domains.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    void domainRequest<DomainProviderStatus>('/domains/status')
      .then((status) => { if (active) setProviderStatus(status); })
      .catch(() => { if (active) setProviderStatus({ dnsReady: false, registrarConfigured: false, registrarReady: false }); });
    return () => { active = false; };
  }, []);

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
            setSelectedClientId((current) => current || (result.clients.some((client) => client.id === requestedClientId) ? requestedClientId : result.clients[0].id));
          }
        } else {
          const result = await domainRequest<{ domains: DomainRecord[]; websites: WebsiteOption[] }>('/domains');
          if (!active) return;
          const nextDomains = result.domains || [];
          const nextWebsites = result.websites || [];
          setDomains(nextDomains);
          setWebsites(nextWebsites);
          setSelectedDomainId((current) => {
            if (current && nextDomains.some((item) => item.id === current)) return current;
            const requestedDomain = nextDomains.find((item) => item.id === requestedDomainId);
            if (requestedDomain) return requestedDomain.id;
            const requestedSiteDomain = nextDomains.find((item) => item.siteId === requestedSiteId);
            if (requestedSiteDomain) return requestedSiteDomain.id;
            return requestedSiteId ? '' : nextDomains[0]?.id || '';
          });
          setConnectSiteId((current) => nextWebsites.some((item) => item.id === current)
            ? current
            : nextWebsites.find((item) => item.id === requestedSiteId)?.id
              || nextWebsites[0]?.id
              || '');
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
        const nextDomains = result.domains || [];
        const nextWebsites = result.websites || [];
        setDomains(nextDomains);
        setWebsites(nextWebsites);
        setSelectedDomainId(() => nextDomains.find((item) => item.id === requestedDomainId)?.id
          || nextDomains.find((item) => item.siteId === requestedSiteId)?.id
          || nextDomains[0]?.id
          || '');
        setConnectSiteId(() => nextWebsites.find((item) => item.id === requestedSiteId)?.id
          || nextWebsites[0]?.id
          || '');
      } catch (error) {
        if (active) setLoadError(error instanceof Error ? error.message : 'Unable to load this client’s domains.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => { active = false; };
  }, [isAdminPortal, selectedClientId]);

  useEffect(() => {
    let active = true;
    if (!selectedDomain || detailTab !== 'dns') return () => { active = false; };
    setDnsError('');
    setDnsNotice('');
    setDnsRecords([]);
    setDnsScanRecords([]);
    setDnsScanSelected([]);
    setDnsEditor(null);
    if (!providerStatus.dnsReady || selectedDomain.verificationStatus !== 'verified') {
      setDnsLoading(false);
      setDnsError(!providerStatus.dnsReady
        ? 'Managed DNS is not enabled for this account yet. You can still view the domain and its ownership status.'
        : 'Verify domain ownership first. AVIO only opens DNS controls after a managed DNS zone has been created.');
      return () => { active = false; };
    }
    setDnsLoading(true);
    void Promise.all([
      domainRequest<{ records: DnsRecord[] }>(`/domains/${encodeURIComponent(selectedDomain.id)}/dns-records`),
      domainRequest<{ records: DnsScanRecord[] }>(`/domains/${encodeURIComponent(selectedDomain.id)}/dns-scan`).catch(() => ({ records: [] })),
    ])
      .then(([result, scan]) => {
        if (active) {
          setDnsRecords(result.records || []);
          setDnsScanRecords(scan.records || []);
          setDnsScanSelected([]);
        }
      })
      .catch((error) => { if (active) { setDnsRecords([]); setDnsError(error instanceof Error ? error.message : 'Unable to load DNS records.'); } })
      .finally(() => { if (active) setDnsLoading(false); });
    return () => { active = false; };
  }, [selectedDomain?.id, selectedDomain?.verificationStatus, detailTab, dnsRefresh, providerStatus.dnsReady]);

  useEffect(() => {
    let active = true;
    if (!selectedDomain || detailTab !== 'nameservers') return () => { active = false; };
    setNameserverError('');
    setNameservers([]);
    setNameserverStatus('');
    if (!providerStatus.dnsReady || selectedDomain.verificationStatus !== 'verified') {
      setNameserverError(!providerStatus.dnsReady
        ? 'Managed DNS is not enabled for this account yet.'
        : 'Verify domain ownership first to receive the assigned managed DNS nameservers.');
      return () => { active = false; };
    }
    void domainRequest<{ nameservers: string[]; status: string }>(`/domains/${encodeURIComponent(selectedDomain.id)}/nameservers`)
      .then((result) => { if (active) { setNameservers(result.nameservers || []); setNameserverStatus(result.status || ''); } })
      .catch((error) => { if (active) { setNameservers([]); setNameserverStatus(''); setNameserverError(error instanceof Error ? error.message : 'Unable to load nameservers.'); } });
    return () => { active = false; };
  }, [selectedDomain?.id, selectedDomain?.verificationStatus, detailTab, providerStatus.dnsReady]);

  const saveDnsRecord = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedDomain || !dnsEditor) return;
    setDnsSaving(true);
    setDnsError('');
    setDnsNotice('');
    try {
      const ttl = Number(dnsEditor.ttl || 1);
      if (!Number.isInteger(ttl) || (ttl !== 1 && (ttl < 60 || ttl > 86400))) {
        setDnsError('TTL must be Automatic (1) or between 60 and 86,400 seconds.');
        setDnsSaving(false);
        return;
      }
      const body = {
        type: dnsEditor.type,
        name: dnsEditor.name,
        content: dnsEditor.content,
        ttl,
        proxied: dnsEditor.proxied,
        ...(dnsEditor.type === 'MX' ? { priority: Number(dnsEditor.priority) } : {}),
      };
      const result = await domainRequest<{ record: DnsRecord }>(
        `/domains/${encodeURIComponent(selectedDomain.id)}/dns-records${dnsEditor.id ? '/' + encodeURIComponent(dnsEditor.id) : ''}`,
        { method: dnsEditor.id ? 'PATCH' : 'POST', body: JSON.stringify(body) },
      );
      setDnsRecords((current) => dnsEditor.id
        ? current.map((record) => record.id === result.record.id ? result.record : record)
        : [...current, result.record]);
      setDnsEditor(null);
      setDnsNotice(dnsEditor.id ? 'DNS record updated.' : 'DNS record created.');
    } catch (error) {
      setDnsError(error instanceof Error ? error.message : 'Unable to save this DNS record.');
    } finally {
      setDnsSaving(false);
    }
  };

  const importScannedDnsRecords = async () => {
    if (!selectedDomain || !dnsScanSelected.length) return;
    setDnsSaving(true);
    setDnsError('');
    setDnsNotice('');
    try {
      const result = await domainRequest<{ imported: number }>(
        `/domains/${encodeURIComponent(selectedDomain.id)}/dns-scan/import`,
        { method: 'POST', body: JSON.stringify({ acceptIds: dnsScanSelected }) },
      );
      setDnsNotice(`Imported ${result.imported} DNS record(s). Review the active records before changing nameservers.`);
      setDnsScanRecords((current) => current.filter((record) => !dnsScanSelected.includes(record.id)));
      setDnsScanSelected([]);
      setDnsRefresh((current) => current + 1);
    } catch (error) {
      setDnsError(error instanceof Error ? error.message : 'Unable to import the selected DNS records.');
    } finally {
      setDnsSaving(false);
    }
  };

  const deleteDnsRecord = async (record: DnsRecord) => {
    const impact = ['MX', 'TXT'].includes(record.type)
      ? ' This may interrupt email delivery or domain verification.'
      : ' This may interrupt website or service routing.';
    if (!selectedDomain || !window.confirm(`Delete the ${record.type} record for ${record.name}?${impact} This change is immediate. Continue?`)) return;
    setDnsSaving(true);
    setDnsError('');
    setDnsNotice('');
    try {
      await domainRequest(`/domains/${encodeURIComponent(selectedDomain.id)}/dns-records/${encodeURIComponent(record.id)}`, { method: 'DELETE' });
      setDnsRecords((current) => current.filter((item) => item.id !== record.id));
      setDnsNotice('DNS record deleted.');
    } catch (error) {
      setDnsError(error instanceof Error ? error.message : 'Unable to delete this DNS record.');
    } finally {
      setDnsSaving(false);
    }
  };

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
      const result = await domainRequest<{ message?: string; domainId?: string; challenge?: DomainVerificationChallenge['challenge'] }>('/domains/connect', {
        method: 'POST',
        body: JSON.stringify({ domain: connectDomain, siteId: connectSiteId, clientId: isAdminPortal ? selectedClientId : undefined }),
      });
      setNotice(result.message || 'Domain connection started.');
      if (result.domainId && result.challenge) {
        setConnectChallenge({ domainId: result.domainId, challenge: result.challenge });
        setDetailTab('overview');
        const params = new URLSearchParams({ siteId: connectSiteId, domainId: result.domainId });
        if (isAdminPortal && selectedClientId) params.set('clientId', selectedClientId);
        navigate((isAdminPortal ? '/admin/domains?' : '/portal/domains?') + params.toString());
      }
      await loadDomains(result.domainId);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Domain connection is not available yet.');
    } finally {
      setBusy(false);
    }
  };

  const verifyConnectedDomain = async () => {
    if (!connectChallenge) return;
    setBusy(true);
    setNotice('');
    try {
      const result = await domainRequest<{ message?: string; nameservers?: string[] }>(
        `/domains/${encodeURIComponent(connectChallenge.domainId)}/verify`,
        { method: 'POST' },
      );
      setVerificationNameservers(result.nameservers || []);
      setNotice(result.message || 'Domain ownership verified.');
      setConnectChallenge(null);
      await loadDomains();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Domain ownership could not be verified yet.');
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

  const actions: Array<{ id: Exclude<DomainAction, null>; title: string; detail: string; icon: React.ReactNode; disabled: boolean }> = [
    { id: 'buy', title: 'Find a new domain', detail: providerStatus.registrarReady ? 'Search availability and compare registration pricing.' : 'Registrar integration is not configured yet.', icon: <Search className="w-4 h-4" />, disabled: !providerStatus.registrarReady },
    { id: 'connect', title: 'Connect an existing domain', detail: providerStatus.dnsReady ? 'Bring a domain from another registrar or hosting company.' : 'Managed DNS provider setup is required first.', icon: <UploadCloud className="w-4 h-4" />, disabled: !providerStatus.dnsReady },
    { id: 'transfer', title: 'Transfer a domain to AVIO', detail: providerStatus.registrarReady ? 'Move registrar management while keeping ownership in your name.' : 'Registrar transfer integration is not ready yet.', icon: <ArrowLeftRight className="w-4 h-4" />, disabled: !providerStatus.registrarReady },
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
              <Badge tone={providerStatus.dnsReady ? "success" : "warning"} size="sm">{providerStatus.dnsReady ? "DNS provider ready" : "DNS setup pending"}</Badge><Badge tone={providerStatus.registrarReady ? "success" : "warning"} size="sm">{providerStatus.registrarReady ? "Registrar ready" : "Registrar integration pending"}</Badge>
            </div>
            <h3 className="text-lg sm:text-xl font-semibold text-[var(--portal-text)]">Domains, DNS and website connections.</h3>
            <p className="text-sm leading-relaxed text-[var(--portal-text-secondary)]">Manage connected domains, DNS and SSL from one place. Domain registration and transfers unlock once the reseller integration is configured.</p>
          </div>
          <div className="flex flex-col sm:flex-row sm:items-end gap-2">
            {isAdminPortal && <label className="flex flex-col gap-1 text-xs text-[var(--portal-text-secondary)]">Client account
              <select value={selectedClientId} onChange={(event) => { setSelectedClientId(event.target.value); setDomains([]); setWebsites([]); setSelectedDomainId(''); setConnectSiteId(''); setAction(null); setNotice(''); setConnectChallenge(null); setVerificationNameservers([]); }} className="h-10 min-w-56 rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface)] px-3 text-sm text-[var(--portal-text)] outline-none focus:border-[var(--portal-accent)]">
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
          <button key={item.id} type="button" onClick={() => { setAction(action === item.id ? null : item.id); setNotice(''); setConnectChallenge(null); }} disabled={(isAdminPortal && !selectedClientId) || item.disabled}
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
              <div className="flex items-end"><Button type="submit" variant="primary" disabled={busy || !buyDomain.trim() || !providerStatus.registrarReady} leftIcon={<Search className="w-4 h-4" />}>Check availability</Button></div>
            </form>
          )}

          {action === 'connect' && (
            <>
            {!providerStatus.dnsReady && <p role="status" className="rounded-lg border border-amber-500/25 bg-amber-500/5 p-3 text-xs text-[var(--portal-text-secondary)]">Domain connection is not available yet because AVIO's managed DNS provider is not configured. No DNS or nameserver changes will be made.</p>}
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
                <p className="text-xs text-[var(--portal-text-muted)]">Connecting does not transfer ownership or change your registrar. After TXT ownership verification, AVIO creates a managed DNS zone. Add the records your website and email need before you manually switch nameservers.</p>
                <Button type="submit" variant="primary" disabled={busy || !connectDomain.trim() || !connectSiteId || !providerStatus.dnsReady}>Start connection</Button>
              </div>
            </form>
            {connectChallenge && (
              <div className="rounded-xl border border-[var(--portal-border)] bg-[var(--portal-surface-subtle)] p-4 flex flex-col gap-3">
                <div><p className="text-sm font-semibold text-[var(--portal-text)]">Verify domain ownership</p><p className="mt-1 text-xs text-[var(--portal-text-secondary)]">Add this TXT record at your current DNS provider. AVIO will not change your nameservers during verification.</p></div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-lg border border-[var(--portal-border)] p-3"><p className="text-[10px] text-[var(--portal-text-muted)]">Record type</p><p className="mt-1 text-xs font-semibold">{connectChallenge.challenge.type}</p></div>
                  <div className="rounded-lg border border-[var(--portal-border)] p-3"><p className="text-[10px] text-[var(--portal-text-muted)]">Host / name</p><div className="mt-1 flex items-center justify-between gap-2"><code className="break-all text-xs">{connectChallenge.challenge.name}</code><button type="button" className="text-xs text-[var(--portal-accent)]" onClick={() => void navigator.clipboard?.writeText(connectChallenge.challenge.name)}>Copy</button></div></div>
                  <div className="sm:col-span-2 rounded-lg border border-[var(--portal-border)] p-3"><p className="text-[10px] text-[var(--portal-text-muted)]">TXT value</p><div className="mt-1 flex items-center justify-between gap-2"><code className="break-all text-xs">{connectChallenge.challenge.value}</code><button type="button" className="text-xs text-[var(--portal-accent)]" onClick={() => void navigator.clipboard?.writeText(connectChallenge.challenge.value)}>Copy</button></div></div>
                </div>
                <div><Button size="sm" disabled={busy} onClick={() => void verifyConnectedDomain()}>{busy ? 'Checking…' : 'Verify ownership'}</Button></div>
              </div>
            )}
            {verificationNameservers.length > 0 && <div className="rounded-xl border border-[var(--portal-border)] p-4"><p className="text-sm font-semibold text-[var(--portal-text)]">Managed DNS nameservers</p><p className="mt-1 text-xs text-[var(--portal-text-secondary)]">Copy these to your registrar only after confirming your required website and email DNS records are present.</p>{verificationNameservers.map((server) => <div key={server} className="mt-2 flex items-center justify-between gap-2"><code className="text-xs">{server}</code><button type="button" className="text-xs text-[var(--portal-accent)]" onClick={() => void navigator.clipboard?.writeText(server)}>Copy</button></div>)}</div>}
            </>
          )}

          {action === 'transfer' && (
            <form onSubmit={submitTransferCheck} className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-3">
              <label className="flex flex-col gap-1.5 text-xs text-[var(--portal-text-secondary)]">Domain to transfer
                <input value={transferDomain} onChange={(event) => setTransferDomain(event.target.value)} placeholder="yourbusiness.co.za" className="h-11 rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface)] px-3 text-sm text-[var(--portal-text)] outline-none focus:border-[var(--portal-accent)]" required />
              </label>
              <div className="flex items-end"><Button type="submit" variant="secondary" disabled={busy || !transferDomain.trim() || !providerStatus.registrarReady}>Check transfer readiness</Button></div>
              <p className="sm:col-span-2 text-xs text-[var(--portal-text-muted)]">The EPP authorisation code is not requested or collected yet. Registrar credentials and transfer safeguards must be enabled first.</p>
            </form>
          )}

          {notice && <div role="status" className="rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface-subtle)] px-3 py-2.5 text-xs text-[var(--portal-text-secondary)]">{notice}</div>}
        </Card>
      )}

      <Card padding="lg" className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div><h4 className="text-sm font-semibold text-[var(--portal-text)]">Your domains</h4><p className="mt-1 text-xs text-[var(--portal-text-secondary)]">Domains connected to your AVIO websites.</p></div>
          <Badge tone={domains.length ? 'success' : 'neutral'}>{domains.length} domain{domains.length === 1 ? '' : 's'}</Badge>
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
            <p className="max-w-lg text-xs leading-relaxed text-[var(--portal-text-secondary)]">Connect an existing domain to one of your websites. Domain purchases and registrar transfers are not available yet. Ownership must be verified before AVIO can manage DNS.</p>
            <Button size="sm" variant="primary" onClick={() => setAction('connect')} leftIcon={<UploadCloud className="w-4 h-4" />}>Connect an existing domain</Button>
          </div>
        ) : (
          <div className="flex flex-col divide-y divide-[var(--portal-border)]">
            {domains.map((domain) => (
              <button key={domain.id} type="button" onClick={() => {
                setSelectedDomainId(domain.id);
                setDetailTab('overview');
                const params = new URLSearchParams({ siteId: domain.siteId, domainId: domain.id });
                if (isAdminPortal && selectedClientId) params.set('clientId', selectedClientId);
                navigate((isAdminPortal ? '/admin/domains?' : '/portal/domains?') + params.toString());
              }}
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
            <div className="flex items-center gap-2 flex-wrap">
              <Badge tone={statusTone(selectedDomain.verificationStatus)}>{readableStatus(selectedDomain.verificationStatus)}</Badge>
              <Button size="sm" variant="secondary" onClick={() => navigate('/portal/website/studio?siteId=' + encodeURIComponent(selectedDomain.siteId))}>Open website</Button>
            </div>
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
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div><p className="text-sm font-semibold text-[var(--portal-text)]">DNS records</p><p className="text-xs text-[var(--portal-text-secondary)]">Manage the records for {selectedDomain?.domain || 'this domain'}.</p></div>
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="secondary" disabled={dnsLoading || dnsSaving} leftIcon={<RefreshCw className="w-3.5 h-3.5" />} onClick={() => setDnsRefresh((current) => current + 1)}>Refresh</Button>
                  <Button size="sm" disabled={dnsLoading || dnsSaving || !selectedDomain || !canManageDns} leftIcon={<Plus className="w-4 h-4" />} onClick={() => setDnsEditor({ type: 'A', name: '@', content: '', ttl: '1', proxied: false, priority: '10' })}>Add DNS record</Button>
                </div>
              </div>
              {!canManageDns && <div className="rounded-lg border border-amber-500/25 bg-amber-500/5 p-3 text-xs text-[var(--portal-text-secondary)]">{!providerStatus.dnsReady ? 'DNS editing is not enabled for this account yet. Contact AVIO if you need help connecting your domain.' : 'Complete domain ownership verification before managing DNS records.'}</div>}
              {dnsError && <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/5 p-3 text-xs text-red-600">{dnsError}</p>}
              {dnsNotice && <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-xs text-emerald-700">{dnsNotice}</p>}
              {dnsLoading ? <p className="py-8 text-center text-xs text-[var(--portal-text-secondary)]">Loading DNS records…</p> : (
                <div className="overflow-x-auto rounded-xl border border-[var(--portal-border)]">
                  <table className="w-full min-w-[620px] text-left text-xs">
                    <thead className="bg-[var(--portal-surface)] text-[var(--portal-text-secondary)]"><tr><th className="p-3">Type</th><th className="p-3">Name</th><th className="p-3">Content</th><th className="p-3">TTL</th><th className="p-3">Proxy</th><th className="p-3">Actions</th></tr></thead>
                    <tbody>{dnsRecords.map((record) => <tr key={record.id} className="border-t border-[var(--portal-border)]">
                      <td className="p-3 font-semibold">{record.type}</td><td className="p-3">{record.name}</td><td className="p-3 max-w-[260px] truncate">{record.content}</td><td className="p-3">{record.ttl === 1 ? 'Auto' : record.ttl + 's'}</td><td className="p-3">{record.proxied ? 'On' : 'Off'}</td>
                      <td className="p-3">{['A', 'AAAA', 'CNAME', 'MX', 'TXT'].includes(record.type) ? <div className="flex gap-2"><button type="button" aria-label={`Edit ${record.name} ${record.type} record`} disabled={dnsSaving} className="rounded-md border border-[var(--portal-border)] p-2" onClick={() => setDnsEditor({ id: record.id, type: record.type as DnsDraft['type'], name: record.name, content: record.content, ttl: String(record.ttl), proxied: record.proxied, priority: String(record.priority ?? 10) })}><Pencil className="h-3.5 w-3.5" /></button><button type="button" aria-label={`Delete ${record.name} ${record.type} record`} disabled={dnsSaving} className="rounded-md border border-[var(--portal-border)] p-2 text-red-600" onClick={() => void deleteDnsRecord(record)}><Trash2 className="h-3.5 w-3.5" /></button></div> : <span className="text-[10px] text-[var(--portal-text-muted)]">Read only</span>}</td>
                    </tr>)}</tbody>
                  </table>
                  {!dnsRecords.length && <p className="p-6 text-center text-xs text-[var(--portal-text-secondary)]">No DNS records found for this domain.</p>}
                </div>
              )}
              {dnsScanRecords.length > 0 && <div className="rounded-xl border border-[var(--portal-border)] p-4 flex flex-col gap-3">
                <div><p className="text-sm font-semibold text-[var(--portal-text)]">Discovered DNS records</p><p className="mt-1 text-xs text-[var(--portal-text-secondary)]">Review records found during the DNS scan. Keep mail-related MX and TXT records if you use domain email. Only selected records will be imported.</p></div>
                <div className="flex flex-col gap-2">{dnsScanRecords.map((record) => <label key={record.id} className="flex items-start gap-2 rounded-lg border border-[var(--portal-border)] p-3 text-xs"><input type="checkbox" aria-label={`Import ${record.name} ${record.type} record`} checked={dnsScanSelected.includes(record.id)} disabled={dnsSaving} onChange={(event) => setDnsScanSelected((current) => event.target.checked ? [...current, record.id] : current.filter((id) => id !== record.id))} /><span className="min-w-0 flex-1"><strong>{record.type}</strong> · {record.name}<span className="mt-1 block break-all text-[var(--portal-text-secondary)]">{record.content}</span></span></label>)}</div>
                <div className="flex justify-end"><Button size="sm" disabled={dnsSaving || !dnsScanSelected.length || !canManageDns} onClick={() => void importScannedDnsRecords()}>{dnsSaving ? 'Importing…' : `Import selected (${dnsScanSelected.length})`}</Button></div>
              </div>}
              {dnsEditor && <form onSubmit={saveDnsRecord} className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-[var(--portal-border)] p-4">
                <div className="sm:col-span-2 flex items-center justify-between"><p className="text-sm font-semibold">{dnsEditor.id ? 'Edit DNS record' : 'New DNS record'}</p><button type="button" className="text-xs text-[var(--portal-text-secondary)]" onClick={() => setDnsEditor(null)}>Cancel</button></div>
                <label className="flex flex-col gap-1 text-xs">Type<select value={dnsEditor.type} onChange={(event) => setDnsEditor((current) => current ? { ...current, type: event.target.value as DnsDraft['type'] } : current)} className="h-10 rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface)] px-3"><option>A</option><option>AAAA</option><option>CNAME</option><option>MX</option><option>TXT</option></select></label>
                <label className="flex flex-col gap-1 text-xs">Name<input required value={dnsEditor.name} onChange={(event) => setDnsEditor((current) => current ? { ...current, name: event.target.value } : current)} placeholder="@ or www" className="h-10 rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface)] px-3" /></label>
                <label className="sm:col-span-2 flex flex-col gap-1 text-xs">Content / value<input required value={dnsEditor.content} onChange={(event) => setDnsEditor((current) => current ? { ...current, content: event.target.value } : current)} placeholder={dnsEditor.type === 'A' ? '192.0.2.1' : dnsEditor.type === 'AAAA' ? '2001:db8::1' : dnsEditor.type === 'TXT' ? 'Verification or SPF value' : 'target.example.com'} className="h-10 rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface)] px-3" /></label>
                <label className="flex flex-col gap-1 text-xs">TTL (1 = automatic; otherwise 60–86,400)<input type="number" min="1" max="86400" value={dnsEditor.ttl} onChange={(event) => setDnsEditor((current) => current ? { ...current, ttl: event.target.value } : current)} className="h-10 rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface)] px-3" /></label>
                {dnsEditor.type === 'MX' && <label className="flex flex-col gap-1 text-xs">Priority<input type="number" min="0" max="65535" value={dnsEditor.priority} onChange={(event) => setDnsEditor((current) => current ? { ...current, priority: event.target.value } : current)} className="h-10 rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface)] px-3" /></label>}
                {['A', 'AAAA', 'CNAME'].includes(dnsEditor.type) && <label className="flex items-center gap-2 text-xs sm:col-span-2"><input type="checkbox" checked={dnsEditor.proxied} onChange={(event) => setDnsEditor((current) => current ? { ...current, proxied: event.target.checked } : current)} /> Proxy through Cloudflare</label>}
                <div className="sm:col-span-2 flex justify-end"><Button type="submit" disabled={dnsSaving || !canManageDns}>{dnsSaving ? 'Saving…' : dnsEditor.id ? 'Save changes' : 'Create record'}</Button></div>
              </form>}
            </div>
          )}

          {detailTab === 'nameservers' && (
            <div className="rounded-xl border border-[var(--portal-border)] p-5 flex flex-col gap-3">
              <div className="flex items-center gap-2"><Globe className="w-4 h-4 text-[var(--portal-text-secondary)]" /><p className="text-sm font-semibold text-[var(--portal-text)]">Nameserver configuration</p></div>
              <p className="text-xs leading-relaxed text-[var(--portal-text-secondary)]">Copy these assigned nameservers into your registrar. AVIO will not silently change registrar nameservers.</p>
              {!canManageDns && <p role="status" className="rounded-lg border border-amber-500/25 bg-amber-500/5 p-3 text-xs text-[var(--portal-text-secondary)]">{!providerStatus.dnsReady ? 'Managed DNS is not enabled for this account yet.' : 'Verify domain ownership before switching nameservers.'}</p>}
              {nameserverError ? <p role="alert" className="text-xs text-red-600">{nameserverError}</p> : nameservers.length ? <><Badge tone={statusTone(nameserverStatus)}>{readableStatus(nameserverStatus)}</Badge><div className="flex flex-col gap-2">{nameservers.map((server) => <div key={server} className="flex items-center justify-between gap-2 rounded-lg border border-[var(--portal-border)] px-3 py-2"><code className="text-xs">{server}</code><button type="button" className="text-xs text-[var(--portal-accent)]" onClick={() => void navigator.clipboard?.writeText(server)}>Copy</button></div>)}</div></> : <Badge tone="warning">No managed DNS zone connected</Badge>}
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
              <p className="text-xs text-[var(--portal-text-secondary)]">A customer-facing domain activity history is not available yet. Current verification and SSL states are shown in the Overview and SSL & security sections.</p>
            </div>
          )}
        </Card>
      )}

      <Card padding="md" className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="flex items-start gap-3"><ShieldCheck className="w-4 h-4 mt-0.5 text-emerald-600 shrink-0" /><div><p className="text-xs font-semibold text-[var(--portal-text)]">Client-owned domains</p><p className="mt-1 text-[11px] text-[var(--portal-text-secondary)]">Your registrar remains responsible for ownership and renewals.</p></div></div>
        <div className="flex items-start gap-3"><Cloud className="w-4 h-4 mt-0.5 text-[var(--portal-text-secondary)] shrink-0" /><div><p className="text-xs font-semibold text-[var(--portal-text)]">Managed DNS</p><p className="mt-1 text-[11px] text-[var(--portal-text-secondary)]">DNS editing is available only when AVIO controls the authoritative zone.</p></div></div>
        <div className="flex items-start gap-3"><CheckCircle2 className="w-4 h-4 mt-0.5 text-[var(--portal-text-secondary)] shrink-0" /><div><p className="text-xs font-semibold text-[var(--portal-text)]">Safe domain changes</p><p className="mt-1 text-[11px] text-[var(--portal-text-secondary)]">DNS changes require an explicit save. Nameservers are copied to your registrar manually.</p></div></div>
      </Card>

      <p className="text-[10px] leading-relaxed text-[var(--portal-text-muted)]">Registrar integration: HOSTAFRICA Domain Reseller is the current candidate, pending technical confirmation and credentials. DNS and customer-site hosting are planned around Cloudflare. No domain availability lookup, purchase, transfer or DNS mutation is active in this release.</p>
    </div>
  );
}
