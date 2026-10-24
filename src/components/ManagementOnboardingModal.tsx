import React, { useState, useEffect, useRef } from 'react';
import { X, ArrowRight, ArrowLeft, Check, Server, RefreshCw, LayoutDashboard, HelpCircle, Loader2, AlertCircle, CheckCircle2 } from 'lucide-react';
import { Link } from '../router/RouterContext';

export interface ManagementOnboardingModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialService?: 'Managed Hosting' | 'Website Care' | 'Systems Management' | 'Not sure — help me choose' | string;
}

interface ServiceOption {
  id: string;
  name: string;
  priceTag: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}

const SERVICE_OPTIONS: ServiceOption[] = [
  {
    id: 'Managed Hosting',
    name: 'Managed Hosting',
    priceTag: 'R200 / month',
    description: 'Hosting environment, SSL configuration, automated backups, and essential technical support for your supported website.',
    icon: Server,
  },
  {
    id: 'Website Care',
    name: 'Website Care',
    priceTag: 'R500 / month',
    description: 'Managed hosting plus routine website maintenance, content updates, and text/notice adjustments within agreed monthly boundaries.',
    icon: RefreshCw,
  },
  {
    id: 'Systems Management',
    name: 'Systems Management',
    priceTag: 'Starting from R2,000 / month',
    description: 'Dedicated ongoing care tailored to custom business systems, dashboards, API integrations, and periodic operational health checks.',
    icon: LayoutDashboard,
  },
  {
    id: 'Not sure — help me choose',
    name: 'Not sure — help me choose',
    priceTag: 'Custom consultation',
    description: 'Tell us about your digital tools or current website setup, and we will advise on the most suitable level of technical support.',
    icon: HelpCircle,
  },
];

export function ManagementOnboardingModal({
  isOpen,
  onClose,
  initialService = 'Managed Hosting',
}: ManagementOnboardingModalProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);

  // Form State
  const [selectedService, setSelectedService] = useState<string>(initialService);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [requirements, setRequirements] = useState('');
  const [preferredContactMethod, setPreferredContactMethod] = useState<'Email' | 'WhatsApp' | 'Phone call'>('Email');
  const [honeypot, setHoneypot] = useState('');

  // Client Validation State
  const [errors, setErrors] = useState<Record<string, string>>({});

  const modalRef = useRef<HTMLDivElement>(null);

  // Reset or initialize on open
  useEffect(() => {
    if (isOpen) {
      if (initialService) {
        setSelectedService(initialService);
      }
      setIsSuccess(false);
      setErrorMessage(null);
      setErrors({});
    }
  }, [isOpen, initialService]);

  // Handle ESC key to close modal
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen) return;
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Trap body scroll while modal is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const validateStep2 = (): boolean => {
    const newErrors: Record<string, string> = {};
    if (!fullName.trim()) {
      newErrors.fullName = 'Full name is required.';
    }

    const emailTrim = email.trim();
    if (!emailTrim) {
      newErrors.email = 'Email address is required.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailTrim)) {
      newErrors.email = 'Please provide a valid email address.';
    }

    if (!phone.trim()) {
      newErrors.phone = 'Phone or WhatsApp number is required.';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const validateStep3 = (): boolean => {
    const newErrors: Record<string, string> = {};
    if (!requirements.trim()) {
      newErrors.requirements = 'Please provide a short description of what you need managed.';
    } else if (requirements.trim().length < 10) {
      newErrors.requirements = 'Please provide a few more details (at least 10 characters).';
    }

    if (websiteUrl.trim()) {
      const urlPattern = /^(https?:\/\/)?([a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}(\/.*)?$/;
      if (!urlPattern.test(websiteUrl.trim())) {
        newErrors.websiteUrl = 'Please enter a valid website URL (e.g. https://example.com)';
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleNext = () => {
    setErrorMessage(null);
    if (step === 1) {
      if (!selectedService) {
        setErrorMessage('Please select an option to continue.');
        return;
      }
      setStep(2);
    } else if (step === 2) {
      if (validateStep2()) {
        setStep(3);
      }
    }
  };

  const handleBack = () => {
    setErrorMessage(null);
    setErrors({});
    if (step === 2) setStep(1);
    if (step === 3) setStep(2);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateStep3()) return;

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
          sourcePage: window.location.pathname,
          honeypot,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || 'Failed to submit service request. Please try again.');
      }

      setIsSuccess(true);
    } catch (err: any) {
      setErrorMessage(err.message || 'An error occurred while sending your request. Please try again.');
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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-headline"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 md:p-6 overflow-y-auto bg-black/75 backdrop-blur-sm"
    >
      {/* Background click to dismiss */}
      <div
        className="fixed inset-0 -z-10"
        onClick={() => {
          if (!isSubmitting) onClose();
        }}
        aria-hidden="true"
      />

      <div
        ref={modalRef}
        className="relative w-full max-w-2xl my-auto rounded-3xl bg-[#FFFFFF] dark:bg-[#141414] border border-[#E2E2E2] dark:border-[#303030] shadow-2xl text-[#171717] dark:text-[#F5F5F5] overflow-hidden transition-all duration-200"
      >
        {/* Top Header */}
        <div className="flex items-center justify-between px-6 sm:px-8 pt-6 pb-4 border-b border-[#E2E2E2] dark:border-[#303030]">
          <div>
            <span className="text-[11px] font-mono font-semibold tracking-wider text-[#666666] dark:text-[#A3A3A3] uppercase block">
              MANAGEMENT SERVICE REQUEST
            </span>
            <span className="text-xs text-[#858585] dark:text-[#737373]">
              {isSuccess ? 'Confirmation' : `Step ${step} of 3`}
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="p-2 rounded-xl text-[#666666] dark:text-[#A3A3A3] hover:text-[#171717] dark:hover:text-[#F5F5F5] hover:bg-[#F1F1F1] dark:hover:bg-[#202020] transition-colors focus:outline-none focus:ring-2 focus:ring-[#171717] dark:focus:ring-[#F5F5F5]"
            aria-label="Close dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Progress Bar */}
        {!isSuccess && (
          <div className="w-full h-1 bg-[#F1F1F1] dark:bg-[#202020]">
            <div
              className="h-full bg-[#171717] dark:bg-[#F5F5F5] transition-all duration-300 ease-out"
              style={{ width: `${(step / 3) * 100}%` }}
            />
          </div>
        )}

        {/* Modal Body */}
        <div className="p-6 sm:p-8 max-h-[75vh] overflow-y-auto">
          {/* Global Error Banner */}
          {errorMessage && (
            <div className="mb-6 p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 text-xs flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="flex-1">
                <span className="font-semibold block">Submission Error</span>
                <span>{errorMessage}</span>
              </div>
            </div>
          )}

          {/* Success State */}
          {isSuccess ? (
            <div className="text-center py-8 sm:py-10 flex flex-col items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-[#171717] dark:bg-[#F5F5F5] text-[#FFFFFF] dark:text-[#090909] flex items-center justify-center shadow-md">
                <Check className="w-7 h-7 stroke-[2.5]" />
              </div>

              <div className="max-w-md mx-auto space-y-2">
                <h3 id="modal-headline" className="text-2xl font-bold tracking-tight text-[#171717] dark:text-[#F5F5F5]">
                  Request Received
                </h3>
                <p className="text-sm text-[#666666] dark:text-[#A3A3A3] leading-relaxed">
                  Your request has been received. We'll review your requirements and contact you to discuss the next steps.
                </p>
              </div>

              <div className="mt-4 p-4 rounded-2xl bg-[#FAFAFA] dark:bg-[#202020] border border-[#E2E2E2] dark:border-[#303030] text-left text-xs max-w-sm w-full space-y-1.5 text-[#666666] dark:text-[#A3A3A3]">
                <div className="flex justify-between">
                  <span className="font-medium text-[#171717] dark:text-[#F5F5F5]">Requested Service:</span>
                  <span>{selectedService}</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-medium text-[#171717] dark:text-[#F5F5F5]">Contact Name:</span>
                  <span>{fullName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-medium text-[#171717] dark:text-[#F5F5F5]">Email:</span>
                  <span>{email}</span>
                </div>
              </div>

              <div className="pt-4">
                <button
                  type="button"
                  onClick={handleResetAndClose}
                  className="px-8 py-3 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] hover:bg-[#303030] dark:hover:bg-[#E2E2E2] text-xs font-bold uppercase tracking-wider text-[#FFFFFF] dark:text-[#090909] transition-colors shadow-sm"
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            <div>
              {/* Step 1: Choose a Service */}
              {step === 1 && (
                <div className="space-y-6">
                  <div>
                    <h2 id="modal-headline" className="text-2xl font-bold tracking-tight text-[#171717] dark:text-[#F5F5F5]">
                      What do you need help managing?
                    </h2>
                    <p className="text-xs sm:text-sm text-[#666666] dark:text-[#A3A3A3] mt-1">
                      Select the level of care that best fits your websites or digital business systems.
                    </p>
                  </div>

                  <div className="space-y-3">
                    {SERVICE_OPTIONS.map((opt) => {
                      const Icon = opt.icon;
                      const isSelected = selectedService === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setSelectedService(opt.id)}
                          className={`w-full p-4 sm:p-5 rounded-2xl border text-left transition-all flex items-start gap-4 ${
                            isSelected
                              ? 'bg-[#FAFAFA] dark:bg-[#202020] border-[#171717] dark:border-[#F5F5F5] ring-1 ring-[#171717] dark:ring-[#F5F5F5] shadow-xs'
                              : 'bg-[#FFFFFF] dark:bg-[#141414] border-[#E2E2E2] dark:border-[#303030] hover:border-[#858585] dark:hover:border-[#737373]'
                          }`}
                        >
                          <div
                            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                              isSelected
                                ? 'bg-[#171717] dark:bg-[#F5F5F5] text-[#FFFFFF] dark:text-[#090909] border-transparent'
                                : 'bg-[#FAFAFA] dark:bg-[#202020] text-[#171717] dark:text-[#F5F5F5] border-[#E2E2E2] dark:border-[#303030]'
                            }`}
                          >
                            <Icon className="w-5 h-5" />
                          </div>

                          <div className="flex-1 min-w-0">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 mb-1">
                              <span className="font-bold text-sm sm:text-base text-[#171717] dark:text-[#F5F5F5]">
                                {opt.name}
                              </span>
                              <span className="text-xs font-mono font-semibold text-[#858585] dark:text-[#737373]">
                                {opt.priceTag}
                              </span>
                            </div>
                            <p className="text-xs text-[#666666] dark:text-[#A3A3A3] leading-relaxed">
                              {opt.description}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Step 2: Contact Details */}
              {step === 2 && (
                <div className="space-y-6">
                  <div>
                    <h2 id="modal-headline" className="text-2xl font-bold tracking-tight text-[#171717] dark:text-[#F5F5F5]">
                      Your contact details
                    </h2>
                    <p className="text-xs sm:text-sm text-[#666666] dark:text-[#A3A3A3] mt-1">
                      Who should we reach out to regarding your management requirements?
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {/* Full Name */}
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5] mb-1.5">
                        Full Name <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={fullName}
                        onChange={(e) => {
                          setFullName(e.target.value);
                          if (errors.fullName) setErrors({ ...errors, fullName: '' });
                        }}
                        placeholder="e.g. Michael Vance"
                        className={`w-full px-4 py-3 rounded-xl border text-sm transition-colors bg-[#FFFFFF] dark:bg-[#202020] text-[#171717] dark:text-[#F5F5F5] focus:outline-none focus:ring-2 focus:ring-[#171717] dark:focus:ring-[#F5F5F5] ${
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
                      <label className="block text-xs font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5] mb-1.5">
                        Email Address <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => {
                          setEmail(e.target.value);
                          if (errors.email) setErrors({ ...errors, email: '' });
                        }}
                        placeholder="you@company.co.za"
                        className={`w-full px-4 py-3 rounded-xl border text-sm transition-colors bg-[#FFFFFF] dark:bg-[#202020] text-[#171717] dark:text-[#F5F5F5] focus:outline-none focus:ring-2 focus:ring-[#171717] dark:focus:ring-[#F5F5F5] ${
                          errors.email
                            ? 'border-red-500 focus:ring-red-500'
                            : 'border-[#E2E2E2] dark:border-[#303030]'
                        }`}
                      />
                      {errors.email && (
                        <span className="text-[11px] text-red-500 mt-1 block">{errors.email}</span>
                      )}
                    </div>

                    {/* Phone or WhatsApp */}
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5] mb-1.5">
                        Phone / WhatsApp <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="tel"
                        value={phone}
                        onChange={(e) => {
                          setPhone(e.target.value);
                          if (errors.phone) setErrors({ ...errors, phone: '' });
                        }}
                        placeholder="+27 82 000 0000"
                        className={`w-full px-4 py-3 rounded-xl border text-sm transition-colors bg-[#FFFFFF] dark:bg-[#202020] text-[#171717] dark:text-[#F5F5F5] focus:outline-none focus:ring-2 focus:ring-[#171717] dark:focus:ring-[#F5F5F5] ${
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
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5] mb-1.5">
                        Business Name <span className="text-xs text-[#858585] lowercase font-normal">(optional)</span>
                      </label>
                      <input
                        type="text"
                        value={businessName}
                        onChange={(e) => setBusinessName(e.target.value)}
                        placeholder="Your Company (Pty) Ltd"
                        className="w-full px-4 py-3 rounded-xl border border-[#E2E2E2] dark:border-[#303030] text-sm bg-[#FFFFFF] dark:bg-[#202020] text-[#171717] dark:text-[#F5F5F5] focus:outline-none focus:ring-2 focus:ring-[#171717] dark:focus:ring-[#F5F5F5]"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Step 3: Website and Requirements */}
              {step === 3 && (
                <form onSubmit={handleSubmit} className="space-y-6">
                  <div>
                    <h2 id="modal-headline" className="text-2xl font-bold tracking-tight text-[#171717] dark:text-[#F5F5F5]">
                      Website & Requirements
                    </h2>
                    <p className="text-xs sm:text-sm text-[#666666] dark:text-[#A3A3A3] mt-1">
                      Tell us about your digital tools and what needs to be looked after.
                    </p>
                  </div>

                  {/* Anti-spam honeypot */}
                  <input
                    type="text"
                    value={honeypot}
                    onChange={(e) => setHoneypot(e.target.value)}
                    className="hidden"
                    tabIndex={-1}
                    autoComplete="off"
                  />

                  <div className="space-y-4">
                    {/* Website URL */}
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5] mb-1.5">
                        Existing Website or Platform URL <span className="text-xs text-[#858585] lowercase font-normal">(optional)</span>
                      </label>
                      <input
                        type="text"
                        value={websiteUrl}
                        onChange={(e) => {
                          setWebsiteUrl(e.target.value);
                          if (errors.websiteUrl) setErrors({ ...errors, websiteUrl: '' });
                        }}
                        placeholder="https://yourwebsite.co.za"
                        className={`w-full px-4 py-3 rounded-xl border text-sm transition-colors bg-[#FFFFFF] dark:bg-[#202020] text-[#171717] dark:text-[#F5F5F5] focus:outline-none focus:ring-2 focus:ring-[#171717] dark:focus:ring-[#F5F5F5] ${
                          errors.websiteUrl
                            ? 'border-red-500 focus:ring-red-500'
                            : 'border-[#E2E2E2] dark:border-[#303030]'
                        }`}
                      />
                      {errors.websiteUrl && (
                        <span className="text-[11px] text-red-500 mt-1 block">{errors.websiteUrl}</span>
                      )}
                    </div>

                    {/* Requirements Description */}
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5] mb-1.5">
                        Describe what you need managed <span className="text-red-500">*</span>
                      </label>
                      <textarea
                        rows={4}
                        value={requirements}
                        onChange={(e) => {
                          setRequirements(e.target.value);
                          if (errors.requirements) setErrors({ ...errors, requirements: '' });
                        }}
                        placeholder="Briefly describe your site, system, current hosting challenges, or required routine updates..."
                        className={`w-full px-4 py-3 rounded-xl border text-sm transition-colors bg-[#FFFFFF] dark:bg-[#202020] text-[#171717] dark:text-[#F5F5F5] focus:outline-none focus:ring-2 focus:ring-[#171717] dark:focus:ring-[#F5F5F5] ${
                          errors.requirements
                            ? 'border-red-500 focus:ring-red-500'
                            : 'border-[#E2E2E2] dark:border-[#303030]'
                        }`}
                      />
                      {errors.requirements && (
                        <span className="text-[11px] text-red-500 mt-1 block">{errors.requirements}</span>
                      )}
                    </div>

                    {/* Preferred Contact Method */}
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5] mb-2">
                        Preferred Contact Method
                      </label>
                      <div className="grid grid-cols-3 gap-3">
                        {(['Email', 'WhatsApp', 'Phone call'] as const).map((method) => (
                          <button
                            key={method}
                            type="button"
                            onClick={() => setPreferredContactMethod(method)}
                            className={`py-2.5 px-3 rounded-xl text-xs font-medium border text-center transition-all ${
                              preferredContactMethod === method
                                ? 'bg-[#171717] dark:bg-[#F5F5F5] text-[#FFFFFF] dark:text-[#090909] border-transparent font-bold shadow-xs'
                                : 'bg-[#FAFAFA] dark:bg-[#202020] border-[#E2E2E2] dark:border-[#303030] text-[#666666] dark:text-[#A3A3A3] hover:text-[#171717] dark:hover:text-[#F5F5F5]'
                            }`}
                          >
                            {method}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Privacy Notice */}
                    <div className="pt-2 text-[11px] text-[#858585] dark:text-[#737373] leading-relaxed">
                      Your information is protected and used solely to evaluate and respond to your management service request. For full details, view our{' '}
                      <Link href="/privacy-policy" className="underline hover:text-[#171717] dark:hover:text-[#F5F5F5]">
                        Privacy Policy
                      </Link>
                      .
                    </div>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>

        {/* Modal Footer Controls */}
        {!isSuccess && (
          <div className="flex items-center justify-between px-6 sm:px-8 py-4 border-t border-[#E2E2E2] dark:border-[#303030] bg-[#FAFAFA] dark:bg-[#111111]">
            <div>
              {step > 1 && (
                <button
                  type="button"
                  onClick={handleBack}
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#E2E2E2] dark:border-[#303030] bg-[#FFFFFF] dark:bg-[#202020] text-xs font-semibold text-[#171717] dark:text-[#F5F5F5] hover:bg-[#F1F1F1] dark:hover:bg-[#303030] transition-colors disabled:opacity-50"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back</span>
                </button>
              )}
            </div>

            <div>
              {step < 3 ? (
                <button
                  type="button"
                  onClick={handleNext}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] text-xs font-bold uppercase tracking-wider text-[#FFFFFF] dark:text-[#090909] hover:bg-[#303030] dark:hover:bg-[#E2E2E2] transition-colors shadow-sm"
                >
                  <span>Continue</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleSubmit}
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-2 px-7 py-3 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] text-xs font-bold uppercase tracking-wider text-[#FFFFFF] dark:text-[#090909] hover:bg-[#303030] dark:hover:bg-[#E2E2E2] transition-colors shadow-sm disabled:opacity-50 cursor-pointer"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Sending Request...</span>
                    </>
                  ) : (
                    <>
                      <span>Request Management Service</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
