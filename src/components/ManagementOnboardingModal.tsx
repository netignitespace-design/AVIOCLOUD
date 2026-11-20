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
  Layers,
} from 'lucide-react';
import { useRouter } from '../router/RouterContext';
import { OnboardingModalShell } from './OnboardingModalShell';
import { ServiceOptionCard } from './onboarding/ServiceOptionCard';
import { OrderSummaryPanel } from './onboarding/OrderSummaryPanel';
import { CheckoutPaymentPanel, type PaymentUiState } from './onboarding/CheckoutPaymentPanel';
import {
  OnboardingConfirmationView,
  type ConfirmationMode,
} from './onboarding/OnboardingConfirmationView';
import type { StepDefinition } from './onboarding/OnboardingStepper';
import {
  CUSTOM_QUOTE_OPTION,
  calculateVatCentsFromRate,
  formatIntervalSuffix,
  formatZar,
  resolvePackageIdFromInitial,
  type OnboardingPackageOption,
} from './onboarding/pricing';
import { getStoredReferralCode } from '../lib/referral';
import type { ServicePackage } from '../portal/types';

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

const MANAGEMENT_STEPS: StepDefinition[] = [
  { number: 1, label: 'Plan' },
  { number: 2, label: 'Details' },
  { number: 3, label: 'Review' },
  { number: 4, label: 'Payment' },
];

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

  // 4-step wizard: 1: Plan, 2: Customer Details, 3: Review & Billing Terms, 4: Payment
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [paymentState, setPaymentState] = useState<PaymentUiState>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);
  const [confirmationMode, setConfirmationMode] = useState<ConfirmationMode>('paid_verified');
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
  const [errors, setErrors] = useState<Record<string, string>>({});

  const isCharging = paymentState === 'authorizing' || paymentState === 'verifying';
  const allPackageOptions: OnboardingPackageOption[] = [...livePackages, CUSTOM_QUOTE_OPTION];

  const currentPkg =
    allPackageOptions.find((p) => p.id === selectedPackageId) ||
    livePackages[0] ||
    CUSTOM_QUOTE_OPTION;

  // Prefer authoritative server-calculated invoice figures once order & invoice exist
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
    typeof createdInvoice?.remainingBalanceCents === 'number' && createdInvoice.remainingBalanceCents > 0
      ? createdInvoice.remainingBalanceCents
      : typeof createdInvoice?.totalAmountCents === 'number'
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
    } catch {
      // Non-critical public key env check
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
              'The requested package is currently inactive or unavailable. Please choose an active package below.'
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

            setStep(4);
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

  useEffect(() => {
    if (!isOpen) return;

    setStep(1);
    setIsSuccess(false);
    setPaymentState('idle');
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

  const validateStep1 = (): boolean => {
    const newErrors: Record<string, string> = {};
    if (!selectedPackageId || !selectedPackageId.trim()) {
      newErrors.selectedService = 'Please select a managed services tier.';
    }
    if (
      selectedPackageId !== 'custom-quote' &&
      !livePackages.some((p) => p.id === selectedPackageId)
    ) {
      newErrors.selectedService =
        'Please wait for live package pricing to load or choose Custom Technical Scoping.';
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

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
        newErrors.websiteUrl = 'Please enter a valid website domain (e.g. company.co.za).';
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

  const handleStep2Continue = () => {
    setErrorMessage(null);
    if (validateStep2()) {
      setStep(3);
    }
  };

  // Step 3 -> Step 4: Prepare Order & Invoice via POST /api/services/checkout-direct (or submit scoping brief)
  const handleStep3Proceed = async () => {
    setErrorMessage(null);
    if (!validateStep2()) {
      setStep(2);
      return;
    }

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
        throw new Error(data.error || 'Failed to prepare your order. Please try again.');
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
      setPaymentState('idle');
      setStep(4);
    } catch (err: any) {
      setErrorMessage(err.message || 'An error occurred preparing your order. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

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

      setConfirmationMode('proposal_submitted');
      setIsSuccess(true);
    } catch (err: any) {
      setErrorMessage(err.message || 'Error submitting request. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Embedded Paystack checkout using server-issued accessCode
  const handlePayWithCard = async () => {
    if (!createdInvoice && !createdOrder) {
      setErrorMessage('Order details missing. Please return to review and try again.');
      return;
    }

    setErrorMessage(null);
    setPaymentState('authorizing');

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
          setErrorMessage(
            'Embedded card checkout is unavailable with the placeholder test gateway. Use the test card option below; live cards open in Paystack directly on this page.'
          );
          setPaymentState('failed');
          return;
        }
        throw new Error(
          'Paystack did not return an embedded checkout access code. No hosted checkout redirect will be used.'
        );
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
            setErrorMessage(
              'Paystack completed checkout without returning a transaction reference. Contact support before retrying.'
            );
            setPaymentState('failed');
            return;
          }
          await processCardTokenCharge(reference, invId, ordId);
        },
        onCancel: () => {
          setErrorMessage('Payment was cancelled. No payment has been recorded.');
          setPaymentState('cancelled');
        },
        onError: (error: any) => {
          setErrorMessage(
            error?.message || 'Paystack could not load the secure checkout. Please try again.'
          );
          setPaymentState('failed');
        },
      });
    } catch (err: any) {
      setErrorMessage(err.message || 'Unable to open Paystack secure checkout.');
      setPaymentState('failed');
    }
  };

  // Authoritative server-side verification via POST /api/services/charge-token
  const processCardTokenCharge = async (token: string, invoiceId: string, orderId?: string) => {
    try {
      setPaymentState('verifying');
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
        throw new Error(data.error || 'Payment verification failed. Please retry or check status.');
      }

      setCompletedPayment(data.payment || { receiptNumber: `RCT-${Date.now().toString().slice(-4)}` });
      setInvitationUrl(data.invitationUrl || null);
      setConfirmationMode('paid_verified');
      setPaymentState('idle');
      setIsSuccess(true);
    } catch (err: any) {
      setErrorMessage(err.message || 'An unexpected error occurred verifying your payment.');
      setPaymentState('failed');
    }
  };

  const handleManualStatusCheck = async () => {
    const invId = createdInvoice?.id || createdOrder?.invoice_id || createdOrder?.invoiceId;
    const ref = createdCheckoutSession?.reference;
    if (!invId || !ref) {
      setErrorMessage('No active checkout session reference is available yet.');
      return;
    }
    await processCardTokenCharge(ref, invId, createdOrder?.id);
  };

  const handleSimulateTestCard = async () => {
    const invId = createdInvoice?.id || createdOrder?.invoice_id || createdOrder?.invoiceId;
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
      setErrorMessage('No active checkout session reference is available to verify.');
      return;
    }
    await processCardTokenCharge(refToVerify, invId, createdOrder?.id);
  };

  const handleConfirmEftOrder = () => {
    setCompletedPayment(null);
    setConfirmationMode('eft_pending');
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
    setPaymentState('idle');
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
    const target =
      confirmationMode === 'paid_verified'
        ? invitationUrl || '/portal/billing'
        : '/login';
    handleResetAndClose();
    navigate(target);
  };

  const handleOpenDedicatedCheckout = () => {
    const pkgId = currentPkg.id;
    handleResetAndClose();
    navigate(
      pkgId && pkgId !== 'custom-quote'
        ? `/checkout?package=${encodeURIComponent(pkgId)}`
        : '/checkout'
    );
  };

  const stepHeadings: Record<1 | 2 | 3 | 4, { heading: string; supportingText: string }> = {
    1: {
      heading: 'Choose a management plan.',
      supportingText:
        'Live South African Rand pricing with clear VAT calculation and manual renewal invoicing.',
    },
    2: {
      heading: 'Your contact and domain details.',
      supportingText: 'Used for your tax invoice, client portal invite, and server setup.',
    },
    3: {
      heading: 'Review your plan and billing terms.',
      supportingText:
        'Confirm your order breakdown before your invoice is reserved for payment.',
    },
    4: {
      heading: 'Complete your payment.',
      supportingText:
        'Pay instantly with your card inside Paystack on AVIO CLOUD, or reserve via EFT.',
    },
  };

  const renderFooter = () => {
    if (step === 1) {
      return (
        <>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="btn-mirage-ghost min-h-[44px] text-xs px-4 py-2"
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={handleStep1Continue}
            disabled={packagesLoading && selectedPackageId !== 'custom-quote'}
            className="btn-mirage-primary min-h-[44px] text-xs uppercase tracking-wider gap-1.5 px-6 py-2.5 disabled:opacity-50"
          >
            <span>Continue</span>
            <ArrowRight className="w-3.5 h-3.5 text-current" aria-hidden="true" />
          </button>
        </>
      );
    }

    if (step === 2) {
      return (
        <>
          <button
            type="button"
            onClick={() => setStep(1)}
            disabled={isSubmitting}
            className="btn-mirage-secondary min-h-[44px] text-xs gap-1.5 px-4 py-2"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-current" aria-hidden="true" />
            <span>Back</span>
          </button>

          <button
            type="button"
            onClick={handleStep2Continue}
            className="btn-mirage-primary min-h-[44px] text-xs uppercase tracking-wider gap-1.5 px-6 py-2.5"
          >
            <span>Review Order</span>
            <ArrowRight className="w-3.5 h-3.5 text-current" aria-hidden="true" />
          </button>
        </>
      );
    }

    if (step === 3) {
      return (
        <>
          <button
            type="button"
            onClick={() => setStep(2)}
            disabled={isSubmitting}
            className="btn-mirage-secondary min-h-[44px] text-xs gap-1.5 px-4 py-2"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-current" aria-hidden="true" />
            <span>Edit Details</span>
          </button>

          <button
            type="button"
            onClick={handleStep3Proceed}
            disabled={isSubmitting}
            className="btn-mirage-primary min-h-[44px] text-xs uppercase tracking-wider gap-1.5 px-6 py-2.5"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin text-current" aria-hidden="true" />
                <span>Preparing Invoice...</span>
              </>
            ) : currentPkg.isCustomQuote ? (
              <>
                <span>Submit Scoping Request</span>
                <ArrowRight className="w-3.5 h-3.5 text-current" aria-hidden="true" />
              </>
            ) : (
              <>
                <span>Proceed to Payment</span>
                <ArrowRight className="w-3.5 h-3.5 text-current" aria-hidden="true" />
              </>
            )}
          </button>
        </>
      );
    }

    return (
      <>
        <button
          type="button"
          onClick={() => {
            setErrorMessage(null);
            setStep(2);
          }}
          disabled={isCharging}
          className="btn-mirage-secondary min-h-[44px] text-xs gap-1.5 px-4 py-2"
        >
          <ArrowLeft className="w-3.5 h-3.5 text-current" aria-hidden="true" />
          <span>Edit Details</span>
        </button>

        <span className="text-[11px] font-mono text-[#7F8DA0] dark:text-[#7F91A8] tabular-nums">
          Total: {formatZar(activeTotalCents)}
        </span>
      </>
    );
  };

  return (
    <OnboardingModalShell
      isOpen={isOpen}
      onClose={onClose}
      badgeTitle="MANAGED SERVICES"
      currentStep={step}
      totalSteps={4}
      steps={MANAGEMENT_STEPS}
      isSuccess={isSuccess}
      isSubmitting={isSubmitting || isCharging}
      heading={stepHeadings[step].heading}
      supportingText={stepHeadings[step].supportingText}
      errorMessage={errorMessage}
      footer={renderFooter()}
    >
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

      {errorMessage && (
        <div
          role="alert"
          className="mb-4 p-3.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 text-xs flex items-start gap-2.5"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="flex-1">
            <span className="font-semibold block">Payment &amp; Order Notice</span>
            <span>{errorMessage}</span>
          </div>
        </div>
      )}

      {isSuccess ? (
        <OnboardingConfirmationView
          mode={confirmationMode}
          packageName={createdOrder?.packageName || currentPkg.name}
          customerEmail={email}
          invoiceNumber={createdInvoice?.invoiceNumber || createdInvoice?.invoice_number}
          receiptNumber={completedPayment?.receiptNumber || completedPayment?.receipt_number}
          totalCents={activeTotalCents}
          vatRate={activeVatRate}
          invitationUrl={invitationUrl}
          onPrimaryAction={
            confirmationMode === 'proposal_submitted'
              ? handleOpenDedicatedCheckout
              : handleGoToPortal
          }
          primaryActionLabel={
            confirmationMode === 'proposal_submitted'
              ? 'View Standard Plans'
              : undefined
          }
          onSecondaryAction={handleBackToHome}
          secondaryActionLabel="Back to Home"
        />
      ) : (
        <div key={step} className="animate-step-enter">
          {/* STEP 1: Plan Selection */}
          {step === 1 && (
            <div className="space-y-3.5">
              {unavailableNotice && (
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-700 dark:text-amber-300 text-xs flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{unavailableNotice}</span>
                </div>
              )}

              {packagesError && (
                <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/25 text-red-600 dark:text-red-400 text-xs flex items-center justify-between gap-3">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{packagesError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => fetchLivePackages(initialService)}
                    className="px-3 py-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/25 font-semibold shrink-0 cursor-pointer"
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
                      className="p-4 rounded-2xl border border-[#DCE3EB] dark:border-[#526984]/30 bg-[#F9FAFC] dark:bg-[#0C1421] animate-pulse flex items-center justify-between"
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
                    const priceStr = pkg.isCustomQuote
                      ? 'Custom quote'
                      : `${formatZar(pkg.subtotalCents, pkg.subtotalCents % 100 === 0 ? 0 : 2)} ${formatIntervalSuffix(pkg.billingInterval)}`;
                    const vatStr = pkg.isCustomQuote
                      ? 'tailored scope'
                      : pkg.vatRate > 0
                        ? `+ ${pkg.vatRate}% VAT (${formatZar(pkg.totalAmountCents)})`
                        : '0% VAT';

                    return (
                      <ServiceOptionCard
                        key={pkg.id}
                        title={pkg.name}
                        description={pkg.description}
                        priceDisplay={priceStr}
                        priceCaption={vatStr}
                        selected={selectedPackageId === pkg.id}
                        onSelect={() => setSelectedPackageId(pkg.id)}
                        features={pkg.features}
                        icon={getPackageIcon(pkg.id, pkg.category)}
                        highlighted={pkg.id === 'hosting-plus'}
                      />
                    );
                  })}
                </div>
              )}

              {!currentPkg.isCustomQuote && (
                <div className="flex items-center justify-between pt-2 text-[11px] text-[#526984] dark:text-[#AAB7C7]">
                  <span>Prefer our full-page checkout workspace?</span>
                  <button
                    type="button"
                    onClick={handleOpenDedicatedCheckout}
                    className="font-semibold text-[#FF5A1F] hover:underline cursor-pointer"
                  >
                    Open /checkout
                  </button>
                </div>
              )}
            </div>
          )}

          {/* STEP 2: Customer Details */}
          {step === 2 && (
            <div className="space-y-4">
              <div>
                <label
                  htmlFor="checkout-fullname"
                  className="block text-[11px] font-bold uppercase tracking-wider text-[#172438] dark:text-[#F1F4F8] mb-1.5"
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
                  placeholder="e.g. David Mkhize"
                  autoComplete="name"
                  className={`input-balanced min-h-[44px] ${errors.fullName ? 'border-red-500' : ''}`}
                />
                {errors.fullName && (
                  <span className="text-[11px] text-red-500 mt-1 block">{errors.fullName}</span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="checkout-email"
                    className="block text-[11px] font-bold uppercase tracking-wider text-[#172438] dark:text-[#F1F4F8] mb-1.5"
                  >
                    Email Address <span className="text-red-500">*</span>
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
                    className={`input-balanced min-h-[44px] ${errors.email ? 'border-red-500' : ''}`}
                  />
                  {errors.email && (
                    <span className="text-[11px] text-red-500 mt-1 block">{errors.email}</span>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="checkout-phone"
                    className="block text-[11px] font-bold uppercase tracking-wider text-[#172438] dark:text-[#F1F4F8] mb-1.5"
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
                    className={`input-balanced min-h-[44px] ${errors.phone ? 'border-red-500' : ''}`}
                  />
                  {errors.phone && (
                    <span className="text-[11px] text-red-500 mt-1 block">{errors.phone}</span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="checkout-business"
                    className="block text-[11px] font-bold uppercase tracking-wider text-[#172438] dark:text-[#F1F4F8] mb-1.5"
                  >
                    Company Name{' '}
                    <span className="text-[#7F8DA0] dark:text-[#7F91A8] lowercase font-normal">
                      (optional)
                    </span>
                  </label>
                  <input
                    id="checkout-business"
                    type="text"
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder="e.g. Nkosi Capital"
                    className="input-balanced min-h-[44px]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="checkout-website"
                    className="block text-[11px] font-bold uppercase tracking-wider text-[#172438] dark:text-[#F1F4F8] mb-1.5"
                  >
                    Website Domain{' '}
                    <span className="text-[#7F8DA0] dark:text-[#7F91A8] lowercase font-normal">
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
                    className={`input-balanced min-h-[44px] ${errors.websiteUrl ? 'border-red-500' : ''}`}
                  />
                  {errors.websiteUrl && (
                    <span className="text-[11px] text-red-500 mt-1 block">
                      {errors.websiteUrl}
                    </span>
                  )}
                </div>
              </div>

              {currentPkg.isCustomQuote && (
                <div>
                  <label
                    htmlFor="checkout-requirements"
                    className="block text-[11px] font-bold uppercase tracking-wider text-[#172438] dark:text-[#F1F4F8] mb-1.5"
                  >
                    Infrastructure or Platform Notes
                  </label>
                  <textarea
                    id="checkout-requirements"
                    rows={3}
                    value={requirements}
                    onChange={(e) => setRequirements(e.target.value)}
                    placeholder="Briefly describe your websites, applications, or uptime requirements..."
                    className="input-balanced resize-none"
                  />
                </div>
              )}
            </div>
          )}

          {/* STEP 3: Review & Billing Terms */}
          {step === 3 && (
            <div className="space-y-4">
              {currentPkg.isCustomQuote ? (
                <div className="checkout-surface-card rounded-2xl p-5 space-y-3 text-xs">
                  <div className="flex items-center justify-between pb-3 border-b border-[#DCE3EB] dark:border-[#526984]/30">
                    <div>
                      <span className="text-[10px] font-mono uppercase tracking-wider text-[#7F8DA0] block">
                        Scoping Request Summary
                      </span>
                      <span className="text-base font-bold text-[#172438] dark:text-[#F1F4F8]">
                        {currentPkg.name}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setStep(1)}
                      className="text-xs font-semibold text-[#FF5A1F] hover:underline cursor-pointer"
                    >
                      Change Plan
                    </button>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#526984] dark:text-[#AAB7C7]">Contact</span>
                    <span className="font-semibold text-[#172438] dark:text-[#F1F4F8]">
                      {fullName} ({email})
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#526984] dark:text-[#AAB7C7]">Phone / WhatsApp</span>
                    <span className="font-mono text-[#172438] dark:text-[#F1F4F8]">{phone}</span>
                  </div>
                  {websiteUrl.trim() && (
                    <div className="flex items-center justify-between">
                      <span className="text-[#526984] dark:text-[#AAB7C7]">Domain</span>
                      <span className="font-mono text-[#172438] dark:text-[#F1F4F8]">
                        {websiteUrl}
                      </span>
                    </div>
                  )}
                </div>
              ) : (
                <OrderSummaryPanel
                  packageName={currentPkg.name}
                  billingInterval={currentPkg.billingInterval}
                  subtotalCents={currentPkg.subtotalCents}
                  vatRate={currentPkg.vatRate}
                  vatCents={currentPkg.vatAmountCents}
                  totalCents={currentPkg.totalAmountCents}
                  customerName={fullName}
                  customerEmail={email}
                  websiteDomain={websiteUrl.trim() || undefined}
                  onEditPackage={() => setStep(1)}
                  onEditCustomer={() => setStep(2)}
                />
              )}
            </div>
          )}

          {/* STEP 4: Payment */}
          {step === 4 && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-[#DCE3EB] dark:border-[#526984]/40 bg-[#F9FAFC] dark:bg-[#0C1421] p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-wider text-[#7F8DA0] block">
                    {createdInvoice?.invoiceNumber ||
                      createdInvoice?.invoice_number ||
                      'Order Prepared'}
                  </span>
                  <span className="font-bold text-sm text-[#172438] dark:text-[#F1F4F8]">
                    {createdOrder?.packageName || currentPkg.name}
                  </span>
                  <span className="block text-[11px] text-[#526984] dark:text-[#AAB7C7] mt-0.5">
                    {fullName} · {email}
                  </span>
                </div>
                <div className="text-right">
                  <span className="font-mono font-bold text-lg text-[#172438] dark:text-[#F1F4F8] tabular-nums block">
                    {formatZar(activeTotalCents)}
                  </span>
                  <span className="text-[11px] text-[#7F8DA0] tabular-nums">
                    {activeVatRate > 0 ? `incl. ${activeVatRate}% VAT` : '0% VAT'}
                  </span>
                </div>
              </div>

              <CheckoutPaymentPanel
                paymentMethod={paymentMethodTab}
                onChangePaymentMethod={(method) => {
                  setErrorMessage(null);
                  setPaymentMethodTab(method);
                }}
                totalCents={activeTotalCents}
                invoiceNumber={createdInvoice?.invoiceNumber || createdInvoice?.invoice_number}
                customerEmail={email}
                paymentState={paymentState}
                gatewayEnv={gatewayEnv}
                bankingDetails={createdInvoice?.bankingDetails || null}
                copiedBankRef={copiedBankRef}
                onCopyBankRef={handleCopyBankingRef}
                onPayWithCard={handlePayWithCard}
                onCheckStatusManual={handleManualStatusCheck}
                onConfirmEftOrder={handleConfirmEftOrder}
                onSimulateTestCard={handleSimulateTestCard}
                onRequestCustomQuote={handleSalesInquirySubmit}
                canCheckStatus={Boolean(createdCheckoutSession?.reference)}
                isBusy={isSubmitting}
              />
            </div>
          )}
        </div>
      )}
    </OnboardingModalShell>
  );
}
