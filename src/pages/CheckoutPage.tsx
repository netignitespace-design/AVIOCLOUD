import React, { useState, useEffect, useCallback } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Server,
  RefreshCw,
  LayoutDashboard,
  HelpCircle,
  Loader2,
  AlertCircle,
  Layers,
  CheckCircle2,
  ShieldCheck,
  Mail,
  MessageSquare,
} from 'lucide-react';
import { useRouter, Link } from '../router/RouterContext';
import { SEOHead } from '../components/SEOHead';
import { OnboardingStepper, type StepDefinition } from '../components/onboarding/OnboardingStepper';
import { ServiceOptionCard } from '../components/onboarding/ServiceOptionCard';
import { OrderSummaryPanel } from '../components/onboarding/OrderSummaryPanel';
import {
  CheckoutPaymentPanel,
  type PaymentUiState,
} from '../components/onboarding/CheckoutPaymentPanel';
import {
  OnboardingConfirmationView,
  type ConfirmationMode,
} from '../components/onboarding/OnboardingConfirmationView';
import {
  CUSTOM_QUOTE_OPTION,
  calculateVatCentsFromRate,
  formatIntervalSuffix,
  formatZar,
  resolvePackageIdFromInitial,
  type OnboardingPackageOption,
} from '../components/onboarding/pricing';
import { getStoredReferralCode } from '../lib/referral';
import type { ServicePackage } from '../portal/types';

const CHECKOUT_STEPS: StepDefinition[] = [
  { number: 1, label: 'Plan' },
  { number: 2, label: 'Details' },
  { number: 3, label: 'Review' },
  { number: 4, label: 'Payment' },
];

function getPackageIcon(
  id: string,
  category: string
): React.ComponentType<{ className?: string }> {
  if (id === 'custom-quote') return HelpCircle;
  if (id === 'hosting-plus' || category === 'care') return RefreshCw;
  if (id === 'hosting-enterprise') return LayoutDashboard;
  if (category === 'custom' || category === 'design') return Layers;
  return Server;
}

export function CheckoutPage() {
  const { navigate, getSearchParam } = useRouter();

  const packageParam = getSearchParam('package');
  const serviceParam = getSearchParam('service');
  const orderIdParam = getSearchParam('orderId');

  // 4-step flow: 1: Plan, 2: Customer Details, 3: Review & Billing Terms, 4: Payment
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [isLoadingOrder, setIsLoadingOrder] = useState(Boolean(orderIdParam));
  const [orderLookupError, setOrderLookupError] = useState<string | null>(null);
  const [alreadySettledOrder, setAlreadySettledOrder] = useState<{
    orderNumber?: string;
    packageName: string;
    invoiceNumber?: string;
    totalAmountCents: number;
  } | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [paymentState, setPaymentState] = useState<PaymentUiState>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);
  const [confirmationMode, setConfirmationMode] = useState<ConfirmationMode>('paid_verified');
  const [copiedBankRef, setCopiedBankRef] = useState(false);

  // Authoritative package catalogue loaded from GET /api/services/packages
  const [packagesLoading, setPackagesLoading] = useState(true);
  const [packagesError, setPackagesError] = useState<string | null>(null);
  const [livePackages, setLivePackages] = useState<OnboardingPackageOption[]>([]);
  const [selectedPackageId, setSelectedPackageId] = useState<string>('hosting-plus');
  const [unavailableNotice, setUnavailableNotice] = useState<string | null>(null);

  // Form State
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [requirements, setRequirements] = useState('');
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

  // Authoritative summary figures: matched package for breakdown, authoritative server invoice for due amount
  const activeTotalCents =
    typeof createdInvoice?.remainingBalanceCents === 'number'
      ? createdInvoice.remainingBalanceCents
      : typeof createdInvoice?.totalAmountCents === 'number'
        ? createdInvoice.totalAmountCents
        : typeof createdInvoice?.totalCents === 'number'
          ? createdInvoice.totalCents
          : typeof createdOrder?.totalAmountCents === 'number'
            ? createdOrder.totalAmountCents
            : currentPkg.totalAmountCents;

  const activeVatRate =
    typeof createdInvoice?.vatRate === 'number' ? createdInvoice.vatRate : currentPkg.vatRate;

  const activeSubtotalCents =
    typeof createdInvoice?.subtotalCents === 'number'
      ? createdInvoice.subtotalCents
      : currentPkg.isCustomQuote
        ? activeTotalCents
        : currentPkg.subtotalCents > 0
          ? currentPkg.subtotalCents
          : activeTotalCents;

  const activeVatCents =
    typeof createdInvoice?.vatCents === 'number'
      ? createdInvoice.vatCents
      : typeof createdInvoice?.vatAmountCents === 'number'
        ? createdInvoice.vatAmountCents
        : currentPkg.vatAmountCents;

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
      // Non-critical public key environment check
    }
  }, []);

  const fetchLivePackages = useCallback(
    async (requestedService?: string | null): Promise<OnboardingPackageOption[]> => {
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

        if (requestedService) {
          const resolved = resolvePackageIdFromInitial(requestedService, normalized);
          if (resolved.packageId) {
            setSelectedPackageId(resolved.packageId);
            const isMatchedActive =
              resolved.packageId === 'custom-quote' ||
              normalized.some(
                (p) =>
                  p.id.toLowerCase() === requestedService.toLowerCase() ||
                  p.id === resolved.packageId ||
                  p.name.toLowerCase() === requestedService.toLowerCase()
              );

            if (
              resolved.requestedExplicitId &&
              resolved.requestedExplicitId !== 'custom-quote' &&
              !normalized.some((p) => p.id === resolved.requestedExplicitId)
            ) {
              setUnavailableNotice(
                'The requested package is currently unavailable. We selected the closest active plan below.'
              );
            } else if (isMatchedActive && !orderIdParam) {
              setStep(2);
            }
          }
        } else if (normalized.length > 0) {
          const preferred =
            normalized.find((p) => p.id === 'hosting-plus') || normalized[0];
          setSelectedPackageId(preferred.id);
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
    [orderIdParam]
  );

  const resumeOrderById = useCallback(
    async (orderId: string, loadedPackages: OnboardingPackageOption[]) => {
      try {
        setIsLoadingOrder(true);
        setOrderLookupError(null);
        setAlreadySettledOrder(null);

        const res = await fetch(`/api/services/checkout-order/${encodeURIComponent(orderId)}`);
        const data = await res.json().catch(() => ({}));

        if (!res.ok || !data.success || !data.order) {
          throw new Error(
            data.error ||
              'We could not locate that order reference. You can start a new checkout below.'
          );
        }

        const order = data.order;
        const invoice = data.invoice || null;

        const invoiceStatus = String(invoice?.status || '').toLowerCase();
        const orderStatus = String(order.status || '').toLowerCase();
        const hasZeroBalance =
          typeof invoice?.remainingBalanceCents === 'number' &&
          invoice.remainingBalanceCents <= 0;

        if (
          invoiceStatus === 'paid' ||
          hasZeroBalance ||
          ['paid', 'settled', 'completed', 'active'].includes(orderStatus)
        ) {
          setAlreadySettledOrder({
            orderNumber: order.orderNumber,
            packageName: order.packageName || 'Managed Service',
            invoiceNumber: invoice?.invoiceNumber,
            totalAmountCents: invoice?.totalAmountCents ?? order.totalAmountCents ?? 0,
          });
          return;
        }

        setCreatedOrder(order);
        setCreatedInvoice(invoice);
        setFullName(order.customerFullName || '');
        setEmail(order.customerEmail || '');
        setPhone(order.customerPhone || '');
        setBusinessName(order.customerBusinessName || '');
        setWebsiteUrl(order.websiteUrl || '');

        const matchedPkg = loadedPackages.find(
          (p) => p.id === order.packageId || p.name === order.packageName
        );
        if (matchedPkg) {
          setSelectedPackageId(matchedPkg.id);
        }

        setStep(4);
      } catch (err: any) {
        setOrderLookupError(
          err?.message ||
            'Unable to resume your checkout order. Please select a plan below to continue.'
        );
      } finally {
        setIsLoadingOrder(false);
      }
    },
    []
  );

  useEffect(() => {
    const requested = packageParam || serviceParam;
    fetchGatewayConfig();
    fetchLivePackages(requested).then((loaded) => {
      if (orderIdParam) {
        resumeOrderById(orderIdParam, loaded);
      }
    });
  }, [packageParam, serviceParam, orderIdParam, fetchGatewayConfig, fetchLivePackages, resumeOrderById]);

  const clearPendingOrderSession = () => {
    setCreatedOrder(null);
    setCreatedInvoice(null);
    setCreatedCheckoutSession(null);
    setPaymentState('idle');
    setErrorMessage(null);
  };

  const handleSelectPackage = (pkgId: string) => {
    if (createdOrder || createdInvoice) {
      clearPendingOrderSession();
    }
    setSelectedPackageId(pkgId);
    setErrors({});
  };

  const validateStep1 = (): boolean => {
    const newErrors: Record<string, string> = {};
    if (!selectedPackageId || !selectedPackageId.trim()) {
      newErrors.selectedService = 'Please select a service tier.';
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
    } else if (phoneTrim.replace(/\D/g, '').length < 7) {
      newErrors.phone = 'Please provide a valid phone or WhatsApp number.';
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
      setErrorMessage(
        err.message || 'An error occurred preparing your order. Please try again.'
      );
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
          requestedService: currentPkg.isCustomQuote
            ? 'Not sure — help me choose'
            : currentPkg.name,
          websiteUrl: websiteUrl.trim() || undefined,
          requirements: requirements.trim() || 'Custom technical scoping requested.',
          preferredContactMethod: 'Email',
          sourcePage: '/checkout',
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
  const processCardTokenCharge = async (
    token: string,
    invoiceId: string,
    orderId?: string
  ) => {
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
        throw new Error(
          data.error || 'Payment verification failed. Please retry or check status.'
        );
      }

      setCompletedPayment(
        data.payment || { receiptNumber: `RCT-${Date.now().toString().slice(-4)}` }
      );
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
    const ref =
      createdInvoice?.invoiceNumber || createdInvoice?.invoice_number || 'AVIO-HOSTING';
    navigator.clipboard?.writeText(ref);
    setCopiedBankRef(true);
    setTimeout(() => setCopiedBankRef(false), 2500);
  };

  const handleGoToPortal = () => {
    if (confirmationMode === 'paid_verified') {
      navigate(invitationUrl || '/portal/billing');
      return;
    }
    if (confirmationMode === 'eft_pending') {
      navigate('/login');
      return;
    }
    navigate('/managed-hosting');
  };

  const stepHeadings: Record<1 | 2 | 3 | 4, { heading: string; description: string }> = {
    1: {
      heading: 'Select your management tier.',
      description:
        'Live ZAR pricing with automatic VAT breakdown and no recurring auto-debits.',
    },
    2: {
      heading: 'Enter your billing and domain details.',
      description:
        'We issue your official tax invoice and client portal invitation to this address.',
    },
    3: {
      heading: 'Review your order summary.',
      description:
        'Confirm your service selection and contact details before preparing your invoice.',
    },
    4: {
      heading: 'Complete your payment on AVIO CLOUD.',
      description:
        'Pay by card inside Paystack on this page, or reserve your invoice for EFT transfer.',
    },
  };

  return (
    <>
      <SEOHead
        title="Checkout | AVIO CLOUD"
        description="Complete your AVIO CLOUD managed hosting, website care, or systems management order securely on AVIO CLOUD."
        path="/checkout"
      />

      <div className="onboarding-canvas min-h-screen pt-24 pb-20 sm:pt-28 sm:pb-24 px-4 sm:px-6 lg:px-8 text-[#172438] dark:text-[#F1F4F8] transition-colors duration-250">
        <div className="max-w-5xl mx-auto space-y-8">
          {/* Calm Header Band */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-6 border-b border-[#DCE3EB] dark:border-[#526984]/30">
            <div className="space-y-1.5">
              <Link
                href="/managed-hosting"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#526984] dark:text-[#AAB7C7] hover:text-[#172438] dark:hover:text-[#F1F4F8] transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Back to Managed Services</span>
              </Link>
              <div className="flex items-center gap-2.5 pt-1">
                <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[#FF5A1F]">
                  AVIO CLOUD CHECKOUT
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#172438] dark:text-[#F1F4F8]">
                {alreadySettledOrder
                  ? 'Order already settled'
                  : isSuccess
                    ? 'Order confirmation'
                    : stepHeadings[step].heading}
              </h1>
              {!isSuccess && !alreadySettledOrder && (
                <p className="text-xs sm:text-sm text-[#526984] dark:text-[#AAB7C7]">
                  {stepHeadings[step].description}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-4 text-[11px] font-mono text-[#526984] dark:text-[#AAB7C7] shrink-0">
              <a
                href="mailto:hello@aviocloud.space"
                className="inline-flex items-center gap-1.5 hover:text-[#FF5A1F] transition-colors"
              >
                <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                <span>hello@aviocloud.space</span>
              </a>
              <a
                href="https://wa.me/27692410916"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 hover:text-[#FF5A1F] transition-colors"
              >
                <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                <span>0692410916</span>
              </a>
            </div>
          </div>

          {/* Resuming Order Loading */}
          {isLoadingOrder ? (
            <div className="checkout-surface-card rounded-3xl p-10 max-w-2xl mx-auto flex flex-col items-center justify-center gap-3 text-center">
              <Loader2 className="w-7 h-7 animate-spin text-[#FF5A1F]" aria-hidden="true" />
              <div className="space-y-1">
                <h2 className="text-base font-bold text-[#172438] dark:text-[#F1F4F8]">
                  Loading your checkout order...
                </h2>
                <p className="text-xs text-[#526984] dark:text-[#AAB7C7]">
                  Retrieving your invoice and payment details securely.
                </p>
              </div>
            </div>
          ) : alreadySettledOrder ? (
            <div className="checkout-surface-card rounded-3xl p-8 sm:p-10 max-w-2xl mx-auto space-y-6 animate-step-enter">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
                </div>
                <div className="space-y-1">
                  <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 block">
                    INVOICE PAID
                  </span>
                  <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#172438] dark:text-[#F1F4F8]">
                    This order has already been settled.
                  </h2>
                  <p className="text-xs sm:text-sm text-[#526984] dark:text-[#AAB7C7] leading-relaxed">
                    No further payment is needed for {alreadySettledOrder.packageName}. Sign in to your Client Portal to view receipts or track provisioning.
                  </p>
                </div>
              </div>

              <dl className="rounded-2xl border border-[#DCE3EB] dark:border-[#526984]/35 bg-[#F9FAFC] dark:bg-[#0C1421] p-4 sm:p-5 space-y-2.5 text-xs">
                {alreadySettledOrder.invoiceNumber && (
                  <div className="flex items-center justify-between pb-2 border-b border-[#DCE3EB] dark:border-[#526984]/30">
                    <dt className="text-[#526984] dark:text-[#AAB7C7]">Invoice Reference</dt>
                    <dd className="font-mono font-bold text-[#172438] dark:text-[#F1F4F8] tabular-nums">
                      {alreadySettledOrder.invoiceNumber}
                    </dd>
                  </div>
                )}
                <div className="flex items-center justify-between pb-2 border-b border-[#DCE3EB] dark:border-[#526984]/30">
                  <dt className="text-[#526984] dark:text-[#AAB7C7]">Service Package</dt>
                  <dd className="font-semibold text-[#172438] dark:text-[#F1F4F8]">
                    {alreadySettledOrder.packageName}
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-[#526984] dark:text-[#AAB7C7]">Settled Total</dt>
                  <dd className="font-mono font-bold text-[#172438] dark:text-[#F1F4F8] tabular-nums">
                    {formatZar(alreadySettledOrder.totalAmountCents)}
                  </dd>
                </div>
              </dl>

              <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => navigate('/portal/billing')}
                  className="btn-mirage-primary w-full sm:flex-1 min-h-[46px] text-xs uppercase tracking-wider gap-2"
                >
                  <span>Open Client Portal</span>
                  <ArrowRight className="w-4 h-4 text-current" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/managed-hosting')}
                  className="btn-mirage-secondary w-full sm:w-auto min-h-[46px] text-xs uppercase tracking-wider px-6"
                >
                  Managed Hosting
                </button>
              </div>
            </div>
          ) : isSuccess ? (
            <OnboardingConfirmationView
              mode={confirmationMode}
              packageName={createdOrder?.packageName || currentPkg.name}
              customerEmail={email}
              invoiceNumber={createdInvoice?.invoiceNumber || createdInvoice?.invoice_number}
              receiptNumber={completedPayment?.receiptNumber || completedPayment?.receipt_number}
              totalCents={activeTotalCents}
              vatRate={activeVatRate}
              invitationUrl={invitationUrl}
              onPrimaryAction={handleGoToPortal}
              primaryActionLabel={
                confirmationMode === 'proposal_submitted'
                  ? 'Return to Managed Services'
                  : undefined
              }
              onSecondaryAction={() => navigate('/')}
              secondaryActionLabel="Back to Home"
            />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Main Checkout Column */}
              <div className="lg:col-span-7 checkout-surface-card rounded-3xl p-6 sm:p-8 space-y-6">
                <OnboardingStepper steps={CHECKOUT_STEPS} currentStep={step} />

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

                {orderLookupError && (
                  <div
                    role="alert"
                    className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-800 dark:text-amber-300 text-xs flex items-start gap-2.5"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{orderLookupError}</span>
                  </div>
                )}

                {errorMessage && (
                  <div
                    role="alert"
                    className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 text-xs flex items-start gap-2.5"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <div className="flex-1">
                      <span className="font-semibold block">Payment &amp; Order Notice</span>
                      <span>{errorMessage}</span>
                    </div>
                  </div>
                )}

                <div key={step} className="animate-step-enter">
                  {/* STEP 1: Plan Selection */}
                  {step === 1 && (
                    <div className="space-y-4">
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
                            onClick={() => fetchLivePackages(packageParam || serviceParam)}
                            className="px-3 py-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/25 font-semibold shrink-0 cursor-pointer"
                          >
                            Retry
                          </button>
                        </div>
                      )}

                      {packagesLoading ? (
                        <div className="space-y-3">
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
                        <div className="space-y-3">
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
                                onSelect={() => handleSelectPackage(pkg.id)}
                                features={pkg.features}
                                icon={getPackageIcon(pkg.id, pkg.category)}
                                highlighted={pkg.id === 'hosting-plus'}
                              />
                            );
                          })}
                        </div>
                      )}

                      {errors.selectedService && (
                        <span className="text-xs text-red-500 block">
                          {errors.selectedService}
                        </span>
                      )}

                      <div className="pt-4 border-t border-[#DCE3EB] dark:border-[#526984]/30 flex justify-end">
                        <button
                          type="button"
                          onClick={handleStep1Continue}
                          disabled={packagesLoading && selectedPackageId !== 'custom-quote'}
                          className="btn-mirage-primary min-h-[46px] text-xs uppercase tracking-wider gap-2 px-7 disabled:opacity-50"
                        >
                          <span>Continue to Details</span>
                          <ArrowRight className="w-4 h-4 text-current" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* STEP 2: Customer Details */}
                  {step === 2 && (
                    <div className="space-y-4">
                      <div>
                        <label
                          htmlFor="page-checkout-fullname"
                          className="block text-[11px] font-bold uppercase tracking-wider text-[#172438] dark:text-[#F1F4F8] mb-1.5"
                        >
                          Full Name <span className="text-red-500">*</span>
                        </label>
                        <input
                          id="page-checkout-fullname"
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
                          <span className="text-[11px] text-red-500 mt-1 block">
                            {errors.fullName}
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label
                            htmlFor="page-checkout-email"
                            className="block text-[11px] font-bold uppercase tracking-wider text-[#172438] dark:text-[#F1F4F8] mb-1.5"
                          >
                            Email Address <span className="text-red-500">*</span>
                          </label>
                          <input
                            id="page-checkout-email"
                            type="email"
                            value={email}
                            onChange={(e) => {
                              setEmail(e.target.value);
                              if (errors.email) setErrors({ ...errors, email: '' });
                            }}
                            placeholder="david@company.co.za"
                            autoComplete="email"
                            className={`input-balanced min-h-[44px] ${errors.email ? 'border-red-500' : ''}`}
                          />
                          {errors.email && (
                            <span className="text-[11px] text-red-500 mt-1 block">
                              {errors.email}
                            </span>
                          )}
                        </div>

                        <div>
                          <label
                            htmlFor="page-checkout-phone"
                            className="block text-[11px] font-bold uppercase tracking-wider text-[#172438] dark:text-[#F1F4F8] mb-1.5"
                          >
                            Phone / WhatsApp <span className="text-red-500">*</span>
                          </label>
                          <input
                            id="page-checkout-phone"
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
                            <span className="text-[11px] text-red-500 mt-1 block">
                              {errors.phone}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label
                            htmlFor="page-checkout-business"
                            className="block text-[11px] font-bold uppercase tracking-wider text-[#172438] dark:text-[#F1F4F8] mb-1.5"
                          >
                            Company Name{' '}
                            <span className="text-[#7F8DA0] dark:text-[#7F91A8] lowercase font-normal">
                              (optional)
                            </span>
                          </label>
                          <input
                            id="page-checkout-business"
                            type="text"
                            value={businessName}
                            onChange={(e) => setBusinessName(e.target.value)}
                            placeholder="e.g. Nkosi Capital"
                            className="input-balanced min-h-[44px]"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor="page-checkout-website"
                            className="block text-[11px] font-bold uppercase tracking-wider text-[#172438] dark:text-[#F1F4F8] mb-1.5"
                          >
                            Website Domain{' '}
                            <span className="text-[#7F8DA0] dark:text-[#7F91A8] lowercase font-normal">
                              (optional)
                            </span>
                          </label>
                          <input
                            id="page-checkout-website"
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
                            htmlFor="page-checkout-requirements"
                            className="block text-[11px] font-bold uppercase tracking-wider text-[#172438] dark:text-[#F1F4F8] mb-1.5"
                          >
                            Infrastructure or Platform Notes
                          </label>
                          <textarea
                            id="page-checkout-requirements"
                            rows={3}
                            value={requirements}
                            onChange={(e) => setRequirements(e.target.value)}
                            placeholder="Briefly describe your websites, applications, or SLA expectations..."
                            className="input-balanced resize-none"
                          />
                        </div>
                      )}

                      <div className="pt-4 border-t border-[#DCE3EB] dark:border-[#526984]/30 flex items-center justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            clearPendingOrderSession();
                            setStep(1);
                          }}
                          className="btn-mirage-secondary min-h-[44px] text-xs gap-1.5 px-4"
                        >
                          <ArrowLeft className="w-3.5 h-3.5 text-current" aria-hidden="true" />
                          <span>Change Plan</span>
                        </button>

                        <button
                          type="button"
                          onClick={handleStep2Continue}
                          className="btn-mirage-primary min-h-[46px] text-xs uppercase tracking-wider gap-2 px-7"
                        >
                          <span>Review Order</span>
                          <ArrowRight className="w-4 h-4 text-current" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* STEP 3: Review & Confirm */}
                  {step === 3 && (
                    <div className="space-y-5">
                      <dl className="rounded-2xl border border-[#DCE3EB] dark:border-[#526984]/35 bg-[#F9FAFC] dark:bg-[#0C1421] p-4 sm:p-5 space-y-3 text-xs">
                        <div className="flex items-center justify-between pb-2.5 border-b border-[#DCE3EB] dark:border-[#526984]/30">
                          <dt className="text-[#526984] dark:text-[#AAB7C7]">Selected Service</dt>
                          <dd className="font-semibold text-[#172438] dark:text-[#F1F4F8]">
                            {currentPkg.name}
                          </dd>
                        </div>
                        <div className="flex items-center justify-between pb-2.5 border-b border-[#DCE3EB] dark:border-[#526984]/30">
                          <dt className="text-[#526984] dark:text-[#AAB7C7]">Account Contact</dt>
                          <dd className="font-semibold text-[#172438] dark:text-[#F1F4F8]">
                            {fullName}
                          </dd>
                        </div>
                        <div className="flex items-center justify-between pb-2.5 border-b border-[#DCE3EB] dark:border-[#526984]/30">
                          <dt className="text-[#526984] dark:text-[#AAB7C7]">Invoice Email</dt>
                          <dd className="font-mono text-[#172438] dark:text-[#F1F4F8]">{email}</dd>
                        </div>
                        <div className="flex items-center justify-between">
                          <dt className="text-[#526984] dark:text-[#AAB7C7]">Phone / WhatsApp</dt>
                          <dd className="font-mono text-[#172438] dark:text-[#F1F4F8]">{phone}</dd>
                        </div>
                        {businessName.trim() && (
                          <div className="flex items-center justify-between pt-2.5 border-t border-[#DCE3EB] dark:border-[#526984]/30">
                            <dt className="text-[#526984] dark:text-[#AAB7C7]">Business</dt>
                            <dd className="text-[#172438] dark:text-[#F1F4F8]">
                              {businessName.trim()}
                            </dd>
                          </div>
                        )}
                        {websiteUrl.trim() && (
                          <div className="flex items-center justify-between pt-2.5 border-t border-[#DCE3EB] dark:border-[#526984]/30">
                            <dt className="text-[#526984] dark:text-[#AAB7C7]">Website Domain</dt>
                            <dd className="font-mono text-[#172438] dark:text-[#F1F4F8]">
                              {websiteUrl.trim()}
                            </dd>
                          </div>
                        )}
                      </dl>

                      <div className="flex items-start gap-2.5 text-xs text-[#526984] dark:text-[#AAB7C7] leading-relaxed">
                        <ShieldCheck
                          className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                        <span>
                          {currentPkg.isCustomQuote
                            ? 'No invoice or card charge will be created. Our engineering lead will send a tailored proposal first.'
                            : 'Proceeding reserves your tax invoice and opens Paystack embedded checkout right here on AVIO CLOUD, or lets you reserve via EFT.'}
                        </span>
                      </div>

                      <div className="pt-4 border-t border-[#DCE3EB] dark:border-[#526984]/30 flex items-center justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => setStep(2)}
                          disabled={isSubmitting}
                          className="btn-mirage-secondary min-h-[44px] text-xs gap-1.5 px-4"
                        >
                          <ArrowLeft className="w-3.5 h-3.5 text-current" aria-hidden="true" />
                          <span>Edit Details</span>
                        </button>

                        <button
                          type="button"
                          onClick={handleStep3Proceed}
                          disabled={isSubmitting}
                          className="btn-mirage-primary min-h-[46px] text-xs uppercase tracking-wider gap-2 px-7"
                        >
                          {isSubmitting ? (
                            <>
                              <Loader2
                                className="w-4 h-4 animate-spin text-current"
                                aria-hidden="true"
                              />
                              <span>Preparing Invoice...</span>
                            </>
                          ) : currentPkg.isCustomQuote ? (
                            <>
                              <span>Submit Scoping Request</span>
                              <ArrowRight className="w-4 h-4 text-current" aria-hidden="true" />
                            </>
                          ) : (
                            <>
                              <span>Continue to Payment</span>
                              <ArrowRight className="w-4 h-4 text-current" aria-hidden="true" />
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* STEP 4: Payment */}
                  {step === 4 && (
                    <div className="space-y-5">
                      <CheckoutPaymentPanel
                        paymentMethod={paymentMethodTab}
                        onChangePaymentMethod={setPaymentMethodTab}
                        totalCents={activeTotalCents}
                        invoiceNumber={
                          createdInvoice?.invoiceNumber || createdInvoice?.invoice_number
                        }
                        customerEmail={email}
                        paymentState={paymentState}
                        gatewayEnv={gatewayEnv}
                        bankingDetails={
                          createdOrder?.bankingDetails || createdInvoice?.bankingDetails || null
                        }
                        copiedBankRef={copiedBankRef}
                        onCopyBankRef={handleCopyBankingRef}
                        onPayWithCard={handlePayWithCard}
                        onCheckStatusManual={handleManualStatusCheck}
                        onConfirmEftOrder={handleConfirmEftOrder}
                        onSimulateTestCard={handleSimulateTestCard}
                        onRequestCustomQuote={() => {
                          clearPendingOrderSession();
                          setSelectedPackageId('custom-quote');
                          setStep(2);
                        }}
                        canCheckStatus={Boolean(createdCheckoutSession?.reference)}
                        isBusy={isSubmitting || isCharging}
                      />

                      <div className="pt-4 border-t border-[#DCE3EB] dark:border-[#526984]/30 flex items-center justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            clearPendingOrderSession();
                            setStep(2);
                          }}
                          disabled={isCharging}
                          className="btn-mirage-secondary min-h-[44px] text-xs gap-1.5 px-4 disabled:opacity-50"
                        >
                          <ArrowLeft className="w-3.5 h-3.5 text-current" aria-hidden="true" />
                          <span>Edit Details</span>
                        </button>
                        <span className="text-[11px] font-mono text-[#7F8DA0] dark:text-[#7F91A8] tabular-nums">
                          ZAR · Secure Settlement
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Sticky Order Summary Column */}
              <div className="lg:col-span-5 lg:sticky lg:top-28">
                {currentPkg.isCustomQuote ? (
                  <aside
                    aria-label="Custom scoping overview"
                    className="checkout-surface-card rounded-2xl p-5 sm:p-6 space-y-4"
                  >
                    <div className="pb-4 border-b border-[#DCE3EB] dark:border-[#526984]/30">
                      <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[#526984] dark:text-[#7F91A8]">
                        Proposal Workflow
                      </span>
                      <h2 className="text-base sm:text-lg font-bold text-[#172438] dark:text-[#F1F4F8] mt-0.5">
                        {currentPkg.name}
                      </h2>
                      <p className="text-xs text-[#526984] dark:text-[#AAB7C7] mt-1 leading-relaxed">
                        Receive an architecture review and written SLA scope tailored to your environment.
                      </p>
                    </div>
                    <ol className="space-y-2.5 text-xs text-[#526984] dark:text-[#AAB7C7]">
                      <li>1. Share your website or platform requirements.</li>
                      <li>2. Our engineering lead prepares your recommended tier within 1 business day.</li>
                      <li>3. Approve your written quotation before any invoice is issued.</li>
                    </ol>
                  </aside>
                ) : (
                  <OrderSummaryPanel
                    packageName={createdOrder?.packageName || currentPkg.name}
                    billingInterval={currentPkg.billingInterval}
                    subtotalCents={activeSubtotalCents}
                    vatRate={activeVatRate}
                    vatCents={activeVatCents}
                    totalCents={activeTotalCents}
                    invoiceNumber={
                      createdInvoice?.invoiceNumber || createdInvoice?.invoice_number
                    }
                    customerName={fullName.trim() || undefined}
                    customerEmail={email.trim() || undefined}
                    websiteDomain={websiteUrl.trim() || undefined}
                    onEditPackage={
                      step > 1 && !isCharging
                        ? () => {
                            clearPendingOrderSession();
                            setStep(1);
                          }
                        : undefined
                    }
                    onEditCustomer={
                      step > 2 && !isCharging
                        ? () => {
                            clearPendingOrderSession();
                            setStep(2);
                          }
                        : undefined
                    }
                  />
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
