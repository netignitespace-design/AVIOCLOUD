import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, Code2, Globe, Layers, Loader2, Package, ShieldCheck, X } from 'lucide-react';
import { usePortalAuth } from '../../context/PortalAuthContext';
import { useTheme } from '../../context/ThemeContext';

interface ServicePackage {
  id: string;
  name: string;
  category: 'hosting' | 'care' | 'design' | 'custom';
  description: string;
  subtotalCents: number;
  billingInterval: 'monthly' | 'annual' | 'once_off';
  features: string[];
  isActive: boolean;
}

interface ServiceChoice {
  id: string;
  name: string;
  category: string;
  description: string;
  priceLabel: string;
  features: string[];
  kind: 'design' | 'management';
}

const DESIGN_CHOICES: ServiceChoice[] = [
  { id: 'business-websites', name: 'Business Websites', category: 'Design & Development', description: 'A professional website designed around your business, customers and goals.', priceLabel: 'From R7,000', features: ['Custom visual design', 'Responsive pages', 'Contact and enquiry functionality'], kind: 'design' },
  { id: 'dashboards-systems', name: 'Dashboards & Systems', category: 'Design & Development', description: 'Purpose-built dashboards and internal platforms that simplify business operations.', priceLabel: 'From R15,000', features: ['Custom workflows', 'Role-based access where required', 'Business-focused reporting'], kind: 'design' },
  { id: 'custom-digital-solutions', name: 'Custom Digital Solutions', category: 'Design & Development', description: 'A tailored build for specialised requirements that do not fit a standard package.', priceLabel: 'Custom quote', features: ['Scope-led discovery', 'Tailored functionality', 'A proposal based on requirements'], kind: 'design' },
];

const formatRand = (cents: number) => new Intl.NumberFormat('en-ZA', { style: 'currency', currency: 'ZAR', maximumFractionDigits: 0 }).format(cents / 100);
const intervalLabel = (interval: ServicePackage['billingInterval']) => interval === 'annual' ? '/ year' : interval === 'once_off' ? ' once-off' : '/ month';

export function PortalServices() {
  const { user, token } = usePortalAuth();
  const { isDark } = useTheme();
  const [packages, setPackages] = useState<ServicePackage[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [catalogueError, setCatalogueError] = useState<string | null>(null);
  const [selected, setSelected] = useState<ServiceChoice | null>(null);
  const [fullName, setFullName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [requirements, setRequirements] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    setFullName(user?.fullName || '');
    setBusinessName(user?.businessName || '');
    setEmail(user?.email || '');
    setPhone(user?.phone || '');
  }, [user]);

  useEffect(() => {
    let active = true;
    async function loadPackages() {
      try {
        setIsLoading(true);
        setCatalogueError(null);
        const response = await fetch('/api/services/packages', { cache: 'no-store' });
        const json = await response.json();
        if (!response.ok || !json.success || !Array.isArray(json.packages)) {
          throw new Error(json.error || 'Service packages are temporarily unavailable.');
        }
        if (active) setPackages(json.packages.filter((item: ServicePackage) => item.isActive !== false));
      } catch (error: any) {
        if (active) setCatalogueError(error.message || 'Unable to load management plans.');
      } finally {
        if (active) setIsLoading(false);
      }
    }
    loadPackages();
    return () => { active = false; };
  }, []);

  const managementChoices = useMemo<ServiceChoice[]>(() => packages.map((item) => ({
    id: item.id,
    name: item.name,
    category: 'Managed Services',
    description: item.description,
    priceLabel: item.subtotalCents > 0 ? `${formatRand(item.subtotalCents)}${intervalLabel(item.billingInterval)} · ex VAT` : 'Request a quote',
    features: Array.isArray(item.features) ? item.features : [],
    kind: 'management',
  })), [packages]);

  const cardClass = isDark ? 'bg-[#172438] border-[#526984]/30 text-[#F1F4F8]' : 'bg-white border-[#E2E8F0] text-[#172438]';

  const openRequest = (choice: ServiceChoice) => {
    setSelected(choice);
    setSubmitted(false);
    setSubmitError(null);
    setRequirements('');
    setWebsiteUrl('');
  };

  const closeModal = () => {
    if (isSubmitting) return;
    setSelected(null);
    setSubmitError(null);
    setSubmitted(false);
    setRequirements('');
    setWebsiteUrl('');
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selected || isSubmitting) return;
    if (!fullName.trim() || !email.trim() || !phone.trim() || requirements.trim().length < 10) {
      setSubmitError('Please complete your contact details and provide at least 10 characters about what you need.');
      return;
    }
    try {
      setIsSubmitting(true);
      setSubmitError(null);
      const endpoint = selected.kind === 'design' ? '/api/design-leads' : '/api/management-leads';
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({
          fullName: fullName.trim(),
          businessName: businessName.trim() || undefined,
          email: email.trim(),
          phone: phone.trim(),
          requestedService: selected.name,
          websiteUrl: websiteUrl.trim() || undefined,
          requirements: requirements.trim(),
          preferredContactMethod: 'Email',
          sourcePage: '/portal/services',
          idempotencyKey: `portal-service-${selected.id}-${Date.now()}`,
        }),
      });
      const json = await response.json().catch(() => ({}));
      if (!response.ok || !json.success) throw new Error(json.error || 'We could not submit your service request. Please try again.');
      setSubmitted(true);
    } catch (error: any) {
      setSubmitError(error.message || 'Unable to submit your service request.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-8">
      <div className="max-w-3xl">
        <p className={`text-xs font-mono uppercase tracking-wider mb-3 ${isDark ? 'text-[#7F91A8]' : 'text-[#64748B]'}`}>AVIO CLOUD SERVICES</p>
        <h2 className="text-2xl sm:text-3xl font-bold tracking-tight mb-3">What would you like us to help you build or manage?</h2>
        <p className={`text-sm leading-relaxed ${isDark ? 'text-[#AAB7C7]' : 'text-[#64748B]'}`}>Choose a service below and send a request from your account. You can stay in your client workspace throughout the process.</p>
      </div>

      <section className="flex flex-col gap-4">
        <div className="flex items-center gap-2"><Code2 className="w-4 h-4" /><h3 className="text-sm font-semibold">Design & Development</h3></div>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {DESIGN_CHOICES.map((choice, index) => {
            const Icon = index === 0 ? Globe : index === 1 ? Layers : Code2;
            return (
              <article key={choice.id} className={`rounded-2xl border p-5 flex flex-col gap-4 ${cardClass}`}>
                <div className="flex items-center justify-between"><span className="text-[10px] uppercase tracking-wider opacity-65">{choice.category}</span><Icon className="w-5 h-5 opacity-75" /></div>
                <div><h4 className="text-base font-semibold mb-2">{choice.name}</h4><p className="text-xs leading-relaxed opacity-75 min-h-[54px]">{choice.description}</p></div>
                <div className="text-sm font-semibold">{choice.priceLabel}</div>
                <button type="button" onClick={() => openRequest(choice)} className="mt-auto w-full inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 bg-[#35577D] hover:bg-[#2C4B6B] text-white text-xs font-semibold transition-colors">Request this service <ArrowRight className="w-3.5 h-3.5" /></button>
              </article>
            );
          })}
        </div>
      </section>

      <section className="flex flex-col gap-4">
        <div className="flex items-center gap-2"><Package className="w-4 h-4" /><h3 className="text-sm font-semibold">Managed Services</h3></div>
        {catalogueError && <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-300">{catalogueError}</div>}
        {isLoading ? (
          <div className="py-10 flex items-center justify-center gap-2 text-xs opacity-65"><Loader2 className="w-4 h-4 animate-spin" /> Loading available plans...</div>
        ) : managementChoices.length === 0 ? (
          <div className={`rounded-2xl border p-5 text-sm ${cardClass}`}>No managed service plans are currently available. Please try again later or contact Support.</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {managementChoices.map((choice) => (
              <article key={choice.id} className={`rounded-2xl border p-5 flex flex-col gap-4 ${cardClass}`}>
                <div className="flex items-center justify-between"><span className="text-[10px] uppercase tracking-wider opacity-65">{choice.category}</span><ShieldCheck className="w-5 h-5 opacity-75" /></div>
                <div><h4 className="text-base font-semibold mb-2">{choice.name}</h4><p className="text-xs leading-relaxed opacity-75 min-h-[54px]">{choice.description}</p></div>
                <div className="text-sm font-semibold">{choice.priceLabel}</div>
                {choice.features.length > 0 && <ul className="space-y-1.5 text-xs opacity-75">{choice.features.slice(0, 4).map((feature) => <li key={feature} className="flex gap-2"><CheckCircle2 className="w-3.5 h-3.5 shrink-0" />{feature}</li>)}</ul>}
                <button type="button" onClick={() => openRequest(choice)} className="mt-auto w-full inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 bg-[#35577D] hover:bg-[#2C4B6B] text-white text-xs font-semibold transition-colors">Request this service <ArrowRight className="w-3.5 h-3.5" /></button>
              </article>
            ))}
          </div>
        )}
      </section>

      {selected && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
          <button type="button" aria-label="Close service request" className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={closeModal} />
          <div className={`relative z-10 w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl border p-5 sm:p-6 shadow-2xl ${cardClass}`}>
            <div className="flex items-start justify-between gap-4 mb-5">
              <div><p className="text-[10px] uppercase tracking-wider opacity-65 mb-1">Service request</p><h3 className="text-lg font-bold">{selected.name}</h3><p className="text-xs opacity-70 mt-1">No payment is taken at this stage. We will review your requirements and confirm the next steps.</p></div>
              <button type="button" onClick={closeModal} disabled={isSubmitting} className="p-2 rounded-lg hover:bg-black/5 dark:hover:bg-white/5"><X className="w-4 h-4" /></button>
            </div>
            {submitted ? (
              <div className="py-8 text-center"><CheckCircle2 className="w-9 h-9 mx-auto mb-3 text-emerald-500" /><h4 className="text-base font-semibold mb-2">Request received</h4><p className="text-xs opacity-75">Thank you. AVIO CLOUD will contact you using the details on your account.</p><button type="button" onClick={closeModal} className="mt-5 rounded-xl px-5 py-2.5 bg-[#35577D] text-white text-xs font-semibold">Close</button></div>
            ) : (
              <form onSubmit={handleSubmit} className="flex flex-col gap-3">
                {submitError && <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-600 dark:text-red-400">{submitError}</div>}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1 text-xs"><span className="font-medium">Full name</span><input required value={fullName} onChange={(e) => setFullName(e.target.value)} className="rounded-lg border border-[#94A3B8]/40 bg-transparent px-3 py-2" /></label>
                  <label className="flex flex-col gap-1 text-xs"><span className="font-medium">Business name</span><input value={businessName} onChange={(e) => setBusinessName(e.target.value)} className="rounded-lg border border-[#94A3B8]/40 bg-transparent px-3 py-2" /></label>
                  <label className="flex flex-col gap-1 text-xs"><span className="font-medium">Email</span><input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="rounded-lg border border-[#94A3B8]/40 bg-transparent px-3 py-2" /></label>
                  <label className="flex flex-col gap-1 text-xs"><span className="font-medium">Phone / WhatsApp</span><input required value={phone} onChange={(e) => setPhone(e.target.value)} className="rounded-lg border border-[#94A3B8]/40 bg-transparent px-3 py-2" /></label>
                </div>
                <label className="flex flex-col gap-1 text-xs"><span className="font-medium">Current website (optional)</span><input value={websiteUrl} onChange={(e) => setWebsiteUrl(e.target.value)} placeholder="https://..." className="rounded-lg border border-[#94A3B8]/40 bg-transparent px-3 py-2" /></label>
                <label className="flex flex-col gap-1 text-xs"><span className="font-medium">What do you need?</span><textarea required minLength={10} maxLength={3000} rows={4} value={requirements} onChange={(e) => setRequirements(e.target.value)} placeholder="Tell us what you want to achieve, any important features, or your current challenges." className="rounded-lg border border-[#94A3B8]/40 bg-transparent px-3 py-2 resize-y" /></label>
                <div className="flex justify-end gap-2 pt-2"><button type="button" onClick={closeModal} disabled={isSubmitting} className="rounded-xl px-4 py-2 text-xs font-medium opacity-75">Cancel</button><button type="submit" disabled={isSubmitting} className="rounded-xl px-5 py-2.5 bg-[#35577D] hover:bg-[#2C4B6B] text-white text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-50">{isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : null} Submit request</button></div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
