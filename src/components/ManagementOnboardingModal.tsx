import React, { useState, useEffect } from 'react';
import {
  ArrowRight,
  ArrowLeft,
  Server,
  RefreshCw,
  LayoutDashboard,
  HelpCircle,
  Loader2,
  AlertCircle,
  ExternalLink,
  Edit2,
  Clock,
  ChevronDown,
} from 'lucide-react';
import { useRouter } from '../router/RouterContext';
import { OnboardingModalShell, OnboardingConfirmation } from './OnboardingModalShell';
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
}

export interface ManagementServiceOption {
  id: string;
  name: string;
  priceTag: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const MANAGEMENT_SERVICES: ManagementServiceOption[] = [
  {
    id: 'Managed Hosting',
    name: 'Managed Hosting',
    priceTag: 'R200 / month',
    description: 'Hosting environment, SSL, automated backups, and essential maintenance.',
    icon: Server,
  },
  {
    id: 'Website Care',
    name: 'Website Care',
    priceTag: 'R1,000 / month',
    description: 'Managed hosting plus routine updates, content edits, and technical support.',
    icon: RefreshCw,
  },
  {
    id: 'Systems Management',
    name: 'Systems Management',
    priceTag: 'From R5,000 / mo',
    description: 'Tailored ongoing care for custom tools, dashboards, APIs, and health checks.',
    icon: LayoutDashboard,
  },
  {
    id: 'Not sure — help me choose',
    name: 'Not sure — help me choose',
    priceTag: 'Custom quote',
    description: 'Tell us about your setup and we will advise on the best technical tier.',
    icon: HelpCircle,
  },
];

function normalizeManagementService(raw?: string): string {
  if (!raw) return 'Managed Hosting';
  const clean = raw.toLowerCase().trim();
  if (clean.includes('care') || clean.includes('upkeep')) {
    return 'Website Care';
  }
  if (clean.includes('system') || clean.includes('dashboard')) {
    return 'Systems Management';
  }
  if (clean.includes('not sure') || clean.includes('choose') || clean.includes('help')) {
    return 'Not sure — help me choose';
  }
  if (clean.includes('hosting')) {
    return 'Managed Hosting';
  }
  const match = MANAGEMENT_SERVICES.find((s) => s.id.toLowerCase() === clean);
  return match ? match.id : 'Managed Hosting';
}

export function ManagementOnboardingModal({
  isOpen,
  onClose,
  initialService = 'Managed Hosting',
}: ManagementOnboardingModalProps) {
  const { navigate } = useRouter();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);

  // Form State
  const [selectedService, setSelectedService] = useState<string>(() =>
    normalizeManagementService(initialService)
  );
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [requirements, setRequirements] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [preferredContactMethod, setPreferredContactMethod] = useState<'Email' | 'WhatsApp' | 'Phone call'>('Email');
  const [honeypot, setHoneypot] = useState('');

  // Client Validation State
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Reset or initialize on open
  useEffect(() => {
    if (isOpen) {
      if (initialService) {
        setSelectedService(normalizeManagementService(initialService));
      }
      setIsSuccess(false);
      setErrorMessage(null);
      setErrors({});
    }
  }, [isOpen, initialService]);

  const currentServiceObj =
    MANAGEMENT_SERVICES.find((s) => s.id === selectedService) || MANAGEMENT_SERVICES[0];

  // Validation for Step 1
  const validateStep1 = (): boolean => {
    const newErrors: Record<string, string> = {};

    if (!selectedService || !selectedService.trim()) {
      newErrors.selectedService = 'Please select a management tier or choose help me choose.';
    }

    const reqTrim = requirements.trim();
    if (!reqTrim) {
      newErrors.requirements = 'Please provide a short description of what you need managed.';
    } else if (reqTrim.length < 10) {
      newErrors.requirements = 'Please provide a few more details (at least 10 characters).';
    } else if (reqTrim.length > 2500) {
      newErrors.requirements = 'Description is too long (maximum 2,500 characters).';
    }

    const urlTrim = websiteUrl.trim();
    if (urlTrim) {
      const urlPattern = /^(https?:\/\/)?([a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}(\/.*)?$/i;
      const lowerUrl = urlTrim.toLowerCase();
      if (
        lowerUrl.startsWith('javascript:') ||
        lowerUrl.startsWith('ftp:') ||
        lowerUrl.startsWith('file:') ||
        !urlPattern.test(urlTrim)
      ) {
        newErrors.websiteUrl = 'Please enter a valid website URL (e.g. https://yoursite.com).';
      }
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
      if (digitsOnly.length < 6 || phoneTrim.length < 7) {
        newErrors.phone = 'Please provide a valid phone or WhatsApp number.';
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

  const handleBackToStep1 = () => {
    setErrorMessage(null);
    setErrors({});
    setStep(1);
  };

  const handleBackToStep2 = () => {
    setErrorMessage(null);
    setErrors({});
    setStep(2);
  };

  const handleSubmitRequest = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (isSubmitting) return;

    if (!validateStep1()) {
      setStep(1);
      return;
    }
    if (!validateStep2()) {
      setStep(2);
      return;
    }

    try {
      setIsSubmitting(true);
      setErrorMessage(null);

      const response = await fetch('/api/management-leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: fullName.trim(),
          email: email.trim(),
          phone: phone.trim(),
          businessName: businessName.trim() || undefined,
          requestedService: selectedService,
          websiteUrl: websiteUrl.trim() || undefined,
          requirements: requirements.trim(),
          preferredContactMethod,
          sourcePage: typeof window !== 'undefined' ? window.location.pathname : '/managed-hosting',
          referralCode: getStoredReferralCode() || undefined,
          honeypot,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || 'Failed to submit service request. Please try again.');
      }

      setIsSuccess(true);
    } catch (err: any) {
      setErrorMessage(
        err.message || 'An error occurred while sending your request. Please try again.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDirectCheckout = async () => {
    if (isSubmitting) return;

    if (!validateStep1()) {
      setStep(1);
      return;
    }
    if (!validateStep2()) {
      setStep(2);
      return;
    }

    try {
      setIsSubmitting(true);
      setErrorMessage(null);

      const pkgMap: Record<string, string> = {
        'Managed Hosting': 'hosting-essential',
        'Website Care': 'hosting-plus',
        'Systems Management': 'hosting-enterprise',
      };
      const packageId = pkgMap[selectedService] || 'hosting-essential';

      const response = await fetch('/api/services/checkout-direct', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          packageId,
          fullName: fullName.trim(),
          email: email.trim(),
          phone: phone.trim(),
          businessName: businessName.trim() || undefined,
          websiteUrl: websiteUrl.trim() || undefined,
          requirements: requirements.trim(),
          referralCode: getStoredReferralCode() || undefined,
          honeypot,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || 'Failed to initialize checkout. Please try again.');
      }

      if (data.checkoutUrl) {
        window.location.href = data.checkoutUrl;
      } else {
        setIsSuccess(true);
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'An error occurred initializing payment. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetAndClose = () => {
    setIsSuccess(false);
    setStep(1);
    setFullName('');
    setEmail('');
    setPhone('');
    setBusinessName('');
    setWebsiteUrl('');
    setRequirements('');
    setErrors({});
    setErrorMessage(null);
    onClose();
  };

  const handleBackToHome = () => {
    handleResetAndClose();
    navigate('/');
  };

  // Step heading & subtext
  const stepHeadings = {
    1: {
      heading: "Let's find the right solution.",
      supportingText: 'Tell us what you need help managing.',
    },
    2: {
      heading: 'How can we reach you?',
      supportingText: 'Share your contact details so we can discuss your requirements.',
    },
    3: {
      heading: 'Select your onboarding path.',
      supportingText: 'Choose direct instant checkout (Path A) or request a sales callback (Path B).',
    },
  };

  // Render Footer Buttons
  const renderFooter = () => {
    if (step === 1) {
      return (
        <>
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
        </>
      );
    }

    if (step === 2) {
      return (
        <>
          <button
            type="button"
            onClick={handleBackToStep1}
            disabled={isSubmitting}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E2E2E2] dark:border-[#303030] bg-[#FFFFFF] dark:bg-[#202020] text-xs font-semibold text-[#171717] dark:text-[#F5F5F5] hover:bg-[#F1F1F1] dark:hover:bg-[#2a2a2a] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </button>
          <button
            type="button"
            onClick={handleStep2Continue}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] hover:bg-[#303030] dark:hover:bg-[#E2E2E2] text-xs font-bold uppercase tracking-wider text-[#FFFFFF] dark:text-[#090909] transition-all shadow-sm cursor-pointer"
          >
            <span>Continue to Checkout</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </>
      );
    }

    return (
      <div className="flex flex-col sm:flex-row items-center justify-between gap-2.5 w-full">
        <button
          type="button"
          onClick={handleBackToStep2}
          disabled={isSubmitting}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E2E2E2] dark:border-[#303030] bg-[#FFFFFF] dark:bg-[#202020] text-xs font-semibold text-[#171717] dark:text-[#F5F5F5] hover:bg-[#F1F1F1] dark:hover:bg-[#2a2a2a] transition-colors cursor-pointer disabled:opacity-50"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back</span>
        </button>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => handleSubmitRequest()}
            disabled={isSubmitting}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-[#E2E2E2] dark:border-[#303030] bg-[#FAFAFA] dark:bg-[#202020] text-xs font-semibold text-[#666666] dark:text-[#A3A3A3] hover:text-[#171717] dark:hover:text-[#F5F5F5] transition-colors cursor-pointer disabled:opacity-50"
          >
            <span>Request Sales Call (Path B)</span>
          </button>

          <button
            type="button"
            onClick={handleDirectCheckout}
            disabled={isSubmitting}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-xs font-bold uppercase tracking-wider text-white transition-all shadow-sm cursor-pointer disabled:opacity-50"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Initializing Order...</span>
              </>
            ) : (
              <>
                <span>Instant Checkout (Path A)</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </>
            )}
          </button>
        </div>
      </div>
    );
  };

  return (
    <OnboardingModalShell
      isOpen={isOpen}
      onClose={onClose}
      badgeTitle="MANAGEMENT ONBOARDING"
      currentStep={step}
      isSuccess={isSuccess}
      isSubmitting={isSubmitting}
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
            <span className="font-semibold block">Submission Error</span>
            <span>{errorMessage}</span>
          </div>
        </div>
      )}

      {isSuccess ? (
        <OnboardingConfirmation
          statusLabel="REQUEST RECEIVED"
          heading="Thank you for choosing AVIO CLOUD. We're looking forward to working with you."
          supportingText={
            <>
              We'll review your requirements and get back to you within{' '}
              <strong className="font-semibold text-[#171717] dark:text-[#F5F5F5]">
                1 business day
              </strong>{' '}
              to discuss the next steps.
            </>
          }
          onBackToHome={handleBackToHome}
        />
      ) : (
        <>
          {/* STEP 1: Service and Requirements */}
          {step === 1 && (
            <div className="space-y-4">
              {/* Service Selection Dropdown */}
              <div>
                <label
                  htmlFor="management-service-select"
                  className="block text-[11px] font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5] mb-1.5"
                >
                  Management Tier <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <select
                    id="management-service-select"
                    value={selectedService}
                    onChange={(e) => {
                      setSelectedService(e.target.value);
                      if (errors.selectedService) setErrors({ ...errors, selectedService: '' });
                    }}
                    className={`w-full appearance-none px-3.5 py-2.5 pr-10 rounded-xl border text-xs sm:text-sm transition-colors bg-[#FFFFFF] dark:bg-[#202020] text-[#171717] dark:text-[#F5F5F5] focus:outline-none focus:ring-1 focus:ring-[#171717] dark:focus:ring-[#F5F5F5] cursor-pointer ${
                      errors.selectedService
                        ? 'border-red-500 focus:ring-red-500'
                        : 'border-[#E2E2E2] dark:border-[#303030]'
                    }`}
                  >
                    {MANAGEMENT_SERVICES.map((srv) => (
                      <option key={srv.id} value={srv.id}>
                        {srv.name} — {srv.priceTag}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 text-[#858585] dark:text-[#737373] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
                {errors.selectedService && (
                  <span className="text-[11px] text-red-500 mt-1 block">
                    {errors.selectedService}
                  </span>
                )}
                {/* Active Service Badge & Description */}
                <div className="mt-2 p-2.5 rounded-lg bg-[#FAFAFA] dark:bg-[#181818] border border-[#E2E2E2] dark:border-[#2a2a2a] text-xs flex items-center justify-between gap-3">
                  <span className="text-[#666666] dark:text-[#A3A3A3] text-[11px] line-clamp-1">
                    {currentServiceObj.description}
                  </span>
                  <span className="font-mono font-semibold text-[11px] px-2 py-0.5 rounded bg-[#FFFFFF] dark:bg-[#222222] border border-[#E2E2E2] dark:border-[#333333] shrink-0 text-[#171717] dark:text-[#F5F5F5]">
                    {currentServiceObj.priceTag}
                  </span>
                </div>
              </div>

              {/* What do you need help with? / Requirements */}
              <div>
                <label
                  htmlFor="management-requirements"
                  className="block text-[11px] font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5] mb-1.5"
                >
                  Describe what you need managed <span className="text-red-500">*</span>
                </label>
                <textarea
                  id="management-requirements"
                  rows={3}
                  value={requirements}
                  onChange={(e) => {
                    setRequirements(e.target.value);
                    if (errors.requirements) setErrors({ ...errors, requirements: '' });
                  }}
                  placeholder="Briefly describe your site, system, current hosting challenges, or required routine updates..."
                  maxLength={2500}
                  className={`w-full px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm transition-colors bg-[#FFFFFF] dark:bg-[#202020] text-[#171717] dark:text-[#F5F5F5] placeholder-[#858585] dark:placeholder-[#737373] focus:outline-none focus:ring-1 focus:ring-[#171717] dark:focus:ring-[#F5F5F5] resize-none ${
                    errors.requirements
                      ? 'border-red-500 focus:ring-red-500'
                      : 'border-[#E2E2E2] dark:border-[#303030]'
                  }`}
                />
                <div className="flex items-center justify-between mt-1">
                  {errors.requirements ? (
                    <span className="text-[11px] text-red-500">{errors.requirements}</span>
                  ) : (
                    <span className="text-[10px] text-[#858585] dark:text-[#737373]">
                      Include current hosting or platform details if applicable.
                    </span>
                  )}
                  <span className="text-[10px] text-[#858585] dark:text-[#737373] font-mono">
                    {requirements.length}/2500
                  </span>
                </div>
              </div>

              {/* Existing website or system URL (optional) */}
              <div>
                <label
                  htmlFor="management-website-url"
                  className="block text-[11px] font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5] mb-1.5"
                >
                  Existing website or system URL <span className="text-[#858585] lowercase font-normal">(optional)</span>
                </label>
                <input
                  id="management-website-url"
                  type="text"
                  value={websiteUrl}
                  onChange={(e) => {
                    setWebsiteUrl(e.target.value);
                    if (errors.websiteUrl) setErrors({ ...errors, websiteUrl: '' });
                  }}
                  placeholder="https://yoursite.com"
                  className={`w-full px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm transition-colors bg-[#FFFFFF] dark:bg-[#202020] text-[#171717] dark:text-[#F5F5F5] placeholder-[#858585] dark:placeholder-[#737373] focus:outline-none focus:ring-1 focus:ring-[#171717] dark:focus:ring-[#F5F5F5] ${
                    errors.websiteUrl
                      ? 'border-red-500 focus:ring-red-500'
                      : 'border-[#E2E2E2] dark:border-[#303030]'
                  }`}
                />
                {errors.websiteUrl && (
                  <span className="text-[11px] text-red-500 mt-1 block">{errors.websiteUrl}</span>
                )}
              </div>
            </div>
          )}

          {/* STEP 2: Contact Details */}
          {step === 2 && (
            <div className="space-y-4">
              {/* Full Name */}
              <div>
                <label
                  htmlFor="management-fullname"
                  className="block text-[11px] font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5] mb-1.5"
                >
                  Full Name <span className="text-red-500">*</span>
                </label>
                <input
                  id="management-fullname"
                  type="text"
                  value={fullName}
                  onChange={(e) => {
                    setFullName(e.target.value);
                    if (errors.fullName) setErrors({ ...errors, fullName: '' });
                  }}
                  placeholder="e.g. David Nkosi"
                  autoComplete="name"
                  className={`w-full px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm transition-colors bg-[#FFFFFF] dark:bg-[#202020] text-[#171717] dark:text-[#F5F5F5] placeholder-[#858585] dark:placeholder-[#737373] focus:outline-none focus:ring-1 focus:ring-[#171717] dark:focus:ring-[#F5F5F5] ${
                    errors.fullName
                      ? 'border-red-500 focus:ring-red-500'
                      : 'border-[#E2E2E2] dark:border-[#303030]'
                  }`}
                />
                {errors.fullName && (
                  <span className="text-[11px] text-red-500 mt-1 block">{errors.fullName}</span>
                )}
              </div>

              {/* Email Address */}
              <div>
                <label
                  htmlFor="management-email"
                  className="block text-[11px] font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5] mb-1.5"
                >
                  Email Address <span className="text-red-500">*</span>
                </label>
                <input
                  id="management-email"
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (errors.email) setErrors({ ...errors, email: '' });
                  }}
                  placeholder="david@example.co.za"
                  autoComplete="email"
                  className={`w-full px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm transition-colors bg-[#FFFFFF] dark:bg-[#202020] text-[#171717] dark:text-[#F5F5F5] placeholder-[#858585] dark:placeholder-[#737373] focus:outline-none focus:ring-1 focus:ring-[#171717] dark:focus:ring-[#F5F5F5] ${
                    errors.email
                      ? 'border-red-500 focus:ring-red-500'
                      : 'border-[#E2E2E2] dark:border-[#303030]'
                  }`}
                />
                {errors.email && (
                  <span className="text-[11px] text-red-500 mt-1 block">{errors.email}</span>
                )}
              </div>

              {/* Phone / WhatsApp */}
              <div>
                <label
                  htmlFor="management-phone"
                  className="block text-[11px] font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5] mb-1.5"
                >
                  Phone / WhatsApp <span className="text-red-500">*</span>
                </label>
                <input
                  id="management-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    if (errors.phone) setErrors({ ...errors, phone: '' });
                  }}
                  placeholder="+27 83 000 0000"
                  autoComplete="tel"
                  className={`w-full px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm transition-colors bg-[#FFFFFF] dark:bg-[#202020] text-[#171717] dark:text-[#F5F5F5] placeholder-[#858585] dark:placeholder-[#737373] focus:outline-none focus:ring-1 focus:ring-[#171717] dark:focus:ring-[#F5F5F5] ${
                    errors.phone
                      ? 'border-red-500 focus:ring-red-500'
                      : 'border-[#E2E2E2] dark:border-[#303030]'
                  }`}
                />
                {errors.phone && (
                  <span className="text-[11px] text-red-500 mt-1 block">{errors.phone}</span>
                )}
              </div>

              {/* Business Name (Optional) */}
              <div>
                <label
                  htmlFor="management-business"
                  className="block text-[11px] font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5] mb-1.5"
                >
                  Business / Company Name <span className="text-[#858585] lowercase font-normal">(optional)</span>
                </label>
                <input
                  id="management-business"
                  type="text"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="e.g. Nkosi Capital"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E2E2] dark:border-[#303030] text-xs sm:text-sm transition-colors bg-[#FFFFFF] dark:bg-[#202020] text-[#171717] dark:text-[#F5F5F5] placeholder-[#858585] dark:placeholder-[#737373] focus:outline-none focus:ring-1 focus:ring-[#171717] dark:focus:ring-[#F5F5F5]"
                />
              </div>

              {/* Preferred Contact Method */}
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5] mb-1.5">
                  Preferred Contact Method
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['Email', 'WhatsApp', 'Phone call'] as const).map((method) => (
                    <button
                      key={method}
                      type="button"
                      onClick={() => setPreferredContactMethod(method)}
                      className={`py-2 px-2.5 rounded-xl text-xs font-semibold border text-center transition-all cursor-pointer ${
                        preferredContactMethod === method
                          ? 'bg-[#171717] dark:bg-[#F5F5F5] text-[#FFFFFF] dark:text-[#090909] border-transparent shadow-xs'
                          : 'bg-[#FAFAFA] dark:bg-[#181818] border-[#E2E2E2] dark:border-[#303030] text-[#666666] dark:text-[#A3A3A3] hover:text-[#171717] dark:hover:text-[#F5F5F5]'
                      }`}
                    >
                      {method}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: Review and Submit */}
          {step === 3 && (
            <div className="space-y-4">
              {/* Review Card */}
              <div className="rounded-xl border border-[#E2E2E2] dark:border-[#303030] bg-[#FAFAFA] dark:bg-[#181818] divide-y divide-[#E2E2E2] dark:divide-[#2a2a2a] overflow-hidden text-xs">
                {/* Requirements Section */}
                <div className="p-3.5 sm:p-4">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[10px] font-mono uppercase font-bold tracking-wider text-[#858585] dark:text-[#737373]">
                      Management Requirements
                    </span>
                    <button
                      type="button"
                      onClick={handleBackToStep1}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#171717] dark:text-[#F5F5F5] hover:underline cursor-pointer"
                    >
                      <Edit2 className="w-3 h-3" />
                      <span>Edit</span>
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[#666666] dark:text-[#A3A3A3]">Tier:</span>
                      <span className="font-semibold text-[#171717] dark:text-[#F5F5F5]">
                        {selectedService} ({currentServiceObj.priceTag})
                      </span>
                    </div>

                    {websiteUrl.trim() && (
                      <div className="flex items-center justify-between">
                        <span className="text-[#666666] dark:text-[#A3A3A3]">Site / System:</span>
                        <span className="font-mono text-[#171717] dark:text-[#F5F5F5] truncate max-w-[200px]">
                          {websiteUrl.trim()}
                        </span>
                      </div>
                    )}

                    <div>
                      <span className="text-[#666666] dark:text-[#A3A3A3] block mb-0.5">Requirements:</span>
                      <p className="p-2 rounded bg-[#FFFFFF] dark:bg-[#202020] border border-[#E2E2E2] dark:border-[#2a2a2a] text-[#171717] dark:text-[#F5F5F5] leading-relaxed line-clamp-3">
                        {requirements.trim()}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Contact Details Section */}
                <div className="p-3.5 sm:p-4">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[10px] font-mono uppercase font-bold tracking-wider text-[#858585] dark:text-[#737373]">
                      Contact Information
                    </span>
                    <button
                      type="button"
                      onClick={handleBackToStep2}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#171717] dark:text-[#F5F5F5] hover:underline cursor-pointer"
                    >
                      <Edit2 className="w-3 h-3" />
                      <span>Edit</span>
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[#666666] dark:text-[#A3A3A3]">Name:</span>
                      <span className="font-semibold text-[#171717] dark:text-[#F5F5F5]">{fullName}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[#666666] dark:text-[#A3A3A3]">Email:</span>
                      <span className="font-mono text-[#171717] dark:text-[#F5F5F5]">{email}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[#666666] dark:text-[#A3A3A3]">Phone / WhatsApp:</span>
                      <span className="font-mono text-[#171717] dark:text-[#F5F5F5]">{phone}</span>
                    </div>
                    {businessName.trim() && (
                      <div className="flex items-center justify-between">
                        <span className="text-[#666666] dark:text-[#A3A3A3]">Business:</span>
                        <span className="text-[#171717] dark:text-[#F5F5F5]">{businessName}</span>
                      </div>
                    )}
                    <div className="flex items-center justify-between">
                      <span className="text-[#666666] dark:text-[#A3A3A3]">Preferred Contact:</span>
                      <span className="font-medium text-[#171717] dark:text-[#F5F5F5]">{preferredContactMethod}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Mandatory Package Terms & Monthly Billing Box */}
              <div className="p-3.5 rounded-xl border border-blue-500/20 bg-blue-500/5 text-xs text-[#171717] dark:text-[#F5F5F5] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider text-[10px]">
                    Package Terms & Monthly Billing
                  </span>
                  <span className="font-mono text-[11px] font-bold">
                    {currentServiceObj.priceTag} + 15% VAT
                  </span>
                </div>
                <ul className="list-disc pl-4 space-y-1 text-[#666666] dark:text-[#A3A3A3] text-[11px]">
                  <li>Includes website hosting management, SSL certificate provision, and daily automated backups.</li>
                  <li>Excludes bespoke software feature additions or paid ad management.</li>
                  <li><strong className="text-[#171717] dark:text-[#F5F5F5]">Monthly Invoicing (Option A):</strong> First month invoice issued on order. Monthly renewal invoices sent via secure payment link. <em>No automatic card deductions.</em></li>
                </ul>
              </div>

              {/* Response Time Note */}
              <div className="flex items-center gap-2 p-3 rounded-xl bg-[#FAFAFA] dark:bg-[#181818] border border-[#E2E2E2] dark:border-[#2a2a2a] text-xs text-[#666666] dark:text-[#A3A3A3]">
                <Clock className="w-4 h-4 text-[#171717] dark:text-[#F5F5F5] shrink-0" />
                <span>
                  We'll review your requirements and get back to you within 1 business day to discuss the next steps.
                </span>
              </div>
            </div>
          )}
        </>
      )}
    </OnboardingModalShell>
  );
}
