import React, { useState } from 'react';
import { useRouter, Link } from '../router/RouterContext';
import { SEOHead } from '../components/SEOHead';
import { EnquiryType } from '../types';
import { getStoredReferralCode } from '../lib/referral';
import {
  MessageSquare,
  Mail,
  Phone,
  ArrowRight,
  Check,
  AlertCircle,
  Loader2,
  Copy,
  MapPin,
  ChevronDown,
} from 'lucide-react';

const ENQUIRY_TYPES: EnquiryType[] = [
  'General enquiry',
  'Project discussion',
  'Existing client support',
  'Partnership opportunity',
  'Other',
];

export function ContactPage() {
  const { navigate } = useRouter();

  // Contact Form State
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [enquiryType, setEnquiryType] = useState<EnquiryType>('General enquiry');
  const [message, setMessage] = useState('');
  const [honeypot, setHoneypot] = useState('');

  // UI & Submission State
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);
  const [copiedEmail, setCopiedEmail] = useState(false);

  const handleCopyEmail = (e: React.MouseEvent) => {
    e.preventDefault();
    navigator.clipboard.writeText('hello@aviocloud.space');
    setCopiedEmail(true);
    setTimeout(() => setCopiedEmail(false), 2000);
  };

  const validate = (): boolean => {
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
    if (phoneTrim) {
      const digitsOnly = phoneTrim.replace(/\D/g, '');
      if (digitsOnly.length < 6 || phoneTrim.length < 7) {
        newErrors.phone = 'Please provide a valid phone or WhatsApp number.';
      }
    }

    if (!enquiryType) {
      newErrors.enquiryType = 'Please select an enquiry type.';
    }

    const msgTrim = message.trim();
    if (!msgTrim) {
      newErrors.message = 'Please enter your message.';
    } else if (msgTrim.length < 5) {
      newErrors.message = 'Please provide a few more details so we can best assist you.';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (!validate()) {
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          fullName: fullName.trim(),
          email: email.trim(),
          phone: phone.trim() || undefined,
          enquiryType,
          message: message.trim(),
          referralCode: getStoredReferralCode() || undefined,
          honeypot,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || 'Unable to submit your message. Please try again.');
      }

      // Success confirmed by backend
      setIsSuccess(true);
    } catch (err: any) {
      setErrorMessage(err.message || 'An error occurred while sending your message. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReset = () => {
    setIsSuccess(false);
    setFullName('');
    setEmail('');
    setPhone('');
    setEnquiryType('General enquiry');
    setMessage('');
    setErrors({});
    setErrorMessage(null);
  };

  const handleBackToHome = () => {
    handleReset();
    navigate('/');
  };

  return (
    <>
      <SEOHead
        title="Contact"
        description="Get in touch with AVIO CLOUD. Message us directly on WhatsApp, send an email, call, or submit a general enquiry."
        path="/contact"
      />

      <div className="min-h-screen bg-[#FFFFFF] dark:bg-[#090909] text-[#171717] dark:text-[#F5F5F5] transition-colors duration-200">
        {/* SECTION ONE: INTRODUCTION */}
        <section className="pt-24 sm:pt-28 pb-12 sm:pb-16 border-b border-[#E2E2E2] dark:border-[#303030]">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col items-start gap-3 sm:gap-4 max-w-2xl">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#666666] dark:text-[#A3A3A3]">
                GET IN TOUCH
              </span>
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-[#171717] dark:text-[#F5F5F5] leading-tight text-balance">
                Let's talk about your next move.
              </h1>
              <p className="text-base sm:text-lg text-[#666666] dark:text-[#A3A3A3] leading-relaxed text-balance">
                Whether you have a question, need guidance on a digital solution, or want to discuss an idea, we're here to help.
              </p>
            </div>
          </div>
        </section>

        {/* SECTION TWO: DIRECT CONTACT OPTIONS */}
        <section className="py-12 sm:py-16 border-b border-[#E2E2E2] dark:border-[#303030] bg-[#FAFAFA] dark:bg-[#0e0e0e]">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
              {/* CARD A — WHATSAPP (PRIMARY) */}
              <div className="flex flex-col justify-between p-6 sm:p-7 rounded-2xl bg-[#FFFFFF] dark:bg-[#141414] border-2 border-[#171717] dark:border-[#F5F5F5] shadow-xs relative transition-all duration-200">
                <div className="flex flex-col gap-4">
                  <div className="flex items-center justify-between">
                    <div className="w-10 h-10 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] text-[#FFFFFF] dark:text-[#090909] flex items-center justify-center shadow-2xs">
                      <MessageSquare className="w-5 h-5" />
                    </div>
                    <span className="text-[10px] font-mono uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-[#171717] dark:bg-[#F5F5F5] text-[#FFFFFF] dark:text-[#090909]">
                      Preferred
                    </span>
                  </div>

                  <div>
                    <h2 className="text-xl font-bold text-[#171717] dark:text-[#F5F5F5] mb-1.5">
                      Let's chat.
                    </h2>
                    <p className="text-xs sm:text-sm text-[#666666] dark:text-[#A3A3A3] leading-relaxed">
                      Have a question or want to discuss a project? Message us directly on WhatsApp.
                    </p>
                  </div>

                  <div className="pt-2">
                    <span className="text-xs font-mono font-bold tracking-wider text-[#171717] dark:text-[#F5F5F5] block">
                      074 815 0816
                    </span>
                  </div>
                </div>

                <div className="pt-6 mt-4 border-t border-[#E2E2E2] dark:border-[#303030]">
                  <a
                    href="https://wa.me/27748150816?text=Hi%20AVIO%20CLOUD%2C%20I'd%20like%20to%20make%20an%20enquiry."
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] hover:bg-[#303030] dark:hover:bg-[#E2E2E2] text-xs font-bold uppercase tracking-wider text-[#FFFFFF] dark:text-[#090909] transition-all shadow-sm cursor-pointer"
                  >
                    <span>Chat on WhatsApp</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>

              {/* CARD B — EMAIL */}
              <div className="flex flex-col justify-between p-6 sm:p-7 rounded-2xl bg-[#FFFFFF] dark:bg-[#141414] border border-[#E2E2E2] dark:border-[#303030] hover:border-[#858585] dark:hover:border-[#737373] shadow-xs transition-all duration-200">
                <div className="flex flex-col gap-4">
                  <div className="w-10 h-10 rounded-xl bg-[#FAFAFA] dark:bg-[#202020] border border-[#E2E2E2] dark:border-[#303030] text-[#171717] dark:text-[#F5F5F5] flex items-center justify-center shadow-2xs">
                    <Mail className="w-5 h-5" />
                  </div>

                  <div>
                    <h2 className="text-xl font-bold text-[#171717] dark:text-[#F5F5F5] mb-1.5">
                      Send us an email.
                    </h2>
                    <p className="text-xs sm:text-sm text-[#666666] dark:text-[#A3A3A3] leading-relaxed">
                      For general enquiries, project discussions, and business questions.
                    </p>
                  </div>

                  <div className="pt-2 flex items-center justify-between gap-2">
                    <span className="text-xs font-mono font-semibold text-[#171717] dark:text-[#F5F5F5] truncate">
                      hello@aviocloud.space
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyEmail}
                      title="Copy email address"
                      className="p-1 rounded text-[#858585] hover:text-[#171717] dark:hover:text-[#F5F5F5] transition-colors cursor-pointer"
                      aria-label="Copy email address"
                    >
                      {copiedEmail ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                <div className="pt-6 mt-4 border-t border-[#E2E2E2] dark:border-[#303030]">
                  <a
                    href="mailto:hello@aviocloud.space?subject=General%20Enquiry%20%E2%80%94%20AVIO%20CLOUD"
                    className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl border border-[#E2E2E2] dark:border-[#303030] bg-[#FAFAFA] dark:bg-[#202020] hover:bg-[#F1F1F1] dark:hover:bg-[#2a2a2a] text-xs font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5] transition-all cursor-pointer"
                  >
                    <span>Send an Email</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>

              {/* CARD C — PHONE */}
              <div className="flex flex-col justify-between p-6 sm:p-7 rounded-2xl bg-[#FFFFFF] dark:bg-[#141414] border border-[#E2E2E2] dark:border-[#303030] hover:border-[#858585] dark:hover:border-[#737373] shadow-xs transition-all duration-200">
                <div className="flex flex-col gap-4">
                  <div className="w-10 h-10 rounded-xl bg-[#FAFAFA] dark:bg-[#202020] border border-[#E2E2E2] dark:border-[#303030] text-[#171717] dark:text-[#F5F5F5] flex items-center justify-center shadow-2xs">
                    <Phone className="w-5 h-5" />
                  </div>

                  <div>
                    <h2 className="text-xl font-bold text-[#171717] dark:text-[#F5F5F5] mb-1.5">
                      Prefer a call?
                    </h2>
                    <p className="text-xs sm:text-sm text-[#666666] dark:text-[#A3A3A3] leading-relaxed">
                      Speak to us directly about your enquiry.
                    </p>
                  </div>

                  <div className="pt-2">
                    <span className="text-xs font-mono font-bold tracking-wider text-[#171717] dark:text-[#F5F5F5] block">
                      074 815 0816
                    </span>
                  </div>
                </div>

                <div className="pt-6 mt-4 border-t border-[#E2E2E2] dark:border-[#303030]">
                  <a
                    href="tel:+27748150816"
                    className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl border border-[#E2E2E2] dark:border-[#303030] bg-[#FAFAFA] dark:bg-[#202020] hover:bg-[#F1F1F1] dark:hover:bg-[#2a2a2a] text-xs font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5] transition-all cursor-pointer"
                  >
                    <span>Call AVIO CLOUD</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION THREE: GENERAL ENQUIRY FORM */}
        <section id="general-enquiry" className="py-14 sm:py-20 border-b border-[#E2E2E2] dark:border-[#303030]">
          <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
            {isSuccess ? (
              /* Success Confirmation Card */
              <div className="text-center py-10 sm:py-14 px-6 sm:px-10 rounded-2xl bg-[#FAFAFA] dark:bg-[#141414] border border-[#E2E2E2] dark:border-[#303030] flex flex-col items-center gap-4 transition-all">
                <div className="w-12 h-12 rounded-full bg-[#171717] dark:bg-[#F5F5F5] text-[#FFFFFF] dark:text-[#090909] flex items-center justify-center shadow-xs">
                  <Check className="w-6 h-6 stroke-[2.5]" aria-hidden="true" />
                </div>

                <span className="text-xs font-mono font-semibold tracking-wider text-[#666666] dark:text-[#A3A3A3] uppercase">
                  MESSAGE RECEIVED
                </span>

                <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#171717] dark:text-[#F5F5F5] leading-snug">
                  Thanks for reaching out.
                </h2>

                <p className="text-sm sm:text-base text-[#666666] dark:text-[#A3A3A3] leading-relaxed max-w-md mx-auto text-balance">
                  Thank you for contacting AVIO CLOUD. We've received your message and will review your enquiry.
                </p>

                <div className="pt-4 flex flex-col sm:flex-row items-center gap-3">
                  <button
                    type="button"
                    onClick={handleBackToHome}
                    className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] hover:bg-[#303030] dark:hover:bg-[#E2E2E2] text-xs font-bold uppercase tracking-wider text-[#FFFFFF] dark:text-[#090909] transition-all shadow-sm cursor-pointer"
                  >
                    <span>Back to Home →</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleReset}
                    className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl border border-[#E2E2E2] dark:border-[#303030] bg-[#FFFFFF] dark:bg-[#202020] text-xs font-semibold text-[#666666] dark:text-[#A3A3A3] hover:text-[#171717] dark:hover:text-[#F5F5F5] transition-all cursor-pointer"
                  >
                    Send another message
                  </button>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl bg-[#FAFAFA] dark:bg-[#141414] border border-[#E2E2E2] dark:border-[#303030] p-6 sm:p-10 shadow-xs">
                {/* Form Heading */}
                <div className="mb-6 sm:mb-8">
                  <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#171717] dark:text-[#F5F5F5]">
                    Have a question?
                  </h2>
                  <p className="text-sm text-[#666666] dark:text-[#A3A3A3] mt-1 leading-relaxed">
                    Send us a message and we'll get back to you.
                  </p>
                </div>

                {/* Error Banner */}
                {errorMessage && (
                  <div className="mb-6 p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 text-xs sm:text-sm flex items-start gap-3">
                    <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold block">Submission Error</span>
                      <span>{errorMessage}</span>
                    </div>
                  </div>
                )}

                <form onSubmit={handleSubmit} noValidate className="space-y-5">
                  {/* Honeypot field for bot/spam prevention */}
                  <input
                    type="text"
                    name="corporate_tax_id"
                    value={honeypot}
                    onChange={(e) => setHoneypot(e.target.value)}
                    tabIndex={-1}
                    autoComplete="off"
                    className="hidden opacity-0 absolute -z-10 h-0 w-0"
                    aria-hidden="true"
                  />

                  {/* 2-Column Grid on Desktop */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
                    {/* 1. Full Name */}
                    <div>
                      <label
                        htmlFor="contact-fullname"
                        className="block text-[11px] font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5] mb-1.5"
                      >
                        Full Name <span className="text-red-500">*</span>
                      </label>
                      <input
                        id="contact-fullname"
                        type="text"
                        value={fullName}
                        onChange={(e) => {
                          setFullName(e.target.value);
                          if (errors.fullName) setErrors({ ...errors, fullName: '' });
                        }}
                        placeholder="e.g. Sipho Sithole"
                        autoComplete="name"
                        disabled={isSubmitting}
                        className={`w-full px-3.5 py-2.5 rounded-xl border text-sm transition-colors bg-[#FFFFFF] dark:bg-[#202020] text-[#171717] dark:text-[#F5F5F5] placeholder-[#858585] dark:placeholder-[#737373] focus:outline-none focus:ring-1 focus:ring-[#171717] dark:focus:ring-[#F5F5F5] ${
                          errors.fullName
                            ? 'border-red-500 focus:ring-red-500'
                            : 'border-[#E2E2E2] dark:border-[#303030]'
                        }`}
                      />
                      {errors.fullName && (
                        <span className="text-[11px] text-red-500 mt-1 block">{errors.fullName}</span>
                      )}
                    </div>

                    {/* 2. Email Address */}
                    <div>
                      <label
                        htmlFor="contact-email"
                        className="block text-[11px] font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5] mb-1.5"
                      >
                        Email Address <span className="text-red-500">*</span>
                      </label>
                      <input
                        id="contact-email"
                        type="email"
                        value={email}
                        onChange={(e) => {
                          setEmail(e.target.value);
                          if (errors.email) setErrors({ ...errors, email: '' });
                        }}
                        placeholder="sipho@example.co.za"
                        autoComplete="email"
                        disabled={isSubmitting}
                        className={`w-full px-3.5 py-2.5 rounded-xl border text-sm transition-colors bg-[#FFFFFF] dark:bg-[#202020] text-[#171717] dark:text-[#F5F5F5] placeholder-[#858585] dark:placeholder-[#737373] focus:outline-none focus:ring-1 focus:ring-[#171717] dark:focus:ring-[#F5F5F5] ${
                          errors.email
                            ? 'border-red-500 focus:ring-red-500'
                            : 'border-[#E2E2E2] dark:border-[#303030]'
                        }`}
                      />
                      {errors.email && (
                        <span className="text-[11px] text-red-500 mt-1 block">{errors.email}</span>
                      )}
                    </div>

                    {/* 3. Phone / WhatsApp (Optional) */}
                    <div>
                      <label
                        htmlFor="contact-phone"
                        className="block text-[11px] font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5] mb-1.5"
                      >
                        Phone / WhatsApp <span className="text-[#858585] lowercase font-normal">(optional)</span>
                      </label>
                      <input
                        id="contact-phone"
                        type="tel"
                        value={phone}
                        onChange={(e) => {
                          setPhone(e.target.value);
                          if (errors.phone) setErrors({ ...errors, phone: '' });
                        }}
                        placeholder="+27 74 000 0000"
                        autoComplete="tel"
                        disabled={isSubmitting}
                        className={`w-full px-3.5 py-2.5 rounded-xl border text-sm transition-colors bg-[#FFFFFF] dark:bg-[#202020] text-[#171717] dark:text-[#F5F5F5] placeholder-[#858585] dark:placeholder-[#737373] focus:outline-none focus:ring-1 focus:ring-[#171717] dark:focus:ring-[#F5F5F5] ${
                          errors.phone
                            ? 'border-red-500 focus:ring-red-500'
                            : 'border-[#E2E2E2] dark:border-[#303030]'
                        }`}
                      />
                      {errors.phone && (
                        <span className="text-[11px] text-red-500 mt-1 block">{errors.phone}</span>
                      )}
                    </div>

                    {/* 4. Enquiry Type */}
                    <div>
                      <label
                        htmlFor="contact-enquiry-type"
                        className="block text-[11px] font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5] mb-1.5"
                      >
                        Enquiry Type <span className="text-red-500">*</span>
                      </label>
                      <div className="relative">
                        <select
                          id="contact-enquiry-type"
                          value={enquiryType}
                          onChange={(e) => {
                            setEnquiryType(e.target.value as EnquiryType);
                            if (errors.enquiryType) setErrors({ ...errors, enquiryType: '' });
                          }}
                          disabled={isSubmitting}
                          className={`w-full appearance-none px-3.5 py-2.5 pr-10 rounded-xl border text-sm transition-colors bg-[#FFFFFF] dark:bg-[#202020] text-[#171717] dark:text-[#F5F5F5] focus:outline-none focus:ring-1 focus:ring-[#171717] dark:focus:ring-[#F5F5F5] cursor-pointer ${
                            errors.enquiryType
                              ? 'border-red-500 focus:ring-red-500'
                              : 'border-[#E2E2E2] dark:border-[#303030]'
                          }`}
                        >
                          {ENQUIRY_TYPES.map((type) => (
                            <option key={type} value={type}>
                              {type}
                            </option>
                          ))}
                        </select>
                        <ChevronDown className="w-4 h-4 text-[#858585] dark:text-[#737373] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      </div>
                      {errors.enquiryType && (
                        <span className="text-[11px] text-red-500 mt-1 block">{errors.enquiryType}</span>
                      )}
                    </div>
                  </div>

                  {/* 5. Message (Full Width) */}
                  <div>
                    <label
                      htmlFor="contact-message"
                      className="block text-[11px] font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5] mb-1.5"
                    >
                      Message <span className="text-red-500">*</span>
                    </label>
                    <textarea
                      id="contact-message"
                      rows={4}
                      value={message}
                      onChange={(e) => {
                        setMessage(e.target.value);
                        if (errors.message) setErrors({ ...errors, message: '' });
                      }}
                      placeholder="Tell us how we can help..."
                      disabled={isSubmitting}
                      className={`w-full px-3.5 py-2.5 rounded-xl border text-sm transition-colors bg-[#FFFFFF] dark:bg-[#202020] text-[#171717] dark:text-[#F5F5F5] placeholder-[#858585] dark:placeholder-[#737373] focus:outline-none focus:ring-1 focus:ring-[#171717] dark:focus:ring-[#F5F5F5] resize-none ${
                        errors.message
                          ? 'border-red-500 focus:ring-red-500'
                          : 'border-[#E2E2E2] dark:border-[#303030]'
                      }`}
                    />
                    {errors.message && (
                      <span className="text-[11px] text-red-500 mt-1 block">{errors.message}</span>
                    )}
                  </div>

                  {/* Submit Button */}
                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] hover:bg-[#303030] dark:hover:bg-[#E2E2E2] text-xs font-bold uppercase tracking-wider text-[#FFFFFF] dark:text-[#090909] transition-all shadow-sm cursor-pointer disabled:opacity-50"
                    >
                      {isSubmitting ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Sending Message...</span>
                        </>
                      ) : (
                        <>
                          <span>Send Message</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </>
                      )}
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        </section>

        {/* SECTION FOUR: BUSINESS LOCATION */}
        <section className="py-12 sm:py-14 border-b border-[#E2E2E2] dark:border-[#303030] bg-[#FFFFFF] dark:bg-[#090909]">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-3.5 text-xs sm:text-sm text-[#666666] dark:text-[#A3A3A3]">
              <div className="w-8 h-8 rounded-lg bg-[#FAFAFA] dark:bg-[#181818] border border-[#E2E2E2] dark:border-[#303030] flex items-center justify-center text-[#171717] dark:text-[#F5F5F5] shrink-0">
                <MapPin className="w-4 h-4" />
              </div>
              <div>
                <span className="font-semibold text-[#171717] dark:text-[#F5F5F5] block">
                  Fourways, Johannesburg
                </span>
                <span className="text-[11px] text-[#858585] dark:text-[#737373]">
                  Business address to be confirmed.
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION FIVE: CLOSING CTA */}
        <section className="py-16 sm:py-20 bg-[#FAFAFA] dark:bg-[#0e0e0e] text-center">
          <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col items-center gap-4">
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#171717] dark:text-[#F5F5F5]">
              Have a project in mind?
            </h2>
            <p className="text-sm sm:text-base text-[#666666] dark:text-[#A3A3A3] max-w-lg leading-relaxed text-balance">
              Explore our digital solutions and find the right starting point for your business.
            </p>
            <div className="pt-2">
              <Link
                href="/website-design"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] hover:bg-[#303030] dark:hover:bg-[#E2E2E2] text-[#FFFFFF] dark:text-[#090909] text-xs font-bold uppercase tracking-wider transition-all shadow-sm"
              >
                <span>Explore Our Solutions</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </section>
      </div>
    </>
  );
}
