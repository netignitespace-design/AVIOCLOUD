import React, { useState, useEffect } from 'react';
import {
  ArrowRight,
  ArrowLeft,
  Monitor,
  LayoutDashboard,
  Code2,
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

export interface DesignInquiryModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialService?: string;
}

export interface DesignServiceOption {
  id: string;
  name: string;
  priceTag: string;
  subtitle: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const DESIGN_SERVICES: DesignServiceOption[] = [
  {
    id: 'Website Design',
    name: 'Website Design',
    priceTag: 'From R7,000',
    subtitle: 'once-off',
    description:
      'Professional, modern websites designed to showcase your business, communicate your services, and give your customers a better online experience.',
    icon: Monitor,
  },
  {
    id: 'Dashboards & Internal Platforms',
    name: 'Dashboards & Internal Platforms',
    priceTag: 'From R15,000',
    subtitle: 'once-off',
    description:
      'Purpose-built digital tools that help businesses manage information, clients, workflows, and internal operations in one place.',
    icon: LayoutDashboard,
  },
  {
    id: 'Custom Development',
    name: 'Custom Development',
    priceTag: 'Custom Quote',
    subtitle: 'tailored scope',
    description:
      'Custom-built digital solutions for specialised requirements, complex workflows, integrations, and functionality that goes beyond a standard website.',
    icon: Code2,
  },
];

function normalizeServiceName(raw?: string): string {
  if (!raw) return 'Website Design';
  const clean = raw.toLowerCase().trim();
  if (clean.includes('dashboard') || clean.includes('platform')) {
    return 'Dashboards & Internal Platforms';
  }
  if (clean.includes('custom') || clean.includes('dev')) {
    return 'Custom Development';
  }
  if (clean.includes('website') || clean.includes('design')) {
    return 'Website Design';
  }
  const match = DESIGN_SERVICES.find((s) => s.id.toLowerCase() === clean);
  return match ? match.id : 'Website Design';
}

export function DesignInquiryModal({
  isOpen,
  onClose,
  initialService = 'Website Design',
}: DesignInquiryModalProps) {
  const { navigate } = useRouter();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);

  // Form Fields
  const [selectedService, setSelectedService] = useState<string>(() =>
    normalizeServiceName(initialService)
  );
  const [requirements, setRequirements] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [honeypot, setHoneypot] = useState('');

  // Client Validation State
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Idempotency key generated uniquely per inquiry attempt
  const [idempotencyKey, setIdempotencyKey] = useState<string>('');

  // Initialize or reset on open
  useEffect(() => {
    if (isOpen) {
      if (initialService) {
        setSelectedService(normalizeServiceName(initialService));
      }
      setIsSuccess(false);
      setErrorMessage(null);
      setErrors({});
      // Generate unique idempotency key for this interaction session
      const randHex = Math.random().toString(36).substring(2, 10);
      setIdempotencyKey(`idemp_${Date.now()}_${randHex}`);
    }
  }, [isOpen, initialService]);

  const currentServiceObj =
    DESIGN_SERVICES.find((s) => s.id === selectedService) || DESIGN_SERVICES[0];

  // Validation for Step 1
  const validateStep1 = (): boolean => {
    const newErrors: Record<string, string> = {};

    if (!selectedService || !selectedService.trim()) {
      newErrors.selectedService = 'Please select a service of interest.';
    }

    const reqTrim = requirements.trim();
    if (!reqTrim) {
      newErrors.requirements = 'Project description is required.';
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
        newErrors.websiteUrl = 'Please enter a valid website URL (e.g. https://yourwebsite.com).';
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

  const handleSubmitInquiry = async (e?: React.FormEvent) => {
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

      const res = await fetch('/api/design-leads', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          fullName: fullName.trim(),
          email: email.trim(),
          phone: phone.trim(),
          businessName: businessName.trim() || undefined,
          requestedService: selectedService,
          websiteUrl: websiteUrl.trim() || undefined,
          requirements: requirements.trim(),
          preferredContactMethod: 'Email',
          sourcePage: typeof window !== 'undefined' ? window.location.pathname : '/website-design',
          referralCode: getStoredReferralCode() || undefined,
          idempotencyKey,
          honeypot,
        }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to submit inquiry. Please try again.');
      }

      setIsSuccess(true);
    } catch (err: any) {
      setErrorMessage(
        err.message || 'An error occurred while submitting your inquiry. Please try again.'
      );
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
      heading: 'Tell us about your project.',
      supportingText: 'A few details will help us understand what you need.',
    },
    2: {
      heading: 'How can we reach you?',
      supportingText: 'Where should we contact you about your project?',
    },
    3: {
      heading: 'Review your request.',
      supportingText: 'Make sure everything looks right before sending your inquiry.',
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
            <span>Continue</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </>
      );
    }

    return (
      <>
        <button
          type="button"
          onClick={handleBackToStep2}
          disabled={isSubmitting}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E2E2E2] dark:border-[#303030] bg-[#FFFFFF] dark:bg-[#202020] text-xs font-semibold text-[#171717] dark:text-[#F5F5F5] hover:bg-[#F1F1F1] dark:hover:bg-[#2a2a2a] transition-colors cursor-pointer disabled:opacity-50"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back</span>
        </button>
        <button
          type="button"
          onClick={() => handleSubmitInquiry()}
          disabled={isSubmitting}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] hover:bg-[#303030] dark:hover:bg-[#E2E2E2] text-xs font-bold uppercase tracking-wider text-[#FFFFFF] dark:text-[#090909] transition-all shadow-sm cursor-pointer disabled:opacity-50"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Submitting...</span>
            </>
          ) : (
            <>
              <span>Submit Inquiry</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </>
          )}
        </button>
      </>
    );
  };

  return (
    <OnboardingModalShell
      isOpen={isOpen}
      onClose={onClose}
      badgeTitle="DESIGN INQUIRY"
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
              We'll be in touch within{' '}
              <strong className="font-semibold text-[#171717] dark:text-[#F5F5F5]">
                1 business day
              </strong>{' '}
              to discuss your request.
            </>
          }
          onBackToHome={handleBackToHome}
        />
      ) : (
        <>
          {/* STEP 1: Project Details */}
          {step === 1 && (
            <div className="space-y-4">
              {/* Service of Interest */}
              <div>
                <label
                  htmlFor="design-service-select"
                  className="block text-[11px] font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5] mb-1.5"
                >
                  Service of Interest <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <select
                    id="design-service-select"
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
                    {DESIGN_SERVICES.map((srv) => (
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

              {/* Project Description */}
              <div>
                <label
                  htmlFor="design-requirements"
                  className="block text-[11px] font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5] mb-1.5"
                >
                  Project Description <span className="text-red-500">*</span>
                </label>
                <textarea
                  id="design-requirements"
                  rows={3}
                  value={requirements}
                  onChange={(e) => {
                    setRequirements(e.target.value);
                    if (errors.requirements) setErrors({ ...errors, requirements: '' });
                  }}
                  placeholder="What are you looking to build, and what would you like it to achieve?"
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
                      Be as detailed or brief as you like.
                    </span>
                  )}
                  <span className="text-[10px] text-[#858585] dark:text-[#737373] font-mono">
                    {requirements.length}/2500
                  </span>
                </div>
              </div>

              {/* Existing Website URL (optional) */}
              <div>
                <label
                  htmlFor="design-website-url"
                  className="block text-[11px] font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5] mb-1.5"
                >
                  Existing Website URL <span className="text-[#858585] lowercase font-normal">(optional)</span>
                </label>
                <input
                  id="design-website-url"
                  type="text"
                  value={websiteUrl}
                  onChange={(e) => {
                    setWebsiteUrl(e.target.value);
                    if (errors.websiteUrl) setErrors({ ...errors, websiteUrl: '' });
                  }}
                  placeholder="https://yourwebsite.com"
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
                  htmlFor="design-fullname"
                  className="block text-[11px] font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5] mb-1.5"
                >
                  Full Name <span className="text-red-500">*</span>
                </label>
                <input
                  id="design-fullname"
                  type="text"
                  value={fullName}
                  onChange={(e) => {
                    setFullName(e.target.value);
                    if (errors.fullName) setErrors({ ...errors, fullName: '' });
                  }}
                  placeholder="e.g. Sindi Ndlovu"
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
                  htmlFor="design-email"
                  className="block text-[11px] font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5] mb-1.5"
                >
                  Email Address <span className="text-red-500">*</span>
                </label>
                <input
                  id="design-email"
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (errors.email) setErrors({ ...errors, email: '' });
                  }}
                  placeholder="sindi@example.co.za"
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
                  htmlFor="design-phone"
                  className="block text-[11px] font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5] mb-1.5"
                >
                  Phone / WhatsApp <span className="text-red-500">*</span>
                </label>
                <input
                  id="design-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    if (errors.phone) setErrors({ ...errors, phone: '' });
                  }}
                  placeholder="+27 82 000 0000"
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
                  htmlFor="design-business"
                  className="block text-[11px] font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5] mb-1.5"
                >
                  Company / Organization <span className="text-[#858585] lowercase font-normal">(optional)</span>
                </label>
                <input
                  id="design-business"
                  type="text"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="e.g. Ndlovu Holdings"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E2E2] dark:border-[#303030] text-xs sm:text-sm transition-colors bg-[#FFFFFF] dark:bg-[#202020] text-[#171717] dark:text-[#F5F5F5] placeholder-[#858585] dark:placeholder-[#737373] focus:outline-none focus:ring-1 focus:ring-[#171717] dark:focus:ring-[#F5F5F5]"
                />
              </div>
            </div>
          )}

          {/* STEP 3: Review and Submit */}
          {step === 3 && (
            <div className="space-y-4">
              {/* Review Card */}
              <div className="rounded-xl border border-[#E2E2E2] dark:border-[#303030] bg-[#FAFAFA] dark:bg-[#181818] divide-y divide-[#E2E2E2] dark:divide-[#2a2a2a] overflow-hidden text-xs">
                {/* Project Details Section */}
                <div className="p-3.5 sm:p-4">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[10px] font-mono uppercase font-bold tracking-wider text-[#858585] dark:text-[#737373]">
                      Project Details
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
                      <span className="text-[#666666] dark:text-[#A3A3A3]">Service:</span>
                      <span className="font-semibold text-[#171717] dark:text-[#F5F5F5]">
                        {selectedService} ({currentServiceObj.priceTag})
                      </span>
                    </div>

                    {websiteUrl.trim() && (
                      <div className="flex items-center justify-between">
                        <span className="text-[#666666] dark:text-[#A3A3A3]">Website:</span>
                        <span className="font-mono text-[#171717] dark:text-[#F5F5F5] truncate max-w-[200px]">
                          {websiteUrl.trim()}
                        </span>
                      </div>
                    )}

                    <div>
                      <span className="text-[#666666] dark:text-[#A3A3A3] block mb-0.5">Description:</span>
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
                      Contact Details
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
                        <span className="text-[#666666] dark:text-[#A3A3A3]">Company:</span>
                        <span className="text-[#171717] dark:text-[#F5F5F5]">{businessName}</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Response Time Note */}
              <div className="flex items-center gap-2 p-3 rounded-xl bg-[#FAFAFA] dark:bg-[#181818] border border-[#E2E2E2] dark:border-[#2a2a2a] text-xs text-[#666666] dark:text-[#A3A3A3]">
                <Clock className="w-4 h-4 text-[#171717] dark:text-[#F5F5F5] shrink-0" />
                <span>We'll be in touch within 1 business day.</span>
              </div>
            </div>
          )}
        </>
      )}
    </OnboardingModalShell>
  );
}
