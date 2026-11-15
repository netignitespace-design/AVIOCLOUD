import React, { useState, useEffect } from 'react';
import { usePortalAuth } from '../context/PortalAuthContext';
import { useTheme } from '../context/ThemeContext';
import { useRouter } from '../router/RouterContext';
import { Globe, ExternalLink, Loader2, Plus, Server, CheckCircle2, ShieldCheck, Clock, RefreshCw, CalendarClock, X, Tags } from 'lucide-react';
import { ClientRecord, ClientManagementService, ServicePackage } from '../portal/types';
import { RecordFollowupsPanel } from './components/RecordFollowupsPanel';

export function AdminWebsites() {
  const { token } = usePortalAuth();
  const { isDark } = useTheme();
  const { getSearchParam, navigate } = useRouter();

  const [websites, setWebsites] = useState<any[]>([]);
  const [services, setServices] = useState<ClientManagementService[]>([]);
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [packages, setPackages] = useState<ServicePackage[]>([]);
  const [packagesError, setPackagesError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Attach Service Form
  const [showAttachModal, setShowAttachModal] = useState(false);
  const [selectedClientId, setSelectedClientId] = useState('');
  const [selectedPackageId, setSelectedPackageId] = useState('');
  const [serviceType, setServiceType] = useState('');
  const [priceRands, setPriceRands] = useState('0');
  const [billingInterval, setBillingInterval] = useState<'monthly' | 'annual'>('monthly');
  const [domain, setDomain] = useState('');
  const [scopeNotes, setScopeNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Filter Tab
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [selectedServiceForFollowups, setSelectedServiceForFollowups] = useState<ClientManagementService | null>(null);

  const loadData = async () => {
    if (!token) return;
    try {
      setIsLoading(true);
      setPackagesError(null);
      const [webRes, srvRes, cliRes, pkgRes] = await Promise.all([
        fetch('/api/portal/admin/websites', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/portal/admin/services', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/portal/admin/clients', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/portal/admin/packages', { headers: { Authorization: `Bearer ${token}` } }),
      ]);

      if (webRes.ok) {
        const webJson = await webRes.json();
        if (webJson.success && Array.isArray(webJson.websites)) setWebsites(webJson.websites);
      }
      if (srvRes.ok) {
        const srvJson = await srvRes.json();
        if (srvJson.success && Array.isArray(srvJson.services)) setServices(srvJson.services);
      }
      if (cliRes.ok) {
        const cliJson = await cliRes.json();
        if (cliJson.success && Array.isArray(cliJson.clients)) setClients(cliJson.clients);
      }
      if (pkgRes.ok) {
        const pkgJson = await pkgRes.json();
        if (pkgJson.success && Array.isArray(pkgJson.packages)) {
          const activePkgs: ServicePackage[] = pkgJson.packages.filter((p: ServicePackage) => p.isActive);
          setPackages(activePkgs);
          if (activePkgs.length > 0 && !selectedPackageId) {
            setSelectedPackageId(activePkgs[0].id);
            setServiceType(activePkgs[0].name);
            setPriceRands((activePkgs[0].subtotalCents / 100).toFixed(2));
            setBillingInterval(activePkgs[0].billingInterval === 'annual' ? 'annual' : 'monthly');
          }
        }
      } else {
        const errJson = await pkgRes.json().catch(() => ({}));
        setPackagesError(errJson.error || 'Unable to load authoritative service packages.');
      }
    } catch (err) {
      console.warn('Notice loading websites data:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [token]);

  const deepLinkedServiceId = getSearchParam('serviceId');
  useEffect(() => {
    if (deepLinkedServiceId && services.length > 0) {
      const matched = services.find((s) => s.id === deepLinkedServiceId);
      if (matched) {
        setSelectedServiceForFollowups(matched);
      }
    }
  }, [deepLinkedServiceId, services]);

  const handleAttachService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !selectedClientId) return;
    try {
      setIsSubmitting(true);
      const priceCents = Math.round(parseFloat(priceRands || '0') * 100);
      const chosenPkg = packages.find((p) => p.id === selectedPackageId);
      const res = await fetch(`/api/portal/admin/clients/${selectedClientId}/services`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          ...(chosenPkg ? { packageId: chosenPkg.id } : {}),
          serviceType: serviceType.trim() || chosenPkg?.name || 'Custom Service',
          agreedPriceCents: priceCents,
          ...(chosenPkg ? { packagePriceCents: chosenPkg.subtotalCents } : {}),
          billingInterval,
          domain,
          scopeNotes,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to attach service');

      setNotice('Service successfully provisioned and linked to client profile.');
      setShowAttachModal(false);
      setDomain('');
      setScopeNotes('');
      loadData();
    } catch (err: any) {
      setNotice(`Error attaching service: ${err.message || 'Unknown error'}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const totalMrrCents = services.reduce((sum, s) => {
    if (s.serviceStatus === 'cancelled' || s.serviceStatus === 'suspended') return sum;
    const monthlyAmount = s.billingInterval === 'annual' ? Math.round(s.agreedPriceCents / 12) : s.agreedPriceCents;
    return sum + monthlyAmount;
  }, 0);

  const filteredServices = services.filter((s) => {
    if (categoryFilter === 'all') return true;
    return s.serviceType.toLowerCase().includes(categoryFilter.toLowerCase());
  });

  if (isLoading) {
    return (
      <div className="py-24 flex flex-col items-center justify-center gap-3 opacity-60">
        <Loader2 className="w-6 h-6 animate-spin" />
        <span className="text-xs font-mono uppercase tracking-wider">Loading Services & Subscriptions...</span>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Metrics Header */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className={`p-4 rounded-xl border flex flex-col gap-1 ${isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'}`}>
          <span className="text-[10px] font-mono uppercase tracking-wider opacity-60">Active Services</span>
          <span className="text-xl sm:text-2xl font-bold">{services.filter((s) => s.serviceStatus === 'active').length}</span>
        </div>

        <div className={`p-4 rounded-xl border flex flex-col gap-1 ${isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'}`}>
          <span className="text-[10px] font-mono uppercase tracking-wider opacity-60 text-blue-500">Managed Environments</span>
          <span className="text-xl sm:text-2xl font-bold text-blue-600 dark:text-blue-400">{websites.length}</span>
        </div>

        <div className={`p-4 rounded-xl border flex flex-col gap-1 ${isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'}`}>
          <span className="text-[10px] font-mono uppercase tracking-wider opacity-60 text-emerald-500">Est. MRR</span>
          <span className="text-xl sm:text-2xl font-bold text-emerald-600 dark:text-emerald-400">
            R {(totalMrrCents / 100).toLocaleString()}
          </span>
        </div>

        <div className={`p-4 rounded-xl border flex flex-col gap-1 ${isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'}`}>
          <span className="text-[10px] font-mono uppercase tracking-wider opacity-60 text-purple-500">Provisioning Queue</span>
          <span className="text-xl sm:text-2xl font-bold text-purple-600 dark:text-purple-400">
            {services.filter((s) => s.serviceStatus === 'pending_activation').length}
          </span>
        </div>
      </div>

      {notice && (
        <div className="p-3.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            <span>{notice}</span>
          </div>
          <button onClick={() => setNotice(null)} className="font-bold cursor-pointer">×</button>
        </div>
      )}

      {/* Action & Filter Bar */}
      <div className={`p-4 rounded-2xl border flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 ${isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'}`}>
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {['all', 'hosting', 'care', 'systems'].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg capitalize transition-colors cursor-pointer whitespace-nowrap ${
                categoryFilter === cat
                  ? isDark ? 'bg-white/10 text-white' : 'bg-zinc-900 text-white'
                  : 'opacity-60 hover:opacity-100'
              }`}
            >
              {cat === 'all' ? 'All Services' : cat}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => navigate('/admin/pricing')}
            className="px-3.5 py-2 rounded-xl border border-inherit text-xs font-semibold flex items-center gap-1.5 hover:bg-zinc-500/10 transition-colors cursor-pointer"
          >
            <Tags className="w-3.5 h-3.5" />
            <span>Manage Package Pricing</span>
          </button>

          <button
            type="button"
            onClick={() => setShowAttachModal(true)}
            className="px-4 py-2 rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 text-xs font-bold flex items-center gap-2 transition-all cursor-pointer shadow-xs shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Provision New Service</span>
          </button>
        </div>
      </div>

      {/* Services Table */}
      <div className={`rounded-2xl border overflow-hidden ${isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'}`}>
        <div className="p-4 sm:p-5 border-b border-inherit flex items-center justify-between">
          <h3 className="text-sm font-bold">Active Subscriptions & Services ({filteredServices.length})</h3>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-inherit font-mono text-[10px] uppercase opacity-70">
                <th className="py-3 px-4">Service Type</th>
                <th className="py-3 px-4">Client ID</th>
                <th className="py-3 px-4">Domain</th>
                <th className="py-3 px-4">Billing</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Start Date</th>
                <th className="py-3 px-4 text-right">Follow-ups</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-inherit">
              {filteredServices.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-xs opacity-60">
                    No services found for the selected category.
                  </td>
                </tr>
              ) : (
                filteredServices.map((s) => (
                  <tr key={s.id} className={`transition-colors ${isDark ? 'hover:bg-[#1E1E22]' : 'hover:bg-[#F8F9FA]'}`}>
                    <td className="py-3.5 px-4 font-bold flex items-center gap-2">
                      <Server className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                      <span>{s.serviceType}</span>
                    </td>
                    <td className="py-3.5 px-4 font-mono opacity-80">{s.clientId}</td>
                    <td className="py-3.5 px-4 font-mono">{s.domain || 'N/A'}</td>
                    <td className="py-3.5 px-4 font-mono">
                      R {(s.agreedPriceCents / 100).toLocaleString()} / {s.billingInterval}
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase ${
                          s.serviceStatus === 'active'
                            ? 'bg-green-500/15 text-green-600 dark:text-green-400'
                            : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {s.serviceStatus}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-mono opacity-70">
                      {s.startDate ? new Date(s.startDate).toLocaleDateString() : '—'}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedServiceForFollowups(s)}
                        className="px-2.5 py-1 rounded text-xs font-semibold border border-blue-500/30 bg-blue-500/10 text-blue-600 dark:text-blue-400 hover:bg-blue-500/20 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <CalendarClock className="w-3 h-3" />
                        <span>Follow-ups</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Managed Environments Section */}
      <div className={`rounded-2xl border overflow-hidden ${isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'}`}>
        <div className="p-4 sm:p-5 border-b border-inherit flex items-center justify-between">
          <h3 className="text-sm font-bold flex items-center gap-2">
            <Globe className="w-4 h-4 text-emerald-500" />
            <span>Managed Production Environments ({websites.length})</span>
          </h3>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-inherit font-mono text-[10px] uppercase opacity-70">
                <th className="py-3 px-4">Domain</th>
                <th className="py-3 px-4">Client Business</th>
                <th className="py-3 px-4">Hosting Plan</th>
                <th className="py-3 px-4">SSL Status</th>
                <th className="py-3 px-4">Backups</th>
                <th className="py-3 px-4">Next Renewal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-inherit">
              {websites.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-xs opacity-60">
                    No website production environments recorded yet.
                  </td>
                </tr>
              ) : (
                websites.map((w) => (
                  <tr key={w.id} className={`transition-colors ${isDark ? 'hover:bg-[#1E1E22]' : 'hover:bg-[#F8F9FA]'}`}>
                    <td className="py-3.5 px-4 font-bold">
                      <a href={w.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 hover:underline text-blue-600 dark:text-blue-400">
                        <span>{w.domain}</span>
                        <ExternalLink className="w-3 h-3 opacity-60" />
                      </a>
                    </td>
                    <td className="py-3.5 px-4">{w.clientBusiness}</td>
                    <td className="py-3.5 px-4 font-mono opacity-80">{w.hostingPlan}</td>
                    <td className="py-3.5 px-4 font-mono text-emerald-600 dark:text-emerald-400 font-bold">
                      {w.sslStatus}
                    </td>
                    <td className="py-3.5 px-4 opacity-80">{w.backupFrequency}</td>
                    <td className="py-3.5 px-4 font-mono opacity-80">{w.nextRenewalDate}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Attach Service */}
      {showAttachModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className={`w-full max-w-md p-6 rounded-2xl border shadow-2xl flex flex-col gap-4 ${isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-white border-[#E4E4E7]'}`}>
            <div className="flex items-center justify-between pb-3 border-b border-inherit">
              <h3 className="text-sm font-bold">Provision New Client Service</h3>
              <button onClick={() => setShowAttachModal(false)} className="text-xs font-bold opacity-60 hover:opacity-100 cursor-pointer">×</button>
            </div>

            <form onSubmit={handleAttachService} className="flex flex-col gap-3 text-xs">
              <div>
                <label className="block text-[10px] font-mono uppercase opacity-60 mb-1">Target Client *</label>
                <select
                  required
                  value={selectedClientId}
                  onChange={(e) => setSelectedClientId(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-inherit bg-transparent focus:outline-none"
                >
                  <option value="">Select a client...</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.contactName || c.businessName || c.email} — {c.businessName || c.email}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-mono uppercase opacity-60 mb-1">Service Package *</label>
                {packagesError && (
                  <p className="text-[11px] text-amber-600 dark:text-amber-400 mb-1">{packagesError}</p>
                )}
                <select
                  value={selectedPackageId || '__custom__'}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === '__custom__') {
                      setSelectedPackageId('');
                      setServiceType('Custom Service');
                      return;
                    }
                    const found = packages.find((p) => p.id === val);
                    if (found) {
                      setSelectedPackageId(found.id);
                      setServiceType(found.name);
                      setPriceRands((found.subtotalCents / 100).toFixed(2));
                      setBillingInterval(found.billingInterval === 'annual' ? 'annual' : 'monthly');
                    }
                  }}
                  className="w-full p-2.5 rounded-xl border border-inherit bg-transparent focus:outline-none"
                >
                  {packages.map((pkg) => (
                    <option key={pkg.id} value={pkg.id}>
                      {pkg.name} — R {(pkg.subtotalCents / 100).toLocaleString('en-ZA', { minimumFractionDigits: 2 })} ex VAT ({pkg.billingInterval})
                    </option>
                  ))}
                  <option value="__custom__">Custom / Bespoke Agreement</option>
                </select>
              </div>

              {!selectedPackageId && (
                <div>
                  <label className="block text-[10px] font-mono uppercase opacity-60 mb-1">Custom Service Label *</label>
                  <input
                    type="text"
                    required
                    value={serviceType}
                    onChange={(e) => setServiceType(e.target.value)}
                    placeholder="e.g. Custom Platform Retainer"
                    className="w-full p-2.5 rounded-xl border border-inherit bg-transparent focus:outline-none"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-mono uppercase opacity-60 mb-1">Agreed Rate Excl. VAT (ZAR) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={priceRands}
                    onChange={(e) => setPriceRands(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-inherit bg-transparent focus:outline-none font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono uppercase opacity-60 mb-1">Billing Frequency</label>
                  <select
                    value={billingInterval}
                    onChange={(e) => setBillingInterval(e.target.value as any)}
                    className="w-full p-2.5 rounded-xl border border-inherit bg-transparent focus:outline-none"
                  >
                    <option value="monthly">Monthly</option>
                    <option value="annual">Annual</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-mono uppercase opacity-60 mb-1">Domain Name (if applicable)</label>
                <input
                  type="text"
                  value={domain}
                  onChange={(e) => setDomain(e.target.value)}
                  placeholder="e.g. clientdomain.co.za"
                  className="w-full p-2.5 rounded-xl border border-inherit bg-transparent focus:outline-none font-mono"
                />
              </div>

              <div>
                <label className="block text-[10px] font-mono uppercase opacity-60 mb-1">Scope Notes & SLA</label>
                <textarea
                  rows={2}
                  value={scopeNotes}
                  onChange={(e) => setScopeNotes(e.target.value)}
                  placeholder="Internal notes regarding scope and SLA..."
                  className="w-full p-2.5 rounded-xl border border-inherit bg-transparent focus:outline-none resize-none"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAttachModal(false)}
                  className="px-4 py-2 rounded-xl border border-inherit text-xs font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Confirm Provisioning</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Service Follow-ups & Renewals */}
      {selectedServiceForFollowups && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs">
          <div
            className={`w-full max-w-3xl max-h-[90vh] rounded-2xl border shadow-2xl flex flex-col overflow-hidden ${
              isDark ? 'bg-[#14141A] border-[#27272A] text-[#F1F4F8]' : 'bg-white border-[#E4E4E7] text-[#18181B]'
            }`}
          >
            <div className="px-6 py-4 border-b border-inherit flex items-center justify-between">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-wider opacity-60 block">
                  Managed Service Follow-ups
                </span>
                <h3 className="text-base font-bold">
                  {selectedServiceForFollowups.serviceType}
                  {selectedServiceForFollowups.domain ? ` (${selectedServiceForFollowups.domain})` : ''}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedServiceForFollowups(null)}
                className="p-1.5 rounded-lg opacity-60 hover:opacity-100 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto">
              <RecordFollowupsPanel
                recordType="management_service"
                recordId={selectedServiceForFollowups.id}
                recordLabel={
                  selectedServiceForFollowups.domain
                    ? `${selectedServiceForFollowups.serviceType} (${selectedServiceForFollowups.domain})`
                    : selectedServiceForFollowups.serviceType
                }
                defaultCategory="client"
                title="Service Renewal & Operations Follow-ups"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
