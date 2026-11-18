import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { ArrowRight, Check, CheckCircle2, Code2, Globe, Layers, Package } from 'lucide-react';
import { usePortalAuth } from '../../context/PortalAuthContext';
import {
  Card,
  Button,
  Tabs,
  Modal,
  Field,
  Input,
  Textarea,
  ErrorBanner,
  EmptyState,
  SkeletonCard,
} from '../../components/portal-ui';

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
  {
    id: 'business-websites',
    name: 'Business Websites',
    category: 'Design & Development',
    description:
      'A professional website designed around your business, customers and goals.',
    priceLabel: 'From R7,000',
    features: [
      'Custom visual design',
      'Responsive pages',
      'Contact and enquiry functionality',
    ],
    kind: 'design',
  },
  {
    id: 'dashboards-systems',
    name: 'Dashboards & Systems',
    category: 'Design & Development',
    description:
      'Purpose-built dashboards and internal platforms that simplify business operations.',
    priceLabel: 'From R15,000',
    features: [
      'Custom workflows',
      'Role-based access where required',
      'Business-focused reporting',
    ],
    kind: 'design',
  },
  {
    id: 'custom-digital-solutions',
    name: 'Custom Digital Solutions',
    category: 'Design & Development',
    description:
      'A tailored build for specialised requirements that do not fit a standard package.',
    priceLabel: 'Custom quote',
    features: [
      'Scope-led discovery',
      'Tailored functionality',
      'A proposal based on requirements',
    ],
    kind: 'design',
  },
];

const formatRand = (cents: number) =>
  new Intl.NumberFormat('en-ZA', {
    style: 'currency',
    currency: 'ZAR',
    maximumFractionDigits: 0,
  }).format(cents / 100);

const intervalLabel = (interval: ServicePackage['billingInterval']) =>
  interval === 'annual' ? '/ year' : interval === 'once_off' ? ' once-off' : '/ month';

export function PortalServices() {
  const { user, token } = usePortalAuth();
  const [packages, setPackages] = useState<ServicePackage[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [catalogueError, setCatalogueError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [sectionFilter, setSectionFilter] = useState<'all' | 'design' | 'management'>('all');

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

  const loadPackages = useCallback(async () => {
    try {
      setIsLoading(true);
      setCatalogueError(null);
      const response = await fetch('/api/services/packages', { cache: 'no-store' });
      const json = await response.json();
      if (!response.ok || !json.success || !Array.isArray(json.packages)) {
        throw new Error(json.error || 'Service packages are temporarily unavailable.');
      }
      setPackages(json.packages.filter((item: ServicePackage) => item.isActive !== false));
    } catch (error: any) {
      setCatalogueError(error.message || 'Unable to load management plans.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPackages();
  }, [loadPackages, reloadKey]);

  const managementChoices = useMemo<ServiceChoice[]>(
    () =>
      packages.map((item) => ({
        id: item.id,
        name: item.name,
        category: 'Managed Services',
        description: item.description,
        priceLabel:
          item.subtotalCents > 0
            ? `${formatRand(item.subtotalCents)}${intervalLabel(item.billingInterval)} · ex VAT`
            : 'Request a quote',
        features: Array.isArray(item.features) ? item.features : [],
        kind: 'management',
      })),
    [packages]
  );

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
      setSubmitError(
        'Please complete your contact details and provide at least 10 characters about what you need.'
      );
      return;
    }
    try {
      setIsSubmitting(true);
      setSubmitError(null);
      const endpoint =
        selected.kind === 'design' ? '/api/design-leads' : '/api/management-leads';
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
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
      if (!response.ok || !json.success) {
        throw new Error(
          json.error || 'We could not submit your service request. Please try again.'
        );
      }
      setSubmitted(true);
    } catch (error: any) {
      setSubmitError(error.message || 'Unable to submit your service request.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-7">
      {/* Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p className="text-xs text-[var(--portal-text-secondary)]">
          Request additional builds or ongoing managed plans directly from your account.
        </p>

        <Tabs
          variant="segmented"
          ariaLabel="Filter service catalogue"
          value={sectionFilter}
          onChange={setSectionFilter}
          items={[
            { id: 'all', label: 'All services' },
            { id: 'design', label: 'Design & Development', count: DESIGN_CHOICES.length },
            { id: 'management', label: 'Managed Plans', count: managementChoices.length },
          ]}
        />
      </div>

      {/* Design & Development */}
      {(sectionFilter === 'all' || sectionFilter === 'design') && (
        <section className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Code2 className="w-4 h-4 text-[var(--portal-text-muted)]" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-[var(--portal-text)]">
                Design & Development
              </h2>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {DESIGN_CHOICES.map((choice, index) => {
              const Icon = index === 0 ? Globe : index === 1 ? Layers : Code2;
              return (
                <Card key={choice.id} padding="md" className="flex flex-col gap-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <span className="text-[11px] font-mono text-[var(--portal-text-muted)] block mb-1">
                        {choice.category}
                      </span>
                      <h3 className="text-base font-semibold tracking-tight text-[var(--portal-text)]">
                        {choice.name}
                      </h3>
                    </div>
                    <Icon
                      className="w-4 h-4 text-[var(--portal-text-muted)] shrink-0 mt-1"
                      aria-hidden="true"
                    />
                  </div>

                  <p className="text-xs text-[var(--portal-text-secondary)] leading-relaxed">
                    {choice.description}
                  </p>

                  <div className="text-sm font-semibold tabular-nums text-[var(--portal-text)]">
                    {choice.priceLabel}
                  </div>

                  <ul className="space-y-1.5 text-xs text-[var(--portal-text-secondary)] border-t border-[var(--portal-border)] pt-3">
                    {choice.features.map((feature) => (
                      <li key={feature} className="flex items-start gap-2">
                        <Check
                          className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[var(--portal-text-muted)]"
                          aria-hidden="true"
                        />
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>

                  <div className="mt-auto pt-2">
                    <Button
                      variant="secondary"
                      size="md"
                      fullWidth
                      onClick={() => openRequest(choice)}
                      rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
                    >
                      Request this service
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>
        </section>
      )}

      {/* Managed Services */}
      {(sectionFilter === 'all' || sectionFilter === 'management') && (
        <section className="flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <Package className="w-4 h-4 text-[var(--portal-text-muted)]" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-[var(--portal-text)]">
              Managed Plans & Subscriptions
            </h2>
          </div>

          {catalogueError && (
            <ErrorBanner
              message={catalogueError}
              onRetry={() => setReloadKey((k) => k + 1)}
            />
          )}

          {isLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              <SkeletonCard rows={4} />
              <SkeletonCard rows={4} />
              <SkeletonCard rows={4} />
            </div>
          ) : managementChoices.length === 0 ? (
            <Card padding="none">
              <EmptyState
                icon={<Package className="w-5 h-5" />}
                title="No managed service plans available right now"
                description="Please try again shortly or reach out through the Support tab for a custom quote."
              />
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {managementChoices.map((choice) => (
                <Card key={choice.id} padding="md" className="flex flex-col gap-4">
                  <div className="min-w-0">
                    <span className="text-[11px] font-mono text-[var(--portal-text-muted)] block mb-1">
                      {choice.category}
                    </span>
                    <h3 className="text-base font-semibold tracking-tight text-[var(--portal-text)]">
                      {choice.name}
                    </h3>
                  </div>

                  <p className="text-xs text-[var(--portal-text-secondary)] leading-relaxed">
                    {choice.description}
                  </p>

                  <div className="text-sm font-semibold tabular-nums text-[var(--portal-text)]">
                    {choice.priceLabel}
                  </div>

                  {choice.features.length > 0 && (
                    <ul className="space-y-1.5 text-xs text-[var(--portal-text-secondary)] border-t border-[var(--portal-border)] pt-3">
                      {choice.features.slice(0, 4).map((feature) => (
                        <li key={feature} className="flex items-start gap-2">
                          <Check
                            className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[var(--portal-text-muted)]"
                            aria-hidden="true"
                          />
                          <span>{feature}</span>
                        </li>
                      ))}
                    </ul>
                  )}

                  <div className="mt-auto pt-2">
                    <Button
                      variant="primary"
                      size="md"
                      fullWidth
                      onClick={() => openRequest(choice)}
                      rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
                    >
                      Request this service
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Service Request Modal */}
      <Modal
        open={Boolean(selected)}
        onClose={closeModal}
        title={selected ? `Request: ${selected.name}` : 'Service request'}
        description="No payment is taken at this stage. Our team will review your requirements and confirm the next steps."
        size="md"
        preventClose={isSubmitting}
      >
        {submitted ? (
          <div className="py-6 text-center flex flex-col items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
            </div>
            <h4 className="text-base font-semibold text-[var(--portal-text)]">
              Request received
            </h4>
            <p className="text-xs text-[var(--portal-text-secondary)] max-w-sm leading-relaxed">
              Thank you. AVIO CLOUD will review your request and follow up using your account contact details.
            </p>
            <div className="pt-2">
              <Button variant="primary" onClick={closeModal}>
                Close
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            {submitError && <ErrorBanner message={submitError} />}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <Field label="Full name" htmlFor="service-req-name" required>
                <Input
                  id="service-req-name"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                />
              </Field>
              <Field label="Business name" htmlFor="service-req-business">
                <Input
                  id="service-req-business"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                />
              </Field>
              <Field label="Email" htmlFor="service-req-email" required>
                <Input
                  id="service-req-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </Field>
              <Field label="Phone / WhatsApp" htmlFor="service-req-phone" required>
                <Input
                  id="service-req-phone"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </Field>
            </div>

            <Field label="Current website (optional)" htmlFor="service-req-website">
              <Input
                id="service-req-website"
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
                placeholder="https://..."
              />
            </Field>

            <Field
              label="What do you need?"
              htmlFor="service-req-requirements"
              required
              hint="Minimum 10 characters"
            >
              <Textarea
                id="service-req-requirements"
                required
                minLength={10}
                maxLength={3000}
                rows={4}
                value={requirements}
                onChange={(e) => setRequirements(e.target.value)}
                placeholder="Tell us what you want to achieve, key features, or current challenges."
              />
            </Field>

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={closeModal} disabled={isSubmitting}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" isLoading={isSubmitting}>
                Submit request
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
