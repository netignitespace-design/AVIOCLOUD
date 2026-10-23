import React, { useState, useEffect } from 'react';
import { useRouter } from '../router/RouterContext';
import { SEOHead } from '../components/SEOHead';
import { ContactFormData, ContactApiResponse } from '../types';
import { Send, CheckCircle, AlertCircle, Copy, Check, Info, Loader2, ShieldCheck, Mail, FileCheck, ArrowRight } from 'lucide-react';

export function ContactPage() {
  const { getSearchParam } = useRouter();

  // Query parameter pre-selection map
  const queryParamMap: Record<string, string> = {
    'website-design': 'Build a new website',
    'new-website': 'Build a new website',
    'dashboards': 'Build a new website',
    'dashboards-internal-platforms': 'Build a new website',
    'custom-development': 'Build a new website',
    'redesign': 'Redesign my existing website',
    'website-redesign': 'Redesign my existing website',
    'hosting-essential': 'Website hosting',
    'hosting-plus': 'Website hosting',
    'hosting-enterprise': 'Website hosting',
    'managed-hosting': 'Website hosting',
    'website-care': 'Website maintenance and support',
    'systems-management': 'Website maintenance and support',
    'existing-system': 'Website maintenance and support',
    'website-migration': 'Website hosting',
    'hosting': 'Website hosting',
    'maintenance': 'Website maintenance and support',
    'support': 'Website maintenance and support',
    'maintenance-support': 'Website maintenance and support',
    'other': 'Something else'
  };

  const serviceOptions = [
    'Build a new website',
    'Redesign my existing website',
    'Website hosting',
    'Website maintenance and support',
    'Something else'
  ];

  const websiteTypeOptions = [
    'Business website',
    'Portfolio website',
    'Online store',
    'Landing page',
    'Web application',
    'Other'
  ];

  const budgetOptions = [
    'Under R5,000',
    'R5,000 to R15,000',
    'R15,000+',
    "I'm not sure yet"
  ];

  const timelineOptions = [
    'As soon as possible',
    'Within a month',
    'Within 1 to 3 months',
    "I'm flexible"
  ];

  const hostingNeedOptions = [
    'Website hosting',
    'Website hosting with maintenance',
    'Migration from another hosting provider',
    "I'm not sure yet"
  ];

  const supportNeedOptions = [
    'Regular updates and maintenance',
    'Fix a website issue',
    'Security and performance',
    'Ongoing technical support',
    'Website hosting and maintenance',
    "I'm not sure yet"
  ];

  // Initialize service from URL query param if present and valid
  const initialService = () => {
    const param = getSearchParam('service');
    if (param && queryParamMap[param]) {
      return queryParamMap[param];
    }
    return '';
  };

  const initialWebsiteType = () => {
    const param = getSearchParam('service');
    if (param === 'dashboards' || param === 'dashboards-internal-platforms' || param === 'custom-development') {
      return 'Web application';
    }
    if (param === 'website-design' || param === 'new-website') {
      return 'Business website';
    }
    return '';
  };

  const initialHostingNeed = () => {
    const param = getSearchParam('service');
    if (param === 'managed-hosting' || param === 'hosting-essential') return 'Website hosting';
    if (param === 'hosting-plus') return 'Website hosting with maintenance';
    if (param === 'website-migration') return 'Migration from another hosting provider';
    return '';
  };

  const initialSupportNeed = () => {
    const param = getSearchParam('service');
    if (param === 'website-care' || param === 'maintenance') return 'Regular updates and maintenance';
    if (param === 'systems-management' || param === 'existing-system' || param === 'support') return 'Ongoing technical support';
    return '';
  };

  const [formData, setFormData] = useState<ContactFormData>({
    fullName: '',
    email: '',
    phone: '',
    businessName: '',
    service: initialService(),
    websiteType: initialWebsiteType(),
    budget: '',
    timeline: '',
    currentUrl: '',
    hasWebsite: '',
    hostingNeed: initialHostingNeed(),
    supportNeed: initialSupportNeed(),
    description: '',
    honeypot: ''
  });

  // Re-sync if query param changes dynamically
  useEffect(() => {
    const param = getSearchParam('service');
    if (param && queryParamMap[param]) {
      setFormData(prev => ({
        ...prev,
        service: queryParamMap[param],
        websiteType:
          param === 'dashboards' || param === 'dashboards-internal-platforms' || param === 'custom-development'
            ? 'Web application'
            : param === 'website-design' || param === 'new-website'
            ? 'Business website'
            : prev.websiteType,
        hostingNeed:
          param === 'managed-hosting' || param === 'hosting-essential'
            ? 'Website hosting'
            : param === 'hosting-plus'
            ? 'Website hosting with maintenance'
            : param === 'website-migration'
            ? 'Migration from another hosting provider'
            : prev.hostingNeed,
        supportNeed:
          param === 'website-care' || param === 'maintenance'
            ? 'Regular updates and maintenance'
            : param === 'systems-management' || param === 'existing-system' || param === 'support'
            ? 'Ongoing technical support'
            : prev.supportNeed
      }));
    }
  }, [getSearchParam]);

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submissionResult, setSubmissionResult] = useState<ContactApiResponse | null>(null);
  const [copiedEnquiry, setCopiedEnquiry] = useState<boolean>(false);

  // Switch service and immediately clear stale conditional values
  const handleServiceChange = (newService: string) => {
    setFormData(prev => ({
      ...prev,
      service: newService,
      websiteType: '',
      budget: '',
      timeline: '',
      currentUrl: '',
      hasWebsite: '',
      hostingNeed: '',
      supportNeed: '',
      description: ''
    }));

    // Clear service and conditional field errors
    setErrors(prev => {
      const next = { ...prev };
      delete next.service;
      delete next.websiteType;
      delete next.currentUrl;
      delete next.hasWebsite;
      delete next.hostingNeed;
      delete next.supportNeed;
      delete next.description;
      return next;
    });
  };

  // Toggle hasWebsite and clear currentUrl if switched to "No"
  const handleHasWebsiteChange = (val: 'Yes' | 'No') => {
    setFormData(prev => ({
      ...prev,
      hasWebsite: val,
      currentUrl: val === 'No' ? '' : prev.currentUrl
    }));

    if (val === 'No') {
      setErrors(prev => {
        const next = { ...prev };
        delete next.currentUrl;
        return next;
      });
    }
  };

  const validate = (): boolean => {
    const newErrors: Record<string, string> = {};

    // 1. Contact Information Validations
    if (!formData.fullName.trim()) {
      newErrors.fullName = 'Please enter your full name.';
    }

    if (!formData.email.trim()) {
      newErrors.email = 'Please provide your email address.';
    } else {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(formData.email.trim())) {
        newErrors.email = 'Please enter a valid email address (e.g. you@example.com).';
      }
    }

    if (!formData.phone.trim()) {
      newErrors.phone = 'Please provide your phone or WhatsApp number.';
    } else if (formData.phone.trim().length < 6) {
      newErrors.phone = 'Please enter a valid phone number (e.g. +27 ...).';
    }

    // 2. Service Selection Validation
    if (!formData.service) {
      newErrors.service = 'Please select what we can help you with.';
    }

    // 3. Conditional Service-Specific Validations
    if (formData.service === 'Build a new website') {
      if (!formData.description.trim()) {
        newErrors.description = 'Please describe your project requirements or what features you need.';
      } else if (formData.description.trim().length < 15) {
        newErrors.description = 'Please provide a little more detail (at least 15 characters).';
      }
    } else if (formData.service === 'Redesign my existing website') {
      if (!formData.description.trim()) {
        newErrors.description = 'Please describe your redesign goals and what is currently not working.';
      } else if (formData.description.trim().length < 15) {
        newErrors.description = 'Please provide a little more detail (at least 15 characters).';
      }
      if (formData.currentUrl && formData.currentUrl.trim()) {
        const urlPattern = /^(https?:\/\/)?([a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}(\/.*)?$/;
        if (!urlPattern.test(formData.currentUrl.trim())) {
          newErrors.currentUrl = 'Please enter a valid website URL (e.g. https://yourwebsite.com).';
        }
      }
    } else if (formData.service === 'Website hosting') {
      if (formData.hasWebsite === 'Yes' && formData.currentUrl && formData.currentUrl.trim()) {
        const urlPattern = /^(https?:\/\/)?([a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}(\/.*)?$/;
        if (!urlPattern.test(formData.currentUrl.trim())) {
          newErrors.currentUrl = 'Please enter a valid website URL (e.g. https://yourwebsite.com).';
        }
      }
    } else if (formData.service === 'Website maintenance and support') {
      if (!formData.description.trim()) {
        newErrors.description = 'Please describe the support you need or problem you are experiencing.';
      } else if (formData.description.trim().length < 15) {
        newErrors.description = 'Please provide a little more detail (at least 15 characters).';
      }
      if (formData.hasWebsite === 'Yes' && formData.currentUrl && formData.currentUrl.trim()) {
        const urlPattern = /^(https?:\/\/)?([a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}(\/.*)?$/;
        if (!urlPattern.test(formData.currentUrl.trim())) {
          newErrors.currentUrl = 'Please enter a valid website URL (e.g. https://yourwebsite.com).';
        }
      }
    } else if (formData.service === 'Something else') {
      if (!formData.description.trim()) {
        newErrors.description = 'Please tell us how we can help.';
      } else if (formData.description.trim().length < 10) {
        newErrors.description = 'Please share a few more details so we can best assist you.';
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (!validate()) {
      const firstError = Object.keys(errors)[0];
      const element = document.getElementById(`field-${firstError}`);
      if (element) {
        element.focus();
        element.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      return;
    }

    setIsSubmitting(true);
    setSubmissionResult(null);

    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(formData)
      });

      if (!response.ok && response.status !== 200) {
        let errMessage = 'Unable to send enquiry. Please try again.';
        try {
          const errorJson = await response.json();
          if (errorJson.error) errMessage = errorJson.error;
        } catch {
          // ignore parsing error
        }
        setSubmissionResult({
          success: false,
          error: errMessage
        });
      } else {
        const result: ContactApiResponse = await response.json();
        setSubmissionResult(result);
        if (result.success && result.delivered) {
          // Clear form only after confirmed successful delivery
          setFormData({
            fullName: '',
            email: '',
            phone: '',
            businessName: '',
            service: '',
            websiteType: '',
            budget: '',
            timeline: '',
            currentUrl: '',
            hasWebsite: '',
            hostingNeed: '',
            supportNeed: '',
            description: '',
            honeypot: ''
          });
        }
      }
    } catch (err: any) {
      setSubmissionResult({
        success: false,
        error: err.message || 'Network connection error. Please try again.'
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const getSummaryText = (): string => {
    let text = `--- AVIO CLOUD INQUIRY ---\n`;
    text += `Name: ${formData.fullName}\n`;
    text += `Email: ${formData.email}\n`;
    text += `Phone: ${formData.phone}\n`;
    text += `Business: ${formData.businessName || 'Not specified'}\n\n`;
    text += `Service: ${formData.service}\n`;
    if (formData.websiteType) text += `Website Type: ${formData.websiteType}\n`;
    if (formData.hasWebsite) text += `Existing Website: ${formData.hasWebsite}\n`;
    if (formData.currentUrl) text += `Website URL: ${formData.currentUrl}\n`;
    if (formData.hostingNeed) text += `Hosting Need: ${formData.hostingNeed}\n`;
    if (formData.supportNeed) text += `Support Need: ${formData.supportNeed}\n`;
    if (formData.budget) text += `Budget: ${formData.budget}\n`;
    if (formData.timeline) text += `Timeline: ${formData.timeline}\n`;
    if (formData.description) text += `\nDetails:\n${formData.description}\n`;
    return text;
  };

  const handleCopySummary = () => {
    navigator.clipboard.writeText(getSummaryText());
    setCopiedEnquiry(true);
    setTimeout(() => setCopiedEnquiry(false), 3000);
  };

  const mailtoHref = `mailto:enquiries@aviocloud.co.za?subject=${encodeURIComponent(
    `AVIO CLOUD Inquiry - ${formData.service || 'General'}: ${formData.fullName}`
  )}&body=${encodeURIComponent(getSummaryText())}`;

  return (
    <>
      <SEOHead
        title="Contact Us | Request a Consultation | AVIO CLOUD"
        description="Let's talk about your project. Share your website design, redesign, hosting, or ongoing support requirements with AVIO CLOUD."
        path="/contact"
      />

      {/* Section 1: Introduction: Typography-Led Centralized Hero */}
      <section className="pt-8 pb-8 sm:pt-10 sm:pb-10 lg:pt-12 lg:pb-12 bg-[#FAFAFA] dark:bg-[#090909] border-b border-[#E2E2E2] dark:border-[#303030] text-[#171717] dark:text-[#F5F5F5] transition-colors duration-200">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col items-center text-center gap-3 sm:gap-4 max-w-2xl mx-auto">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#FFFFFF] dark:bg-[#141414] border border-[#E2E2E2] dark:border-[#303030] text-xs font-semibold text-[#666666] dark:text-[#A3A3A3] w-fit mx-auto shadow-xs">
              <span className="text-[#171717] dark:text-[#F5F5F5] font-bold">AVIOCLOUD</span>
              <span aria-hidden="true" className="text-[#858585] dark:text-[#737373]">·</span>
              <span>Project Consultation</span>
            </div>

            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-[#171717] dark:text-[#F5F5F5] leading-[1.1] text-balance text-center">
              Let's talk about your project.
            </h1>

            <p className="text-sm sm:text-base text-[#666666] dark:text-[#A3A3A3] leading-relaxed max-w-2xl text-center text-balance">
              Tell us a little about yourself and what you need. We'll take it from there.
            </p>
          </div>
        </div>
      </section>

      {/* Section 2: Dynamic Contact Form */}
      <section id="contact-form" className="py-12 sm:py-16 lg:py-20 bg-[#FFFFFF] dark:bg-[#090909] border-b border-[#E2E2E2] dark:border-[#303030] text-[#171717] dark:text-[#F5F5F5] scroll-mt-20 transition-colors duration-300">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          
          {/* Confirmed Delivery State */}
          {submissionResult && submissionResult.delivered && (
            <div className="mb-10 p-8 sm:p-10 rounded-3xl bg-[#FAFAFA] dark:bg-[#141414] border border-[#171717] dark:border-[#F5F5F5] shadow-md flex flex-col gap-4">
              <div className="flex items-center gap-3 text-[#171717] dark:text-[#F5F5F5]">
                <CheckCircle className="w-6 h-6 shrink-0 text-[#171717] dark:text-[#F5F5F5]" />
                <h3 className="text-xl font-bold text-[#171717] dark:text-[#F5F5F5]">Inquiry Delivered Successfully</h3>
              </div>
              <p className="text-sm text-[#666666] dark:text-[#A3A3A3] leading-relaxed">
                Thank you! Your inquiry regarding <strong className="text-[#171717] dark:text-[#F5F5F5]">{formData.service || 'your project'}</strong> has been received by AVIO CLOUD. We will review your details and respond within 1 business day.
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setSubmissionResult(null);
                  }}
                  className="px-6 py-3 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] text-xs font-bold uppercase tracking-wider text-[#FFFFFF] dark:text-[#171717] hover:bg-[#202020] dark:hover:bg-[#FFFFFF] transition-colors cursor-pointer"
                >
                  Submit Another Inquiry
                </button>
              </div>
            </div>
          )}

          {/* Setup Required Notice (Transparent handling when API keys not yet configured) */}
          {submissionResult && submissionResult.status === 'setup_required' && (
            <div className="mb-10 p-8 rounded-3xl bg-[#FAFAFA] dark:bg-[#141414] border border-[#E2E2E2] dark:border-[#303030] shadow-md flex flex-col gap-4">
              <div className="flex items-center gap-3 text-[#171717] dark:text-[#F5F5F5]">
                <Info className="w-6 h-6 shrink-0 text-[#171717] dark:text-[#F5F5F5]" />
                <h3 className="text-lg font-bold text-[#171717] dark:text-[#F5F5F5]">Inquiry Details Validated & Prepared</h3>
              </div>
              <p className="text-sm text-[#666666] dark:text-[#A3A3A3] leading-relaxed">
                Your inquiry data is valid and structured. In this environment, third-party email credentials (<code className="font-mono text-xs bg-[#FFFFFF] dark:bg-[#202020] px-1.5 py-0.5 rounded text-[#171717] dark:text-[#F5F5F5] border border-[#E2E2E2] dark:border-[#303030]">RESEND_API_KEY</code> and <code className="font-mono text-xs bg-[#FFFFFF] dark:bg-[#202020] px-1.5 py-0.5 rounded text-[#171717] dark:text-[#F5F5F5] border border-[#E2E2E2] dark:border-[#303030]">CONTACT_EMAIL</code>) are pending production configuration. You can copy or send the inquiry directly below.
              </p>
              <div className="p-4 rounded-2xl bg-[#FFFFFF] dark:bg-[#202020] border border-[#E2E2E2] dark:border-[#303030] text-xs font-mono text-[#666666] dark:text-[#A3A3A3] whitespace-pre-wrap">
                {getSummaryText()}
              </div>
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleCopySummary}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#FFFFFF] dark:bg-[#202020] hover:bg-[#F1F1F1] dark:hover:bg-[#303030] text-xs font-semibold text-[#171717] dark:text-[#F5F5F5] border border-[#E2E2E2] dark:border-[#303030] transition-colors cursor-pointer"
                >
                  {copiedEnquiry ? <Check className="w-3.5 h-3.5 text-[#171717] dark:text-[#F5F5F5]" /> : <Copy className="w-3.5 h-3.5 text-[#171717] dark:text-[#F5F5F5]" />}
                  <span>{copiedEnquiry ? 'Copied to Clipboard' : 'Copy Formatted Details'}</span>
                </button>
                <a
                  href={mailtoHref}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] hover:bg-[#202020] dark:hover:bg-[#FFFFFF] text-xs font-bold uppercase tracking-wider text-[#FFFFFF] dark:text-[#171717] transition-colors"
                >
                  <Mail className="w-4 h-4 text-current" />
                  <span>Open in Mail Client</span>
                </a>
              </div>
            </div>
          )}

          {/* Submission Failure Alert */}
          {submissionResult && submissionResult.success === false && (
            <div className="mb-10 p-6 rounded-2xl bg-[#FFFFFF] dark:bg-[#141414] border border-[#EF4444] text-[#171717] dark:text-[#F5F5F5] flex items-start gap-3">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-[#EF4444]" />
              <div className="text-sm">
                <span className="font-semibold block text-[#171717] dark:text-[#F5F5F5]">Submission Issue:</span>
                <span className="text-[#666666] dark:text-[#A3A3A3]">{submissionResult.error || 'An unexpected error occurred. Please try again.'}</span>
              </div>
            </div>
          )}

          {/* Dynamic Interactive Form */}
          <form
            onSubmit={handleSubmit}
            noValidate
            className="p-8 sm:p-12 rounded-3xl bg-[#FAFAFA] dark:bg-[#141414] border border-[#E2E2E2] dark:border-[#303030] flex flex-col gap-10 shadow-[0_4px_24px_rgba(0,0,0,0.03)] dark:shadow-[0_8px_32px_rgba(0,0,0,0.36)]"
          >
            {/* Honeypot for spam protection */}
            <div className="hidden" aria-hidden="true">
              <label htmlFor="website-hp">Leave empty</label>
              <input
                id="website-hp"
                type="text"
                name="honeypot"
                tabIndex={-1}
                autoComplete="off"
                value={formData.honeypot || ''}
                onChange={(e) => setFormData(prev => ({ ...prev, honeypot: e.target.value }))}
              />
            </div>

            {/* PART 1: Your Details (Always visible) */}
            <div className="flex flex-col gap-6">
              <div className="border-b border-[#E2E2E2] dark:border-[#303030] pb-3">
                <span className="text-xs font-mono uppercase tracking-wider text-[#858585] dark:text-[#737373]">Step 1</span>
                <h2 className="text-xl font-bold text-[#171717] dark:text-[#F5F5F5]">Your details</h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                {/* Full Name */}
                <div className="flex flex-col gap-2">
                  <label htmlFor="field-fullName" className="text-xs font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5]">
                    Full name <span className="text-[#171717] dark:text-[#F5F5F5]">*</span>
                  </label>
                  <input
                    type="text"
                    id="field-fullName"
                    name="fullName"
                    required
                    placeholder="Your name"
                    value={formData.fullName}
                    onChange={(e) => {
                      setFormData(prev => ({ ...prev, fullName: e.target.value }));
                      if (errors.fullName) setErrors(prev => ({ ...prev, fullName: '' }));
                    }}
                    className={`w-full px-4 py-3.5 rounded-xl bg-[#FFFFFF] dark:bg-[#202020] border text-sm text-[#171717] dark:text-[#F5F5F5] placeholder-[#858585] dark:placeholder-[#737373] focus:border-[#171717] dark:focus:border-[#F5F5F5] focus:outline-none transition-colors ${
                      errors.fullName ? 'border-[#171717] dark:border-[#F5F5F5] ring-1 ring-[#171717] dark:ring-[#F5F5F5]' : 'border-[#E2E2E2] dark:border-[#303030]'
                    }`}
                  />
                  {errors.fullName && (
                    <span className="text-xs text-[#171717] dark:text-[#F5F5F5] font-semibold mt-1 flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5" />
                      <span>{errors.fullName}</span>
                    </span>
                  )}
                </div>

                {/* Email Address */}
                <div className="flex flex-col gap-2">
                  <label htmlFor="field-email" className="text-xs font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5]">
                    Email address <span className="text-[#171717] dark:text-[#F5F5F5]">*</span>
                  </label>
                  <input
                    type="email"
                    id="field-email"
                    name="email"
                    required
                    placeholder="you@example.com"
                    value={formData.email}
                    onChange={(e) => {
                      setFormData(prev => ({ ...prev, email: e.target.value }));
                      if (errors.email) setErrors(prev => ({ ...prev, email: '' }));
                    }}
                    className={`w-full px-4 py-3.5 rounded-xl bg-[#FFFFFF] dark:bg-[#202020] border text-sm text-[#171717] dark:text-[#F5F5F5] placeholder-[#858585] dark:placeholder-[#737373] focus:border-[#171717] dark:focus:border-[#F5F5F5] focus:outline-none transition-colors ${
                      errors.email ? 'border-[#171717] dark:border-[#F5F5F5] ring-1 ring-[#171717] dark:ring-[#F5F5F5]' : 'border-[#E2E2E2] dark:border-[#303030]'
                    }`}
                  />
                  {errors.email && (
                    <span className="text-xs text-[#171717] dark:text-[#F5F5F5] font-semibold mt-1 flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5" />
                      <span>{errors.email}</span>
                    </span>
                  )}
                </div>

                {/* Phone / WhatsApp Number */}
                <div className="flex flex-col gap-2">
                  <label htmlFor="field-phone" className="text-xs font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5]">
                    Phone / WhatsApp number <span className="text-[#171717] dark:text-[#F5F5F5]">*</span>
                  </label>
                  <input
                    type="tel"
                    id="field-phone"
                    name="phone"
                    required
                    placeholder="+27 ..."
                    value={formData.phone}
                    onChange={(e) => {
                      setFormData(prev => ({ ...prev, phone: e.target.value }));
                      if (errors.phone) setErrors(prev => ({ ...prev, phone: '' }));
                    }}
                    className={`w-full px-4 py-3.5 rounded-xl bg-[#FFFFFF] dark:bg-[#202020] border text-sm text-[#171717] dark:text-[#F5F5F5] placeholder-[#858585] dark:placeholder-[#737373] focus:border-[#171717] dark:focus:border-[#F5F5F5] focus:outline-none transition-colors ${
                      errors.phone ? 'border-[#171717] dark:border-[#F5F5F5] ring-1 ring-[#171717] dark:ring-[#F5F5F5]' : 'border-[#E2E2E2] dark:border-[#303030]'
                    }`}
                  />
                  {errors.phone && (
                    <span className="text-xs text-[#171717] dark:text-[#F5F5F5] font-semibold mt-1 flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5" />
                      <span>{errors.phone}</span>
                    </span>
                  )}
                </div>

                {/* Business or Company Name */}
                <div className="flex flex-col gap-2">
                  <label htmlFor="field-businessName" className="text-xs font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5]">
                    Business or company name <span className="text-[#858585] dark:text-[#737373] text-[11px] font-normal normal-case">(optional)</span>
                  </label>
                  <input
                    type="text"
                    id="field-businessName"
                    name="businessName"
                    placeholder="Your business or brand"
                    value={formData.businessName || ''}
                    onChange={(e) => setFormData(prev => ({ ...prev, businessName: e.target.value }))}
                    className="w-full px-4 py-3.5 rounded-xl bg-[#FFFFFF] dark:bg-[#202020] border border-[#E2E2E2] dark:border-[#303030] text-sm text-[#171717] dark:text-[#F5F5F5] placeholder-[#858585] dark:placeholder-[#737373] focus:border-[#171717] dark:focus:border-[#F5F5F5] focus:outline-none transition-colors"
                  />
                </div>
              </div>
            </div>

            {/* PART 2: Main Service Selection */}
            <div className="flex flex-col gap-4">
              <div className="border-b border-[#E2E2E2] dark:border-[#303030] pb-3">
                <span className="text-xs font-mono uppercase tracking-wider text-[#858585] dark:text-[#737373]">Step 2</span>
                <h2 className="text-xl font-bold text-[#171717] dark:text-[#F5F5F5]">What can we help you with? <span className="text-[#171717] dark:text-[#F5F5F5]">*</span></h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {serviceOptions.map((opt) => {
                  const isSelected = formData.service === opt;
                  return (
                    <label
                      key={opt}
                      className={`flex items-center gap-3 p-4 rounded-2xl border cursor-pointer transition-all ${
                        isSelected
                          ? 'bg-[#171717] dark:bg-[#F5F5F5] text-[#FFFFFF] dark:text-[#171717] border-[#171717] dark:border-[#F5F5F5] shadow-xs'
                          : 'bg-[#FFFFFF] dark:bg-[#202020] text-[#171717] dark:text-[#F5F5F5] border-[#E2E2E2] dark:border-[#303030] hover:border-[#858585] dark:hover:border-[#737373]'
                      }`}
                    >
                      <input
                        type="radio"
                        name="service"
                        value={opt}
                        checked={isSelected}
                        onChange={() => handleServiceChange(opt)}
                        className="w-4 h-4 accent-[#171717] dark:accent-[#F5F5F5]"
                      />
                      <span className="text-xs font-bold leading-snug">{opt}</span>
                    </label>
                  );
                })}
              </div>
              {errors.service && (
                <span className="text-xs text-[#171717] dark:text-[#F5F5F5] font-semibold mt-1 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5" />
                  <span>{errors.service}</span>
                </span>
              )}
            </div>

            {/* PART 3: Dynamic Service-Specific Fields */}

            {/* Service A: Build a new website */}
            {formData.service === 'Build a new website' && (
              <div className="flex flex-col gap-6 pt-2 border-t border-[#E2E2E2] dark:border-[#303030] animate-fadeIn">
                <div className="border-b border-[#E2E2E2] dark:border-[#303030] pb-3">
                  <span className="text-xs font-mono uppercase tracking-wider text-[#858585] dark:text-[#737373]">Step 3</span>
                  <h3 className="text-lg font-bold text-[#171717] dark:text-[#F5F5F5]">Tell us about your website</h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                  {/* Website Type */}
                  <div className="flex flex-col gap-2">
                    <label htmlFor="field-websiteType" className="text-xs font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5]">
                      Website type <span className="text-[#858585] dark:text-[#737373] text-[11px] font-normal normal-case">(optional)</span>
                    </label>
                    <select
                      id="field-websiteType"
                      name="websiteType"
                      value={formData.websiteType || ''}
                      onChange={(e) => setFormData(prev => ({ ...prev, websiteType: e.target.value }))}
                      className="w-full px-4 py-3.5 rounded-xl bg-[#FFFFFF] dark:bg-[#202020] border border-[#E2E2E2] dark:border-[#303030] text-sm text-[#171717] dark:text-[#F5F5F5] focus:border-[#171717] dark:focus:border-[#F5F5F5] focus:outline-none transition-colors"
                    >
                      <option value="">Select website type</option>
                      {websiteTypeOptions.map(item => (
                        <option key={item} value={item}>{item}</option>
                      ))}
                    </select>
                  </div>

                  {/* Estimated Project Budget */}
                  <div className="flex flex-col gap-2">
                    <label htmlFor="field-budget" className="text-xs font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5]">
                      Estimated project budget <span className="text-[#858585] dark:text-[#737373] text-[11px] font-normal normal-case">(optional)</span>
                    </label>
                    <select
                      id="field-budget"
                      name="budget"
                      value={formData.budget || ''}
                      onChange={(e) => setFormData(prev => ({ ...prev, budget: e.target.value }))}
                      className="w-full px-4 py-3.5 rounded-xl bg-[#FFFFFF] dark:bg-[#202020] border border-[#E2E2E2] dark:border-[#303030] text-sm text-[#171717] dark:text-[#F5F5F5] focus:border-[#171717] dark:focus:border-[#F5F5F5] focus:outline-none transition-colors"
                    >
                      <option value="">Select approximate budget</option>
                      {budgetOptions.map(item => (
                        <option key={item} value={item}>{item}</option>
                      ))}
                    </select>
                  </div>

                  {/* Desired Timeline */}
                  <div className="flex flex-col gap-2 sm:col-span-2">
                    <label htmlFor="field-timeline" className="text-xs font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5]">
                      Desired timeline <span className="text-[#858585] dark:text-[#737373] text-[11px] font-normal normal-case">(optional)</span>
                    </label>
                    <select
                      id="field-timeline"
                      name="timeline"
                      value={formData.timeline || ''}
                      onChange={(e) => setFormData(prev => ({ ...prev, timeline: e.target.value }))}
                      className="w-full px-4 py-3.5 rounded-xl bg-[#FFFFFF] dark:bg-[#202020] border border-[#E2E2E2] dark:border-[#303030] text-sm text-[#171717] dark:text-[#F5F5F5] focus:border-[#171717] dark:focus:border-[#F5F5F5] focus:outline-none transition-colors"
                    >
                      <option value="">Select desired timeframe</option>
                      {timelineOptions.map(item => (
                        <option key={item} value={item}>{item}</option>
                      ))}
                    </select>
                  </div>

                  {/* Project Details */}
                  <div className="flex flex-col gap-2 sm:col-span-2">
                    <label htmlFor="field-description" className="text-xs font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5]">
                      Project details <span className="text-[#171717] dark:text-[#F5F5F5]">*</span>
                    </label>
                    <textarea
                      id="field-description"
                      name="description"
                      rows={5}
                      required
                      placeholder="What are you looking to build, what should the website accomplish, or what features do you need?"
                      value={formData.description}
                      onChange={(e) => {
                        setFormData(prev => ({ ...prev, description: e.target.value }));
                        if (errors.description) setErrors(prev => ({ ...prev, description: '' }));
                      }}
                      className={`w-full px-4 py-3.5 rounded-xl bg-[#FFFFFF] dark:bg-[#202020] border text-sm text-[#171717] dark:text-[#F5F5F5] placeholder-[#858585] dark:placeholder-[#737373] focus:border-[#171717] dark:focus:border-[#F5F5F5] focus:outline-none transition-colors leading-relaxed ${
                        errors.description ? 'border-[#171717] dark:border-[#F5F5F5] ring-1 ring-[#171717] dark:ring-[#F5F5F5]' : 'border-[#E2E2E2] dark:border-[#303030]'
                      }`}
                    />
                    {errors.description && (
                      <span className="text-xs text-[#171717] dark:text-[#F5F5F5] font-semibold mt-1 flex items-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5" />
                        <span>{errors.description}</span>
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Service B: Redesign my existing website */}
            {formData.service === 'Redesign my existing website' && (
              <div className="flex flex-col gap-6 pt-2 border-t border-[#E2E2E2] dark:border-[#303030] animate-fadeIn">
                <div className="border-b border-[#E2E2E2] dark:border-[#303030] pb-3">
                  <span className="text-xs font-mono uppercase tracking-wider text-[#858585] dark:text-[#737373]">Step 3</span>
                  <h3 className="text-lg font-bold text-[#171717] dark:text-[#F5F5F5]">Tell us about your website</h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                  {/* Current website URL */}
                  <div className="flex flex-col gap-2 sm:col-span-2">
                    <label htmlFor="field-currentUrl" className="text-xs font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5]">
                      Current website URL <span className="text-[#858585] dark:text-[#737373] text-[11px] font-normal normal-case">(optional)</span>
                    </label>
                    <input
                      type="url"
                      id="field-currentUrl"
                      name="currentUrl"
                      placeholder="https://yourwebsite.com"
                      value={formData.currentUrl || ''}
                      onChange={(e) => {
                        setFormData(prev => ({ ...prev, currentUrl: e.target.value }));
                        if (errors.currentUrl) setErrors(prev => ({ ...prev, currentUrl: '' }));
                      }}
                      className={`w-full px-4 py-3.5 rounded-xl bg-[#FFFFFF] dark:bg-[#202020] border text-sm text-[#171717] dark:text-[#F5F5F5] placeholder-[#858585] dark:placeholder-[#737373] focus:border-[#171717] dark:focus:border-[#F5F5F5] focus:outline-none transition-colors ${
                        errors.currentUrl ? 'border-[#171717] dark:border-[#F5F5F5] ring-1 ring-[#171717] dark:ring-[#F5F5F5]' : 'border-[#E2E2E2] dark:border-[#303030]'
                      }`}
                    />
                    {errors.currentUrl && (
                      <span className="text-xs text-[#171717] dark:text-[#F5F5F5] font-semibold mt-1 flex items-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5" />
                        <span>{errors.currentUrl}</span>
                      </span>
                    )}
                  </div>

                  {/* Website Type */}
                  <div className="flex flex-col gap-2">
                    <label htmlFor="field-websiteType" className="text-xs font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5]">
                      Website type <span className="text-[#858585] dark:text-[#737373] text-[11px] font-normal normal-case">(optional)</span>
                    </label>
                    <select
                      id="field-websiteType"
                      name="websiteType"
                      value={formData.websiteType || ''}
                      onChange={(e) => setFormData(prev => ({ ...prev, websiteType: e.target.value }))}
                      className="w-full px-4 py-3.5 rounded-xl bg-[#FFFFFF] dark:bg-[#202020] border border-[#E2E2E2] dark:border-[#303030] text-sm text-[#171717] dark:text-[#F5F5F5] focus:border-[#171717] dark:focus:border-[#F5F5F5] focus:outline-none transition-colors"
                    >
                      <option value="">Select website type</option>
                      {websiteTypeOptions.map(item => (
                        <option key={item} value={item}>{item}</option>
                      ))}
                    </select>
                  </div>

                  {/* Estimated Project Budget */}
                  <div className="flex flex-col gap-2">
                    <label htmlFor="field-budget" className="text-xs font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5]">
                      Estimated project budget <span className="text-[#858585] dark:text-[#737373] text-[11px] font-normal normal-case">(optional)</span>
                    </label>
                    <select
                      id="field-budget"
                      name="budget"
                      value={formData.budget || ''}
                      onChange={(e) => setFormData(prev => ({ ...prev, budget: e.target.value }))}
                      className="w-full px-4 py-3.5 rounded-xl bg-[#FFFFFF] dark:bg-[#202020] border border-[#E2E2E2] dark:border-[#303030] text-sm text-[#171717] dark:text-[#F5F5F5] focus:border-[#171717] dark:focus:border-[#F5F5F5] focus:outline-none transition-colors"
                    >
                      <option value="">Select approximate budget</option>
                      {budgetOptions.map(item => (
                        <option key={item} value={item}>{item}</option>
                      ))}
                    </select>
                  </div>

                  {/* Desired Timeline */}
                  <div className="flex flex-col gap-2 sm:col-span-2">
                    <label htmlFor="field-timeline" className="text-xs font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5]">
                      Desired timeline <span className="text-[#858585] dark:text-[#737373] text-[11px] font-normal normal-case">(optional)</span>
                    </label>
                    <select
                      id="field-timeline"
                      name="timeline"
                      value={formData.timeline || ''}
                      onChange={(e) => setFormData(prev => ({ ...prev, timeline: e.target.value }))}
                      className="w-full px-4 py-3.5 rounded-xl bg-[#FFFFFF] dark:bg-[#202020] border border-[#E2E2E2] dark:border-[#303030] text-sm text-[#171717] dark:text-[#F5F5F5] focus:border-[#171717] dark:focus:border-[#F5F5F5] focus:outline-none transition-colors"
                    >
                      <option value="">Select desired timeframe</option>
                      {timelineOptions.map(item => (
                        <option key={item} value={item}>{item}</option>
                      ))}
                    </select>
                  </div>

                  {/* Redesign Goals */}
                  <div className="flex flex-col gap-2 sm:col-span-2">
                    <label htmlFor="field-description" className="text-xs font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5]">
                      Redesign goals <span className="text-[#171717] dark:text-[#F5F5F5]">*</span>
                    </label>
                    <textarea
                      id="field-description"
                      name="description"
                      rows={5}
                      required
                      placeholder="What is not working with your current website, what would you like to improve, and what outcomes do you expect?"
                      value={formData.description}
                      onChange={(e) => {
                        setFormData(prev => ({ ...prev, description: e.target.value }));
                        if (errors.description) setErrors(prev => ({ ...prev, description: '' }));
                      }}
                      className={`w-full px-4 py-3.5 rounded-xl bg-[#FFFFFF] dark:bg-[#202020] border text-sm text-[#171717] dark:text-[#F5F5F5] placeholder-[#858585] dark:placeholder-[#737373] focus:border-[#171717] dark:focus:border-[#F5F5F5] focus:outline-none transition-colors leading-relaxed ${
                        errors.description ? 'border-[#171717] dark:border-[#F5F5F5] ring-1 ring-[#171717] dark:ring-[#F5F5F5]' : 'border-[#E2E2E2] dark:border-[#303030]'
                      }`}
                    />
                    {errors.description && (
                      <span className="text-xs text-[#171717] dark:text-[#F5F5F5] font-semibold mt-1 flex items-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5" />
                        <span>{errors.description}</span>
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Service C: Website hosting */}
            {formData.service === 'Website hosting' && (
              <div className="flex flex-col gap-6 pt-2 border-t border-[#E2E2E2] dark:border-[#303030] animate-fadeIn">
                <div className="border-b border-[#E2E2E2] dark:border-[#303030] pb-3">
                  <span className="text-xs font-mono uppercase tracking-wider text-[#858585] dark:text-[#737373]">Step 3</span>
                  <h3 className="text-lg font-bold text-[#171717] dark:text-[#F5F5F5]">Your hosting needs</h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                  {/* Do you already have a website? */}
                  <div className="flex flex-col gap-2 sm:col-span-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5]">
                      Do you already have a website?
                    </span>
                    <div className="flex gap-4">
                      {['Yes', 'No'].map((val) => {
                        const isSelected = formData.hasWebsite === val;
                        return (
                          <label
                            key={val}
                            className={`flex items-center gap-2 px-5 py-3 rounded-xl border cursor-pointer transition-all ${
                              isSelected
                                ? 'bg-[#171717] dark:bg-[#F5F5F5] text-[#FFFFFF] dark:text-[#171717] border-[#171717] dark:border-[#F5F5F5] shadow-xs'
                                : 'bg-[#FFFFFF] dark:bg-[#202020] text-[#171717] dark:text-[#F5F5F5] border-[#E2E2E2] dark:border-[#303030] hover:border-[#858585] dark:hover:border-[#737373]'
                            }`}
                          >
                            <input
                              type="radio"
                              name="hasWebsite"
                              value={val}
                              checked={isSelected}
                              onChange={() => handleHasWebsiteChange(val as 'Yes' | 'No')}
                              className="w-4 h-4 accent-[#171717] dark:accent-[#F5F5F5]"
                            />
                            <span className="text-xs font-bold">{val}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  {/* Website URL (Conditional on hasWebsite === 'Yes') */}
                  {formData.hasWebsite === 'Yes' && (
                    <div className="flex flex-col gap-2 sm:col-span-2 animate-fadeIn">
                      <label htmlFor="field-currentUrl" className="text-xs font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5]">
                        Website URL <span className="text-[#858585] dark:text-[#737373] text-[11px] font-normal normal-case">(optional)</span>
                      </label>
                      <input
                        type="url"
                        id="field-currentUrl"
                        name="currentUrl"
                        placeholder="https://yourwebsite.com"
                        value={formData.currentUrl || ''}
                        onChange={(e) => {
                          setFormData(prev => ({ ...prev, currentUrl: e.target.value }));
                          if (errors.currentUrl) setErrors(prev => ({ ...prev, currentUrl: '' }));
                        }}
                        className={`w-full px-4 py-3.5 rounded-xl bg-[#FFFFFF] dark:bg-[#202020] border text-sm text-[#171717] dark:text-[#F5F5F5] placeholder-[#858585] dark:placeholder-[#737373] focus:border-[#171717] dark:focus:border-[#F5F5F5] focus:outline-none transition-colors ${
                          errors.currentUrl ? 'border-[#171717] dark:border-[#F5F5F5] ring-1 ring-[#171717] dark:ring-[#F5F5F5]' : 'border-[#E2E2E2] dark:border-[#303030]'
                        }`}
                      />
                      {errors.currentUrl && (
                        <span className="text-xs text-[#171717] dark:text-[#F5F5F5] font-semibold mt-1 flex items-center gap-1">
                          <AlertCircle className="w-3.5 h-3.5" />
                          <span>{errors.currentUrl}</span>
                        </span>
                      )}
                    </div>
                  )}

                  {/* What do you need? */}
                  <div className="flex flex-col gap-2 sm:col-span-2">
                    <label htmlFor="field-hostingNeed" className="text-xs font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5]">
                      What do you need?
                    </label>
                    <select
                      id="field-hostingNeed"
                      name="hostingNeed"
                      value={formData.hostingNeed || ''}
                      onChange={(e) => setFormData(prev => ({ ...prev, hostingNeed: e.target.value }))}
                      className="w-full px-4 py-3.5 rounded-xl bg-[#FFFFFF] dark:bg-[#202020] border border-[#E2E2E2] dark:border-[#303030] text-sm text-[#171717] dark:text-[#F5F5F5] focus:border-[#171717] dark:focus:border-[#F5F5F5] focus:outline-none transition-colors"
                    >
                      <option value="">Select your hosting requirement</option>
                      {hostingNeedOptions.map(item => (
                        <option key={item} value={item}>{item}</option>
                      ))}
                    </select>
                  </div>

                  {/* Additional requirements (Optional) */}
                  <div className="flex flex-col gap-2 sm:col-span-2">
                    <label htmlFor="field-description" className="text-xs font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5]">
                      Additional requirements <span className="text-[#858585] dark:text-[#737373] text-[11px] font-normal normal-case">(optional)</span>
                    </label>
                    <textarea
                      id="field-description"
                      name="description"
                      rows={4}
                      placeholder="Any specific bandwidth, custom domain, mailbox, or migration notes?"
                      value={formData.description}
                      onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
                      className="w-full px-4 py-3.5 rounded-xl bg-[#FFFFFF] dark:bg-[#202020] border border-[#E2E2E2] dark:border-[#303030] text-sm text-[#171717] dark:text-[#F5F5F5] placeholder-[#858585] dark:placeholder-[#737373] focus:border-[#171717] dark:focus:border-[#F5F5F5] focus:outline-none transition-colors leading-relaxed"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Service D: Website maintenance and support */}
            {formData.service === 'Website maintenance and support' && (
              <div className="flex flex-col gap-6 pt-2 border-t border-[#E2E2E2] dark:border-[#303030] animate-fadeIn">
                <div className="border-b border-[#E2E2E2] dark:border-[#303030] pb-3">
                  <span className="text-xs font-mono uppercase tracking-wider text-[#858585] dark:text-[#737373]">Step 3</span>
                  <h3 className="text-lg font-bold text-[#171717] dark:text-[#F5F5F5]">Your website support needs</h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                  {/* Do you already have a website? */}
                  <div className="flex flex-col gap-2 sm:col-span-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5]">
                      Do you already have a website?
                    </span>
                    <div className="flex gap-4">
                      {['Yes', 'No'].map((val) => {
                        const isSelected = formData.hasWebsite === val;
                        return (
                          <label
                            key={val}
                            className={`flex items-center gap-2 px-5 py-3 rounded-xl border cursor-pointer transition-all ${
                              isSelected
                                ? 'bg-[#171717] dark:bg-[#F5F5F5] text-[#FFFFFF] dark:text-[#171717] border-[#171717] dark:border-[#F5F5F5] shadow-xs'
                                : 'bg-[#FFFFFF] dark:bg-[#202020] text-[#171717] dark:text-[#F5F5F5] border-[#E2E2E2] dark:border-[#303030] hover:border-[#858585] dark:hover:border-[#737373]'
                            }`}
                          >
                            <input
                              type="radio"
                              name="hasWebsite"
                              value={val}
                              checked={isSelected}
                              onChange={() => handleHasWebsiteChange(val as 'Yes' | 'No')}
                              className="w-4 h-4 accent-[#171717] dark:accent-[#F5F5F5]"
                            />
                            <span className="text-xs font-bold">{val}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  {/* Website URL (Conditional on hasWebsite === 'Yes') */}
                  {formData.hasWebsite === 'Yes' && (
                    <div className="flex flex-col gap-2 sm:col-span-2 animate-fadeIn">
                      <label htmlFor="field-currentUrl" className="text-xs font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5]">
                        Website URL <span className="text-[#858585] dark:text-[#737373] text-[11px] font-normal normal-case">(optional)</span>
                      </label>
                      <input
                        type="url"
                        id="field-currentUrl"
                        name="currentUrl"
                        placeholder="https://yourwebsite.com"
                        value={formData.currentUrl || ''}
                        onChange={(e) => {
                          setFormData(prev => ({ ...prev, currentUrl: e.target.value }));
                          if (errors.currentUrl) setErrors(prev => ({ ...prev, currentUrl: '' }));
                        }}
                        className={`w-full px-4 py-3.5 rounded-xl bg-[#FFFFFF] dark:bg-[#202020] border text-sm text-[#171717] dark:text-[#F5F5F5] placeholder-[#858585] dark:placeholder-[#737373] focus:border-[#171717] dark:focus:border-[#F5F5F5] focus:outline-none transition-colors ${
                          errors.currentUrl ? 'border-[#171717] dark:border-[#F5F5F5] ring-1 ring-[#171717] dark:ring-[#F5F5F5]' : 'border-[#E2E2E2] dark:border-[#303030]'
                        }`}
                      />
                      {errors.currentUrl && (
                        <span className="text-xs text-[#171717] dark:text-[#F5F5F5] font-semibold mt-1 flex items-center gap-1">
                          <AlertCircle className="w-3.5 h-3.5" />
                          <span>{errors.currentUrl}</span>
                        </span>
                      )}
                    </div>
                  )}

                  {/* Note if hasWebsite === 'No' */}
                  {formData.hasWebsite === 'No' && (
                    <div className="sm:col-span-2 p-4 rounded-xl bg-[#FAFAFA] dark:bg-[#202020] border border-[#E2E2E2] dark:border-[#303030] text-xs text-[#666666] dark:text-[#A3A3A3] flex items-center gap-2.5 animate-fadeIn">
                      <Info className="w-4 h-4 text-[#171717] dark:text-[#F5F5F5] shrink-0" />
                      <span>Note: Our team will discuss whether an existing website is required for the requested support or if a new setup is needed.</span>
                    </div>
                  )}

                  {/* What do you need help with? */}
                  <div className="flex flex-col gap-2 sm:col-span-2">
                    <label htmlFor="field-supportNeed" className="text-xs font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5]">
                      What do you need help with?
                    </label>
                    <select
                      id="field-supportNeed"
                      name="supportNeed"
                      value={formData.supportNeed || ''}
                      onChange={(e) => setFormData(prev => ({ ...prev, supportNeed: e.target.value }))}
                      className="w-full px-4 py-3.5 rounded-xl bg-[#FFFFFF] dark:bg-[#202020] border border-[#E2E2E2] dark:border-[#303030] text-sm text-[#171717] dark:text-[#F5F5F5] focus:border-[#171717] dark:focus:border-[#F5F5F5] focus:outline-none transition-colors"
                    >
                      <option value="">Select your support requirement</option>
                      {supportNeedOptions.map(item => (
                        <option key={item} value={item}>{item}</option>
                      ))}
                    </select>
                  </div>

                  {/* Support details */}
                  <div className="flex flex-col gap-2 sm:col-span-2">
                    <label htmlFor="field-description" className="text-xs font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5]">
                      Support details <span className="text-[#171717] dark:text-[#F5F5F5]">*</span>
                    </label>
                    <textarea
                      id="field-description"
                      name="description"
                      rows={5}
                      required
                      placeholder="Please describe the support you need or the specific problem you are experiencing."
                      value={formData.description}
                      onChange={(e) => {
                        setFormData(prev => ({ ...prev, description: e.target.value }));
                        if (errors.description) setErrors(prev => ({ ...prev, description: '' }));
                      }}
                      className={`w-full px-4 py-3.5 rounded-xl bg-[#FFFFFF] dark:bg-[#202020] border text-sm text-[#171717] dark:text-[#F5F5F5] placeholder-[#858585] dark:placeholder-[#737373] focus:border-[#171717] dark:focus:border-[#F5F5F5] focus:outline-none transition-colors leading-relaxed ${
                        errors.description ? 'border-[#171717] dark:border-[#F5F5F5] ring-1 ring-[#171717] dark:ring-[#F5F5F5]' : 'border-[#E2E2E2] dark:border-[#303030]'
                      }`}
                    />
                    {errors.description && (
                      <span className="text-xs text-[#171717] dark:text-[#F5F5F5] font-semibold mt-1 flex items-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5" />
                        <span>{errors.description}</span>
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Service E: Something else */}
            {formData.service === 'Something else' && (
              <div className="flex flex-col gap-6 pt-2 border-t border-[#E2E2E2] dark:border-[#303030] animate-fadeIn">
                <div className="border-b border-[#E2E2E2] dark:border-[#303030] pb-3">
                  <span className="text-xs font-mono uppercase tracking-wider text-[#858585] dark:text-[#737373]">Step 3</span>
                  <h3 className="text-lg font-bold text-[#171717] dark:text-[#F5F5F5]">How can we help? <span className="text-[#171717] dark:text-[#F5F5F5]">*</span></h3>
                </div>

                <div className="flex flex-col gap-2">
                  <label htmlFor="field-description" className="text-xs font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5]">
                    Your inquiry <span className="text-[#171717] dark:text-[#F5F5F5]">*</span>
                  </label>
                  <textarea
                    id="field-description"
                    name="description"
                    rows={6}
                    required
                    placeholder="Tell us what you have in mind and how we can assist you..."
                    value={formData.description}
                    onChange={(e) => {
                      setFormData(prev => ({ ...prev, description: e.target.value }));
                      if (errors.description) setErrors(prev => ({ ...prev, description: '' }));
                    }}
                    className={`w-full px-4 py-3.5 rounded-xl bg-[#FFFFFF] dark:bg-[#202020] border text-sm text-[#171717] dark:text-[#F5F5F5] placeholder-[#858585] dark:placeholder-[#737373] focus:border-[#171717] dark:focus:border-[#F5F5F5] focus:outline-none transition-colors leading-relaxed ${
                      errors.description ? 'border-[#171717] dark:border-[#F5F5F5] ring-1 ring-[#171717] dark:ring-[#F5F5F5]' : 'border-[#E2E2E2] dark:border-[#303030]'
                    }`}
                  />
                  {errors.description && (
                    <span className="text-xs text-[#171717] dark:text-[#F5F5F5] font-semibold mt-1 flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5" />
                      <span>{errors.description}</span>
                    </span>
                  )}
                </div>
              </div>
            )}

            {/* Submit Action */}
            <div className="pt-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-t border-[#E2E2E2] dark:border-[#303030]">
              <span className="text-xs text-[#858585] dark:text-[#737373]">
                We respect your privacy. No spam or unsolicited marketing.
              </span>
              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex items-center gap-2 px-8 py-4 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] hover:bg-[#202020] dark:hover:bg-[#FFFFFF] text-[#FFFFFF] dark:text-[#171717] font-bold text-xs uppercase tracking-wider transition-all duration-200 shadow-md disabled:opacity-50 disabled:cursor-not-allowed shrink-0 focus:outline-none focus:ring-2 focus:ring-[#171717] dark:focus:ring-[#F5F5F5] focus:ring-offset-2 cursor-pointer"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-current" />
                    <span>Sending inquiry...</span>
                  </>
                ) : (
                  <>
                    <span>Send inquiry</span>
                    <Send className="w-4 h-4 text-current" />
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </section>

      {/* Section 3: Contact Reassurance */}
      <section className="py-12 sm:py-16 lg:py-20 bg-[#FAFAFA] dark:bg-[#090909] text-[#171717] dark:text-[#F5F5F5] transition-colors border-t border-[#E2E2E2] dark:border-[#303030]">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="flex flex-col gap-2 p-6 rounded-2xl bg-[#FFFFFF] dark:bg-[#141414] border border-[#E2E2E2] dark:border-[#303030]">
              <Mail className="w-5 h-5 text-[#171717] dark:text-[#F5F5F5] mb-1" />
              <h3 className="text-sm font-bold text-[#171717] dark:text-[#F5F5F5]">Direct Communication</h3>
              <p className="text-xs text-[#666666] dark:text-[#A3A3A3] leading-relaxed">
                Your enquiry is evaluated directly by our design and engineering team in South Africa.
              </p>
            </div>

            <div className="flex flex-col gap-2 p-6 rounded-2xl bg-[#FFFFFF] dark:bg-[#141414] border border-[#E2E2E2] dark:border-[#303030]">
              <FileCheck className="w-5 h-5 text-[#171717] dark:text-[#F5F5F5] mb-1" />
              <h3 className="text-sm font-bold text-[#171717] dark:text-[#F5F5F5]">Transparent Proposals</h3>
              <p className="text-xs text-[#666666] dark:text-[#A3A3A3] leading-relaxed">
                Clear, itemized proposals outlining scope, milestones, and confirmed pricing before project kick-off.
              </p>
            </div>

            <div className="flex flex-col gap-2 p-6 rounded-2xl bg-[#FFFFFF] dark:bg-[#141414] border border-[#E2E2E2] dark:border-[#303030]">
              <ShieldCheck className="w-5 h-5 text-[#171717] dark:text-[#F5F5F5] mb-1" />
              <h3 className="text-sm font-bold text-[#171717] dark:text-[#F5F5F5]">Privacy & Discretion</h3>
              <p className="text-xs text-[#666666] dark:text-[#A3A3A3] leading-relaxed">
                All submitted concepts, business data, and project outlines are handled with strict commercial confidentiality.
              </p>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
