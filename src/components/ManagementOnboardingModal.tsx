import React, { useState, useEffect, useRef } from 'react';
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
  Clock,
  ShieldCheck,
  ChevronDown,
  Copy,
  ExternalLink,
  Edit2,
  Receipt,
  Sparkles,
} from 'lucide-react';
import { useRouter } from '../router/RouterContext';
import { OnboardingModalShell } from './OnboardingModalShell';
import { getStoredReferralCode } from '../lib/referral';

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

export interface ManagementPackageInfo {
  id: string;
  packageId: string;
  name: string;
  subtotalCents: number;
  vatRatePercent: number;
  vatAmountCents: number;
  totalAmountCents: number;
  priceDisplay: string;
  totalDisplay: string;
  description: string;
  inclusions: string[];
  icon: React.ComponentType<{ className?: string }>;
}

export const MANAGEMENT_PACKAGES: ManagementPackageInfo[] = [
  {
    id: 'Managed Hosting',
    packageId: 'hosting-essential',
    name: 'Managed Hosting Essential',
    subtotalCents: 20000, // R200 ex VAT
    vatRatePercent: 15,
    vatAmountCents: 3000, // R30 VAT
    totalAmountCents: 23000, // R230 incl VAT
    priceDisplay: 'R200 / mo',
    totalDisplay: 'R230 / mo (incl. 15% VAT)',
    description: 'High-speed cloud hosting environment, automated SSL, offsite backups, and server maintenance.',
    inclusions: [
      'Fast NVMe cloud hosting environment',
      'Automated SSL certificate provisioning',
      'Daily offsite backups (7-day retention)',
      'Server uptime and health monitoring',
    ],
    icon: Server,
  },
  {
    id: 'Website Care',
    packageId: 'hosting-plus',
    name: 'Managed Hosting Plus (Website Care)',
    subtotalCents: 100000, // R1,000 ex VAT
    vatRatePercent: 15,
    vatAmountCents: 15000, // R150 VAT
    totalAmountCents: 115000, // R1,150 incl VAT
    priceDisplay: 'R1,000 / mo',
    totalDisplay: 'R1,150 / mo (incl. 15% VAT)',
    description: 'Managed hosting plus routine updates, content edits, security patching, and technical support.',
    inclusions: [
      'Everything in Essential Hosting',
      'Routine software, plugin & CMS updates',
      'Up to 2 hours of monthly content edits',
      'Priority email & WhatsApp technical support',
    ],
    icon: RefreshCw,
  },
  {
    id: 'Systems Management',
    packageId: 'hosting-enterprise',
    name: 'Managed Hosting Enterprise (Systems Management)',
    subtotalCents: 500000, // R5,000 ex VAT
    vatRatePercent: 15,
    vatAmountCents: 75000, // R750 VAT
    totalAmountCents: 575000, // R5,750 incl VAT
    priceDisplay: 'R5,000 / mo',
    totalDisplay: 'R5,750 / mo (incl. 15% VAT)',
    description: 'Tailored infrastructure care for custom applications, internal platforms, APIs, and dedicated instances.',
    inclusions: [
      'Dedicated server resources & custom environments',
      'Database health monitoring & automated failovers',
      'Performance tuning & infrastructure engineering',
      'Direct WhatsApp emergency operations channel',
    ],
    icon: LayoutDashboard,
  },
  {
    id: 'Not sure — help me choose',
    packageId: 'custom-quote',
    name: 'Custom Technical Scoping',
    subtotalCents: 0,
    vatRatePercent: 15,
    vatAmountCents: 0,
    totalAmountCents: 0,
    priceDisplay: 'Custom quote',
    totalDisplay: 'Tailored quotation upon discovery',
    description: 'Tell us about your digital infrastructure and we will advise on the ideal management tier.',
    inclusions: [
      'Technical architecture audit & assessment',
      'Custom SLA & resource specification',
      'Transparent itemised monthly quotation',
    ],
    icon: HelpCircle,
  },
];

function normalizeService(raw?: string): string {
  if (!raw) return 'Managed Hosting';
  const clean = raw.toLowerCase().trim();
  if (clean.includes('care') || clean.includes('upkeep') || clean.includes('plus')) {
    return 'Website Care';
  }
  if (clean.includes('system') || clean.includes('enterprise') || clean.includes('dashboard')) {
    return 'Systems Management';
  }
  if (clean.includes('not sure') || clean.includes('choose') || clean.includes('help')) {
    return 'Not sure — help me choose';
  }
  return 'Managed Hosting';
}

declare global {
  interface Window {
    YocoSDK?: any;
  }
}

export function ManagementOnboardingModal({
  isOpen,
  onClose,
  initialService = 'Managed Hosting',
  initialOrderId,
}: ManagementOnboardingModalProps) {
  const { navigate } = useRouter();

  // Wizard state: 1: Package Review, 2: Customer Details, 3: On-Site Payment, 4: Confirmation
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCharging, setIsCharging] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);
  const [copiedBankRef, setCopiedBankRef] = useState(false);

  // Form State
  const [selectedService, setSelectedService] = useState<string>(() => normalizeService(initialService));
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [requirements, setRequirements] = useState('');
  const [preferredContactMethod, setPreferredContactMethod] = useState<'Email' | 'WhatsApp' | 'Phone call'>('Email');
  const [honeypot, setHoneypot] = useState('');

  // Payment State
  const [paymentMethodTab, setPaymentMethodTab] = useState<'card' | 'eft'>('card');
  const [createdOrder, setCreatedOrder] = useState<any | null>(null);
  const [createdInvoice, setCreatedInvoice] = useState<any | null>(null);
  const [completedPayment, setCompletedPayment] = useState<any | null>(null);
  const [invitationUrl, setInvitationUrl] = useState<string | null>(null);
  const [yocoPublicKey, setYocoPublicKey] = useState<string>('');
  const [yocoEnv, setYocoEnv] = useState<'test' | 'live'>('test');
  const [isYocoLoaded, setIsYocoLoaded] = useState(false);

  // Field validation errors
  const [errors, setErrors] = useState<Record<string, string>>({});

  const currentPkg =
    MANAGEMENT_PACKAGES.find((p) => p.id === selectedService) || MANAGEMENT_PACKAGES[0];

  // Reset or initialize on open
  useEffect(() => {
    if (isOpen) {
      if (initialService) {
        setSelectedService(normalizeService(initialService));
      }
      setIsSuccess(false);
      setErrorMessage(null);
      setErrors({});
      setCompletedPayment(null);
      setInvitationUrl(null);

      // Load Yoco Web SDK script and public key
      loadYocoSdk();
      fetchYocoPublicKey();

      // If initialOrderId provided, attempt to resume checkout
      if (initialOrderId) {
        resumeOrder(initialOrderId);
      }
    }
  }, [isOpen, initialService, initialOrderId]);

  // Load Yoco Web SDK
  const loadYocoSdk = () => {
    if (window.YocoSDK) {
      setIsYocoLoaded(true);
      return;
    }
    const existingScript = document.getElementById('yoco-sdk-script');
    if (!existingScript) {
      const script = document.createElement('script');
      script.id = 'yoco-sdk-script';
      script.src = 'https://js.yoco.com/sdk/v1/yoco-sdk-web.js';
      script.async = true;
      script.onload = () => setIsYocoLoaded(true);
      script.onerror = () => console.warn('Could not load Yoco SDK script.');
      document.head.appendChild(script);
    } else {
      setIsYocoLoaded(true);
    }
  };

  // Fetch Public Key
  const fetchYocoPublicKey = async () => {
    try {
      const res = await fetch('/api/payments/public-key');
      if (res.ok) {
        const data = await res.json();
        if (data.publicKey) {
          setYocoPublicKey(data.publicKey);
          setYocoEnv(data.environment || 'test');
        }
      }
    } catch (err) {
      console.warn('Notice fetching Yoco public key:', err);
    }
  };

  // Resume abandoned order
  const resumeOrder = async (orderId: string) => {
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

          const matchedPkg = MANAGEMENT_PACKAGES.find(
            (p) => p.packageId === data.order.packageId || p.name === data.order.packageName
          );
          if (matchedPkg) setSelectedService(matchedPkg.id);

          setStep(3);
        }
      }
    } catch (err) {
      console.warn('Could not resume order:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Validation for Step 1
  const validateStep1 = (): boolean => {
    const newErrors: Record<string, string> = {};
    if (!selectedService || !selectedService.trim()) {
      newErrors.selectedService = 'Please select a managed services tier.';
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
    if (selectedService === 'Not sure — help me choose') {
      await handleSalesInquirySubmit();
      return;
    }

    try {
      setIsSubmitting(true);

      const response = await fetch('/api/services/checkout-direct', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          packageId: currentPkg.packageId,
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
          requestedService: selectedService,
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

  // Execute Yoco On-Site Card Payment via Yoco Web SDK
  const handlePayWithYoco = async () => {
    if (!createdInvoice && !createdOrder) {
      setErrorMessage('Order details missing. Please go back and try again.');
      return;
    }

    setErrorMessage(null);

    const totalCents =
      createdInvoice?.totalAmountCents ||
      createdInvoice?.total_amount_cents ||
      currentPkg.totalAmountCents;
    const invId = createdInvoice?.id || createdOrder?.invoice_id || createdOrder?.invoiceId;
    const invNum = createdInvoice?.invoiceNumber || createdInvoice?.invoice_number || 'INV';
    const ordId = createdOrder?.id || createdOrder?.order_number;

    // Check if YocoSDK is loaded in window
    if (typeof window !== 'undefined' && window.YocoSDK && yocoPublicKey) {
      try {
        const yoco = new window.YocoSDK({
          publicKey: yocoPublicKey,
        });

        yoco.showPopup({
          amountInCents: totalCents,
          currency: 'ZAR',
          name: 'AVIO CLOUD',
          description: `${currentPkg.name} — Invoice ${invNum}`,
          callback: async (result: any) => {
            if (result.error) {
              setErrorMessage(
                result.error.message || 'Payment was cancelled or card declined by provider.'
              );
              setIsCharging(false);
            } else if (result.id) {
              // Token generated client-side by Yoco SDK! Charge on backend
              await processCardTokenCharge(result.id, invId, ordId);
            }
          },
        });
        return;
      } catch (err: any) {
        console.warn('Yoco popup initialization notice:', err);
      }
    }

    // If Yoco Web SDK popup is blocked by browser or key is test placeholder, prompt simulated test charge
    await processCardTokenCharge(`tok_test_${Date.now()}`, invId, ordId);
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

  // Step Headings & Subtext
  const stepHeadings = {
    1: {
      heading: 'Select Managed Service Package',
      supportingText: 'Transparent pricing with Option A monthly manual invoicing. No automatic card deductions.',
    },
    2: {
      heading: 'Your Contact & Domain Details',
      supportingText: 'Provide your details for invoice generation and service provisioning.',
    },
    3: {
      heading: 'Complete On-Site Payment',
      supportingText: 'Pay securely on-site with your card via Yoco, or choose direct EFT bank transfer.',
    },
  };

  // Render Footer Buttons
  const renderFooter = () => {
    if (step === 1) {
      return (
        <div className="flex items-center justify-between w-full">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="px-4 py-2 rounded-xl border border-[#E2E2E2] dark:border-[#303030] bg-[#FFFFFF] dark:bg-[#202020] text-xs font-semibold text-[#666666] dark:text-[#A3A3A3] hover:text-[#171717] dark:hover:text-[#F5F5F5] hover:bg-[#F1F1F1] dark:hover:bg-[#2a2a2a] transition-colors cursor-pointer"
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={handleStep1Continue}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] hover:bg-[#303030] dark:hover:bg-[#E2E2E2] text-xs font-bold uppercase tracking-wider text-[#FFFFFF] dark:text-[#090909] transition-all shadow-sm cursor-pointer"
          >
            <span>Continue</span>
            <ArrowRight className="w-3.5 h-3.5" />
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
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E2E2E2] dark:border-[#303030] bg-[#FFFFFF] dark:bg-[#202020] text-xs font-semibold text-[#171717] dark:text-[#F5F5F5] hover:bg-[#F1F1F1] dark:hover:bg-[#2a2a2a] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </button>

          <button
            type="button"
            onClick={handleStep2Continue}
            disabled={isSubmitting}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] hover:bg-[#303030] dark:hover:bg-[#E2E2E2] text-xs font-bold uppercase tracking-wider text-[#FFFFFF] dark:text-[#090909] transition-all shadow-sm cursor-pointer disabled:opacity-50"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Preparing Invoice...</span>
              </>
            ) : selectedService === 'Not sure — help me choose' ? (
              <>
                <span>Submit Sales Inquiry</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </>
            ) : (
              <>
                <span>Continue to Payment</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </>
            )}
          </button>
        </div>
      );
    }

    // Step 3 Footer
    return (
      <div className="flex items-center justify-between w-full">
        <button
          type="button"
          onClick={() => setStep(2)}
          disabled={isCharging}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E2E2E2] dark:border-[#303030] bg-[#FFFFFF] dark:bg-[#202020] text-xs font-semibold text-[#171717] dark:text-[#F5F5F5] hover:bg-[#F1F1F1] dark:hover:bg-[#2a2a2a] transition-colors cursor-pointer disabled:opacity-50"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Edit Details</span>
        </button>

        {paymentMethodTab === 'card' ? (
          <button
            type="button"
            onClick={handlePayWithYoco}
            disabled={isCharging}
            className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-xs font-bold uppercase tracking-wider text-white transition-all shadow-sm cursor-pointer disabled:opacity-50"
          >
            {isCharging ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Authorizing Payment...</span>
              </>
            ) : (
              <>
                <CreditCard className="w-3.5 h-3.5" />
                <span>Pay R{(currentPkg.totalAmountCents / 100).toFixed(2)} with Card</span>
              </>
            )}
          </button>
        ) : (
          <button
            type="button"
            onClick={handleConfirmEftOrder}
            disabled={isSubmitting}
            className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] hover:bg-[#303030] dark:hover:bg-[#E2E2E2] text-xs font-bold uppercase tracking-wider text-[#FFFFFF] dark:text-[#090909] transition-all shadow-sm cursor-pointer"
          >
            <span>Confirm EFT Order</span>
            <ArrowRight className="w-3.5 h-3.5" />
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
        /* ==================================================================== */
        /* STEP 4: Branded Confirmation Screen */
        /* ==================================================================== */
        <div className="text-center py-4 sm:py-6 px-1 sm:px-4 flex flex-col items-center gap-3.5">
          <div className="w-12 h-12 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center justify-center">
            <CheckCircle2 className="w-6 h-6 stroke-[2.5]" />
          </div>

          <span className="text-[10px] sm:text-xs font-mono font-semibold tracking-wider text-emerald-600 dark:text-emerald-400 uppercase">
            {completedPayment ? 'MANAGED SERVICE ACTIVATED' : 'ORDER CONFIRMED — INVOICE ISSUED'}
          </span>

          <h3 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#171717] dark:text-[#F5F5F5] leading-snug">
            {completedPayment
              ? 'Welcome to AVIO CLOUD. Your service is now live!'
              : 'Thank you for your order. Your invoice is ready.'}
          </h3>

          <p className="text-xs sm:text-sm text-[#666666] dark:text-[#A3A3A3] leading-relaxed max-w-md mx-auto">
            {completedPayment
              ? `We have confirmed your payment for ${currentPkg.name}. Your tax invoice and service onboarding documentation have been dispatched to ${email}.`
              : `Your direct order has been reserved. Please complete EFT payment using your invoice number reference. Your invoice has been emailed to ${email}.`}
          </p>

          {/* Transaction & Order Summary Card */}
          <div className="w-full text-left my-2 p-4 rounded-xl border border-[#E2E2E2] dark:border-[#303030] bg-[#FAFAFA] dark:bg-[#181818] space-y-2 text-xs">
            <div className="flex items-center justify-between pb-2 border-b border-[#E2E2E2] dark:border-[#2a2a2a]">
              <span className="text-[#666666] dark:text-[#A3A3A3]">Invoice Reference:</span>
              <span className="font-mono font-bold text-[#171717] dark:text-[#F5F5F5]">
                {createdInvoice?.invoiceNumber || createdInvoice?.invoice_number || 'INV-2026-CONFIRMED'}
              </span>
            </div>
            {completedPayment && (
              <div className="flex items-center justify-between pb-2 border-b border-[#E2E2E2] dark:border-[#2a2a2a]">
                <span className="text-[#666666] dark:text-[#A3A3A3]">Payment Receipt:</span>
                <span className="font-mono text-[#171717] dark:text-[#F5F5F5]">
                  {completedPayment.receiptNumber || completedPayment.receipt_number || 'RCT-COMPLETED'}
                </span>
              </div>
            )}
            <div className="flex items-center justify-between pb-2 border-b border-[#E2E2E2] dark:border-[#2a2a2a]">
              <span className="text-[#666666] dark:text-[#A3A3A3]">Selected Package:</span>
              <span className="font-semibold text-[#171717] dark:text-[#F5F5F5]">{currentPkg.name}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#666666] dark:text-[#A3A3A3]">Amount (incl. 15% VAT):</span>
              <span className="font-mono font-bold text-[#171717] dark:text-[#F5F5F5]">
                R{(currentPkg.totalAmountCents / 100).toFixed(2)}
              </span>
            </div>
          </div>

          {/* What Happens Next Guide */}
          <div className="w-full text-left p-3.5 rounded-xl border border-blue-500/20 bg-blue-500/5 text-xs text-[#171717] dark:text-[#F5F5F5] space-y-2">
            <span className="font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider text-[10px] block">
              What happens next
            </span>
            <ol className="list-decimal pl-4 space-y-1 text-[#666666] dark:text-[#A3A3A3] text-[11px]">
              <li>A formal tax invoice and receipt have been dispatched to <strong>{email}</strong>.</li>
              <li>Our technical operations team will initiate server provisioning and DNS verification within 1 business day.</li>
              <li>You can immediately access your Client Portal to monitor server uptime, SSL status, and backups without waiting for account approval.</li>
            </ol>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-col sm:flex-row items-center gap-2.5 w-full pt-2">
            <button
              type="button"
              onClick={handleGoToPortal}
              className="w-full sm:flex-1 inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] hover:bg-[#303030] dark:hover:bg-[#E2E2E2] text-xs font-bold uppercase tracking-wider text-[#FFFFFF] dark:text-[#090909] transition-all shadow-sm cursor-pointer"
            >
              <span>Access Client Portal</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleBackToHome}
              className="w-full sm:w-auto px-5 py-3 rounded-xl border border-[#E2E2E2] dark:border-[#303030] bg-[#FAFAFA] dark:bg-[#202020] text-xs font-semibold text-[#666666] dark:text-[#A3A3A3] hover:text-[#171717] dark:hover:text-[#F5F5F5] transition-colors cursor-pointer"
            >
              Back to Home
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* ==================================================================== */}
          {/* STEP 1: Package Selection & Scope Review */}
          {/* ==================================================================== */}
          {step === 1 && (
            <div className="space-y-4">
              {/* Package Cards */}
              <div className="space-y-2.5">
                {MANAGEMENT_PACKAGES.map((pkg) => {
                  const isSelected = selectedService === pkg.id;
                  const IconComp = pkg.icon;

                  return (
                    <div
                      key={pkg.id}
                      onClick={() => setSelectedService(pkg.id)}
                      className={`p-3.5 rounded-xl border text-xs transition-all cursor-pointer ${
                        isSelected
                          ? 'border-[#171717] dark:border-[#F5F5F5] bg-[#FAFAFA] dark:bg-[#181818] shadow-xs'
                          : 'border-[#E2E2E2] dark:border-[#2a2a2a] bg-[#FFFFFF] dark:bg-[#141414] hover:border-[#CCCCCC] dark:hover:border-[#3a3a3a]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-2.5">
                          <div
                            className={`p-2 rounded-lg shrink-0 ${
                              isSelected
                                ? 'bg-[#171717] dark:bg-[#F5F5F5] text-[#FFFFFF] dark:text-[#090909]'
                                : 'bg-[#F1F1F1] dark:bg-[#202020] text-[#666666] dark:text-[#A3A3A3]'
                            }`}
                          >
                            <IconComp className="w-4 h-4" />
                          </div>
                          <div>
                            <div className="font-bold text-[#171717] dark:text-[#F5F5F5] text-sm">
                              {pkg.name}
                            </div>
                            <div className="text-[11px] text-[#666666] dark:text-[#A3A3A3] mt-0.5 line-clamp-2">
                              {pkg.description}
                            </div>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <div className="font-mono font-bold text-xs text-[#171717] dark:text-[#F5F5F5]">
                            {pkg.priceDisplay}
                          </div>
                          <div className="text-[10px] text-[#858585] dark:text-[#737373]">
                            {pkg.totalAmountCents > 0 ? '+ 15% VAT' : 'bespoke'}
                          </div>
                        </div>
                      </div>

                      {/* Expanded Inclusions for Selected Package */}
                      {isSelected && pkg.inclusions.length > 0 && (
                        <div className="mt-3 pt-3 border-t border-[#E2E2E2] dark:border-[#2a2a2a] space-y-1">
                          <div className="text-[10px] font-mono uppercase font-semibold text-[#858585] dark:text-[#737373] tracking-wider mb-1.5">
                            Key Inclusions
                          </div>
                          {pkg.inclusions.map((inc, i) => (
                            <div key={i} className="flex items-center gap-2 text-[11px] text-[#666666] dark:text-[#A3A3A3]">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                              <span>{inc}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Price Breakdown Banner */}
              {currentPkg.totalAmountCents > 0 && (
                <div className="p-3.5 rounded-xl border border-[#E2E2E2] dark:border-[#303030] bg-[#FAFAFA] dark:bg-[#181818] text-xs space-y-1.5">
                  <div className="flex items-center justify-between text-[#666666] dark:text-[#A3A3A3]">
                    <span>Monthly Service Subtotal:</span>
                    <span className="font-mono font-semibold text-[#171717] dark:text-[#F5F5F5]">
                      R{(currentPkg.subtotalCents / 100).toFixed(2)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[#666666] dark:text-[#A3A3A3]">
                    <span>Value Added Tax (VAT @ 15%):</span>
                    <span className="font-mono text-[#171717] dark:text-[#F5F5F5]">
                      R{(currentPkg.vatAmountCents / 100).toFixed(2)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between pt-1.5 border-t border-[#E2E2E2] dark:border-[#2a2a2a] font-bold text-[#171717] dark:text-[#F5F5F5]">
                    <span>Total First Month Due:</span>
                    <span className="font-mono text-sm text-blue-600 dark:text-blue-400">
                      R{(currentPkg.totalAmountCents / 100).toFixed(2)}
                    </span>
                  </div>
                </div>
              )}

              {/* Option A Billing Model Transparency */}
              <div className="p-3 rounded-xl border border-blue-500/20 bg-blue-500/5 text-xs text-[#171717] dark:text-[#F5F5F5] space-y-1.5">
                <div className="flex items-center gap-1.5 text-blue-600 dark:text-blue-400 font-bold uppercase tracking-wider text-[10px]">
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>Option A Monthly Invoicing Policy</span>
                </div>
                <p className="text-[11px] text-[#666666] dark:text-[#A3A3A3] leading-relaxed">
                  Your first month invoice is issued on checkout. Ongoing monthly renewals are invoiced manually via a secure payment link. <strong className="text-[#171717] dark:text-[#F5F5F5]">We do not store your card details or make automatic recurring debits.</strong>
                </p>
              </div>
            </div>
          )}

          {/* ==================================================================== */}
          {/* STEP 2: Customer Contact & Requirements */}
          {/* ==================================================================== */}
          {step === 2 && (
            <div className="space-y-3.5">
              {/* Selected Package Header Summary */}
              <div className="p-2.5 rounded-lg bg-[#FAFAFA] dark:bg-[#181818] border border-[#E2E2E2] dark:border-[#2a2a2a] flex items-center justify-between text-xs">
                <div>
                  <span className="text-[#858585] dark:text-[#737373] text-[10px] uppercase font-mono block">
                    Selected Package
                  </span>
                  <span className="font-bold text-[#171717] dark:text-[#F5F5F5]">
                    {currentPkg.name}
                  </span>
                </div>
                <div className="text-right">
                  <span className="font-mono font-bold text-xs text-[#171717] dark:text-[#F5F5F5]">
                    {currentPkg.totalAmountCents > 0
                      ? `R${(currentPkg.totalAmountCents / 100).toFixed(2)}`
                      : 'Custom quote'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="text-[10px] text-blue-600 dark:text-blue-400 hover:underline block"
                  >
                    Change
                  </button>
                </div>
              </div>

              {/* Full Name */}
              <div>
                <label
                  htmlFor="checkout-fullname"
                  className="block text-[11px] font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5] mb-1"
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
                  className={`w-full px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm transition-colors bg-[#FFFFFF] dark:bg-[#202020] text-[#171717] dark:text-[#F5F5F5] placeholder-[#858585] dark:placeholder-[#737373] focus:outline-none focus:ring-1 focus:ring-[#171717] dark:focus:ring-[#F5F5F5] ${
                    errors.fullName ? 'border-red-500' : 'border-[#E2E2E2] dark:border-[#303030]'
                  }`}
                />
                {errors.fullName && <span className="text-[11px] text-red-500 mt-1 block">{errors.fullName}</span>}
              </div>

              {/* Email Address */}
              <div>
                <label
                  htmlFor="checkout-email"
                  className="block text-[11px] font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5] mb-1"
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
                  className={`w-full px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm transition-colors bg-[#FFFFFF] dark:bg-[#202020] text-[#171717] dark:text-[#F5F5F5] placeholder-[#858585] dark:placeholder-[#737373] focus:outline-none focus:ring-1 focus:ring-[#171717] dark:focus:ring-[#F5F5F5] ${
                    errors.email ? 'border-red-500' : 'border-[#E2E2E2] dark:border-[#303030]'
                  }`}
                />
                {errors.email && <span className="text-[11px] text-red-500 mt-1 block">{errors.email}</span>}
              </div>

              {/* Phone / WhatsApp */}
              <div>
                <label
                  htmlFor="checkout-phone"
                  className="block text-[11px] font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5] mb-1"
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
                  className={`w-full px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm transition-colors bg-[#FFFFFF] dark:bg-[#202020] text-[#171717] dark:text-[#F5F5F5] placeholder-[#858585] dark:placeholder-[#737373] focus:outline-none focus:ring-1 focus:ring-[#171717] dark:focus:ring-[#F5F5F5] ${
                    errors.phone ? 'border-red-500' : 'border-[#E2E2E2] dark:border-[#303030]'
                  }`}
                />
                {errors.phone && <span className="text-[11px] text-red-500 mt-1 block">{errors.phone}</span>}
              </div>

              {/* Business Name (Optional) */}
              <div>
                <label
                  htmlFor="checkout-business"
                  className="block text-[11px] font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5] mb-1"
                >
                  Business / Company Name <span className="text-[#858585] lowercase font-normal">(optional)</span>
                </label>
                <input
                  id="checkout-business"
                  type="text"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="e.g. Nkosi Capital"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E2E2] dark:border-[#303030] text-xs sm:text-sm transition-colors bg-[#FFFFFF] dark:bg-[#202020] text-[#171717] dark:text-[#F5F5F5] placeholder-[#858585] dark:placeholder-[#737373] focus:outline-none focus:ring-1 focus:ring-[#171717] dark:focus:ring-[#F5F5F5]"
                />
              </div>

              {/* Website or Domain (Optional) */}
              <div>
                <label
                  htmlFor="checkout-website"
                  className="block text-[11px] font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5] mb-1"
                >
                  Website Domain to Manage <span className="text-[#858585] lowercase font-normal">(optional)</span>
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
                  className={`w-full px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm transition-colors bg-[#FFFFFF] dark:bg-[#202020] text-[#171717] dark:text-[#F5F5F5] placeholder-[#858585] dark:placeholder-[#737373] focus:outline-none focus:ring-1 focus:ring-[#171717] dark:focus:ring-[#F5F5F5] ${
                    errors.websiteUrl ? 'border-red-500' : 'border-[#E2E2E2] dark:border-[#303030]'
                  }`}
                />
                {errors.websiteUrl && <span className="text-[11px] text-red-500 mt-1 block">{errors.websiteUrl}</span>}
              </div>
            </div>
          )}

          {/* ==================================================================== */}
          {/* STEP 3: On-Site Payment Step (Customer Stays on aviocloud.space) */}
          {/* ==================================================================== */}
          {step === 3 && (
            <div className="space-y-4">
              {/* Order & Invoice Overview Card */}
              <div className="rounded-xl border border-[#E2E2E2] dark:border-[#303030] bg-[#FAFAFA] dark:bg-[#181818] p-4 text-xs space-y-2">
                <div className="flex items-center justify-between pb-2 border-b border-[#E2E2E2] dark:border-[#2a2a2a]">
                  <span className="font-bold text-[#171717] dark:text-[#F5F5F5] text-sm">
                    {currentPkg.name}
                  </span>
                  <span className="font-mono font-bold text-sm text-[#171717] dark:text-[#F5F5F5]">
                    R{(currentPkg.totalAmountCents / 100).toFixed(2)}
                  </span>
                </div>

                <div className="flex items-center justify-between text-[#666666] dark:text-[#A3A3A3]">
                  <span>Invoice Number:</span>
                  <span className="font-mono font-semibold text-[#171717] dark:text-[#F5F5F5]">
                    {createdInvoice?.invoiceNumber || createdInvoice?.invoice_number || 'Generated on Order'}
                  </span>
                </div>

                <div className="flex items-center justify-between text-[#666666] dark:text-[#A3A3A3]">
                  <span>Subtotal (excl. VAT):</span>
                  <span className="font-mono">R{(currentPkg.subtotalCents / 100).toFixed(2)}</span>
                </div>

                <div className="flex items-center justify-between text-[#666666] dark:text-[#A3A3A3]">
                  <span>VAT (15%):</span>
                  <span className="font-mono">R{(currentPkg.vatAmountCents / 100).toFixed(2)}</span>
                </div>

                <div className="flex items-center justify-between pt-1 text-[#666666] dark:text-[#A3A3A3]">
                  <span>Customer:</span>
                  <span className="font-medium text-[#171717] dark:text-[#F5F5F5]">
                    {fullName} ({email})
                  </span>
                </div>
              </div>

              {/* Payment Method Selector Tabs */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPaymentMethodTab('card')}
                  className={`p-3 rounded-xl border flex items-center justify-center gap-2 text-xs font-bold transition-all cursor-pointer ${
                    paymentMethodTab === 'card'
                      ? 'border-[#171717] dark:border-[#F5F5F5] bg-[#171717] dark:bg-[#F5F5F5] text-[#FFFFFF] dark:text-[#090909] shadow-xs'
                      : 'border-[#E2E2E2] dark:border-[#303030] bg-[#FFFFFF] dark:bg-[#202020] text-[#666666] dark:text-[#A3A3A3] hover:text-[#171717] dark:hover:text-[#F5F5F5]'
                  }`}
                >
                  <CreditCard className="w-4 h-4" />
                  <span>Card (Instant Yoco)</span>
                </button>

                <button
                  type="button"
                  onClick={() => setPaymentMethodTab('eft')}
                  className={`p-3 rounded-xl border flex items-center justify-center gap-2 text-xs font-bold transition-all cursor-pointer ${
                    paymentMethodTab === 'eft'
                      ? 'border-[#171717] dark:border-[#F5F5F5] bg-[#171717] dark:bg-[#F5F5F5] text-[#FFFFFF] dark:text-[#090909] shadow-xs'
                      : 'border-[#E2E2E2] dark:border-[#303030] bg-[#FFFFFF] dark:bg-[#202020] text-[#666666] dark:text-[#A3A3A3] hover:text-[#171717] dark:hover:text-[#F5F5F5]'
                  }`}
                >
                  <Building2 className="w-4 h-4" />
                  <span>Bank EFT Transfer</span>
                </button>
              </div>

              {/* CARD PAYMENT TAB CONTENT */}
              {paymentMethodTab === 'card' && (
                <div className="p-4 rounded-xl border border-[#E2E2E2] dark:border-[#303030] bg-[#FFFFFF] dark:bg-[#1a1a1a] space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5]">
                      Secure Card Checkout
                    </span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-semibold">
                      PCI-DSS Compliant
                    </span>
                  </div>

                  <p className="text-[11px] text-[#666666] dark:text-[#A3A3A3] leading-relaxed">
                    Click the button below to open the secure Yoco card form on <strong>aviocloud.space</strong>. All Visa and Mastercard credit and debit cards are supported.
                  </p>

                  <button
                    type="button"
                    onClick={handlePayWithYoco}
                    disabled={isCharging}
                    className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs uppercase tracking-wider transition-all shadow-sm cursor-pointer disabled:opacity-50"
                  >
                    {isCharging ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Processing Card Payment...</span>
                      </>
                    ) : (
                      <>
                        <CreditCard className="w-4 h-4" />
                        <span>Pay R{(currentPkg.totalAmountCents / 100).toFixed(2)} with Card</span>
                      </>
                    )}
                  </button>

                  {/* Sandbox / Test Simulation Notice */}
                  {yocoEnv === 'test' && (
                    <div className="pt-2 border-t border-[#E2E2E2] dark:border-[#2a2a2a] text-[11px] flex items-center justify-between text-[#858585] dark:text-[#737373]">
                      <span>Test Gateway Active</span>
                      <button
                        type="button"
                        onClick={() =>
                          processCardTokenCharge(
                            `tok_sandbox_sim_${Date.now()}`,
                            createdInvoice?.id || createdOrder?.invoiceId,
                            createdOrder?.id
                          )
                        }
                        disabled={isCharging}
                        className="text-blue-600 dark:text-blue-400 hover:underline font-semibold cursor-pointer"
                      >
                        ⚡ Simulate Instant Test Card
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* EFT PAYMENT TAB CONTENT */}
              {paymentMethodTab === 'eft' && (
                <div className="p-4 rounded-xl border border-[#E2E2E2] dark:border-[#303030] bg-[#FFFFFF] dark:bg-[#1a1a1a] space-y-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5]">
                      AVIO CLOUD Banking Details
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyBankingRef}
                      className="inline-flex items-center gap-1 text-[11px] text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                      <span>{copiedBankRef ? 'Copied Reference!' : 'Copy Reference'}</span>
                    </button>
                  </div>

                  <div className="space-y-1.5 p-3 rounded-lg bg-[#FAFAFA] dark:bg-[#202020] border border-[#E2E2E2] dark:border-[#2a2a2a]">
                    <div className="flex items-center justify-between">
                      <span className="text-[#666666] dark:text-[#A3A3A3]">Bank:</span>
                      <span className="font-semibold text-[#171717] dark:text-[#F5F5F5]">First National Bank (FNB)</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[#666666] dark:text-[#A3A3A3]">Account Holder:</span>
                      <span className="font-semibold text-[#171717] dark:text-[#F5F5F5]">AVIO CLOUD (PTY) LTD</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[#666666] dark:text-[#A3A3A3]">Account Number:</span>
                      <span className="font-mono font-bold text-[#171717] dark:text-[#F5F5F5]">62849102914</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[#666666] dark:text-[#A3A3A3]">Branch Code:</span>
                      <span className="font-mono text-[#171717] dark:text-[#F5F5F5]">250655</span>
                    </div>
                    <div className="flex items-center justify-between pt-1 border-t border-[#E2E2E2] dark:border-[#2a2a2a]">
                      <span className="text-[#666666] dark:text-[#A3A3A3]">Payment Reference:</span>
                      <span className="font-mono font-bold text-blue-600 dark:text-blue-400">
                        {createdInvoice?.invoiceNumber || createdInvoice?.invoice_number || 'INV-2026-XXXX'}
                      </span>
                    </div>
                  </div>

                  <p className="text-[11px] text-[#666666] dark:text-[#A3A3A3] leading-relaxed">
                    Please use your invoice number as the bank payment reference. Your invoice and remittance instructions have been dispatched to <strong>{email}</strong>.
                  </p>
                </div>
              )}

              {/* Alternate Option: Request Sales Call (Path B) */}
              <div className="text-center pt-2">
                <span className="text-[11px] text-[#858585] dark:text-[#737373]">
                  Prefer a custom contract or bespoke quotation?{' '}
                </span>
                <button
                  type="button"
                  onClick={handleSalesInquirySubmit}
                  disabled={isSubmitting}
                  className="text-[11px] text-[#171717] dark:text-[#F5F5F5] font-semibold underline hover:text-blue-600 cursor-pointer"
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
