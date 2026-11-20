import React, { useState, useEffect } from 'react';
import {
  ArrowRight,
  ArrowLeft,
  Monitor,
  LayoutDashboard,
  Code2,
  Loader2,
  AlertCircle,
  Edit2,
  Clock,
} from 'lucide-react';
import { useRouter } from '../router/RouterContext';
import { OnboardingModalShell } from './OnboardingModalShell';
import { ServiceOptionCard } from './onboarding/ServiceOptionCard';
import { OnboardingConfirmationView } from './onboarding/OnboardingConfirmationView';
import type { StepDefinition } from './onboarding/OnboardingStepper';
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
  features: string[];
  icon: React.ComponentType<{ className?: string }>;
}

export const DESIGN_SERVICES: DesignServiceOption[] = [
  {
    id: 'Business Websites',
    name: 'Business Websites',
    priceTag: 'From R7,000',
    subtitle: 'starting estimate',
    description:
      'Professionally designed websites built to establish your brand, communicate your value and grow client trust.',
    features: [
      'Custom responsive interface',
      'Enquiry & lead capture',
      'SEO metadata foundation',
      'Clean launch handover',
    ],
    icon: Monitor,
  },
  {
    id: 'Dashboards & Systems',
    name: 'Dashboards & Systems',
    priceTag: 'From R15,000',
    subtitle: 'starting estimate',
    description:
      'Custom-built business systems that simplify operations, centralise information and give your team clear control.',
    features: [
      'Role-based access control',
      'Structured operational views',
      'Database architecture',
      'Workflow automation',
    ],
    icon: LayoutDashboard,
  },
  {
    id: 'Custom Digital Solutions',
    name: 'Custom Digital Solutions',
    priceTag: 'Custom Quote',
    subtitle: 'tailored scope',
    description:
      'For organisations with specialised requirements needing bespoke software, portals, or complex API integrations.',
    features: [
      'Bespoke architecture & APIs',
      'Multi-user SaaS products',
      'Technical discovery workshop',
      'Itemised written proposal',
    ],
    icon: Code2,
  },
];

const DESIGN_STEPS: StepDefinition[] = [
  { number: 1, label: 'Service' },
  { number: 2, label: 'Project Brief' },
  { number: 3, label: 'Contact' },
  { number: 4, label: 'Review' },
];

function normalizeServiceName(raw?: string): string {
  if (!raw) return 'Business Websites';
  const clean = raw.toLowerCase().trim();
  if (
    clean.includes('dashboard') ||
    clean.includes('system') ||
    clean.includes('platform') ||
    clean.includes('internal')
  ) {
    return 'Dashboards & Systems';
  }
  if (
    clean.includes('custom') ||
    clean.includes('solution') ||
    clean.includes('dev') ||
    clean.includes('bespoke')
  ) {
    return 'Custom Digital Solutions';
  }
  if (clean.includes('website') || clean.includes('business') || clean.includes('design')) {
    return 'Business Websites';
  }
  const match = DESIGN_SERVICES.find((s) => s.id.toLowerCase() === clean);
  return match ? match.id : 'Business Websites';
}

export function DesignInquiryModal({
  isOpen,
  onClose,
  initialService = 'Website Design',
}: DesignInquiryModalProps) {
  const { navigate } = useRouter();
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);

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

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [idempotencyKey, setIdempotencyKey] = useState<string>('');

  useEffect(() => {
    if (isOpen) {
      if (initialService) {
        setSelectedService(normalizeServiceName(initialService));
      }
      setStep(1);
      setIsSuccess(false);
      setErrorMessage(null);
      setErrors({});
      const randHex = Math.random().toString(36).substring(2, 10);
      setIdempotencyKey(`idemp_${Date.now()}_${randHex}`);
    }
  }, [isOpen, initialService]);

  const currentServiceObj =
    DESIGN_SERVICES.find((s) => s.id === selectedService) || DESIGN_SERVICES[0];

  const validateStep1 = (): boolean => {
    if (!selectedService || !selectedService.trim()) {
      setErrors({ selectedService: 'Please select a service option.' });
      return false;
    }
    setErrors({});
    return true;
  };

  const validateStep2 = (): boolean => {
    const newErrors: Record<string, string> = {};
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

  const validateStep3 = (): boolean => {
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

  const goToStep = (target: 1 | 2 | 3 | 4) => {
    setErrorMessage(null);
    setErrors({});
    setStep(target);
  };

  const handleContinue = () => {
    setErrorMessage(null);
    if (step === 1 && validateStep1()) {
      setStep(2);
    } else if (step === 2 && validateStep2()) {
      setStep(3);
    } else if (step === 3 && validateStep3()) {
      setStep(4);
    }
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
    if (!validateStep3()) {
      setStep(3);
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

  const handleExploreHosting = () => {
    handleResetAndClose();
    navigate('/managed-hosting');
  };

  const stepHeadings: Record<1 | 2 | 3 | 4, { heading: string; supportingText: string }> = {
    1: {
      heading: 'What are we building together?',
      supportingText: 'Choose the project category that best matches what you want to create.',
    },
    2: {
      heading: 'Share your project brief.',
      supportingText: 'Describe your goals, key features, or any existing site you want to improve.',
    },
    3: {
      heading: 'How should we reach you?',
      supportingText: 'No payment or account creation yet—we prepare a written proposal first.',
    },
    4: {
      heading: 'Review your enquiry.',
      supportingText: 'Confirm everything looks right before sending your brief to our engineering team.',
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
            onClick={handleContinue}
            className="btn-mirage-primary min-h-[44px] text-xs uppercase tracking-wider px-6 py-2.5 gap-1.5"
          >
            <span>Continue</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </>
      );
    }

    if (step === 2 || step === 3) {
      return (
        <>
          <button
            type="button"
            onClick={() => goToStep((step - 1) as 1 | 2)}
            disabled={isSubmitting}
            className="btn-mirage-secondary min-h-[44px] text-xs px-4 py-2 gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Back</span>
          </button>
          <button
            type="button"
            onClick={handleContinue}
            className="btn-mirage-primary min-h-[44px] text-xs uppercase tracking-wider px-6 py-2.5 gap-1.5"
          >
            <span>Continue</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </>
      );
    }

    return (
      <>
        <button
          type="button"
          onClick={() => goToStep(3)}
          disabled={isSubmitting}
          className="btn-mirage-secondary min-h-[44px] text-xs px-4 py-2 gap-1.5"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Back</span>
        </button>
        <button
          type="button"
          onClick={() => handleSubmitInquiry()}
          disabled={isSubmitting}
          className="btn-mirage-primary min-h-[44px] text-xs uppercase tracking-wider px-6 py-2.5 gap-2"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              <span>Sending Request...</span>
            </>
          ) : (
            <>
              <span>Submit Proposal Request</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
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
      badgeTitle="PROJECT ENQUIRY"
      currentStep={step}
      totalSteps={4}
      steps={DESIGN_STEPS}
      isSuccess={isSuccess}
      isSubmitting={isSubmitting}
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
          className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 text-xs flex items-start gap-2.5"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="flex-1">
            <span className="font-semibold block">Unable to send request</span>
            <span>{errorMessage}</span>
          </div>
        </div>
      )}

      {isSuccess ? (
        <OnboardingConfirmationView
          mode="proposal_submitted"
          packageName={selectedService}
          customerEmail={email}
          onPrimaryAction={handleExploreHosting}
          primaryActionLabel="Explore Managed Hosting"
          onSecondaryAction={handleBackToHome}
          secondaryActionLabel="Return to Home"
        />
      ) : (
        <div key={step} className="animate-step-enter">
          {/* STEP 1: Service Selection */}
          {step === 1 && (
            <div className="space-y-3">
              {DESIGN_SERVICES.map((srv) => (
                <ServiceOptionCard
                  key={srv.id}
                  title={srv.name}
                  description={srv.description}
                  priceDisplay={srv.priceTag}
                  priceCaption={srv.subtitle}
                  selected={selectedService === srv.id}
                  onSelect={() => {
                    setSelectedService(srv.id);
                    if (errors.selectedService) setErrors({});
                  }}
                  features={srv.features}
                  icon={srv.icon}
                  highlighted={srv.id === 'Dashboards & Systems'}
                />
              ))}
              {errors.selectedService && (
                <span className="text-[11px] text-red-500 block">{errors.selectedService}</span>
              )}
            </div>
          )}

          {/* STEP 2: Project Brief */}
          {step === 2 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between p-3 rounded-xl bg-[#F4F6F9] dark:bg-[#0C1421] border border-[#DCE3EB] dark:border-[#526984]/35 text-xs">
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-wider text-[#7F8DA0] block">
                    Selected Service
                  </span>
                  <span className="font-semibold text-[#172438] dark:text-[#F1F4F8]">
                    {currentServiceObj.name} · {currentServiceObj.priceTag}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => goToStep(1)}
                  className="text-xs font-semibold text-[#FF5A1F] hover:underline cursor-pointer"
                >
                  Change
                </button>
              </div>

              <div>
                <label
                  htmlFor="design-requirements"
                  className="block text-[11px] font-bold uppercase tracking-wider text-[#172438] dark:text-[#F1F4F8] mb-1.5"
                >
                  Project Description <span className="text-red-500">*</span>
                </label>
                <textarea
                  id="design-requirements"
                  rows={4}
                  value={requirements}
                  onChange={(e) => {
                    setRequirements(e.target.value);
                    if (errors.requirements) setErrors({ ...errors, requirements: '' });
                  }}
                  placeholder="What are you looking to build, who will use it, and what outcomes matter most?"
                  maxLength={2500}
                  className={`input-balanced resize-none ${
                    errors.requirements ? 'border-red-500' : ''
                  }`}
                />
                <div className="flex items-center justify-between mt-1.5">
                  {errors.requirements ? (
                    <span className="text-[11px] text-red-500">{errors.requirements}</span>
                  ) : (
                    <span className="text-[11px] text-[#7F8DA0] dark:text-[#7F91A8]">
                      Share as much context or timeline preference as you like.
                    </span>
                  )}
                  <span className="text-[11px] text-[#7F8DA0] dark:text-[#7F91A8] font-mono tabular-nums">
                    {requirements.length}/2500
                  </span>
                </div>
              </div>

              <div>
                <label
                  htmlFor="design-website-url"
                  className="block text-[11px] font-bold uppercase tracking-wider text-[#172438] dark:text-[#F1F4F8] mb-1.5"
                >
                  Existing Website URL{' '}
                  <span className="text-[#7F8DA0] dark:text-[#7F91A8] lowercase font-normal">
                    (optional)
                  </span>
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
                  className={`input-balanced min-h-[44px] ${
                    errors.websiteUrl ? 'border-red-500' : ''
                  }`}
                />
                {errors.websiteUrl && (
                  <span className="text-[11px] text-red-500 mt-1 block">{errors.websiteUrl}</span>
                )}
              </div>
            </div>
          )}

          {/* STEP 3: Contact Details */}
          {step === 3 && (
            <div className="space-y-4">
              <div>
                <label
                  htmlFor="design-fullname"
                  className="block text-[11px] font-bold uppercase tracking-wider text-[#172438] dark:text-[#F1F4F8] mb-1.5"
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
                  className={`input-balanced min-h-[44px] ${errors.fullName ? 'border-red-500' : ''}`}
                />
                {errors.fullName && (
                  <span className="text-[11px] text-red-500 mt-1 block">{errors.fullName}</span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="design-email"
                    className="block text-[11px] font-bold uppercase tracking-wider text-[#172438] dark:text-[#F1F4F8] mb-1.5"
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
                    className={`input-balanced min-h-[44px] ${errors.email ? 'border-red-500' : ''}`}
                  />
                  {errors.email && (
                    <span className="text-[11px] text-red-500 mt-1 block">{errors.email}</span>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="design-phone"
                    className="block text-[11px] font-bold uppercase tracking-wider text-[#172438] dark:text-[#F1F4F8] mb-1.5"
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
                    className={`input-balanced min-h-[44px] ${errors.phone ? 'border-red-500' : ''}`}
                  />
                  {errors.phone && (
                    <span className="text-[11px] text-red-500 mt-1 block">{errors.phone}</span>
                  )}
                </div>
              </div>

              <div>
                <label
                  htmlFor="design-business"
                  className="block text-[11px] font-bold uppercase tracking-wider text-[#172438] dark:text-[#F1F4F8] mb-1.5"
                >
                  Company / Organisation{' '}
                  <span className="text-[#7F8DA0] dark:text-[#7F91A8] lowercase font-normal">
                    (optional)
                  </span>
                </label>
                <input
                  id="design-business"
                  type="text"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="e.g. Ndlovu Holdings"
                  className="input-balanced min-h-[44px]"
                />
              </div>
            </div>
          )}

          {/* STEP 4: Review & Submit */}
          {step === 4 && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-[#DCE3EB] dark:border-[#526984]/35 bg-[#F9FAFC] dark:bg-[#0C1421] divide-y divide-[#DCE3EB] dark:divide-[#526984]/30 overflow-hidden text-xs">
                <div className="p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono uppercase font-bold tracking-wider text-[#7F8DA0] dark:text-[#7F91A8]">
                      Project Brief
                    </span>
                    <button
                      type="button"
                      onClick={() => goToStep(2)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#FF5A1F] hover:underline cursor-pointer"
                    >
                      <Edit2 className="w-3 h-3" aria-hidden="true" />
                      <span>Edit</span>
                    </button>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-[#526984] dark:text-[#AAB7C7]">Service</span>
                    <span className="font-semibold text-[#172438] dark:text-[#F1F4F8]">
                      {selectedService} ({currentServiceObj.priceTag})
                    </span>
                  </div>

                  {websiteUrl.trim() && (
                    <div className="flex items-center justify-between">
                      <span className="text-[#526984] dark:text-[#AAB7C7]">Existing URL</span>
                      <span className="font-mono text-[#172438] dark:text-[#F1F4F8] truncate max-w-[240px]">
                        {websiteUrl.trim()}
                      </span>
                    </div>
                  )}

                  <div>
                    <span className="text-[#526984] dark:text-[#AAB7C7] block mb-1">Summary</span>
                    <p className="p-3 rounded-xl bg-[#FFFFFF] dark:bg-[#172438] border border-[#DCE3EB] dark:border-[#526984]/35 text-[#172438] dark:text-[#F1F4F8] leading-relaxed whitespace-pre-line line-clamp-4">
                      {requirements.trim()}
                    </p>
                  </div>
                </div>

                <div className="p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono uppercase font-bold tracking-wider text-[#7F8DA0] dark:text-[#7F91A8]">
                      Contact Details
                    </span>
                    <button
                      type="button"
                      onClick={() => goToStep(3)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#FF5A1F] hover:underline cursor-pointer"
                    >
                      <Edit2 className="w-3 h-3" aria-hidden="true" />
                      <span>Edit</span>
                    </button>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-[#526984] dark:text-[#AAB7C7]">Name</span>
                    <span className="font-semibold text-[#172438] dark:text-[#F1F4F8]">
                      {fullName}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#526984] dark:text-[#AAB7C7]">Email</span>
                    <span className="font-mono text-[#172438] dark:text-[#F1F4F8]">{email}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#526984] dark:text-[#AAB7C7]">Phone / WhatsApp</span>
                    <span className="font-mono text-[#172438] dark:text-[#F1F4F8]">{phone}</span>
                  </div>
                  {businessName.trim() && (
                    <div className="flex items-center justify-between">
                      <span className="text-[#526984] dark:text-[#AAB7C7]">Company</span>
                      <span className="text-[#172438] dark:text-[#F1F4F8]">{businessName}</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2.5 p-3.5 rounded-xl bg-[#F4F6F9] dark:bg-[#0C1421] border border-[#DCE3EB] dark:border-[#526984]/35 text-xs text-[#526984] dark:text-[#AAB7C7]">
                <Clock className="w-4 h-4 text-[#FF5A1F] shrink-0" aria-hidden="true" />
                <span>
                  Proposal-first enquiry: no payment is collected now. We respond within 1 business day.
                </span>
              </div>
            </div>
          )}
        </div>
      )}
    </OnboardingModalShell>
  );
}
