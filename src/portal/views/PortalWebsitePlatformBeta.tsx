import React, { useState } from 'react';
import { useRouter } from '../../router/RouterContext';
import { Badge, Button, Card } from '../../components/portal-ui';
import { ArrowRight, Globe, Layers3, Plus, Search, Server, ShieldCheck, WandSparkles } from 'lucide-react';

type PlatformTab = 'overview' | 'domains' | 'builder';

export function PortalWebsitePlatformBeta() {
  const { navigate } = useRouter();
  const [tab, setTab] = useState<PlatformTab>('overview');
  const [domain, setDomain] = useState('');
  const [lookupNotice, setLookupNotice] = useState('');

  const submitDomainSearch = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLookupNotice(
      domain.trim()
        ? 'The HostAfrica reseller connection is not active yet. This preview has not checked availability or reserved this domain.'
        : 'Enter a domain name to continue.'
    );
  };

  const tabs: Array<{ id: PlatformTab; label: string }> = [
    { id: 'overview', label: 'Overview' },
    { id: 'domains', label: 'Domains' },
    { id: 'builder', label: 'Website builder' },
  ];

  return (
    <div className="flex flex-col gap-6">
      <Card padding="lg" className="overflow-hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex flex-col gap-2 max-w-2xl">
            <div className="flex items-center gap-2 flex-wrap">
              <Badge tone="info" size="sm">BETA PREVIEW</Badge>
              <span className="text-[11px] uppercase tracking-wider text-[var(--portal-text-muted)]">Website platform</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-[var(--portal-text)]">Your online presence, in one place.</h2>
            <p className="text-sm leading-relaxed text-[var(--portal-text-secondary)]">
              The planned AVIO workspace for websites, domains and hosting. Explore the experience while the registrar and publishing connections are being built.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button variant="secondary" size="sm" onClick={() => navigate('/portal/website')}>Current services</Button>
            <Button variant="primary" size="sm" leftIcon={<WandSparkles className="w-4 h-4" />} onClick={() => setTab('builder')}>Explore builder</Button>
          </div>
        </div>
      </Card>

      <div className="flex items-center gap-1 border-b border-[var(--portal-border)] overflow-x-auto">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`px-4 py-3 text-xs font-semibold whitespace-nowrap border-b-2 transition-colors ${tab === item.id ? 'border-[var(--portal-accent)] text-[var(--portal-text)]' : 'border-transparent text-[var(--portal-text-muted)] hover:text-[var(--portal-text)]'}`}
            aria-current={tab === item.id ? 'page' : undefined}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="flex flex-col gap-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {[
              { icon: Globe, title: 'Domains', detail: 'Register and manage your domain names', state: 'Registrar connection pending' },
              { icon: Server, title: 'Hosting', detail: 'View hosting services and renewals', state: 'Provider integration pending' },
              { icon: Layers3, title: 'Websites', detail: 'Build, preview and publish websites', state: 'Builder prototype available' },
            ].map((item) => (
              <Card key={item.title} padding="md" className="flex flex-col gap-3">
                <div className="w-9 h-9 rounded-xl bg-[var(--portal-surface-subtle)] flex items-center justify-center text-[var(--portal-text-secondary)]">
                  <item.icon className="w-4 h-4" />
                </div>
                <div className="flex flex-col gap-1">
                  <h3 className="text-sm font-semibold text-[var(--portal-text)]">{item.title}</h3>
                  <p className="text-xs text-[var(--portal-text-secondary)]">{item.detail}</p>
                </div>
                <div className="pt-2 border-t border-[var(--portal-border)]">
                  <span className="text-[11px] text-[var(--portal-text-muted)]">{item.state}</span>
                </div>
              </Card>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card padding="lg" className="flex flex-col gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[var(--portal-surface-subtle)] flex items-center justify-center"><Globe className="w-5 h-5 text-[var(--portal-text-secondary)]" /></div>
                <div>
                  <h3 className="text-sm font-semibold text-[var(--portal-text)]">Find your domain</h3>
                  <p className="text-xs text-[var(--portal-text-secondary)]">Search for the name you want your business to own.</p>
                </div>
              </div>
              <Button variant="secondary" size="md" fullWidth rightIcon={<ArrowRight className="w-4 h-4" />} onClick={() => setTab('domains')}>Explore domains</Button>
            </Card>
            <Card padding="lg" className="flex flex-col gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[var(--portal-surface-subtle)] flex items-center justify-center"><WandSparkles className="w-5 h-5 text-[var(--portal-text-secondary)]" /></div>
                <div>
                  <h3 className="text-sm font-semibold text-[var(--portal-text)]">Create a website</h3>
                  <p className="text-xs text-[var(--portal-text-secondary)]">Explore the planned visual editor and publishing workflow.</p>
                </div>
              </div>
              <Button variant="primary" size="md" fullWidth rightIcon={<ArrowRight className="w-4 h-4" />} onClick={() => setTab('builder')}>Open website builder</Button>
            </Card>
          </div>
          <p className="text-[11px] leading-relaxed text-[var(--portal-text-muted)]">
            This is a product preview. No domains are registered, no hosting is provisioned and no website is published from this screen.
          </p>
        </div>
      )}

      {tab === 'domains' && (
        <div className="grid grid-cols-1 xl:grid-cols-[1.3fr_0.7fr] gap-4">
          <Card padding="lg" className="flex flex-col gap-5">
            <div className="flex flex-col gap-1">
              <Badge tone="info" size="sm">COMING IN BETA</Badge>
              <h3 className="text-lg font-semibold text-[var(--portal-text)] mt-2">Find a domain for your business</h3>
              <p className="text-sm text-[var(--portal-text-secondary)]">Search for a domain, compare registration and renewal pricing, then register it through AVIO CLOUD.</p>
            </div>
            <form onSubmit={submitDomainSearch} className="flex flex-col sm:flex-row gap-2">
              <label className="sr-only" htmlFor="beta-domain-search">Domain name</label>
              <input
                id="beta-domain-search"
                value={domain}
                onChange={(event) => { setDomain(event.target.value); setLookupNotice(''); }}
                placeholder="yourbusiness.co.za"
                className="min-w-0 flex-1 h-11 rounded-xl border border-[var(--portal-border)] bg-[var(--portal-surface)] px-3 text-sm text-[var(--portal-text)] outline-none focus:border-[var(--portal-accent)]"
              />
              <Button type="submit" variant="primary" size="md" leftIcon={<Search className="w-4 h-4" />}>Check domain</Button>
            </form>
            {lookupNotice && <div role="status" className="rounded-xl border border-[var(--portal-border)] bg-[var(--portal-surface-subtle)] px-4 py-3 text-xs leading-relaxed text-[var(--portal-text-secondary)]">{lookupNotice}</div>}
            <div className="rounded-xl border border-dashed border-[var(--portal-border-strong)] p-5 flex flex-col items-center text-center gap-2">
              <Globe className="w-6 h-6 text-[var(--portal-text-muted)]" />
              <p className="text-sm font-semibold text-[var(--portal-text)]">Your domains will appear here</p>
              <p className="max-w-md text-xs text-[var(--portal-text-secondary)]">Once the registrar integration is connected, you will be able to register, transfer, renew and manage DNS for domains owned by you.</p>
            </div>
          </Card>
          <Card padding="lg" className="flex flex-col gap-3">
            <h3 className="text-sm font-semibold text-[var(--portal-text)]">How domain ownership will work</h3>
            <div className="flex gap-3"><ShieldCheck className="w-4 h-4 mt-0.5 text-emerald-600 shrink-0" /><p className="text-xs leading-relaxed text-[var(--portal-text-secondary)]">The domain will be registered using your legal registrant details. AVIO CLOUD will manage the service, but the domain remains yours.</p></div>
            <div className="flex gap-3"><ShieldCheck className="w-4 h-4 mt-0.5 text-emerald-600 shrink-0" /><p className="text-xs leading-relaxed text-[var(--portal-text-secondary)]">Registration and renewal prices will be shown separately before you confirm an order.</p></div>
            <div className="flex gap-3"><ShieldCheck className="w-4 h-4 mt-0.5 text-emerald-600 shrink-0" /><p className="text-xs leading-relaxed text-[var(--portal-text-secondary)]">A domain purchase will not automatically buy hosting or a website package.</p></div>
            <div className="mt-auto pt-3 border-t border-[var(--portal-border)] text-[11px] text-[var(--portal-text-muted)]">Registrar: HostAfrica reseller integration planned. No live lookup or order is sent from this preview.</div>
          </Card>
        </div>
      )}

      {tab === 'builder' && (
        <div className="grid grid-cols-1 xl:grid-cols-[1fr_0.75fr] gap-4">
          <Card padding="lg" className="flex flex-col gap-4">
            <div className="flex items-center gap-2"><Layers3 className="w-5 h-5 text-[var(--portal-text-secondary)]" /><h3 className="text-base font-semibold text-[var(--portal-text)]">AVIO Website Studio</h3><Badge tone="info" size="sm">Prototype</Badge></div>
            <p className="text-sm text-[var(--portal-text-secondary)]">A visual editor built around approved AVIO components. The planned editor engine is Puck, with AVIO templates, styling controls and publishing rules layered on top.</p>
            <div className="rounded-xl border border-[var(--portal-border)] bg-[var(--portal-surface-subtle)] p-4 flex flex-col gap-2">
              <div className="flex items-center justify-between"><span className="text-xs font-semibold text-[var(--portal-text)]">Editor foundation</span><Badge tone="warning" size="sm">Puck integration pending</Badge></div>
              <p className="text-xs text-[var(--portal-text-secondary)]">This preview demonstrates the intended workspace layout. It is not yet the Puck editor and does not save or publish website content.</p>
            </div>
            <Button variant="primary" size="md" leftIcon={<WandSparkles className="w-4 h-4" />} onClick={() => navigate('/portal/website/studio')}>Open studio prototype</Button>
          </Card>
          <Card padding="lg" className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold text-[var(--portal-text)]">Publishing flow</h3>
            {['Create or choose a website', 'Edit pages and preview changes', 'Save a versioned draft', 'Connect a client-owned domain', 'Publish through AVIO website runtime'].map((step, index) => (
              <div key={step} className="flex items-center gap-3 py-2 border-b last:border-0 border-[var(--portal-border)]">
                <span className="w-6 h-6 rounded-full bg-[var(--portal-surface-subtle)] text-[var(--portal-text-secondary)] text-[11px] font-semibold flex items-center justify-center">{index + 1}</span>
                <span className="text-xs text-[var(--portal-text-secondary)]">{step}</span>
              </div>
            ))}
          </Card>
        </div>
      )}
    </div>
  );
}
