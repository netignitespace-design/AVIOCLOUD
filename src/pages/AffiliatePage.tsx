import React, { useState } from 'react';
import { SEOHead } from '../components/SEOHead';
import {
  ArrowRight,
  CheckCircle2,
  Percent,
  Clock,
  ShieldCheck,
  CreditCard,
  Building2,
  Users,
  ChevronDown,
  AlertCircle,
  Loader2,
  ExternalLink,
} from 'lucide-react';

const PROMOTIONAL_PLATFORMS = [
  'Agency / Web Consultancy',
  'Software Engineer / Developer',
  'Content Creator / Tech Blogger',
  'Social Media Influencer (LinkedIn, YouTube, X)',
  'Business Advisor / Strategist',
  'Digital Marketer / SEO Specialist',
  'Client Network / Word of Mouth',
  'Other Professional Channel',
];

const AUDIENCE_SIZES = [
  'Under 1,000 monthly reach',
  '1,000 – 10,000 monthly reach',
  '10,000 – 50,000 monthly reach',
  '50,000+ monthly reach',
  'Private client network / Enterprise relationships',
];

const FAQS = [
  {
    q: 'What is the commission rate and how does it apply?',
    a: 'We offer an industry-leading 20% commission on qualifying net revenue (excluding VAT) across both initial website design projects and recurring monthly cloud management retainers for attributed clients.',
  },
  {
    q: 'How long is the referral attribution window?',
    a: 'Our attribution engine maintains a 30-day attribution window. When a prospect visits AVIO CLOUD via your unique link and submits an inquiry within 30 days, their client identity is permanently attributed to your affiliate profile.',
  },
  {
    q: 'How and when are commissions paid out?',
    a: 'Commissions are paid via direct South African Electronic Funds Transfer (EFT) to your nominated bank account. Payouts are reconciled monthly with bank audit references.',
  },
  {
    q: 'How long does application review take?',
    a: 'Every application undergoes manual review by our operations team to maintain brand integrity and prevent spam. We typically review and respond within 24 to 48 business hours.',
  },
  {
    q: 'Is self-referral permitted?',
    a: 'No. The affiliate programme is strictly designed for introducing third-party client organisations. Self-referrals for personal accounts or associated businesses are strictly filtered by our attribution engine.',
  },
];

export function AffiliatePage() {
  // Form State
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [promotionalPlatform, setPromotionalPlatform] = useState('');
  const [promotionalUrl, setPromotionalUrl] = useState('');
  const [audienceSize, setAudienceSize] = useState('');
  const [promotionStrategy, setPromotionStrategy] = useState('');
  const [preferredContactMethod, setPreferredContactMethod] = useState<'Email' | 'WhatsApp' | 'Phone'>('Email');
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [honeypot, setHoneypot] = useState('');

  // UI State
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const validate = (): boolean => {
    const newErrors: Record<string, string> = {};

    if (!fullName.trim()) {
      newErrors.fullName = 'Full legal name is required.';
    }

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      newErrors.email = 'Email address is required.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      newErrors.email = 'Please provide a valid email address.';
    }

    const cleanPhone = whatsapp.trim();
    if (!cleanPhone) {
      newErrors.whatsapp = 'Phone or WhatsApp number is required for verification.';
    } else if (cleanPhone.replace(/\D/g, '').length < 6) {
      newErrors.whatsapp = 'Please provide a valid phone or WhatsApp number.';
    }

    if (!promotionalPlatform) {
      newErrors.promotionalPlatform = 'Please select your primary promotional method.';
    }

    if (!termsAccepted) {
      newErrors.terms = 'You must accept the programme terms to submit your application.';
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
      const res = await fetch('/api/affiliates/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: fullName.trim(),
          email: email.trim().toLowerCase(),
          whatsapp: whatsapp.trim(),
          businessName: businessName.trim() || undefined,
          country: 'South Africa',
          promotionalPlatform,
          promotionalUrl: promotionalUrl.trim() || undefined,
          audienceSize: audienceSize || undefined,
          promotionStrategy: promotionStrategy.trim() || undefined,
          preferredContactMethod,
          termsAccepted: true,
          honeypot,
        }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to submit application. Please try again.');
      }

      setSubmitSuccess(true);
    } catch (err: any) {
      setErrorMessage(err.message || 'An error occurred while submitting your application.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <SEOHead
        title="Affiliate Programme — Earn 20% Recurring Commission"
        description="Partner with AVIO CLOUD. Earn 20% commission on bespoke web design projects and recurring cloud management retainers."
        path="/affiliates"
      />

      <div className="w-full flex flex-col items-center bg-light-bg dark:bg-[#101827] text-light-text dark:text-[#F1F4F8] transition-colors duration-250">
        {/* Hero Section */}
        <section className="w-full bg-light-bg dark:bg-gradient-to-b dark:from-[#101827] dark:via-[#141E30] dark:to-[#0C1421] border-b border-light-border dark:border-[#526984]/30 pt-24 sm:pt-32 pb-12 sm:pb-16 text-center relative overflow-hidden">
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[550px] h-[320px] bg-[#35577D]/15 rounded-full blur-[100px] pointer-events-none -z-0" />
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
            <span className="text-xs font-mono font-semibold uppercase tracking-widest text-[#FF5A1F] block mb-4">
              AVIO CLOUD Partner Network
            </span>

            <h1 className="text-3xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-light-text dark:text-[#F1F4F8] max-w-4xl mx-auto leading-tight">
              Recommend Premium Digital Services. <br className="hidden sm:inline" />
              <span className="text-[#FF5A1F]">
                Earn 20% Commission.
              </span>
            </h1>

            <p className="mt-5 text-base sm:text-lg text-light-text-secondary dark:text-[#AAB7C7] max-w-2xl mx-auto leading-relaxed">
              Partner with South Africa’s minimalist digital agency. Introduce clients who need world-class bespoke web design and managed cloud hosting, and receive transparent recurring EFT payouts.
            </p>

            {/* Quick Metrics Bar */}
            <div className="mt-10 max-w-3xl mx-auto grid grid-cols-2 md:grid-cols-4 gap-4 p-4 rounded-3xl bg-light-surface dark:bg-[#172438]/80 border border-light-border dark:border-[#526984]/40 shadow-xl dark:shadow-[#0C1421]/60">
              <div className="flex flex-col items-center justify-center p-3">
                <span className="text-2xl sm:text-3xl font-black text-light-text dark:text-[#F1F4F8]">20%</span>
                <span className="text-[11px] font-mono uppercase tracking-wider text-light-text-muted dark:text-[#7F91A8] mt-1">
                  Commission Rate
                </span>
              </div>
              <div className="flex flex-col items-center justify-center p-3 border-l border-light-border dark:border-[#526984]/30">
                <span className="text-2xl sm:text-3xl font-black text-light-text dark:text-[#F1F4F8]">30 Days</span>
                <span className="text-[11px] font-mono uppercase tracking-wider text-light-text-muted dark:text-[#7F91A8] mt-1">
                  Attribution Window
                </span>
              </div>
              <div className="flex flex-col items-center justify-center p-3 border-t md:border-t-0 md:border-l border-light-border dark:border-[#526984]/30">
                <span className="text-2xl sm:text-3xl font-black text-light-text dark:text-[#F1F4F8]">Direct EFT</span>
                <span className="text-[11px] font-mono uppercase tracking-wider text-light-text-muted dark:text-[#7F91A8] mt-1">
                  Payout Method
                </span>
              </div>
              <div className="flex flex-col items-center justify-center p-3 border-t md:border-t-0 md:border-l border-light-border dark:border-[#526984]/30">
                <span className="text-2xl sm:text-3xl font-black text-light-text dark:text-[#F1F4F8]">Recurring</span>
                <span className="text-[11px] font-mono uppercase tracking-wider text-light-text-muted dark:text-[#7F91A8] mt-1">
                  On Retainers
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Benefits Grid */}
        <section className="w-full bg-light-surface dark:bg-[#0C1421] py-16 border-b border-light-border dark:border-[#526984]/30">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto mb-12">
              <h2 className="text-xs font-mono uppercase tracking-widest text-light-text-muted dark:text-[#7F91A8] font-bold">
                PROGRAMME ADVANTAGES
              </h2>
              <p className="text-2xl sm:text-3xl font-bold tracking-tight text-light-text dark:text-[#F1F4F8] mt-2">
                Engineered for High-Value Agency Partnerships
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {/* Card 1 */}
              <div className="p-7 rounded-3xl bg-light-bg dark:bg-[#172438]/80 border border-light-border dark:border-[#526984]/30 hover:border-[#FF5A1F]/50 shadow-xs flex flex-col justify-between transition-all">
                <div>
                  <div className="w-10 h-10 rounded-xl bg-[#FF5A1F]/10 text-[#FF5A1F] flex items-center justify-center mb-4 border border-[#FF5A1F]/20">
                    <Percent className="w-5 h-5" />
                  </div>
                  <h3 className="text-base font-bold text-light-text dark:text-[#F1F4F8]">
                    Initial & Recurring Income
                  </h3>
                  <p className="mt-2 text-xs sm:text-sm text-light-text-secondary dark:text-[#AAB7C7] leading-relaxed">
                    Earn 20% when a referred client commissions their website, and continue earning 20% every month as long as they maintain an active managed hosting care plan.
                  </p>
                </div>
                <div className="mt-4 pt-4 border-t border-light-border dark:border-[#526984]/30 text-[11px] font-mono text-light-text-muted dark:text-[#7F91A8]">
                  Example: R15,000 project = R3,000 commission
                </div>
              </div>

              {/* Card 2 */}
              <div className="p-7 rounded-3xl bg-light-bg dark:bg-[#172438]/80 border border-light-border dark:border-[#526984]/30 hover:border-[#FF5A1F]/50 shadow-xs flex flex-col justify-between transition-all">
                <div>
                  <div className="w-10 h-10 rounded-xl bg-blue-500/10 dark:bg-[#35577D]/30 text-blue-600 dark:text-[#F1F4F8] flex items-center justify-center mb-4 border dark:border-[#526984]/40">
                    <Clock className="w-5 h-5" />
                  </div>
                  <h3 className="text-base font-bold text-light-text dark:text-[#F1F4F8]">
                    30-Day Attribution Window
                  </h3>
                  <p className="mt-2 text-xs sm:text-sm text-light-text-secondary dark:text-[#AAB7C7] leading-relaxed">
                    Client decisions take consideration. Our tracking engine preserves visitor attribution for 30 days. When an inquiry is submitted, that lead is locked to your profile.
                  </p>
                </div>
                <div className="mt-4 pt-4 border-t border-light-border dark:border-[#526984]/30 text-[11px] font-mono text-light-text-muted dark:text-[#7F91A8]">
                  First-touch inquiry locking
                </div>
              </div>

              {/* Card 3 */}
              <div className="p-7 rounded-3xl bg-light-bg dark:bg-[#172438]/80 border border-light-border dark:border-[#526984]/30 hover:border-[#FF5A1F]/50 shadow-xs flex flex-col justify-between transition-all">
                <div>
                  <div className="w-10 h-10 rounded-xl bg-purple-500/10 dark:bg-[#1B2A40] text-purple-600 dark:text-[#F1F4F8] flex items-center justify-center mb-4 border dark:border-[#526984]/40">
                    <CreditCard className="w-5 h-5" />
                  </div>
                  <h3 className="text-base font-bold text-light-text dark:text-[#F1F4F8]">
                    Direct South African EFT
                  </h3>
                  <p className="mt-2 text-xs sm:text-sm text-light-text-secondary dark:text-[#AAB7C7] leading-relaxed">
                    No complex point systems, third-party wallets, or hidden currency conversion fees. Payouts are made directly into your South African bank account with clear reconciliation references.
                  </p>
                </div>
                <div className="mt-4 pt-4 border-t border-light-border dark:border-[#526984]/30 text-[11px] font-mono text-light-text-muted dark:text-[#7F91A8]">
                  Standard Bank, FNB, Nedbank, Capitec, etc.
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Partner Onboarding Preview + Application Form Section */}
        <section id="apply" className="w-full max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-5 rounded-2xl bg-light-surface dark:bg-[#172438]/70 border border-light-border dark:border-[#526984]/30">
              <span className="text-[10px] font-mono uppercase tracking-wider font-semibold text-[#FF5A1F] block">
                Step 01
              </span>
              <h3 className="text-sm font-bold text-light-text dark:text-[#F1F4F8] mt-1">
                Submit Application
              </h3>
              <p className="text-xs text-light-text-secondary dark:text-[#AAB7C7] mt-1 leading-relaxed">
                Share your promotional channels and business profile below.
              </p>
            </div>
            <div className="p-5 rounded-2xl bg-light-surface dark:bg-[#172438]/70 border border-light-border dark:border-[#526984]/30">
              <span className="text-[10px] font-mono uppercase tracking-wider font-semibold text-[#FF5A1F] block">
                Step 02
              </span>
              <h3 className="text-sm font-bold text-light-text dark:text-[#F1F4F8] mt-1">
                Approval &amp; Invite Link
              </h3>
              <p className="text-xs text-light-text-secondary dark:text-[#AAB7C7] mt-1 leading-relaxed">
                Reviewed within 24–48 business hours, then activated via email link.
              </p>
            </div>
            <div className="p-5 rounded-2xl bg-light-surface dark:bg-[#172438]/70 border border-light-border dark:border-[#526984]/30">
              <span className="text-[10px] font-mono uppercase tracking-wider font-semibold text-[#FF5A1F] block">
                Step 03
              </span>
              <h3 className="text-sm font-bold text-light-text dark:text-[#F1F4F8] mt-1">
                Dashboard &amp; EFT Payouts
              </h3>
              <p className="text-xs text-light-text-secondary dark:text-[#AAB7C7] mt-1 leading-relaxed">
                Track attributed referrals and receive monthly SA bank transfers.
              </p>
            </div>
          </div>

          <div className="p-6 sm:p-10 rounded-3xl bg-light-surface dark:bg-[#172438] border border-light-border dark:border-[#526984]/40 shadow-xl">
            {submitSuccess ? (
              <div className="text-center py-10 flex flex-col items-center">
                <div className="w-16 h-16 rounded-full bg-[#FF5A1F]/15 text-[#FF5A1F] flex items-center justify-center mb-5 border border-[#FF5A1F]/30">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <h3 className="text-2xl font-bold text-light-text dark:text-[#F1F4F8]">
                  Application Submitted Successfully
                </h3>
                <p className="mt-3 text-sm text-light-text-secondary dark:text-[#AAB7C7] max-w-lg mx-auto leading-relaxed">
                  Thank you for applying to the AVIO CLOUD Partner Network. Your application has been logged with our operations team for manual review.
                </p>

                <div className="mt-6 p-5 rounded-2xl bg-light-bg dark:bg-[#0C1421] border border-light-border dark:border-[#526984]/40 text-left max-w-md w-full text-xs space-y-2.5">
                  <div className="font-semibold text-light-text dark:text-[#F1F4F8]">Next Steps:</div>
                  <div className="text-light-text-secondary dark:text-[#AAB7C7]">
                    1. Our team reviews your promotional strategy and channel alignment within 24–48 business hours.
                  </div>
                  <div className="text-light-text-secondary dark:text-[#AAB7C7]">
                    2. Upon approval, you will receive an onboarding confirmation email with your dedicated referral link (<span className="font-mono text-light-text dark:text-[#F1F4F8]">AVIO-XXXXXX</span>).
                  </div>
                  <div className="text-light-text-secondary dark:text-[#AAB7C7]">
                    3. You can supply your South African EFT banking details for automated payout processing.
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setSubmitSuccess(false);
                    setFullName('');
                    setEmail('');
                    setWhatsapp('');
                    setBusinessName('');
                    setPromotionalUrl('');
                    setPromotionStrategy('');
                  }}
                  className="btn-mirage-primary text-xs uppercase tracking-wider px-8 py-3.5 mt-8 cursor-pointer"
                >
                  Submit Another Application
                </button>
              </div>
            ) : (
              <div>
                <div className="mb-8">
                  <div className="inline-flex items-center gap-1.5 text-xs font-mono font-bold uppercase tracking-wider text-[#FF5A1F] mb-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#FF5A1F]" />
                    <span>Official Partner Application</span>
                  </div>
                  <h3 className="text-xl sm:text-2xl font-bold tracking-tight text-light-text dark:text-[#F1F4F8]">
                    Apply to the Affiliate Programme
                  </h3>
                  <p className="mt-1 text-xs sm:text-sm text-light-text-secondary dark:text-[#AAB7C7]">
                    Please provide accurate details regarding your promotional channels. Applications are reviewed manually by AVIO CLOUD operations.
                  </p>
                </div>

                {errorMessage && (
                  <div className="mb-6 p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 text-xs flex items-center gap-3">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{errorMessage}</span>
                  </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-5">
                  {/* Honeypot field (hidden from genuine users) */}
                  <div className="hidden" aria-hidden="true">
                    <label htmlFor="affiliate_company_hp">Company Security Code</label>
                    <input
                      type="text"
                      id="affiliate_company_hp"
                      value={honeypot}
                      onChange={(e) => setHoneypot(e.target.value)}
                      tabIndex={-1}
                      autoComplete="off"
                    />
                  </div>

                  {/* Section 1: Contact Details */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-light-text dark:text-[#F1F4F8] mb-1.5">
                        Full Legal Name <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="e.g. Sipho Nkosi"
                        className={`w-full px-4 py-3 rounded-xl input-balanced text-xs ${
                          errors.fullName ? 'border-red-500' : ''
                        }`}
                      />
                      {errors.fullName && <p className="mt-1 text-[11px] text-red-500">{errors.fullName}</p>}
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-light-text dark:text-[#F1F4F8] mb-1.5">
                        Email Address <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="e.g. sipho@consultancy.co.za"
                        className={`w-full px-4 py-3 rounded-xl input-balanced text-xs ${
                          errors.email ? 'border-red-500' : ''
                        }`}
                      />
                      {errors.email && <p className="mt-1 text-[11px] text-red-500">{errors.email}</p>}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-light-text dark:text-[#F1F4F8] mb-1.5">
                        Phone / WhatsApp Number <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="tel"
                        required
                        value={whatsapp}
                        onChange={(e) => setWhatsapp(e.target.value)}
                        placeholder="e.g. +27 82 123 4567"
                        className={`w-full px-4 py-3 rounded-xl input-balanced text-xs ${
                          errors.whatsapp ? 'border-red-500' : ''
                        }`}
                      />
                      {errors.whatsapp && <p className="mt-1 text-[11px] text-red-500">{errors.whatsapp}</p>}
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-light-text dark:text-[#F1F4F8] mb-1.5">
                        Business / Agency Name <span className="text-light-text-muted dark:text-[#7F91A8] font-normal">(Optional)</span>
                      </label>
                      <input
                        type="text"
                        value={businessName}
                        onChange={(e) => setBusinessName(e.target.value)}
                        placeholder="e.g. Apex Strategic Media"
                        className="w-full px-4 py-3 rounded-xl input-balanced text-xs"
                      />
                    </div>
                  </div>

                  {/* Section 2: Promotional Channels */}
                  <div className="pt-2">
                    <label className="block text-xs font-medium text-light-text dark:text-[#F1F4F8] mb-1.5">
                      Primary Promotional Platform / Method <span className="text-red-500">*</span>
                    </label>
                    <select
                      value={promotionalPlatform}
                      onChange={(e) => setPromotionalPlatform(e.target.value)}
                      className={`w-full px-4 py-3 rounded-xl input-balanced text-xs ${
                        errors.promotionalPlatform ? 'border-red-500' : ''
                      }`}
                    >
                      <option value="" className="dark:bg-[#172438]">Select promotional channel...</option>
                      {PROMOTIONAL_PLATFORMS.map((plat) => (
                        <option key={plat} value={plat} className="dark:bg-[#172438] dark:text-[#F1F4F8]">
                          {plat}
                        </option>
                      ))}
                    </select>
                    {errors.promotionalPlatform && (
                      <p className="mt-1 text-[11px] text-red-500">{errors.promotionalPlatform}</p>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-light-text dark:text-[#F1F4F8] mb-1.5">
                        Website, Portfolio, or Social Link <span className="text-light-text-muted dark:text-[#7F91A8] font-normal">(Optional)</span>
                      </label>
                      <input
                        type="url"
                        value={promotionalUrl}
                        onChange={(e) => setPromotionalUrl(e.target.value)}
                        placeholder="https://linkedin.com/in/... or your website"
                        className="w-full px-4 py-3 rounded-xl input-balanced text-xs"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-light-text dark:text-[#F1F4F8] mb-1.5">
                        Estimated Audience Reach <span className="text-light-text-muted dark:text-[#7F91A8] font-normal">(Optional)</span>
                      </label>
                      <select
                        value={audienceSize}
                        onChange={(e) => setAudienceSize(e.target.value)}
                        className="w-full px-4 py-3 rounded-xl input-balanced text-xs"
                      >
                        <option value="" className="dark:bg-[#172438]">Select audience size...</option>
                        {AUDIENCE_SIZES.map((size) => (
                          <option key={size} value={size} className="dark:bg-[#172438] dark:text-[#F1F4F8]">
                            {size}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-light-text dark:text-[#F1F4F8] mb-1.5">
                      Promotion Strategy & Target Audience <span className="text-light-text-muted dark:text-[#7F91A8] font-normal">(Optional)</span>
                    </label>
                    <textarea
                      rows={3}
                      value={promotionStrategy}
                      onChange={(e) => setPromotionStrategy(e.target.value)}
                      placeholder="Briefly describe how you plan to refer clients (e.g., advising startup founders, newsletter features, client onboarding handoffs)..."
                      className="w-full px-4 py-3 rounded-xl input-balanced text-xs resize-none"
                    />
                  </div>

                  {/* Section 3: Communication & Terms */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                    <div>
                      <label className="block text-xs font-medium text-light-text dark:text-[#F1F4F8] mb-1.5">
                        Preferred Contact Method
                      </label>
                      <div className="grid grid-cols-3 gap-2">
                        {(['Email', 'WhatsApp', 'Phone'] as const).map((method) => (
                          <button
                            key={method}
                            type="button"
                            onClick={() => setPreferredContactMethod(method)}
                            className={`min-h-[44px] py-2 px-3 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                              preferredContactMethod === method
                                ? 'bg-[#FF5A1F] text-[#101827] font-bold border-[#FF5A1F] shadow-xs'
                                : 'bg-light-surface dark:bg-[#0C1421] border-light-border dark:border-[#526984]/40 text-light-text-secondary dark:text-[#7F91A8] hover:text-light-text dark:hover:text-[#F1F4F8]'
                            }`}
                          >
                            {method}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Mandatory Terms Checkbox */}
                  <div className="pt-2">
                    <label className="flex items-start gap-3 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={termsAccepted}
                        onChange={(e) => setTermsAccepted(e.target.checked)}
                        className="mt-0.5 rounded border-light-border dark:border-[#526984]/40 text-[#35577D] dark:text-[#35577D] focus:ring-0 cursor-pointer"
                      />
                      <span className="text-xs text-light-text-secondary dark:text-[#AAB7C7] leading-relaxed">
                        I agree to the AVIO CLOUD Partner Network terms, including 20% commission on qualifying payments, 30-day attribution window, manual EFT payouts upon invoice reconciliation, and prohibition of self-referral.
                      </span>
                    </label>
                    {errors.terms && <p className="mt-1 text-[11px] text-red-500">{errors.terms}</p>}
                  </div>

                  <div className="pt-4">
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="btn-mirage-primary text-xs uppercase tracking-wider px-8 py-3.5 gap-2 cursor-pointer disabled:opacity-50"
                    >
                      {isSubmitting ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Submitting Application...</span>
                        </>
                      ) : (
                        <>
                          <span>Submit Partner Application</span>
                          <ArrowRight className="w-4 h-4" />
                        </>
                      )}
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        </section>

        {/* FAQ Section */}
        <section className="w-full max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-16 border-t border-light-border dark:border-[#526984]/30">
          <div className="text-center max-w-xl mx-auto mb-10">
            <h2 className="text-xs font-mono uppercase tracking-widest text-light-text-muted dark:text-[#7F91A8] font-bold">
              COMMON QUESTIONS
            </h2>
            <p className="text-2xl font-bold tracking-tight text-light-text dark:text-[#F1F4F8] mt-1">
              Frequently Asked Questions
            </p>
          </div>

          <div className="space-y-3">
            {FAQS.map((faq, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={faq.q}
                  className="rounded-2xl bg-light-surface dark:bg-[#172438]/80 border border-light-border dark:border-[#526984]/30 overflow-hidden transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full px-5 py-4 text-left flex items-center justify-between gap-4 font-semibold text-xs sm:text-sm text-light-text dark:text-[#F1F4F8] cursor-pointer"
                  >
                    <span>{faq.q}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-light-text-muted dark:text-[#7F91A8] transition-transform duration-200 shrink-0 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-4 text-xs sm:text-sm text-light-text-secondary dark:text-[#AAB7C7] leading-relaxed border-t border-light-border/50 dark:border-[#526984]/30 pt-3">
                      {faq.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </>
  );
}
