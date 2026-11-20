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
  ArrowUpRight,
  Check,
  AlertCircle,
  Loader2,
  Copy,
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

      <div className="min-h-screen bg-[#FFFFFF] dark:bg-[#101827] text-[#172438] dark:text-[#F1F4F8] transition-colors duration-250 relative overflow-hidden pt-32 sm:pt-36 lg:pt-40 pb-16 sm:pb-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          {/* SECTION ONE: SPLIT HERO */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start mb-16 sm:mb-20">
            {/* Left Column — Brand Copy & Channels */}
            <div className="lg:col-span-5 flex flex-col justify-between space-y-8 pt-2">
              <div>
                <span className="text-xs font-mono font-medium tracking-wider text-[#526984] dark:text-[#7F91A8] uppercase mb-3 block">
                  DIRECT CONTACT &amp; SUPPORT
                </span>

                <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-[#172438] dark:text-[#F1F4F8] flex items-center gap-3 text-balance">
                  <span>Reach out</span>
                  <ArrowUpRight className="w-7 h-7 sm:w-9 sm:h-9 text-[#FF5A1F] shrink-0" aria-hidden="true" />
                </h1>

                <p className="text-base sm:text-lg text-[#526984] dark:text-[#AAB7C7] leading-relaxed mt-4 text-balance">
                  Have a question or need guidance on the right service? Send a general enquiry or connect with our team directly.
                </p>
              </div>

              {/* Direct Response Expectations */}
              <div className="space-y-3 pt-1">
                {[
                  'Direct response within 1 business day',
                  'Guidance across web design & managed hosting',
                  'Verified support channels — hello@aviocloud.space · 0692410916',
                ].map((item) => (
                  <div key={item} className="flex items-start gap-3">
                    <div className="w-5 h-5 rounded-md bg-[#FF5A1F]/12 border border-[#FF5A1F]/25 flex items-center justify-center text-[#FF5A1F] shrink-0 mt-0.5">
                      <Check className="w-3 h-3 stroke-[2.5]" aria-hidden="true" />
                    </div>
                    <span className="text-sm font-medium text-[#172438] dark:text-[#F1F4F8]">
                      {item}
                    </span>
                  </div>
                ))}
              </div>

              {/* Direct Contact Actions */}
              <div className="flex flex-wrap items-center gap-3 pt-5 border-t border-[#DCE3EB] dark:border-[#526984]/30">
                <a
                  href="https://wa.me/27692410916?text=Hi%20AVIO%20CLOUD%2C%20I'd%20like%20to%20make%20an%20enquiry."
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/18 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 text-xs font-semibold transition-colors cursor-pointer"
                >
                  <MessageSquare className="w-4 h-4" aria-hidden="true" />
                  <span>WhatsApp · 0692410916</span>
                  <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                </a>

                <button
                  type="button"
                  onClick={handleCopyEmail}
                  className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#EDF1F5] dark:bg-[#1B2A40] hover:bg-[#DCE3EB] dark:hover:bg-[#223650] text-[#172438] dark:text-[#F1F4F8] border border-[#DCE3EB] dark:border-[#526984]/40 text-xs font-semibold transition-colors cursor-pointer"
                >
                  {copiedEmail ? (
                    <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  ) : (
                    <Copy className="w-4 h-4" aria-hidden="true" />
                  )}
                  <span className="font-mono">
                    {copiedEmail ? 'Email copied' : 'hello@aviocloud.space'}
                  </span>
                </button>
              </div>
            </div>

            {/* Right Column — Glassmorphism Contact Form Box */}
            <div className="lg:col-span-7">
              {isSuccess ? (
                /* Success Confirmation Card */
                <div className="text-center py-12 px-8 rounded-3xl bg-[#F4F6F9] dark:bg-[#172438]/90 border border-[#D6DEE8] dark:border-[#526984]/40 flex flex-col items-center gap-4 transition-all shadow-xl backdrop-blur-xl">
                  <div className="w-14 h-14 rounded-full bg-emerald-500/10 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shadow-xs border border-emerald-500/30">
                    <Check className="w-7 h-7 stroke-[2.5]" aria-hidden="true" />
                  </div>

                  <span className="text-xs font-mono font-semibold tracking-wider text-[#526174] dark:text-[#7F91A8] uppercase">
                    MESSAGE RECEIVED
                  </span>

                  <h2 className="text-3xl font-extrabold tracking-tight text-[#172438] dark:text-[#F1F4F8]">
                    Thanks for reaching out!
                  </h2>

                  <p className="text-base text-[#526174] dark:text-[#AAB7C7] leading-relaxed max-w-md mx-auto text-balance">
                    We've received your inquiry and our team will get back to you promptly.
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
                /* Form Card Container */
                <div className="rounded-3xl bg-[#F4F6F9]/90 dark:bg-[#172438]/85 border border-[#D6DEE8] dark:border-[#526984]/40 p-6 sm:p-9 shadow-xl backdrop-blur-xl relative">
                  
                  {/* Error Banner */}
                  {errorMessage && (
                    <div className="mb-6 p-4 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 text-xs sm:text-sm flex items-start gap-3">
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

                    {/* Row 1: Full Name & Email */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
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
                          placeholder="Full Name"
                          autoComplete="name"
                          disabled={isSubmitting}
                          className={`input-balanced rounded-2xl ${errors.fullName ? 'border-red-500' : ''}`}
                        />
                        {errors.fullName && (
                          <span className="text-[11px] text-red-500 mt-1 block">{errors.fullName}</span>
                        )}
                      </div>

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
                          placeholder="Email"
                          autoComplete="email"
                          disabled={isSubmitting}
                          className={`input-balanced rounded-2xl ${errors.email ? 'border-red-500' : ''}`}
                        />
                        {errors.email && (
                          <span className="text-[11px] text-red-500 mt-1 block">{errors.email}</span>
                        )}
                      </div>
                    </div>

                    {/* Row 2: Phone & Enquiry Type */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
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
                          placeholder="+27 82 000 0000"
                          autoComplete="tel"
                          disabled={isSubmitting}
                          className={`input-balanced rounded-xl min-h-[44px] ${errors.phone ? 'border-red-500' : ''}`}
                        />
                        {errors.phone && (
                          <span className="text-[11px] text-red-500 mt-1 block">{errors.phone}</span>
                        )}
                      </div>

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
                            className={`input-balanced rounded-2xl appearance-none pr-10 cursor-pointer ${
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

                    {/* Row 3: Message Textarea */}
                    <div>
                      <label
                        htmlFor="contact-message"
                        className="block text-[11px] font-bold uppercase tracking-wider text-[#172438] dark:text-[#F1F4F8] mb-1.5"
                      >
                        Message <span className="text-red-500">*</span>
                      </label>
                      <textarea
                        id="contact-message"
                        rows={5}
                        value={message}
                        onChange={(e) => {
                          setMessage(e.target.value);
                          if (errors.message) setErrors({ ...errors, message: '' });
                        }}
                        placeholder="Message"
                        disabled={isSubmitting}
                        className={`input-balanced rounded-2xl resize-none ${errors.message ? 'border-red-500' : ''}`}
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
                        className="btn-mirage-primary w-full min-h-[48px] text-xs uppercase tracking-wider gap-2 disabled:opacity-50"
                      >
                        {isSubmitting ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                            <span>Sending Message...</span>
                          </>
                        ) : (
                          <>
                            <span>Send General Enquiry</span>
                            <ArrowRight className="w-4 h-4" aria-hidden="true" />
                          </>
                        )}
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </div>
          </div>

          {/* SECTION TWO: GUIDED NEXT STEPS */}
          <div className="pt-12 sm:pt-16 border-t border-[#DCE3EB] dark:border-[#526984]/30 text-center">
            <div className="max-w-2xl mx-auto flex flex-col items-center gap-4">
              <span className="text-xs font-mono font-medium uppercase tracking-wider text-[#526984] dark:text-[#7F91A8]">
                READY TO START A SERVICE?
              </span>

              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#172438] dark:text-[#F1F4F8] text-balance">
                Looking for a project quote or managed hosting plan?
              </h2>

              <p className="text-sm sm:text-base text-[#526984] dark:text-[#AAB7C7] max-w-lg leading-relaxed text-balance">
                Jump straight into a structured project brief or compare transparent management packages with online checkout.
              </p>

              <div className="pt-2 flex flex-wrap items-center justify-center gap-4">
                <Link
                  href="/website-design"
                  className="btn-mirage-primary min-h-[44px] text-xs uppercase tracking-wider px-7 py-3 gap-2"
                >
                  <span>Request Project Quote</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>

                <Link
                  href="/checkout"
                  className="btn-mirage-secondary min-h-[44px] text-xs uppercase tracking-wider px-7 py-3 gap-2"
                >
                  <span>Managed Hosting Checkout</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>

        </div>
      </div>
    </>
  );
}
