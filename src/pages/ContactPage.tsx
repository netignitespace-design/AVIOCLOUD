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
        title="Contact | AVIO CLOUD"
        description="Get in touch with AVIO CLOUD. Message us directly on WhatsApp, send an email, call, or submit a general enquiry."
        path="/contact"
      />

      <div className="min-h-screen bg-[#FFFFFF] dark:bg-[#101827] text-[#172438] dark:text-[#F1F4F8] transition-colors duration-250">
        {/* SECTION ONE: INTRODUCTION */}
        <section className="pt-24 sm:pt-28 pb-12 sm:pb-16 bg-gradient-to-b from-[#F4F6F9] to-[#FFFFFF] dark:from-[#101827] dark:via-[#141E30] dark:to-[#0C1421] border-b border-[#D6DEE8] dark:border-[#526984]/30 relative overflow-hidden">
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[300px] bg-[#35577D]/12 dark:bg-[#35577D]/20 rounded-full blur-[100px] pointer-events-none -z-0" />
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
            <div className="flex flex-col items-start gap-3 sm:gap-4 max-w-2xl">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#526174] dark:text-[#7F91A8]">
                GET IN TOUCH
              </span>
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-[#172438] dark:text-[#F1F4F8] leading-tight text-balance">
                Let's talk about your next move.
              </h1>
              <p className="text-base sm:text-lg text-[#526174] dark:text-[#AAB7C7] leading-relaxed text-balance">
                Whether you have a question, need guidance on a digital solution, or want to discuss an idea, we're here to help.
              </p>
            </div>
          </div>
        </section>

        {/* SECTION TWO: DIRECT CONTACT OPTIONS */}
        <section className="py-12 sm:py-16 border-b border-[#D6DEE8] dark:border-[#526984]/30 bg-[#F4F6F9] dark:bg-[#0C1421]">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
              {/* CARD A — WHATSAPP (PRIMARY) */}
              <div className="flex flex-col justify-between p-6 sm:p-7 rounded-3xl bg-[#FFFFFF] dark:bg-gradient-to-b dark:from-[#1B2A40] dark:to-[#141E30] border-2 border-[#35577D] dark:border-[#35577D] shadow-xl dark:shadow-[#0C1421]/60 relative transition-all duration-200">
                <div className="flex flex-col gap-4">
                  <div className="flex items-center justify-between">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#172438] to-[#35577D] dark:from-[#141E30] dark:to-[#35577D] text-[#FFFFFF] dark:text-[#F1F4F8] flex items-center justify-center shadow-xs border border-[#35577D]/40 dark:border-[#526984]/40">
                      <MessageSquare className="w-5 h-5" />
                    </div>
                    <span className="text-[10px] font-mono uppercase font-bold tracking-wider px-2.5 py-0.5 rounded-full bg-gradient-to-r from-[#172438] to-[#35577D] dark:from-[#141E30] dark:to-[#35577D] text-[#FFFFFF] dark:text-[#F1F4F8] border border-[#35577D]/40 dark:border-[#526984]/50 shadow-xs">
                      Preferred
                    </span>
                  </div>

                  <div>
                    <h2 className="text-xl font-bold text-[#172438] dark:text-[#F1F4F8] mb-1.5">
                      Let's chat.
                    </h2>
                    <p className="text-xs sm:text-sm text-[#526174] dark:text-[#AAB7C7] leading-relaxed">
                      Have a question or want to discuss a project? Message us directly on WhatsApp.
                    </p>
                  </div>

                  <div className="pt-2">
                    <span className="text-xs font-mono font-bold tracking-wider text-[#172438] dark:text-[#F1F4F8] block">
                      074 815 0816
                    </span>
                  </div>
                </div>

                <div className="pt-6 mt-4 border-t border-[#D6DEE8] dark:border-[#526984]/30">
                  <a
                    href="https://wa.me/27748150816?text=Hi%20AVIO%20CLOUD%2C%20I'd%20like%20to%20make%20an%20enquiry."
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-mirage-primary text-xs w-full text-center justify-center py-3"
                  >
                    <span>Chat on WhatsApp</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>

              {/* CARD B — EMAIL */}
              <div className="flex flex-col justify-between p-6 sm:p-7 rounded-3xl bg-[#FFFFFF] dark:bg-[#172438]/80 border border-[#D6DEE8] dark:border-[#526984]/30 hover:border-[#35577D] dark:hover:border-[#35577D] shadow-xs transition-all duration-200">
                <div className="flex flex-col gap-4">
                  <div className="w-10 h-10 rounded-xl bg-[#EDF1F5] dark:bg-[#1B2A40] border border-[#D6DEE8] dark:border-[#526984]/40 text-[#172438] dark:text-[#F1F4F8] flex items-center justify-center shadow-2xs">
                    <Mail className="w-5 h-5" />
                  </div>

                  <div>
                    <h2 className="text-xl font-bold text-[#172438] dark:text-[#F1F4F8] mb-1.5">
                      Send us an email.
                    </h2>
                    <p className="text-xs sm:text-sm text-[#526174] dark:text-[#AAB7C7] leading-relaxed">
                      For general enquiries, project discussions, and business questions.
                    </p>
                  </div>

                  <div className="pt-2 flex items-center justify-between gap-2">
                    <span className="text-xs font-mono font-semibold text-[#172438] dark:text-[#F1F4F8] truncate">
                      hello@aviocloud.space
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyEmail}
                      title="Copy email address"
                      className="p-1 rounded text-[#758397] hover:text-[#172438] dark:hover:text-[#F1F4F8] transition-colors cursor-pointer"
                      aria-label="Copy email address"
                    >
                      {copiedEmail ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                <div className="pt-6 mt-4 border-t border-[#D6DEE8] dark:border-[#526984]/30">
                  <a
                    href="mailto:hello@aviocloud.space?subject=General%20Enquiry%20%E2%80%94%20AVIO%20CLOUD"
                    className="btn-mirage-secondary text-xs w-full text-center justify-center py-3"
                  >
                    <span>Send an Email</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>

              {/* CARD C — PHONE */}
              <div className="flex flex-col justify-between p-6 sm:p-7 rounded-3xl bg-[#FFFFFF] dark:bg-[#172438]/80 border border-[#D6DEE8] dark:border-[#526984]/30 hover:border-[#35577D] dark:hover:border-[#35577D] shadow-xs transition-all duration-200">
                <div className="flex flex-col gap-4">
                  <div className="w-10 h-10 rounded-xl bg-[#EDF1F5] dark:bg-[#1B2A40] border border-[#D6DEE8] dark:border-[#526984]/40 text-[#172438] dark:text-[#F1F4F8] flex items-center justify-center shadow-2xs">
                    <Phone className="w-5 h-5" />
                  </div>

                  <div>
                    <h2 className="text-xl font-bold text-[#172438] dark:text-[#F1F4F8] mb-1.5">
                      Prefer a call?
                    </h2>
                    <p className="text-xs sm:text-sm text-[#526174] dark:text-[#AAB7C7] leading-relaxed">
                      Speak to us directly about your enquiry.
                    </p>
                  </div>

                  <div className="pt-2">
                    <span className="text-xs font-mono font-bold tracking-wider text-[#172438] dark:text-[#F1F4F8] block">
                      074 815 0816
                    </span>
                  </div>
                </div>

                <div className="pt-6 mt-4 border-t border-[#D6DEE8] dark:border-[#526984]/30">
                  <a
                    href="tel:+27748150816"
                    className="btn-mirage-secondary text-xs w-full text-center justify-center py-3"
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
        <section id="general-enquiry" className="py-14 sm:py-20 border-b border-[#D6DEE8] dark:border-[#526984]/30 bg-[#FFFFFF] dark:bg-[#101827]">
          <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
            {isSuccess ? (
              /* Success Confirmation Card */
              <div className="text-center py-10 sm:py-14 px-6 sm:px-10 rounded-3xl bg-[#F4F6F9] dark:bg-[#172438] border border-[#D6DEE8] dark:border-[#526984]/40 flex flex-col items-center gap-4 transition-all shadow-xl">
                <div className="w-12 h-12 rounded-full bg-emerald-500/10 dark:bg-gradient-to-r dark:from-[#141E30] dark:to-[#35577D] text-emerald-600 dark:text-[#F1F4F8] flex items-center justify-center shadow-xs border border-emerald-500/20 dark:border-[#526984]/50">
                  <Check className="w-6 h-6 stroke-[2.5]" aria-hidden="true" />
                </div>

                <span className="text-xs font-mono font-semibold tracking-wider text-[#526174] dark:text-[#7F91A8] uppercase">
                  MESSAGE RECEIVED
                </span>

                <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#172438] dark:text-[#F1F4F8] leading-snug">
                  Thanks for reaching out.
                </h2>

                <p className="text-sm sm:text-base text-[#526174] dark:text-[#AAB7C7] leading-relaxed max-w-md mx-auto text-balance">
                  Thank you for contacting AVIO CLOUD. We've received your message and will review your enquiry.
                </p>

                <div className="pt-4 flex flex-col sm:flex-row items-center gap-3">
                  <button
                    type="button"
                    onClick={handleBackToHome}
                    className="btn-mirage-primary text-xs uppercase tracking-wider px-8 py-3.5"
                  >
                    <span>Back to Home →</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleReset}
                    className="btn-mirage-outline text-xs uppercase tracking-wider px-6 py-3.5"
                  >
                    Send another message
                  </button>
                </div>
              </div>
            ) : (
              <div className="rounded-3xl bg-[#F4F6F9] dark:bg-[#172438] border border-[#D6DEE8] dark:border-[#526984]/40 p-6 sm:p-10 shadow-xl">
                {/* Form Heading */}
                <div className="mb-6 sm:mb-8">
                  <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#172438] dark:text-[#F1F4F8]">
                    Have a question?
                  </h2>
                  <p className="text-sm text-[#526174] dark:text-[#AAB7C7] mt-1 leading-relaxed">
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
                        className="block text-[11px] font-bold uppercase tracking-wider text-[#172438] dark:text-[#F1F4F8] mb-1.5"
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
                        className={`input-balanced ${errors.fullName ? 'border-red-500' : ''}`}
                      />
                      {errors.fullName && (
                        <span className="text-[11px] text-red-500 mt-1 block">{errors.fullName}</span>
                      )}
                    </div>

                    {/* 2. Email Address */}
                    <div>
                      <label
                        htmlFor="contact-email"
                        className="block text-[11px] font-bold uppercase tracking-wider text-[#172438] dark:text-[#F1F4F8] mb-1.5"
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
                        className={`input-balanced ${errors.email ? 'border-red-500' : ''}`}
                      />
                      {errors.email && (
                        <span className="text-[11px] text-red-500 mt-1 block">{errors.email}</span>
                      )}
                    </div>

                    {/* 3. Phone / WhatsApp (Optional) */}
                    <div>
                      <label
                        htmlFor="contact-phone"
                        className="block text-[11px] font-bold uppercase tracking-wider text-[#172438] dark:text-[#F1F4F8] mb-1.5"
                      >
                        Phone / WhatsApp <span className="text-[#758397] dark:text-[#7F91A8] lowercase font-normal">(optional)</span>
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
                        className={`input-balanced ${errors.phone ? 'border-red-500' : ''}`}
                      />
                      {errors.phone && (
                        <span className="text-[11px] text-red-500 mt-1 block">{errors.phone}</span>
                      )}
                    </div>

                    {/* 4. Enquiry Type */}
                    <div>
                      <label
                        htmlFor="contact-enquiry-type"
                        className="block text-[11px] font-bold uppercase tracking-wider text-[#172438] dark:text-[#F1F4F8] mb-1.5"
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
                          className={`input-balanced appearance-none pr-10 cursor-pointer ${
                            errors.enquiryType ? 'border-red-500' : ''
                          }`}
                        >
                          {ENQUIRY_TYPES.map((type) => (
                            <option key={type} value={type} className="dark:bg-[#172438] dark:text-[#F1F4F8]">
                              {type}
                            </option>
                          ))}
                        </select>
                        <ChevronDown className="w-4 h-4 text-[#758397] dark:text-[#7F91A8] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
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
                      className="block text-[11px] font-bold uppercase tracking-wider text-[#172438] dark:text-[#F1F4F8] mb-1.5"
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
                      className={`input-balanced resize-none ${errors.message ? 'border-red-500' : ''}`}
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
                      className="btn-mirage-primary text-xs uppercase tracking-wider px-8 py-3.5 gap-2 cursor-pointer disabled:opacity-50"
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
        <section className="py-12 sm:py-14 border-b border-[#D6DEE8] dark:border-[#526984]/30 bg-[#FFFFFF] dark:bg-[#0C1421]">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-3.5 text-xs sm:text-sm text-[#526174] dark:text-[#AAB7C7]">
              <div className="w-8 h-8 rounded-lg bg-[#EDF1F5] dark:bg-[#1B2A40] border border-[#D6DEE8] dark:border-[#526984]/40 flex items-center justify-center text-[#172438] dark:text-[#F1F4F8] shrink-0">
                <MapPin className="w-4 h-4" />
              </div>
              <div>
                <span className="font-semibold text-[#172438] dark:text-[#F1F4F8] block">
                  Fourways, Johannesburg
                </span>
                <span className="text-[11px] text-[#758397] dark:text-[#7F91A8]">
                  Business address to be confirmed.
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION FIVE: CLOSING CTA */}
        <section className="py-16 sm:py-20 bg-gradient-to-b from-[#F4F6F9] to-[#FFFFFF] dark:from-[#101827] dark:to-[#0C1421] text-center">
          <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col items-center gap-4">
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#172438] dark:text-[#F1F4F8]">
              Have a project in mind?
            </h2>
            <p className="text-sm sm:text-base text-[#526174] dark:text-[#AAB7C7] max-w-lg leading-relaxed text-balance">
              Explore our digital solutions and find the right starting point for your business.
            </p>
            <div className="pt-2">
              <Link
                href="/website-design"
                className="btn-mirage-primary text-xs uppercase tracking-wider px-8 py-3.5 gap-2"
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
