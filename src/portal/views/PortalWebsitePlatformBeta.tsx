import React, { useState } from 'react';
import { useRouter } from '../../router/RouterContext';
import { Badge, Button, Card } from '../../components/portal-ui';
import {
  ArrowRight, Globe, Layers3, Search, Server, ShieldCheck, WandSparkles,
  GitBranch, Cloud, Clock3, CircleCheck,
} from 'lucide-react';

type PlatformTab = 'overview' | 'domains' | 'builder' | 'hosting';

export function PortalWebsitePlatformBeta() {
  const { navigate } = useRouter();
  const [tab, setTab] = useState<PlatformTab>('overview');
  const [domain, setDomain] = useState('');
  const [lookupNotice, setLookupNotice] = useState('');

  const submitDomainSearch = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLookupNotice(
      domain.trim()
        ? 'Domain availability is not connected yet. No registrar request has been sent and no domain has been reserved.'
        : 'Enter a domain name to continue.'
    );
  };

  const tabs: Array<{ id: PlatformTab; label: string }> = [
    { id: 'overview', label: 'Overview' },
    { id: 'builder', label: 'Website builder' },
    { id: 'domains', label: 'Domains' },
    { id: 'hosting', label: 'Hosting' },
  ];

  return (
    <div className="flex flex-col gap-6">
      <Card padding="lg" className="overflow-hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex flex-col gap-2 max-w-2xl">
            <div className="flex items-center gap-2 flex-wrap">
              <Badge tone="info" size="sm">BETA PREVIEW</Badge>
              <span className="text-[11px] uppercase tracking-wider text-[var(--portal-text-muted)]">Website workspace</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-[var(--portal-text)]">Your website, managed in one place.</h2>
            <p className="text-sm leading-relaxed text-[var(--portal-text-secondary)]">
              Edit your website, manage domains and follow publishing activity without leaving your AVIO CLOUD account.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button variant="secondary" size="sm" onClick={() => navigate('/portal/website')}>Website services</Button>
            <Button variant="primary" size="sm" leftIcon={<WandSparkles className="w-4 h-4" />} onClick={() => navigate('/portal/website/studio')}>Open Website Studio</Button>
          </div>
        </div>
      </Card>

      <div className="flex items-center gap-1 border-b border-[var(--portal-border)] overflow-x-auto">
        {tabs.map((item) => (
          <button key={item.id} type="button" onClick={() => setTab(item.id)}
            className={`px-4 py-3 text-xs font-semibold whitespace-nowrap border-b-2 transition-colors ${tab === item.id ? 'border-[var(--portal-accent)] text-[var(--portal-text)]' : 'border-transparent text-[var(--portal-text-muted)] hover:text-[var(--portal-text)]'}`}
            aria-current={tab === item.id ? 'page' : undefined}>
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="flex flex-col gap-5">
          <Card padding="lg" className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div><h3 className="text-sm font-semibold text-[var(--portal-text)]">Website workspace</h3><p className="text-xs text-[var(--portal-text-secondary)] mt-1">Your website's editing and publishing controls will appear here.</p></div>
              <Badge tone="warning" size="sm">Platform beta</Badge>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="rounded-xl border border-[var(--portal-border)] p-4 flex flex-col gap-2"><Globe className="w-4 h-4 text-[var(--portal-text-secondary)]" /><p className="text-xs font-semibold text-[var(--portal-text)]">Website</p><p className="text-[11px] text-[var(--portal-text-muted)]">Your site, pages and content.</p><Badge tone="warning">Connection pending</Badge></div>
              <div className="rounded-xl border border-[var(--portal-border)] p-4 flex flex-col gap-2"><GitBranch className="w-4 h-4 text-[var(--portal-text-secondary)]" /><p className="text-xs font-semibold text-[var(--portal-text)]">Version history</p><p className="text-[11px] text-[var(--portal-text-muted)]">Review saved changes and restore an earlier version.</p><Badge tone="warning">Not connected</Badge></div>
              <div className="rounded-xl border border-[var(--portal-border)] p-4 flex flex-col gap-2"><Cloud className="w-4 h-4 text-[var(--portal-text-secondary)]" /><p className="text-xs font-semibold text-[var(--portal-text)]">Publishing</p><p className="text-[11px] text-[var(--portal-text-muted)]">See when a website is building and live.</p><Badge tone="warning">Not connected</Badge></div>
            </div>
          </Card>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card padding="lg" className="flex flex-col gap-4">
              <div className="flex items-center gap-3"><div className="w-10 h-10 rounded-xl bg-[var(--portal-surface-subtle)] flex items-center justify-center"><WandSparkles className="w-5 h-5 text-[var(--portal-text-secondary)]" /></div><div><h3 className="text-sm font-semibold text-[var(--portal-text)]">Edit your website</h3><p className="text-xs text-[var(--portal-text-secondary)]">Open the visual editing workspace.</p></div></div>
              <Button variant="primary" size="md" fullWidth rightIcon={<ArrowRight className="w-4 h-4" />} onClick={() => navigate('/portal/website/studio')}>Open Website Studio</Button>
            </Card>
            <Card padding="lg" className="flex flex-col gap-4">
              <div className="flex items-center gap-3"><div className="w-10 h-10 rounded-xl bg-[var(--portal-surface-subtle)] flex items-center justify-center"><Globe className="w-5 h-5 text-[var(--portal-text-secondary)]" /></div><div><h3 className="text-sm font-semibold text-[var(--portal-text)]">Manage your domain</h3><p className="text-xs text-[var(--portal-text-secondary)]">View registration, renewal and connection status.</p></div></div>
              <Button variant="secondary" size="md" fullWidth rightIcon={<ArrowRight className="w-4 h-4" />} onClick={() => setTab('domains')}>Explore domains</Button>
            </Card>
          </div>

          <Card padding="md" className="flex flex-col gap-3">
            <h3 className="text-sm font-semibold text-[var(--portal-text)]">What happens when you publish?</h3>
            {[
              { icon: CircleCheck, title: 'Save your changes', detail: 'AVIO stores a draft revision so your work can be recovered.' },
              { icon: GitBranch, title: 'Version your website', detail: 'Approved website files and content are committed to your own project repository.' },
              { icon: Cloud, title: 'Build and deploy', detail: 'Cloudflare builds the site and reports its deployment status to AVIO.' },
              { icon: Globe, title: 'Your website goes live', detail: 'Your connected domain serves the latest successful publication.' },
            ].map((step, index) => <div key={step.title} className="flex items-start gap-3"><div className="w-7 h-7 rounded-lg bg-[var(--portal-surface-subtle)] flex items-center justify-center shrink-0"><step.icon className="w-3.5 h-3.5 text-[var(--portal-text-secondary)]" /></div><div className="min-w-0"><p className="text-xs font-semibold text-[var(--portal-text)]">{index + 1}. {step.title}</p><p className="text-[11px] text-[var(--portal-text-secondary)] mt-0.5">{step.detail}</p></div></div>)}
            <p className="text-[10px] text-[var(--portal-text-muted)] border-t border-[var(--portal-border)] pt-3">Illustrative workflow only. Live GitHub synchronization and Cloudflare Workers deployment are not enabled in this workspace yet.</p>
          </Card>
        </div>
      )}

      {tab === 'builder' && (
        <div className="grid grid-cols-1 xl:grid-cols-[1fr_0.7fr] gap-4">
          <Card padding="lg" className="flex flex-col gap-4">
            <div className="flex items-center gap-2"><Layers3 className="w-5 h-5 text-[var(--portal-text-secondary)]" /><h3 className="text-base font-semibold text-[var(--portal-text)]">AVIO Website Studio</h3><Badge tone="info" size="sm">AVIO native</Badge></div>
            <p className="text-sm text-[var(--portal-text-secondary)]">A visual editor built on AVIO's native website engine and controlled component library. Clients edit pages, responsive layouts and preview drafts without accessing GitHub or Cloudflare.</p>
            <div className="rounded-xl border border-[var(--portal-border)] bg-[var(--portal-surface-subtle)] p-4 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2"><span className="text-xs font-semibold text-[var(--portal-text)]">Editor engine</span><Badge tone="info" size="sm">AVIO native engine</Badge></div>
              <p className="text-xs text-[var(--portal-text-secondary)]">AVIO Website Studio owns the editing canvas, components, templates, permissions, revision history and draft-saving experience.</p>
            </div>
            <Button variant="primary" size="md" leftIcon={<WandSparkles className="w-4 h-4" />} onClick={() => navigate('/portal/website/studio')}>Open Website Studio</Button>
          </Card>
          <Card padding="lg" className="flex flex-col gap-3">
            <h3 className="text-sm font-semibold text-[var(--portal-text)]">Built for clients, managed by AVIO</h3>
            {[
              'Clients edit only their own website.',
              'AVIO controls approved components and templates.',
              'GitHub keeps a version history of each client website.',
              'Cloudflare handles builds, hosting and SSL.',
              'Deployment status appears back in this portal.',
            ].map((item) => <div key={item} className="flex items-start gap-2"><ShieldCheck className="w-4 h-4 mt-0.5 text-emerald-600 shrink-0" /><p className="text-xs text-[var(--portal-text-secondary)]">{item}</p></div>)}
          </Card>
        </div>
      )}

      {tab === 'domains' && (
        <div className="grid grid-cols-1 xl:grid-cols-[1.3fr_0.7fr] gap-4">
          <Card padding="lg" className="flex flex-col gap-5">
            <div className="flex flex-col gap-1"><Badge tone="info" size="sm">PLANNED</Badge><h3 className="text-lg font-semibold text-[var(--portal-text)] mt-2">Find a domain for your business</h3><p className="text-sm text-[var(--portal-text-secondary)]">Search, compare registration and renewal pricing, then place an order through AVIO CLOUD.</p></div>
            <form onSubmit={submitDomainSearch} className="flex flex-col sm:flex-row gap-2">
              <label className="sr-only" htmlFor="beta-domain-search">Domain name</label>
              <input id="beta-domain-search" value={domain} onChange={(event) => { setDomain(event.target.value); setLookupNotice(''); }} placeholder="yourbusiness.co.za" className="min-w-0 flex-1 h-11 rounded-xl border border-[var(--portal-border)] bg-[var(--portal-surface)] px-3 text-sm text-[var(--portal-text)] outline-none focus:border-[var(--portal-accent)]" />
              <Button type="submit" variant="primary" size="md" leftIcon={<Search className="w-4 h-4" />}>Check domain</Button>
            </form>
            {lookupNotice && <div role="status" className="rounded-xl border border-[var(--portal-border)] bg-[var(--portal-surface-subtle)] px-4 py-3 text-xs leading-relaxed text-[var(--portal-text-secondary)]">{lookupNotice}</div>}
            <div className="rounded-xl border border-dashed border-[var(--portal-border-strong)] p-5 flex flex-col items-center text-center gap-2"><Globe className="w-6 h-6 text-[var(--portal-text-muted)]" /><p className="text-sm font-semibold text-[var(--portal-text)]">Your domains will appear here</p><p className="max-w-md text-xs text-[var(--portal-text-secondary)]">Registered domains, renewal dates and connection status will be shown here when the registrar integration is active.</p></div>
          </Card>
          <Card padding="lg" className="flex flex-col gap-3">
            <h3 className="text-sm font-semibold text-[var(--portal-text)]">Domain ownership</h3>
            <div className="flex gap-3"><ShieldCheck className="w-4 h-4 mt-0.5 text-emerald-600 shrink-0" /><p className="text-xs leading-relaxed text-[var(--portal-text-secondary)]">Domains are registered with the client's legal registrant details. AVIO manages the service; ownership remains with the client.</p></div>
            <div className="flex gap-3"><ShieldCheck className="w-4 h-4 mt-0.5 text-emerald-600 shrink-0" /><p className="text-xs leading-relaxed text-[var(--portal-text-secondary)]">Registration, renewal and hosting prices are presented separately before an order is confirmed.</p></div>
            <div className="flex gap-3"><ShieldCheck className="w-4 h-4 mt-0.5 text-emerald-600 shrink-0" /><p className="text-xs leading-relaxed text-[var(--portal-text-secondary)]">A paid invoice is not proof of registration. The registrar must confirm the domain before it is marked active.</p></div>
            <div className="mt-auto pt-3 border-t border-[var(--portal-border)] text-[11px] text-[var(--portal-text-muted)]">HostAfrica reseller integration planned. No availability lookup or order is sent from this preview.</div>
          </Card>
        </div>
      )}

      {tab === 'hosting' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card padding="lg" className="flex flex-col gap-3"><Server className="w-5 h-5 text-[var(--portal-text-secondary)]" /><h3 className="text-sm font-semibold text-[var(--portal-text)]">Hosting status</h3><p className="text-xs text-[var(--portal-text-secondary)]">Cloudflare hosting, SSL status, deployment history and resource usage will appear here once a website has been provisioned.</p><Badge tone="warning">Provider connection pending</Badge></Card>
          <Card padding="lg" className="flex flex-col gap-3"><Clock3 className="w-5 h-5 text-[var(--portal-text-secondary)]" /><h3 className="text-sm font-semibold text-[var(--portal-text)]">Deployment activity</h3><p className="text-xs text-[var(--portal-text-secondary)]">Each publish will show its version, build status, live URL and completion time. Failed deployments will not replace the last working website.</p><Badge tone="warning">No deployments yet</Badge></Card>
        </div>
      )}
    </div>
  );
}
