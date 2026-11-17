import React, { useState, useEffect } from 'react';
import { useRouter } from '../../router/RouterContext';
import { usePortalAuth } from '../../context/PortalAuthContext';
import { useTheme } from '../../context/ThemeContext';
import { ClientWebsite, ClientManagementService } from '../types';
import {
  Globe,
  ShieldCheck,
  Server,
  Calendar,
  ExternalLink,
  LifeBuoy,
  Database,
  Loader2,
  Info,
  CheckCircle2,
  Clock,
  Cpu,
  Layers,
  ArrowRight
} from 'lucide-react';

export function PortalWebsite() {
  const { token } = usePortalAuth();
  const { isDark } = useTheme();
  const { navigate } = useRouter();

  const [websites, setWebsites] = useState<ClientWebsite[]>([]);
  const [services, setServices] = useState<ClientManagementService[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;

    async function loadData() {
      try {
        setIsLoading(true);
        const [websitesRes, servicesRes] = await Promise.all([
          fetch('/api/portal/websites', { headers: { Authorization: `Bearer ${token}` } }),
          fetch('/api/portal/services', { headers: { Authorization: `Bearer ${token}` } }),
        ]);

        if (websitesRes.ok) {
          const wJson = await websitesRes.json();
          if (wJson.success && Array.isArray(wJson.websites)) {
            setWebsites(wJson.websites);
          }
        }

        if (servicesRes.ok) {
          const sJson = await servicesRes.json();
          if (sJson.success && Array.isArray(sJson.services)) {
            setServices(sJson.services);
          }
        }
      } catch (err: any) {
        setError(err.message || 'Error loading infrastructure & management data');
      } finally {
        setIsLoading(false);
      }
    }

    loadData();
  }, [token]);

  if (isLoading) {
    return (
      <div className="py-24 flex flex-col items-center justify-center gap-3 opacity-60">
        <Loader2 className="w-6 h-6 animate-spin text-[#171717] dark:text-[#F5F5F5]" />
        <span className="text-xs font-mono uppercase tracking-wider text-[#666666] dark:text-[#A3A3A3]">
          Loading management services...
        </span>
      </div>
    );
  }

  const hasAnyData = websites.length > 0 || services.length > 0;

  if (error || !hasAnyData) {
    return (
      <div
        className={`p-10 rounded-3xl border text-center max-w-lg mx-auto ${
          isDark ? 'bg-[#141414] border-[#303030]' : 'bg-[#FFFFFF] border-[#E2E2E2]'
        }`}
      >
        <Server className="w-10 h-10 mx-auto mb-4 text-[#858585] dark:text-[#737373]" />
        <h3 className="text-base font-bold text-[#171717] dark:text-[#F5F5F5] mb-1.5">
          No active management services yet
        </h3>
        <p className={`text-xs mb-6 max-w-sm mx-auto leading-relaxed ${isDark ? 'text-[#A3A3A3]' : 'text-[#666666]'}`}>
          When your website or custom systems management contract is activated, monitoring, security updates, and SLAs will appear here.
        </p>
        <div className="flex flex-col gap-3">
          <ServiceRequestPanel />
          <button
            type="button"
            onClick={() => navigate('/portal/support')}
            className="w-full px-5 py-2.5 rounded-xl border border-[#E2E2E2] dark:border-[#303030] hover:bg-[#FAFAFA] dark:hover:bg-[#202020] text-xs font-semibold text-[#171717] dark:text-[#F5F5F5] transition-colors cursor-pointer"
          >
            Contact Engineering
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-8">
      {/* Verified Notice */}
      <div
        className={`p-4 rounded-2xl border text-xs flex items-center justify-between gap-4 ${
          isDark
            ? 'bg-[#141414] border-[#303030] text-[#A3A3A3]'
            : 'bg-[#FFFFFF] border-[#E2E2E2] text-[#666666]'
        }`}
      >
        <div className="flex items-center gap-3">
          <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></div>
          <span>Active SLAs & infrastructure monitored continuously by AVIO CLOUD engineering.</span>
        </div>
        <button
          onClick={() => navigate('/portal/support')}
          className="text-xs font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5] hover:underline shrink-0"
        >
          Request Update
        </button>
      </div>

      <ServiceRequestPanel />

      {/* ACTIVE MANAGEMENT CONTRACTS / RETAINERS */}
      {services.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-[#171717] dark:text-[#F5F5F5]">
                Active Management & Systems Contracts
              </h2>
              <p className="text-xs text-[#666666] dark:text-[#A3A3A3]">
                Retainer subscriptions and technical stewardship agreements
              </p>
            </div>
            <span className="text-xs font-mono px-2.5 py-1 rounded-lg bg-[#FAFAFA] dark:bg-[#202020] border border-[#E2E2E2] dark:border-[#303030] text-[#666666] dark:text-[#A3A3A3]">
              {services.length} active service{services.length === 1 ? '' : 's'}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-5">
            {services.map((service) => (
              <div
                key={service.id}
                className={`p-6 sm:p-7 rounded-3xl border transition-all ${
                  isDark ? 'bg-[#141414] border-[#303030]' : 'bg-[#FFFFFF] border-[#E2E2E2]'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#E2E2E2] dark:border-[#303030]">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                      <h3 className="text-lg font-bold text-[#171717] dark:text-[#F5F5F5]">
                        {service.serviceType}
                      </h3>
                      <span
                        className={`text-[10px] font-mono px-2.5 py-0.5 rounded-full font-semibold uppercase tracking-wider ${
                          service.serviceStatus === 'active'
                            ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                            : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20'
                        }`}
                      >
                        {service.serviceStatus.replace('_', ' ')}
                      </span>
                    </div>
                    {service.domain && (
                      <p className="text-xs font-mono text-[#666666] dark:text-[#A3A3A3]">
                        Target domain: <span className="font-semibold text-[#171717] dark:text-[#F5F5F5]">{service.domain}</span>
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right">
                      <span className="text-[10px] font-mono uppercase tracking-wider block text-[#858585] dark:text-[#737373]">
                        Agreed Rate
                      </span>
                      <span className="text-base font-extrabold text-[#171717] dark:text-[#F5F5F5]">
                        R{(service.agreedPriceCents / 100).toLocaleString()}{' '}
                        <span className="text-xs font-normal text-[#858585] dark:text-[#737373]">
                          /{service.billingInterval}
                        </span>
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => navigate('/portal/support')}
                      className="px-3.5 py-2 rounded-xl text-xs font-bold uppercase tracking-wider bg-[#171717] dark:bg-[#F5F5F5] text-white dark:text-black hover:opacity-90 transition-opacity"
                    >
                      Request Support
                    </button>
                  </div>
                </div>

                {/* Specs row */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-5">
                  <div className="p-3.5 rounded-2xl bg-[#FAFAFA] dark:bg-[#202020] border border-[#E2E2E2] dark:border-[#303030]">
                    <span className="text-[10px] font-mono uppercase tracking-wider block text-[#858585] dark:text-[#737373]">
                      Billing Cycle
                    </span>
                    <span className="text-xs font-semibold capitalize text-[#171717] dark:text-[#F5F5F5]">
                      {service.billingInterval}
                    </span>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-[#FAFAFA] dark:bg-[#202020] border border-[#E2E2E2] dark:border-[#303030]">
                    <span className="text-[10px] font-mono uppercase tracking-wider block text-[#858585] dark:text-[#737373]">
                      Start Date
                    </span>
                    <span className="text-xs font-semibold text-[#171717] dark:text-[#F5F5F5]">
                      {service.startDate ? new Date(service.startDate).toLocaleDateString() : 'Active'}
                    </span>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-[#FAFAFA] dark:bg-[#202020] border border-[#E2E2E2] dark:border-[#303030]">
                    <span className="text-[10px] font-mono uppercase tracking-wider block text-[#858585] dark:text-[#737373]">
                      Coverage SLA
                    </span>
                    <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                      Standard AVIO SLA
                    </span>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-[#FAFAFA] dark:bg-[#202020] border border-[#E2E2E2] dark:border-[#303030]">
                    <span className="text-[10px] font-mono uppercase tracking-wider block text-[#858585] dark:text-[#737373]">
                      Engineering Tier
                    </span>
                    <span className="text-xs font-semibold text-[#171717] dark:text-[#F5F5F5]">
                      Dedicated
                    </span>
                  </div>
                </div>

                {service.scopeNotes && (
                  <div className="mt-4 p-4 rounded-2xl bg-[#FAFAFA] dark:bg-[#202020] border border-[#E2E2E2] dark:border-[#303030] text-xs">
                    <span className="font-semibold block text-[#171717] dark:text-[#F5F5F5] mb-1">
                      Agreed Service Scope:
                    </span>
                    <p className="text-[#666666] dark:text-[#A3A3A3] leading-relaxed">
                      {service.scopeNotes}
                    </p>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* MANAGED WEBSITES LIST (if any exist) */}
      {websites.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-[#171717] dark:text-[#F5F5F5]">
                Managed Web Environments
              </h2>
              <p className="text-xs text-[#666666] dark:text-[#A3A3A3]">
                Production domains, DNS routing, and runtime instances
              </p>
            </div>
            <span className="text-xs font-mono px-2.5 py-1 rounded-lg bg-[#FAFAFA] dark:bg-[#202020] border border-[#E2E2E2] dark:border-[#303030] text-[#666666] dark:text-[#A3A3A3]">
              {websites.length} domain{websites.length === 1 ? '' : 's'}
            </span>
          </div>

          <div className="space-y-6">
            {websites.map((site) => (
              <div
                key={site.id}
                className={`p-6 sm:p-7 rounded-3xl border flex flex-col gap-6 transition-colors ${
                  isDark ? 'bg-[#141414] border-[#303030]' : 'bg-[#FFFFFF] border-[#E2E2E2]'
                }`}
              >
                {/* Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#E2E2E2] dark:border-[#303030]">
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center gap-2.5">
                      <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                      <h3 className="text-lg font-bold text-[#171717] dark:text-[#F5F5F5]">
                        {site.domain}
                      </h3>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-semibold uppercase tracking-wider">
                        {site.status}
                      </span>
                    </div>
                    <span className={`text-xs ${isDark ? 'text-[#A3A3A3]' : 'text-[#666666]'}`}>
                      {site.websiteName}
                    </span>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <a
                      href={site.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold border border-[#E2E2E2] dark:border-[#303030] bg-[#FAFAFA] dark:bg-[#202020] text-[#171717] dark:text-[#F5F5F5] hover:opacity-80 transition-opacity"
                    >
                      <span>Visit site</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>

                    <button
                      type="button"
                      onClick={() => navigate('/portal/support')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold uppercase tracking-wider bg-[#171717] dark:bg-[#F5F5F5] text-white dark:text-black hover:opacity-90 transition-opacity"
                    >
                      <LifeBuoy className="w-3 h-3" />
                      <span>Request update</span>
                    </button>
                  </div>
                </div>

                {/* Technical Specifications Row */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3.5 rounded-2xl bg-[#FAFAFA] dark:bg-[#202020] border border-[#E2E2E2] dark:border-[#303030] flex flex-col gap-1">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-[#858585] dark:text-[#737373]">
                      Hosting Plan
                    </span>
                    <span className="text-xs font-semibold text-[#171717] dark:text-[#F5F5F5]">
                      {site.hostingPlan}
                    </span>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-[#FAFAFA] dark:bg-[#202020] border border-[#E2E2E2] dark:border-[#303030] flex flex-col gap-1">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-[#858585] dark:text-[#737373]">
                      SSL Encryption
                    </span>
                    <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                      {site.sslStatus}
                    </span>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-[#FAFAFA] dark:bg-[#202020] border border-[#E2E2E2] dark:border-[#303030] flex flex-col gap-1">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-[#858585] dark:text-[#737373]">
                      Backups
                    </span>
                    <span className="text-xs font-semibold text-[#171717] dark:text-[#F5F5F5]">
                      {site.backupFrequency}
                    </span>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-[#FAFAFA] dark:bg-[#202020] border border-[#E2E2E2] dark:border-[#303030] flex flex-col gap-1">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-[#858585] dark:text-[#737373]">
                      Renewal
                    </span>
                    <span className="text-xs font-semibold text-[#171717] dark:text-[#F5F5F5]">
                      {site.nextRenewalDate}
                    </span>
                  </div>
                </div>

                {/* Maintenance Notes */}
                <div className="p-4 rounded-2xl bg-[#FAFAFA] dark:bg-[#202020] border border-[#E2E2E2] dark:border-[#303030] flex flex-col gap-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#171717] dark:text-[#F5F5F5]">Maintenance status</span>
                    <span className="font-mono text-[10px] text-[#858585] dark:text-[#737373]">
                      Runtime: {site.phpOrRuntimeVersion}
                    </span>
                  </div>
                  <p className="text-[11px] leading-relaxed text-[#666666] dark:text-[#A3A3A3]">
                    {site.maintenanceNotes}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}


function ServiceRequestPanel() {
  const { isDark } = useTheme();
  const { navigate } = useRouter();
  const [service, setService] = useState('Website Design');
  const options = [
    'Website Design',
    'Custom Development',
    'Internal Platform / Dashboard',
    'Website & Systems Management',
    'Website Updates & Maintenance',
    'Website Migration',
  ];

  return (
    <section className={`p-5 sm:p-6 rounded-2xl border flex flex-col sm:flex-row sm:items-end gap-4 justify-between ${
      isDark ? 'bg-[#172438] border-[#526984]/40' : 'bg-white border-[#E2E8F0]'
    }`}>
      <div className="min-w-0 flex-1">
        <h2 className="text-sm font-bold text-[#171717] dark:text-[#F1F4F8]">Need another service?</h2>
        <p className="text-xs mt-1 text-[#666666] dark:text-[#AAB7C7]">Choose what you need. You can submit the request without leaving your client portal.</p>
        <label className="block text-[11px] font-semibold mt-4 mb-1.5 text-[#52525B] dark:text-[#AAB7C7]" htmlFor="portal-service-request">Select a service</label>
        <select
          id="portal-service-request"
          value={service}
          onChange={(event) => setService(event.target.value)}
          className={`w-full sm:max-w-md px-3 py-2.5 rounded-xl border text-xs outline-none focus:ring-2 focus:ring-[#35577D]/30 ${
            isDark ? 'bg-[#0C1421] border-[#526984]/50 text-[#F1F4F8]' : 'bg-[#F8FAFC] border-[#CBD5E1] text-[#18181B]'
          }`}
        >
          {options.map((option) => <option key={option} value={option}>{option}</option>)}
        </select>
      </div>
      <button
        type="button"
        onClick={() => navigate(`/portal/support?service=${encodeURIComponent(service)}`)}
        className="w-full sm:w-auto shrink-0 px-5 py-3 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] text-white dark:text-[#090909] text-xs font-bold uppercase tracking-wider hover:opacity-90 transition-opacity"
      >
        Request this service
      </button>
    </section>
  );
}
