import React, { useState, useEffect, useCallback } from 'react';
import {
  ArrowRight,
  ArrowLeft,
  Server,
  RefreshCw,
  LayoutDashboard,
  HelpCircle,
  Loader2,
  AlertCircle,
  CheckCircle2,
  CreditCard,
  Building2,
  ShieldCheck,
  Copy,
  Layers,
} from 'lucide-react';
import { useRouter } from '../router/RouterContext';
import { OnboardingModalShell } from './OnboardingModalShell';
import { getStoredReferralCode } from '../lib/referral';
import type { ServicePackage, ServicePackageBillingInterval } from '../portal/types';
import { calculateVatCentsBigInt, parseVatBasisPoints } from '@/shared/financialMath';

export interface ManagementOnboardingModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialService?:
    | 'Managed Hosting'
    | 'Website Care'
    | 'Systems Management'
    | 'Not sure — help me choose'
    | string;
  initialOrderId?: string;
}

interface OnboardingPackageOption {
  id: string;
  name: string;
  category: string;
  description: string;
  subtotalCents: number;
  vatRate: number;
  vatAmountCents: number;
  totalAmountCents: number;
  billingInterval: ServicePackageBillingInterval;
  features: string[];
  isCustomQuote?: boolean;
}

const CUSTOM_QUOTE_OPTION: OnboardingPackageOption = {
  id: 'custom-quote',
  name: 'Custom Technical Scoping',
  category: 'custom',
  description:
    'Tell us about your digital infrastructure and we will advise on the ideal management tier.',
  subtotalCents: 0,
  vatRate: 0,
  vatAmountCents: 0,
  totalAmountCents: 0,
  billingInterval: 'monthly',
  features: [
    'Technical architecture audit & assessment',
    'Custom SLA & resource specification',
    'Transparent itemised quotation',
  ],
  isCustomQuote: true,
};

function calculateVatCentsFromRate(subtotalCents: number, vatRate: number): number {
  const safeSubtotal = Math.max(0, Math.round(subtotalCents));
  const parsed = parseVatBasisPoints(vatRate, 0);
  return calculateVatCentsBigInt(safeSubtotal, parsed.valid ? parsed.bps : 0);
}

function formatZar(cents: number, decimals = 2): string {
  const rands = cents / 100;
  return `R${rands.toLocaleString('en-ZA', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

function formatIntervalSuffix(interval: ServicePackageBillingInterval): string {
  if (interval === 'annual') return '/ yr';
  if (interval === 'once_off') return 'once-off';
  return '/ mo';
}

function resolvePackageIdFromInitial(
  raw: string | undefined,
  packages: OnboardingPackageOption[]
): { packageId: string | null; requestedExplicitId: string | null } {
  if (!raw) {
    return { packageId: packages[0]?.id || null, requestedExplicitId: null };
  }

  const clean = raw.toLowerCase().trim();
  if (clean.includes('not sure') || clean.includes('choose') || clean.includes('help') || clean === 'custom-quote') {
    return { packageId: 'custom-quote', requestedExplicitId: 'custom-quote' };
  }

  let mappedId: string | null = null;
  if (clean === 'hosting-essential' || clean === 'managed hosting' || clean === 'managed-hosting') {
    mappedId = 'hosting-essential';
  } else if (
    clean === 'hosting-plus' ||
    clean.includes('care') ||
    clean.includes('upkeep') ||
    clean.includes('plus')
  ) {
    mappedId = 'hosting-plus';
  } else if (
    clean === 'hosting-enterprise' ||
    clean.includes('system') ||
    clean.includes('enterprise') ||
    clean.includes('dashboard') ||
    clean.includes('discuss') ||
    clean.includes('requirement')
  ) {
    mappedId = 'hosting-enterprise';
  }

  const exactMatch = packages.find(
    (p) =>
      p.id.toLowerCase() === clean ||
      (mappedId && p.id === mappedId) ||
      p.name.toLowerCase() === clean
  );

  if (exactMatch) {
    return { packageId: exactMatch.id, requestedExplicitId: mappedId || raw };
  }

  return {
    packageId: packages[0]?.id || null,
    requestedExplicitId: mappedId || (clean !== 'managed hosting' ? raw : null),
  };
}

function getPackageIcon(id: string, category: string): React.ComponentType<{ className?: string }> {
  if (id === 'custom-quote') return HelpCircle;
  if (id === 'hosting-plus' || category === 'care') return RefreshCw;
  if (id === 'hosting-enterprise') return LayoutDashboard;
  if (category === 'custom' || category === 'design') return Layers;
  return Server;
}

export function ManagementOnboardingModal({
  isOpen,
  onClose,
  initialService = 'Managed Hosting',
  initialOrderId,
}: ManagementOnboardingModalProps) {
  const { navigate } = useRouter();

  // Wizard state: 1: Package Review, 2: Customer Details, 3: On-Site Payment
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCharging, setIsCharging] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);
  const [copiedBankRef, setCopiedBankRef] = useState(false);

  // Authoritative package catalog state from GET /api/services/packages
  const [packagesLoading, setPackagesLoading] = useState(false);
  const [packagesError, setPackagesError] = useState<string | null>(null);
  const [livePackages, setLivePackages] = useState<OnboardingPackageOption[]>([]);
  const [selectedPackageId, setSelectedPackageId] = useState<string>('custom-quote');
  const [unavailableNotice, setUnavailableNotice] = useState<string | null>(null);

  // Form State
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [requirements, setRequirements] = useState('');
  const [preferredContactMethod] = useState<'Email' | 'WhatsApp' | 'Phone call'>('Email');
  const [honeypot, setHoneypot] = useState('');

  // Payment State
  const [paymentMethodTab, setPaymentMethodTab] = useState<'card' | 'eft'>('card');
  const [createdOrder, setCreatedOrder] = useState<any | null>(null);
  const [createdInvoice, setCreatedInvoice] = useState<any | null>(null);
  const [createdCheckoutSession, setCreatedCheckoutSession] = useState<{
    accessCode?: string;
    reference?: string;
  } | null>(null);
  const [completedPayment, setCompletedPayment] = useState<any | null>(null);
  const [invitationUrl, setInvitationUrl] = useState<string | null>(null);
  const [gatewayEnv, setGatewayEnv] = useState<'test' | 'live'>('test');

  // Field validation errors
  const [errors, setErrors] = useState<Record<string, string>>({});

  const allPackageOptions: OnboardingPackageOption[] = [...livePackages, CUSTOM_QUOTE_OPTION];

  const currentPkg =
    allPackageOptions.find((p) => p.id === selectedPackageId) ||
    livePackages[0] ||
    CUSTOM_QUOTE_OPTION;

  // Prefer server-calculated invoice amounts once checkout order & invoice exist
  const activeSubtotalCents =
    typeof createdInvoice?.subtotalCents === 'number'
      ? createdInvoice.subtotalCents
      : currentPkg.subtotalCents;
  const activeVatRate =
    typeof createdInvoice?.vatRate === 'number' ? createdInvoice.vatRate : currentPkg.vatRate;
  const activeVatCents =
    typeof createdInvoice?.vatCents === 'number'
      ? createdInvoice.vatCents
      : typeof createdInvoice?.vatAmountCents === 'number'
        ? createdInvoice.vatAmountCents
        : currentPkg.vatAmountCents;
  const activeTotalCents =
    typeof createdInvoice?.totalAmountCents === 'number'
      ? createdInvoice.totalAmountCents
      : typeof createdInvoice?.totalCents === 'number'
        ? createdInvoice.totalCents
        : currentPkg.totalAmountCents;

  const fetchGatewayConfig = useCallback(async () => {
    try {
      const res = await fetch('/api/payments/public-key');
      if (res.ok) {
        const data = await res.json();
        if (data.publicKey) {
          setGatewayEnv(data.environment || 'test');
        }
      }
    } catch (err) {
      console.warn('Notice fetching payment gateway configuration:', err);
    }
  }, []);

  const fetchLivePackages = useCallback(
    async (requestedService?: string): Promise<OnboardingPackageOption[]> => {
      try {
        setPackagesLoading(true);
        setPackagesError(null);
        setUnavailableNotice(null);

        const res = await fetch('/api/services/packages');
        const data = await res.json().catch(() => ({}));

        if (!res.ok || !data.success || !Array.isArray(data.packages)) {
          throw new Error(data.error || 'Unable to load live service packages.');
        }

        const normalized: OnboardingPackageOption[] = (data.packages as ServicePackage[])
          .filter((pkg) => pkg.isActive !== false)
          .sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0))
          .map((pkg) => {
            const subtotal = Number(pkg.subtotalCents || 0);
            const rate = Number(pkg.vatRate ?? 0);
            const vatCents = calculateVatCentsFromRate(subtotal, rate);
            const total =
              typeof pkg.totalCents === 'number' && pkg.totalCents >= 0
                ? pkg.totalCents
                : subtotal + vatCents;

            return {
              id: pkg.id,
              name: pkg.name,
              category: pkg.category || 'hosting',
              description: pkg.description || '',
              subtotalCents: subtotal,
              vatRate: rate,
              vatAmountCents: vatCents,
              totalAmountCents: total,
              billingInterval: pkg.billingInterval || 'monthly',
              features: Array.isArray(pkg.features) ? pkg.features : [],
            };
          });

        setLivePackages(normalized);

        const resolved = resolvePackageIdFromInitial(requestedService, normalized);
        if (resolved.packageId) {
          setSelectedPackageId(resolved.packageId);
          if (
            resolved.requestedExplicitId &&
            resolved.requestedExplicitId !== 'custom-quote' &&
            !normalized.some(
              (p) =>
                p.id === resolved.requestedExplicitId ||
                p.id === resolved.packageId ||
                p.name.toLowerCase() === resolved.requestedExplicitId?.toLowerCase()
            )
          ) {
            setUnavailableNotice(
              'The requested package is currently inactive or unavailable. Please select an active package below.'
            );
          }
        } else {
          setSelectedPackageId('custom-quote');
        }

        return normalized;
      } catch (err: any) {
        setLivePackages([]);
        setSelectedPackageId('custom-quote');
        setPackagesError(
          err?.message || 'Unable to load current service pricing. Please retry.'
        );
        return [];
      } finally {
        setPackagesLoading(false);
      }
    },
    []
  );

  // Resume abandoned order
  const resumeOrder = useCallback(
    async (orderId: string, loadedPackages: OnboardingPackageOption[]) => {
      try {
        setIsSubmitting(true);
        const res = await fetch(`/api/services/checkout-order/${encodeURIComponent(orderId)}`);
        if (res.ok) {
          const data = await res.json();
          if (data.success && data.order) {
            setCreatedOrder(data.order);
            setCreatedInvoice(data.invoice);
            setFullName(data.order.customerFullName || '');
            setEmail(data.order.customerEmail || '');
            setPhone(data.order.customerPhone || '');
            setBusinessName(data.order.customerBusinessName || '');
            setWebsiteUrl(data.order.websiteUrl || '');

            const matchedPkg = loadedPackages.find(
              (p) => p.id === data.order.packageId || p.name === data.order.packageName
            );
            if (matchedPkg) {
              setSelectedPackageId(matchedPkg.id);
            }

            setStep(3);
          }
        }
      } catch (err) {
        console.warn('Could not resume order:', err);
      } finally {
        setIsSubmitting(false);
      }
    },
    []
  );

  // Reset or initialize on open
  useEffect(() => {
    if (!isOpen) return;

    setStep(1);
    setIsSuccess(false);
    setErrorMessage(null);
    setErrors({});
    setCompletedPayment(null);
    setInvitationUrl(null);
    setCreatedOrder(null);
    setCreatedInvoice(null);
    setCreatedCheckoutSession(null);

    fetchGatewayConfig();
    fetchLivePackages(initialService).then((loaded) => {
      if (initialOrderId) {
        resumeOrder(initialOrderId, loaded);
      }
    });
  }, [isOpen, initialService, initialOrderId, fetchGatewayConfig, fetchLivePackages, resumeOrder]);

  // Validation for Step 1
  const validateStep1 = (): boolean => {
    const newErrors: Record<string, string> = {};
    if (!selectedPackageId || !selectedPackageId.trim()) {
      newErrors.selectedService = 'Please select a managed services tier.';
    }
    if (selectedPackageId !== 'custom-quote' && !livePackages.some((p) => p.id === selectedPackageId)) {
      newErrors.selectedService = 'Please wait for live package pricing to load or choose a custom inquiry.';
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // Validation for Step 2
  const validateStep2 = (): boolean => {
    const newErrors: Record<string, string> = {};

    const nameTrim = fullName.trim();
    if (!nameTrim) {
      newErrors.fullName = 'Full name is required.';
    } else if (nameTrim.length < 2) {
      newErrors.fullName = 'Please enter your full name.';
    }

    const emailTrim = email.trim();
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailTrim) {
      newErrors.email = 'Email address is required.';
    } else if (!emailPattern.test(emailTrim)) {
      newErrors.email = 'Please provide a valid email address.';
    }

    const phoneTrim = phone.trim();
    if (!phoneTrim) {
      newErrors.phone = 'Phone or WhatsApp number is required.';
    } else {
      const digitsOnly = phoneTrim.replace(/\D/g, '');
      if (digitsOnly.length < 7) {
        newErrors.phone = 'Please provide a valid phone or WhatsApp number.';
      }
    }

    if (websiteUrl.trim()) {
      const urlPattern = /^(https?:\/\/)?([a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}(\/.*)?$/i;
      if (!urlPattern.test(websiteUrl.trim())) {
        newErrors.websiteUrl = 'Please enter a valid website address (e.g. company.co.za).';
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleStep1Continue = () => {
    setErrorMessage(null);
    if (validateStep1()) {
      setStep(2);
    }
  };

  // Transition from Step 2 to Step 3: Initialize Direct Order & Invoice
  const handleStep2Continue = async () => {
    setErrorMessage(null);
    if (!validateStep2()) return;

    // If custom quote selected, submit as Path B inquiry instead of direct checkout
    if (selectedPackageId === 'custom-quote' || currentPkg.isCustomQuote) {
      await handleSalesInquirySubmit();
      return;
    }

    try {
      setIsSubmitting(true);

      const response = await fetch('/api/services/checkout-direct', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          packageId: currentPkg.id,
          fullName: fullName.trim(),
          email: email.trim().toLowerCase(),
          phone: phone.trim(),
          businessName: businessName.trim() || undefined,
          websiteUrl: websiteUrl.trim() || undefined,
          requirements: requirements.trim() || undefined,
          referralCode: getStoredReferralCode() || undefined,
          honeypot,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || 'Failed to initialize order. Please try again.');
      }

      setCreatedOrder(data.order);
      setCreatedInvoice(data.invoice);
      setCreatedCheckoutSession(
        data.accessCode || data.session?.accessCode || data.reference || data.session?.reference
          ? {
              accessCode: data.accessCode || data.session?.accessCode,
              reference: data.reference || data.session?.reference,
            }
          : null
      );
      setStep(3);
    } catch (err: any) {
      setErrorMessage(err.message || 'An error occurred initializing your order. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Path B Sales Inquiry Submission
  const handleSalesInquirySubmit = async () => {
    try {
      setIsSubmitting(true);
      setErrorMessage(null);

      const response = await fetch('/api/management-leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: fullName.trim(),
          email: email.trim().toLowerCase(),
          phone: phone.trim(),
          businessName: businessName.trim() || undefined,
          requestedService: currentPkg.isCustomQuote ? 'Not sure — help me choose' : currentPkg.name,
          websiteUrl: websiteUrl.trim() || undefined,
          requirements: requirements.trim() || 'Custom technical scoping requested.',
          preferredContactMethod,
          sourcePage: typeof window !== 'undefined' ? window.location.pathname : '/managed-hosting',
          referralCode: getStoredReferralCode() || undefined,
          honeypot,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || 'Failed to submit inquiry.');
      }

      setIsSuccess(true);
    } catch (err: any) {
      setErrorMessage(err.message || 'Error submitting request. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Complete the server-initialized Paystack transaction in the on-site popup.
  const handlePayWithCard = async () => {
    if (!createdInvoice && !createdOrder) {
      setErrorMessage('Order details missing. Please go back and try again.');
      return;
    }

    setErrorMessage(null);
    setIsCharging(true);

    const invId = createdInvoice?.id || createdOrder?.invoice_id || createdOrder?.invoiceId;
    const ordId = createdOrder?.id;
    const customerEmail = email.trim().toLowerCase();

    try {
      let checkoutSession = createdCheckoutSession;
      if (!checkoutSession?.accessCode) {
        const res = await fetch('/api/services/paystack/initialize', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            orderId: ordId,
            invoiceId: invId,
            email: customerEmail,
          }),
        });

        const data = await res.json();
        if (!res.ok || !data.success) {
          throw new Error(data.error || 'Failed to initialize embedded Paystack checkout.');
        }

        checkoutSession = {
          accessCode: data.accessCode || data.session?.accessCode,
          reference: data.reference || data.session?.reference,
        };
        setCreatedCheckoutSession(checkoutSession);
      }

      if (!checkoutSession?.accessCode) {
        if (gatewayEnv === 'test' && checkoutSession?.reference) {
          setErrorMessage('Embedded card checkout is unavailable with the placeholder test gateway. Use the test simulation below; live payments open securely on this page.');
          return;
        }
        throw new Error('Paystack did not return an embedded checkout access code. No hosted checkout redirect will be used.');
      }

      const PaystackPop = (window as any).PaystackPop;
      if (typeof PaystackPop !== 'function') {
        throw new Error('Secure checkout could not load. Refresh the page and try again.');
      }

      const popup = new PaystackPop();
      popup.resumeTransaction(checkoutSession.accessCode, {
        onSuccess: async (transaction: any) => {
          const reference = transaction?.reference || transaction?.trxref;
          if (!reference) {
            setErrorMessage('Paystack completed checkout without returning a transaction reference. Contact support before retrying.');
            setIsCharging(false);
            return;
          }
          await processCardTokenCharge(reference, invId, ordId);
        },
        onCancel: () => {
          setErrorMessage('Payment was cancelled. No payment has been recorded.');
          setIsCharging(false);
        },
        onError: (error: any) => {
          setErrorMessage(error?.message || 'Paystack could not load the secure checkout. Please try again.');
          setIsCharging(false);
        },
      });
    } catch (err: any) {
      setErrorMessage(err.message || 'Unable to open Paystack secure checkout.');
    } finally {
      setIsCharging(false);
    }
  };

  // Charge token server-side via POST /api/services/charge-token
  const processCardTokenCharge = async (token: string, invoiceId: string, orderId?: string) => {
    try {
      setIsCharging(true);
      setErrorMessage(null);

      const res = await fetch('/api/services/charge-token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId,
          invoiceId,
          token,
          email: email.trim().toLowerCase(),
        }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Payment processing failed. Please verify your card details.');
      }

      setCompletedPayment(data.payment || { receiptNumber: `RCT-${Date.now().toString().slice(-4)}` });
      setInvitationUrl(data.invitationUrl || null);
      setIsSuccess(true);
    } catch (err: any) {
      setErrorMessage(err.message || 'An unexpected error occurred during card charging.');
    } finally {
      setIsCharging(false);
    }
  };

  // Complete Order via EFT Payment option
  const handleConfirmEftOrder = () => {
    setIsSuccess(true);
  };

  const handleCopyBankingRef = () => {
    const ref = createdInvoice?.invoiceNumber || createdInvoice?.invoice_number || 'AVIO-HOSTING';
    navigator.clipboard?.writeText(ref);
    setCopiedBankRef(true);
    setTimeout(() => setCopiedBankRef(false), 2500);
  };

  const handleResetAndClose = () => {
    setIsSuccess(false);
    setStep(1);
    setCreatedOrder(null);
    setCreatedInvoice(null);
    setCreatedCheckoutSession(null);
    setCompletedPayment(null);
    setInvitationUrl(null);
    setErrorMessage(null);
    setErrors({});
    onClose();
  };

  const handleBackToHome = () => {
    handleResetAndClose();
    navigate('/');
  };

  const handleGoToPortal = () => {
    const target = invitationUrl || '/portal/billing';
    handleResetAndClose();
    navigate(target);
  };

  const stepHeadings = {
    1: {
      heading: 'Select Managed Service Package',
      supportingText:
        'Transparent pricing loaded live from our service catalogue. No automatic card deductions.',
    },
    2: {
      heading: 'Your Contact & Domain Details',
      supportingText: 'Provide your details for invoice generation and service provisioning.',
    },
    3: {
      heading: 'Complete On-Site Payment',
      supportingText:
        'Pay securely online with your card via Paystack, or choose direct EFT bank transfer.',
    },
  };

  const subtotalLabel =
    currentPkg.billingInterval === 'annual'
      ? 'Annual Service Subtotal:'
      : currentPkg.billingInterval === 'once_off'
        ? 'Once-Off Service Subtotal:'
        : 'Monthly Service Subtotal:';

  const totalDueLabel =
    currentPkg.billingInterval === 'annual'
      ? 'Total Annual Amount Due:'
      : currentPkg.billingInterval === 'once_off'
        ? 'Total Amount Due:'
        : 'Total First Month Due:';

  const renderFooter = () => {
    if (step === 1) {
      return (
        <div className="flex items-center justify-between w-full">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="btn-mirage-ghost text-xs px-4 py-2"
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={handleStep1Continue}
            disabled={packagesLoading && selectedPackageId !== 'custom-quote'}
            className="btn-mirage-primary text-xs gap-1.5 px-5 py-2.5 disabled:opacity-50"
          >
            <span>Continue</span>
            <ArrowRight className="w-3.5 h-3.5 text-current" />
          </button>
        </div>
      );
    }

    if (step === 2) {
      return (
        <div className="flex items-center justify-between w-full">
          <button
            type="button"
            onClick={() => setStep(1)}
            disabled={isSubmitting}
            className="btn-mirage-secondary text-xs gap-1.5 px-4 py-2"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-current" />
            <span>Back</span>
          </button>

          <button
            type="button"
            onClick={handleStep2Continue}
            disabled={isSubmitting}
            className="btn-mirage-primary text-xs gap-1.5 px-5 py-2.5"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin text-current" />
                <span>Preparing Invoice...</span>
              </>
            ) : currentPkg.isCustomQuote ? (
              <>
                <span>Submit Sales Inquiry</span>
                <ArrowRight className="w-3.5 h-3.5 text-current" />
              </>
            ) : (
              <>
                <span>Continue to Payment</span>
                <ArrowRight className="w-3.5 h-3.5 text-current" />
              </>
            )}
          </button>
        </div>
      );
    }

    return (
      <div className="flex items-center justify-between w-full">
        <button
          type="button"
          onClick={() => setStep(2)}
          disabled={isCharging}
          className="btn-mirage-secondary text-xs gap-1.5 px-4 py-2"
        >
          <ArrowLeft className="w-3.5 h-3.5 text-current" />
          <span>Edit Details</span>
        </button>

        {paymentMethodTab === 'card' ? (
          <button
            type="button"
            onClick={handlePayWithCard}
            disabled={isCharging}
            className="btn-mirage-primary text-xs gap-2 px-6 py-2.5"
          >
            {isCharging ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin text-current" />
                <span>Authorizing Payment...</span>
              </>
            ) : (
              <>
                <CreditCard className="w-3.5 h-3.5 text-current" />
                <span>Pay {formatZar(activeTotalCents)} with Card</span>
              </>
            )}
          </button>
        ) : (
          <button
            type="button"
            onClick={handleConfirmEftOrder}
            disabled={isSubmitting}
            className="btn-mirage-primary text-xs gap-2 px-6 py-2.5"
          >
            <span>Confirm EFT Order</span>
            <ArrowRight className="w-3.5 h-3.5 text-current" />
          </button>
        )}
      </div>
    );
  };

  return (
    <OnboardingModalShell
      isOpen={isOpen}
      onClose={onClose}
      badgeTitle="MANAGED SERVICES ONBOARDING"
      currentStep={step}
      isSuccess={isSuccess}
      isSubmitting={isSubmitting || isCharging}
      heading={stepHeadings[step].heading}
      supportingText={stepHeadings[step].supportingText}
      errorMessage={errorMessage}
      footer={renderFooter()}
    >
      {/* Honeypot field for spam prevention */}
      <input
        type="text"
        name="company_tax_id"
        value={honeypot}
        onChange={(e) => setHoneypot(e.target.value)}
        tabIndex={-1}
        autoComplete="off"
        className="hidden opacity-0 absolute -z-10 h-0 w-0"
        aria-hidden="true"
      />

      {/* Global Error Banner */}
      {errorMessage && (
        <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 text-xs flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="flex-1">
            <span className="font-semibold block">Notice</span>
            <span>{errorMessage}</span>
          </div>
        </div>
      )}

      {isSuccess ? (
        /* STEP 4: Branded Confirmation Screen */
        <div className="text-center py-4 sm:py-6 px-1 sm:px-4 flex flex-col items-center gap-3.5">
          <div className="w-12 h-12 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center justify-center">
            <CheckCircle2 className="w-6 h-6 stroke-[2.5]" />
          </div>

          <span className="text-[10px] sm:text-xs font-mono font-semibold tracking-wider text-emerald-600 dark:text-emerald-400 uppercase">
            {currentPkg.isCustomQuote
              ? 'SCOPING REQUEST RECEIVED'
              : completedPayment
                ? 'MANAGED SERVICE ACTIVATED'
                : 'ORDER CONFIRMED — INVOICE ISSUED'}
          </span>

          <h3 className="text-xl sm:text-2xl font-extrabold tracking-tight text-light-text dark:text-[#F1F4F8] leading-snug">
            {currentPkg.isCustomQuote
              ? 'Thank you. Our technical team will contact you shortly.'
              : completedPayment
                ? 'Welcome to AVIO CLOUD. Your service is now live!'
                : 'Thank you for your order. Your invoice is ready.'}
          </h3>

          <p className="text-xs sm:text-sm text-light-text-secondary dark:text-[#AAB7C7] leading-relaxed max-w-md mx-auto">
            {currentPkg.isCustomQuote
              ? `We have received your custom scoping inquiry and will reach out to ${email} within 1 business day.`
              : completedPayment
                ? `We have confirmed your payment for ${currentPkg.name}. Your tax invoice and service onboarding documentation have been dispatched to ${email}.`
                : `Your direct order has been reserved. Please complete EFT payment using your invoice number reference. Your invoice has been emailed to ${email}.`}
          </p>

          {/* Transaction & Order Summary Card */}
          {!currentPkg.isCustomQuote && (
            <div className="w-full text-left my-2 p-4 rounded-2xl border border-light-border dark:border-[#526984]/40 bg-light-surface dark:bg-[#172438] space-y-2 text-xs">
              <div className="flex items-center justify-between pb-2 border-b border-light-border dark:border-[#526984]/30">
                <span className="text-light-text-secondary dark:text-[#AAB7C7]">Invoice Reference:</span>
                <span className="font-mono font-bold text-light-text dark:text-[#F1F4F8] tabular-nums">
                  {createdInvoice?.invoiceNumber || createdInvoice?.invoice_number || 'INV-2026-CONFIRMED'}
                </span>
              </div>
              {completedPayment && (
                <div className="flex items-center justify-between pb-2 border-b border-light-border dark:border-[#526984]/30">
                  <span className="text-light-text-secondary dark:text-[#AAB7C7]">Payment Receipt:</span>
                  <span className="font-mono text-light-text dark:text-[#F1F4F8] tabular-nums">
                    {completedPayment.receiptNumber || completedPayment.receipt_number || 'RCT-COMPLETED'}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between pb-2 border-b border-light-border dark:border-[#526984]/30">
                <span className="text-light-text-secondary dark:text-[#AAB7C7]">Selected Package:</span>
                <span className="font-semibold text-light-text dark:text-[#F1F4F8]">{currentPkg.name}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-light-text-secondary dark:text-[#AAB7C7]">
                  Amount ({activeVatRate > 0 ? `incl. ${activeVatRate}% VAT` : '0% VAT'}):
                </span>
                <span className="font-mono font-bold text-light-text dark:text-[#F1F4F8] tabular-nums">
                  {formatZar(activeTotalCents)}
                </span>
              </div>
            </div>
          )}

          {/* What Happens Next Guide */}
          <div className="w-full text-left p-3.5 rounded-2xl border border-[#35577D]/30 bg-[#35577D]/10 dark:bg-[#35577D]/20 text-xs text-light-text dark:text-[#F1F4F8] space-y-2">
            <span className="font-bold text-[#35577D] dark:text-[#AAB7C7] uppercase tracking-wider text-[10px] block">
              What happens next
            </span>
            <ol className="list-decimal pl-4 space-y-1 text-light-text-secondary dark:text-[#AAB7C7] text-[11px]">
              <li>A formal tax invoice and confirmation have been dispatched to <strong>{email}</strong>.</li>
              <li>Our technical operations team will initiate server provisioning and DNS verification within 1 business day.</li>
              <li>You can access your Client Portal to monitor service status, invoices, and support tickets.</li>
            </ol>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-col sm:flex-row items-center gap-2.5 w-full pt-2">
            <button
              type="button"
              onClick={handleGoToPortal}
              className="btn-mirage-primary w-full sm:flex-1 text-xs uppercase tracking-wider py-3 px-6 gap-2"
            >
              <span>Access Client Portal</span>
              <ArrowRight className="w-3.5 h-3.5 text-current" />
            </button>
            <button
              type="button"
              onClick={handleBackToHome}
              className="btn-mirage-secondary w-full sm:w-auto text-xs uppercase tracking-wider py-3 px-5"
            >
              Back to Home
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* STEP 1: Package Selection & Scope Review */}
          {step === 1 && (
            <div className="space-y-4">
              {unavailableNotice && (
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-700 dark:text-amber-300 text-xs flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{unavailableNotice}</span>
                </div>
              )}

              {packagesError && (
                <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/25 text-red-600 dark:text-red-400 text-xs flex items-center justify-between gap-3">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{packagesError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => fetchLivePackages(initialService)}
                    className="px-2.5 py-1 rounded-lg bg-red-500/15 hover:bg-red-500/25 font-semibold shrink-0 cursor-pointer"
                  >
                    Retry
                  </button>
                </div>
              )}

              {packagesLoading ? (
                <div className="space-y-2.5">
                  {[1, 2, 3].map((idx) => (
                    <div
                      key={idx}
                      className="p-4 rounded-2xl border border-light-border dark:border-[#526984]/30 bg-light-bg dark:bg-[#0C1421] animate-pulse flex items-center justify-between"
                    >
                      <div className="space-y-2 w-2/3">
                        <div className="h-3.5 bg-neutral-300/60 dark:bg-white/10 rounded w-1/2" />
                        <div className="h-2.5 bg-neutral-200/70 dark:bg-white/5 rounded w-5/6" />
                      </div>
                      <div className="h-4 bg-neutral-300/60 dark:bg-white/10 rounded w-16" />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {allPackageOptions.map((pkg) => {
                    const isSelected = selectedPackageId === pkg.id;
                    const IconComp = getPackageIcon(pkg.id, pkg.category);
                    const intervalLabel = formatIntervalSuffix(pkg.billingInterval);

                    return (
                      <div
                        key={pkg.id}
                        onClick={() => setSelectedPackageId(pkg.id)}
                        className={`p-3.5 rounded-2xl border text-xs transition-all cursor-pointer ${
                          isSelected
                            ? 'border-[#35577D] bg-light-surface dark:bg-[#172438] shadow-sm'
                            : 'border-light-border dark:border-[#526984]/30 bg-light-bg dark:bg-[#0C1421] hover:border-[#35577D]/50'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-start gap-2.5">
                            <div
                              className={`p-2 rounded-xl shrink-0 ${
                                isSelected
                                  ? 'bg-light-text dark:bg-[#35577D] text-light-bg dark:text-[#F1F4F8]'
                                  : 'bg-[#E8EDF3] dark:bg-[#1B2A40] text-light-text-secondary dark:text-[#AAB7C7]'
                              }`}
                            >
                              <IconComp className="w-4 h-4" />
                            </div>
                            <div>
                              <div className="font-bold text-light-text dark:text-[#F1F4F8] text-sm">
                                {pkg.name}
                              </div>
                              <div className="text-[11px] text-light-text-secondary dark:text-[#AAB7C7] mt-0.5 line-clamp-2">
                                {pkg.description}
                              </div>
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <div className="font-mono font-bold text-xs text-light-text dark:text-[#F1F4F8] tabular-nums">
                              {pkg.isCustomQuote
                                ? 'Custom quote'
                                : `${formatZar(pkg.subtotalCents, pkg.subtotalCents % 100 === 0 ? 0 : 2)} ${intervalLabel}`}
                            </div>
                            <div className="text-[10px] text-light-text-muted dark:text-[#7F91A8] tabular-nums">
                              {pkg.isCustomQuote
                                ? 'bespoke'
                                : pkg.vatRate > 0
                                  ? `+ ${pkg.vatRate}% VAT`
                                  : 'No VAT charged'}
                            </div>
                          </div>
                        </div>

                        {isSelected && pkg.features.length > 0 && (
                          <div className="mt-3 pt-3 border-t border-light-border dark:border-[#526984]/30 space-y-1">
                            <div className="text-[10px] font-mono uppercase font-semibold text-light-text-muted dark:text-[#7F91A8] tracking-wider mb-1.5">
                              Key Inclusions
                            </div>
                            {pkg.features.map((inc, i) => (
                              <div
                                key={i}
                                className="flex items-center gap-2 text-[11px] text-light-text-secondary dark:text-[#AAB7C7]"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5 text-[#35577D] dark:text-[#81C784] shrink-0" />
                                <span>{inc}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Live Price Breakdown Banner */}
              {!currentPkg.isCustomQuote && currentPkg.totalAmountCents > 0 && (
                <div className="p-3.5 rounded-2xl border border-light-border dark:border-[#526984]/40 bg-light-surface dark:bg-[#172438] text-xs space-y-1.5">
                  <div className="flex items-center justify-between text-light-text-secondary dark:text-[#AAB7C7]">
                    <span>{subtotalLabel}</span>
                    <span className="font-mono font-semibold text-light-text dark:text-[#F1F4F8] tabular-nums">
                      {formatZar(currentPkg.subtotalCents)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-light-text-secondary dark:text-[#AAB7C7]">
                    <span>Value Added Tax (VAT @ {currentPkg.vatRate}%):</span>
                    <span className="font-mono text-light-text dark:text-[#F1F4F8] tabular-nums">
                      {formatZar(currentPkg.vatAmountCents)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between pt-1.5 border-t border-light-border dark:border-[#526984]/30 font-bold text-light-text dark:text-[#F1F4F8]">
                    <span>{totalDueLabel}</span>
                    <span className="font-mono text-sm text-[#35577D] dark:text-[#AAB7C7] tabular-nums">
                      {formatZar(currentPkg.totalAmountCents)}
                    </span>
                  </div>
                </div>
              )}

              {/* Option A Billing Model Transparency */}
              <div className="p-3 rounded-2xl border border-[#35577D]/30 bg-[#35577D]/10 dark:bg-[#35577D]/20 text-xs text-light-text dark:text-[#F1F4F8] space-y-1.5">
                <div className="flex items-center gap-1.5 text-[#35577D] dark:text-[#AAB7C7] font-bold uppercase tracking-wider text-[10px]">
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>Option A Manual Invoicing Policy</span>
                </div>
                <p className="text-[11px] text-light-text-secondary dark:text-[#AAB7C7] leading-relaxed">
                  Your initial invoice is issued on checkout. Ongoing renewals are invoiced manually via a secure payment link.{' '}
                  <strong className="text-light-text dark:text-[#F1F4F8]">
                    We do not store your card details or make automatic recurring debits.
                  </strong>
                </p>
              </div>
            </div>
          )}

          {/* STEP 2: Customer Contact & Requirements */}
          {step === 2 && (
            <div className="space-y-3.5">
              <div className="p-2.5 rounded-xl bg-light-surface dark:bg-[#172438] border border-light-border dark:border-[#526984]/40 flex items-center justify-between text-xs">
                <div>
                  <span className="text-light-text-muted dark:text-[#7F91A8] text-[10px] uppercase font-mono block">
                    Selected Package
                  </span>
                  <span className="font-bold text-light-text dark:text-[#F1F4F8]">
                    {currentPkg.name}
                  </span>
                </div>
                <div className="text-right">
                  <span className="font-mono font-bold text-xs text-light-text dark:text-[#F1F4F8] tabular-nums">
                    {currentPkg.isCustomQuote
                      ? 'Custom quote'
                      : `${formatZar(currentPkg.totalAmountCents)} ${formatIntervalSuffix(currentPkg.billingInterval)}`}
                  </span>
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="text-[10px] text-[#35577D] dark:text-[#AAB7C7] hover:underline block ml-auto cursor-pointer"
                  >
                    Change
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="checkout-fullname"
                  className="block text-[11px] font-bold uppercase tracking-wider text-light-text dark:text-[#F1F4F8] mb-1"
                >
                  Full Name <span className="text-red-500">*</span>
                </label>
                <input
                  id="checkout-fullname"
                  type="text"
                  value={fullName}
                  onChange={(e) => {
                    setFullName(e.target.value);
                    if (errors.fullName) setErrors({ ...errors, fullName: '' });
                  }}
                  placeholder="e.g. David Nkosi"
                  autoComplete="name"
                  className={`w-full px-3.5 py-2.5 rounded-xl input-balanced text-xs sm:text-sm ${
                    errors.fullName ? 'border-red-500' : ''
                  }`}
                />
                {errors.fullName && (
                  <span className="text-[11px] text-red-500 mt-1 block">{errors.fullName}</span>
                )}
              </div>

              <div>
                <label
                  htmlFor="checkout-email"
                  className="block text-[11px] font-bold uppercase tracking-wider text-light-text dark:text-[#F1F4F8] mb-1"
                >
                  Email Address (for invoices & portal invite) <span className="text-red-500">*</span>
                </label>
                <input
                  id="checkout-email"
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (errors.email) setErrors({ ...errors, email: '' });
                  }}
                  placeholder="david@example.co.za"
                  autoComplete="email"
                  className={`w-full px-3.5 py-2.5 rounded-xl input-balanced text-xs sm:text-sm ${
                    errors.email ? 'border-red-500' : ''
                  }`}
                />
                {errors.email && (
                  <span className="text-[11px] text-red-500 mt-1 block">{errors.email}</span>
                )}
              </div>

              <div>
                <label
                  htmlFor="checkout-phone"
                  className="block text-[11px] font-bold uppercase tracking-wider text-light-text dark:text-[#F1F4F8] mb-1"
                >
                  Phone / WhatsApp <span className="text-red-500">*</span>
                </label>
                <input
                  id="checkout-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    if (errors.phone) setErrors({ ...errors, phone: '' });
                  }}
                  placeholder="+27 83 000 0000"
                  autoComplete="tel"
                  className={`w-full px-3.5 py-2.5 rounded-xl input-balanced text-xs sm:text-sm ${
                    errors.phone ? 'border-red-500' : ''
                  }`}
                />
                {errors.phone && (
                  <span className="text-[11px] text-red-500 mt-1 block">{errors.phone}</span>
                )}
              </div>

              <div>
                <label
                  htmlFor="checkout-business"
                  className="block text-[11px] font-bold uppercase tracking-wider text-light-text dark:text-[#F1F4F8] mb-1"
                >
                  Business / Company Name{' '}
                  <span className="text-light-text-muted dark:text-[#7F91A8] lowercase font-normal">
                    (optional)
                  </span>
                </label>
                <input
                  id="checkout-business"
                  type="text"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="e.g. Nkosi Capital"
                  className="w-full px-3.5 py-2.5 rounded-xl input-balanced text-xs sm:text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="checkout-website"
                  className="block text-[11px] font-bold uppercase tracking-wider text-light-text dark:text-[#F1F4F8] mb-1"
                >
                  Website Domain to Manage{' '}
                  <span className="text-light-text-muted dark:text-[#7F91A8] lowercase font-normal">
                    (optional)
                  </span>
                </label>
                <input
                  id="checkout-website"
                  type="text"
                  value={websiteUrl}
                  onChange={(e) => {
                    setWebsiteUrl(e.target.value);
                    if (errors.websiteUrl) setErrors({ ...errors, websiteUrl: '' });
                  }}
                  placeholder="e.g. company.co.za"
                  className={`w-full px-3.5 py-2.5 rounded-xl input-balanced text-xs sm:text-sm ${
                    errors.websiteUrl ? 'border-red-500' : ''
                  }`}
                />
                {errors.websiteUrl && (
                  <span className="text-[11px] text-red-500 mt-1 block">{errors.websiteUrl}</span>
                )}
              </div>

              {currentPkg.isCustomQuote && (
                <div>
                  <label
                    htmlFor="checkout-requirements"
                    className="block text-[11px] font-bold uppercase tracking-wider text-light-text dark:text-[#F1F4F8] mb-1"
                  >
                    Project or Platform Notes
                  </label>
                  <textarea
                    id="checkout-requirements"
                    rows={3}
                    value={requirements}
                    onChange={(e) => setRequirements(e.target.value)}
                    placeholder="Briefly describe what you need managed..."
                    className="w-full px-3.5 py-2.5 rounded-xl input-balanced text-xs sm:text-sm"
                  />
                </div>
              )}
            </div>
          )}

          {/* STEP 3: On-Site Payment Step */}
          {step === 3 && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-light-border dark:border-[#526984]/40 bg-light-surface dark:bg-[#172438] p-4 text-xs space-y-2">
                <div className="flex items-center justify-between pb-2 border-b border-light-border dark:border-[#526984]/30">
                  <span className="font-bold text-light-text dark:text-[#F1F4F8] text-sm">
                    {createdOrder?.packageName || currentPkg.name}
                  </span>
                  <span className="font-mono font-bold text-sm text-light-text dark:text-[#F1F4F8] tabular-nums">
                    {formatZar(activeTotalCents)}
                  </span>
                </div>

                <div className="flex items-center justify-between text-light-text-secondary dark:text-[#AAB7C7]">
                  <span>Invoice Number:</span>
                  <span className="font-mono font-semibold text-light-text dark:text-[#F1F4F8] tabular-nums">
                    {createdInvoice?.invoiceNumber ||
                      createdInvoice?.invoice_number ||
                      'Generated on Order'}
                  </span>
                </div>

                <div className="flex items-center justify-between text-light-text-secondary dark:text-[#AAB7C7]">
                  <span>Subtotal (excl. VAT):</span>
                  <span className="font-mono tabular-nums">{formatZar(activeSubtotalCents)}</span>
                </div>

                <div className="flex items-center justify-between text-light-text-secondary dark:text-[#AAB7C7]">
                  <span>VAT ({activeVatRate}%):</span>
                  <span className="font-mono tabular-nums">{formatZar(activeVatCents)}</span>
                </div>

                <div className="flex items-center justify-between pt-1 text-light-text-secondary dark:text-[#AAB7C7]">
                  <span>Customer:</span>
                  <span className="font-medium text-light-text dark:text-[#F1F4F8]">
                    {fullName} ({email})
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPaymentMethodTab('card')}
                  className={`p-3 rounded-xl border flex items-center justify-center gap-2 text-xs font-bold transition-all cursor-pointer ${
                    paymentMethodTab === 'card'
                      ? 'bg-light-text text-light-bg dark:bg-gradient-to-r dark:from-[#141E30] dark:to-[#35577D] dark:text-[#F1F4F8] border-light-text dark:border-[#526984]/50 dark:shadow-sm'
                      : 'bg-light-surface dark:bg-[#0C1421] border-light-border dark:border-[#526984]/40 text-light-text-secondary dark:text-[#7F91A8] hover:text-light-text dark:hover:text-[#F1F4F8]'
                  }`}
                >
                  <CreditCard className="w-4 h-4" />
                  <span>Card (Instant Paystack)</span>
                </button>

                <button
                  type="button"
                  onClick={() => setPaymentMethodTab('eft')}
                  className={`p-3 rounded-xl border flex items-center justify-center gap-2 text-xs font-bold transition-all cursor-pointer ${
                    paymentMethodTab === 'eft'
                      ? 'bg-[#FF5A1F] text-[#101827] border-[#FF5A1F] font-bold shadow-xs'
                      : 'bg-light-surface dark:bg-[#0C1421] border-light-border dark:border-[#526984]/40 text-light-text-secondary dark:text-[#7F91A8] hover:text-light-text dark:hover:text-[#F1F4F8]'
                  }`}
                >
                  <Building2 className="w-4 h-4" />
                  <span>Bank EFT Transfer</span>
                </button>
              </div>

              {paymentMethodTab === 'card' && (
                <div className="p-4 rounded-2xl border border-light-border dark:border-[#526984]/40 bg-light-surface dark:bg-[#172438] space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-light-text dark:text-[#F1F4F8]">
                      Secure Card Checkout
                    </span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-semibold">
                      PCI-DSS Compliant
                    </span>
                  </div>

                  <p className="text-[11px] text-light-text-secondary dark:text-[#AAB7C7] leading-relaxed">
                    Pay securely in Paystack’s protected checkout window without leaving AVIO CLOUD. Card details are never stored by AVIO CLOUD.
                  </p>

                  <button
                    type="button"
                    onClick={handlePayWithCard}
                    disabled={isCharging}
                    className="btn-mirage-primary w-full text-xs uppercase tracking-wider py-3 px-4 gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {isCharging ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-current" />
                        <span>Processing Card Payment...</span>
                      </>
                    ) : (
                      <>
                        <CreditCard className="w-3.5 h-3.5 text-current" />
                        <span>Pay {formatZar(activeTotalCents)} securely on this page</span>
                      </>
                    )}
                  </button>

                  {gatewayEnv === 'test' && (
                    <div className="pt-2 border-t border-light-border dark:border-[#526984]/30 text-[11px] flex items-center justify-between text-light-text-muted dark:text-[#7F91A8]">
                      <span>Test Gateway Active</span>
                      <button
                        type="button"
                        onClick={async () => {
                          const invId =
                            createdInvoice?.id || createdOrder?.invoice_id || createdOrder?.invoiceId;
                          let refToVerify = createdCheckoutSession?.reference;
                          if (!refToVerify && invId) {
                            const initRes = await fetch('/api/services/paystack/initialize', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({
                                orderId: createdOrder?.id,
                                invoiceId: invId,
                                email: email.trim().toLowerCase(),
                              }),
                            });
                            const initJson = await initRes.json();
                            if (initRes.ok && initJson.reference) {
                              refToVerify = initJson.reference;
                              setCreatedCheckoutSession({
                                accessCode: initJson.accessCode || initJson.session?.accessCode,
                                reference: initJson.reference || initJson.session?.reference,
                              });
                            }
                          }
                          if (!refToVerify) {
                            setErrorMessage(
                              'No active checkout session reference is available to verify.'
                            );
                            return;
                          }
                          await processCardTokenCharge(refToVerify, invId, createdOrder?.id);
                        }}
                        disabled={isCharging}
                        className="text-[#FF5A1F] hover:underline font-semibold cursor-pointer"
                      >
                        Simulate Instant Test Card
                      </button>
                    </div>
                  )}
                </div>
              )}

              {paymentMethodTab === 'eft' && (
                <div className="p-4 rounded-2xl border border-light-border dark:border-[#526984]/40 bg-light-surface dark:bg-[#172438] space-y-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-light-text dark:text-[#F1F4F8]">
                      AVIO CLOUD Banking Details
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyBankingRef}
                      className="inline-flex items-center gap-1 text-[11px] text-[#FF5A1F] hover:underline cursor-pointer"
                    >
                      <Copy className="w-3 h-3 text-[#FF5A1F]" />
                      <span>{copiedBankRef ? 'Copied Reference!' : 'Copy Reference'}</span>
                    </button>
                  </div>

                  {createdInvoice?.bankingDetails?.bankName && createdInvoice?.bankingDetails?.accountNumber ? (
                    <div className="space-y-1.5 p-3 rounded-xl bg-light-bg dark:bg-[#0C1421] border border-light-border dark:border-[#526984]/40">
                      <div className="flex items-center justify-between">
                        <span className="text-light-text-secondary dark:text-[#AAB7C7]">Bank:</span>
                        <span className="font-semibold text-light-text dark:text-[#F1F4F8]">
                          {createdInvoice.bankingDetails.bankName}
                        </span>
                      </div>
                      {createdInvoice.bankingDetails.accountHolder && (
                        <div className="flex items-center justify-between">
                          <span className="text-light-text-secondary dark:text-[#AAB7C7]">
                            Account Holder:
                          </span>
                          <span className="font-semibold text-light-text dark:text-[#F1F4F8]">
                            {createdInvoice.bankingDetails.accountHolder}
                          </span>
                        </div>
                      )}
                      <div className="flex items-center justify-between">
                        <span className="text-light-text-secondary dark:text-[#AAB7C7]">
                          Account Number:
                        </span>
                        <span className="font-mono font-bold text-light-text dark:text-[#F1F4F8]">
                          {createdInvoice.bankingDetails.accountNumber}
                        </span>
                      </div>
                      {createdInvoice.bankingDetails.branchCode && (
                        <div className="flex items-center justify-between">
                          <span className="text-light-text-secondary dark:text-[#AAB7C7]">
                            Branch Code:
                          </span>
                          <span className="font-mono text-light-text dark:text-[#F1F4F8]">
                            {createdInvoice.bankingDetails.branchCode}
                          </span>
                        </div>
                      )}
                      <div className="flex items-center justify-between pt-1 border-t border-light-border dark:border-[#526984]/30">
                        <span className="text-light-text-secondary dark:text-[#AAB7C7]">
                          Payment Reference:
                        </span>
                        <span className="font-mono font-bold text-[#FF5A1F]">
                          {createdInvoice?.invoiceNumber ||
                            createdInvoice?.invoice_number ||
                            'INV-2026-XXXX'}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2 p-3 rounded-xl bg-light-bg dark:bg-[#0C1421] border border-light-border dark:border-[#526984]/40">
                      <p className="text-[11px] text-light-text-secondary dark:text-[#AAB7C7] leading-relaxed">
                        Your invoice has been reserved under reference{' '}
                        <span className="font-mono font-bold text-[#FF5A1F]">
                          {createdInvoice?.invoiceNumber ||
                            createdInvoice?.invoice_number ||
                            'PENDING'}
                        </span>
                        . Request our EFT banking schedule via{' '}
                        <strong className="font-mono">hello@aviocloud.space</strong> or WhatsApp{' '}
                        <strong className="font-mono">0692410916</strong>, or use Card payment above for instant automated settlement.
                      </p>
                    </div>
                  )}

                  <p className="text-[11px] text-light-text-secondary dark:text-[#AAB7C7] leading-relaxed">
                    Please use your invoice number as the bank payment reference. Your invoice and
                    remittance instructions have been dispatched to <strong>{email}</strong>.
                  </p>
                </div>
              )}

              <div className="text-center pt-2">
                <span className="text-[11px] text-light-text-muted dark:text-[#7F91A8]">
                  Prefer a custom contract or bespoke quotation?{' '}
                </span>
                <button
                  type="button"
                  onClick={handleSalesInquirySubmit}
                  disabled={isSubmitting}
                  className="text-[11px] text-[#FF5A1F] font-semibold underline hover:text-[#E94B16] cursor-pointer"
                >
                  Request sales callback (Path B)
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </OnboardingModalShell>
  );
}
