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
  Sparkles,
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

      <div className="w-full flex flex-col items-center">
        {/* Hero Section */}
        <section className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-16 sm:pt-24 pb-12 sm:pb-16 text-center">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-semibold uppercase tracking-wider mb-6">
            <Sparkles className="w-3.5 h-3.5" />
            <span>AVIO CLOUD Partner Network</span>
          </div>

          <h1 className="text-3xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-[#171717] dark:text-[#F5F5F5] max-w-4xl mx-auto leading-tight">
            Recommend Premium Digital Services. <br className="hidden sm:inline" />
            <span className="bg-gradient-to-r from-emerald-600 via-teal-500 to-cyan-600 dark:from-emerald-400 dark:via-teal-300 dark:to-cyan-400 bg-clip-text text-transparent">
              Earn 20% Commission.
            </span>
          </h1>

          <p className="mt-5 text-base sm:text-lg text-[#666666] dark:text-[#A3A3A3] max-w-2xl mx-auto leading-relaxed">
            Partner with South Africa’s minimalist digital agency. Introduce clients who need world-class bespoke web design and managed cloud hosting, and receive transparent recurring EFT payouts.
          </p>

          {/* Quick Metrics Bar */}
          <div className="mt-10 max-w-3xl mx-auto grid grid-cols-2 md:grid-cols-4 gap-4 p-4 rounded-2xl bg-[#FAFAFA] dark:bg-[#141414] border border-[#E2E2E2] dark:border-[#303030] shadow-xs">
            <div className="flex flex-col items-center justify-center p-3">
              <span className="text-2xl sm:text-3xl font-black text-[#171717] dark:text-[#F5F5F5]">20%</span>
              <span className="text-[11px] font-mono uppercase tracking-wider text-[#858585] dark:text-[#737373] mt-1">
                Commission Rate
              </span>
            </div>
            <div className="flex flex-col items-center justify-center p-3 border-l border-[#E2E2E2] dark:border-[#303030]">
              <span className="text-2xl sm:text-3xl font-black text-[#171717] dark:text-[#F5F5F5]">30 Days</span>
              <span className="text-[11px] font-mono uppercase tracking-wider text-[#858585] dark:text-[#737373] mt-1">
                Attribution Window
              </span>
            </div>
            <div className="flex flex-col items-center justify-center p-3 border-t md:border-t-0 md:border-l border-[#E2E2E2] dark:border-[#303030]">
              <span className="text-2xl sm:text-3xl font-black text-[#171717] dark:text-[#F5F5F5]">Direct EFT</span>
              <span className="text-[11px] font-mono uppercase tracking-wider text-[#858585] dark:text-[#737373] mt-1">
                Payout Method
              </span>
            </div>
            <div className="flex flex-col items-center justify-center p-3 border-t md:border-t-0 md:border-l border-[#E2E2E2] dark:border-[#303030]">
              <span className="text-2xl sm:text-3xl font-black text-[#171717] dark:text-[#F5F5F5]">Recurring</span>
              <span className="text-[11px] font-mono uppercase tracking-wider text-[#858585] dark:text-[#737373] mt-1">
                On Retainers
              </span>
            </div>
          </div>
        </section>

        {/* Benefits Grid */}
        <section className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 border-t border-[#E2E2E2] dark:border-[#303030]">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <h2 className="text-xs font-mono uppercase tracking-widest text-[#858585] dark:text-[#737373] font-bold">
              PROGRAMME ADVANTAGES
            </h2>
            <p className="text-2xl sm:text-3xl font-bold tracking-tight text-[#171717] dark:text-[#F5F5F5] mt-2">
              Engineered for High-Value Agency Partnerships
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Card 1 */}
            <div className="p-6 rounded-2xl bg-[#FFFFFF] dark:bg-[#141414] border border-[#E2E2E2] dark:border-[#303030] shadow-xs flex flex-col justify-between">
              <div>
                <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mb-4">
                  <Percent className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold text-[#171717] dark:text-[#F5F5F5]">
                  Initial & Recurring Income
                </h3>
                <p className="mt-2 text-xs sm:text-sm text-[#666666] dark:text-[#A3A3A3] leading-relaxed">
                  Earn 20% when a referred client commissions their website, and continue earning 20% every month as long as they maintain an active managed hosting care plan.
                </p>
              </div>
              <div className="mt-4 pt-4 border-t border-[#E2E2E2] dark:border-[#303030] text-[11px] font-mono text-[#858585] dark:text-[#737373]">
                Example: R15,000 project = R3,000 commission
              </div>
            </div>

            {/* Card 2 */}
            <div className="p-6 rounded-2xl bg-[#FFFFFF] dark:bg-[#141414] border border-[#E2E2E2] dark:border-[#303030] shadow-xs flex flex-col justify-between">
              <div>
                <div className="w-10 h-10 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center mb-4">
                  <Clock className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold text-[#171717] dark:text-[#F5F5F5]">
                  30-Day Attribution Window
                </h3>
                <p className="mt-2 text-xs sm:text-sm text-[#666666] dark:text-[#A3A3A3] leading-relaxed">
                  Client decisions take consideration. Our tracking engine preserves visitor attribution for 30 days. When an inquiry is submitted, that lead is locked to your profile.
                </p>
              </div>
              <div className="mt-4 pt-4 border-t border-[#E2E2E2] dark:border-[#303030] text-[11px] font-mono text-[#858585] dark:text-[#737373]">
                First-touch inquiry locking
              </div>
            </div>

            {/* Card 3 */}
            <div className="p-6 rounded-2xl bg-[#FFFFFF] dark:bg-[#141414] border border-[#E2E2E2] dark:border-[#303030] shadow-xs flex flex-col justify-between">
              <div>
                <div className="w-10 h-10 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center mb-4">
                  <CreditCard className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold text-[#171717] dark:text-[#F5F5F5]">
                  Direct South African EFT
                </h3>
                <p className="mt-2 text-xs sm:text-sm text-[#666666] dark:text-[#A3A3A3] leading-relaxed">
                  No complex point systems, third-party wallets, or hidden currency conversion fees. Payouts are made directly into your South African bank account with clear reconciliation references.
                </p>
              </div>
              <div className="mt-4 pt-4 border-t border-[#E2E2E2] dark:border-[#303030] text-[11px] font-mono text-[#858585] dark:text-[#737373]">
                Standard Bank, FNB, Nedbank, Capitec, etc.
              </div>
            </div>
          </div>
        </section>

        {/* Application Form Section */}
        <section id="apply" className="w-full max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="p-6 sm:p-10 rounded-3xl bg-[#FAFAFA] dark:bg-[#111111] border border-[#E2E2E2] dark:border-[#303030] shadow-sm">
            {submitSuccess ? (
              <div className="text-center py-10 flex flex-col items-center">
                <div className="w-16 h-16 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mb-5">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <h3 className="text-2xl font-bold text-[#171717] dark:text-[#F5F5F5]">
                  Application Submitted Successfully
                </h3>
                <p className="mt-3 text-sm text-[#666666] dark:text-[#A3A3A3] max-w-lg mx-auto leading-relaxed">
                  Thank you for applying to the AVIO CLOUD Partner Network. Your application has been logged with our operations team for manual review.
                </p>

                <div className="mt-6 p-4 rounded-xl bg-[#FFFFFF] dark:bg-[#1A1A1A] border border-[#E2E2E2] dark:border-[#303030] text-left max-w-md w-full text-xs space-y-2">
                  <div className="font-semibold text-[#171717] dark:text-[#F5F5F5]">Next Steps:</div>
                  <div className="text-[#666666] dark:text-[#A3A3A3]">
                    1. Our team reviews your promotional strategy and channel alignment within 24–48 business hours.
                  </div>
                  <div className="text-[#666666] dark:text-[#A3A3A3]">
                    2. Upon approval, you will receive an onboarding confirmation email with your dedicated referral link (<span className="font-mono text-[#171717] dark:text-[#F5F5F5]">AVIO-XXXXXX</span>).
                  </div>
                  <div className="text-[#666666] dark:text-[#A3A3A3]">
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
                  className="mt-8 px-5 py-2.5 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] hover:bg-[#303030] dark:hover:bg-[#E2E2E2] text-[#FFFFFF] dark:text-[#090909] text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer"
                >
                  Submit Another Application
                </button>
              </div>
            ) : (
              <div>
                <div className="mb-8">
                  <div className="inline-flex items-center gap-1.5 text-xs font-mono font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 mb-1">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Official Partner Application</span>
                  </div>
                  <h3 className="text-xl sm:text-2xl font-bold tracking-tight text-[#171717] dark:text-[#F5F5F5]">
                    Apply to the Affiliate Programme
                  </h3>
                  <p className="mt-1 text-xs sm:text-sm text-[#666666] dark:text-[#A3A3A3]">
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
                      <label className="block text-xs font-medium text-[#171717] dark:text-[#F5F5F5] mb-1.5">
                        Full Legal Name <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="e.g. Sipho Nkosi"
                        className={`w-full px-3.5 py-2.5 rounded-xl bg-[#FFFFFF] dark:bg-[#1A1A1A] border text-xs text-[#171717] dark:text-[#F5F5F5] placeholder-[#A3A3A3] focus:outline-none focus:ring-2 focus:ring-[#171717] dark:focus:ring-[#F5F5F5] transition-all ${
                          errors.fullName ? 'border-red-500' : 'border-[#E2E2E2] dark:border-[#303030]'
                        }`}
                      />
                      {errors.fullName && <p className="mt-1 text-[11px] text-red-500">{errors.fullName}</p>}
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#171717] dark:text-[#F5F5F5] mb-1.5">
                        Email Address <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="e.g. sipho@consultancy.co.za"
                        className={`w-full px-3.5 py-2.5 rounded-xl bg-[#FFFFFF] dark:bg-[#1A1A1A] border text-xs text-[#171717] dark:text-[#F5F5F5] placeholder-[#A3A3A3] focus:outline-none focus:ring-2 focus:ring-[#171717] dark:focus:ring-[#F5F5F5] transition-all ${
                          errors.email ? 'border-red-500' : 'border-[#E2E2E2] dark:border-[#303030]'
                        }`}
                      />
                      {errors.email && <p className="mt-1 text-[11px] text-red-500">{errors.email}</p>}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[#171717] dark:text-[#F5F5F5] mb-1.5">
                        Phone / WhatsApp Number <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="tel"
                        required
                        value={whatsapp}
                        onChange={(e) => setWhatsapp(e.target.value)}
                        placeholder="e.g. +27 82 123 4567"
                        className={`w-full px-3.5 py-2.5 rounded-xl bg-[#FFFFFF] dark:bg-[#1A1A1A] border text-xs text-[#171717] dark:text-[#F5F5F5] placeholder-[#A3A3A3] focus:outline-none focus:ring-2 focus:ring-[#171717] dark:focus:ring-[#F5F5F5] transition-all ${
                          errors.whatsapp ? 'border-red-500' : 'border-[#E2E2E2] dark:border-[#303030]'
                        }`}
                      />
                      {errors.whatsapp && <p className="mt-1 text-[11px] text-red-500">{errors.whatsapp}</p>}
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#171717] dark:text-[#F5F5F5] mb-1.5">
                        Business / Agency Name <span className="text-[#858585] dark:text-[#737373] font-normal">(Optional)</span>
                      </label>
                      <input
                        type="text"
                        value={businessName}
                        onChange={(e) => setBusinessName(e.target.value)}
                        placeholder="e.g. Apex Strategic Media"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#FFFFFF] dark:bg-[#1A1A1A] border border-[#E2E2E2] dark:border-[#303030] text-xs text-[#171717] dark:text-[#F5F5F5] placeholder-[#A3A3A3] focus:outline-none focus:ring-2 focus:ring-[#171717] dark:focus:ring-[#F5F5F5] transition-all"
                      />
                    </div>
                  </div>

                  {/* Section 2: Promotional Channels */}
                  <div className="pt-2">
                    <label className="block text-xs font-medium text-[#171717] dark:text-[#F5F5F5] mb-1.5">
                      Primary Promotional Platform / Method <span className="text-red-500">*</span>
                    </label>
                    <select
                      value={promotionalPlatform}
                      onChange={(e) => setPromotionalPlatform(e.target.value)}
                      className={`w-full px-3.5 py-2.5 rounded-xl bg-[#FFFFFF] dark:bg-[#1A1A1A] border text-xs text-[#171717] dark:text-[#F5F5F5] focus:outline-none focus:ring-2 focus:ring-[#171717] dark:focus:ring-[#F5F5F5] transition-all ${
                        errors.promotionalPlatform ? 'border-red-500' : 'border-[#E2E2E2] dark:border-[#303030]'
                      }`}
                    >
                      <option value="">Select promotional channel...</option>
                      {PROMOTIONAL_PLATFORMS.map((plat) => (
                        <option key={plat} value={plat}>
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
                      <label className="block text-xs font-medium text-[#171717] dark:text-[#F5F5F5] mb-1.5">
                        Website, Portfolio, or Social Link <span className="text-[#858585] dark:text-[#737373] font-normal">(Optional)</span>
                      </label>
                      <input
                        type="url"
                        value={promotionalUrl}
                        onChange={(e) => setPromotionalUrl(e.target.value)}
                        placeholder="https://linkedin.com/in/... or your website"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#FFFFFF] dark:bg-[#1A1A1A] border border-[#E2E2E2] dark:border-[#303030] text-xs text-[#171717] dark:text-[#F5F5F5] placeholder-[#A3A3A3] focus:outline-none focus:ring-2 focus:ring-[#171717] dark:focus:ring-[#F5F5F5] transition-all"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#171717] dark:text-[#F5F5F5] mb-1.5">
                        Estimated Audience Reach <span className="text-[#858585] dark:text-[#737373] font-normal">(Optional)</span>
                      </label>
                      <select
                        value={audienceSize}
                        onChange={(e) => setAudienceSize(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#FFFFFF] dark:bg-[#1A1A1A] border border-[#E2E2E2] dark:border-[#303030] text-xs text-[#171717] dark:text-[#F5F5F5] focus:outline-none focus:ring-2 focus:ring-[#171717] dark:focus:ring-[#F5F5F5] transition-all"
                      >
                        <option value="">Select audience size...</option>
                        {AUDIENCE_SIZES.map((size) => (
                          <option key={size} value={size}>
                            {size}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#171717] dark:text-[#F5F5F5] mb-1.5">
                      Promotion Strategy & Target Audience <span className="text-[#858585] dark:text-[#737373] font-normal">(Optional)</span>
                    </label>
                    <textarea
                      rows={3}
                      value={promotionStrategy}
                      onChange={(e) => setPromotionStrategy(e.target.value)}
                      placeholder="Briefly describe how you plan to refer clients (e.g., advising startup founders, newsletter features, client onboarding handoffs)..."
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#FFFFFF] dark:bg-[#1A1A1A] border border-[#E2E2E2] dark:border-[#303030] text-xs text-[#171717] dark:text-[#F5F5F5] placeholder-[#A3A3A3] focus:outline-none focus:ring-2 focus:ring-[#171717] dark:focus:ring-[#F5F5F5] transition-all"
                    />
                  </div>

                  {/* Section 3: Communication & Terms */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                    <div>
                      <label className="block text-xs font-medium text-[#171717] dark:text-[#F5F5F5] mb-1.5">
                        Preferred Contact Method
                      </label>
                      <div className="grid grid-cols-3 gap-2">
                        {(['Email', 'WhatsApp', 'Phone'] as const).map((method) => (
                          <button
                            key={method}
                            type="button"
                            onClick={() => setPreferredContactMethod(method)}
                            className={`py-2 px-3 rounded-xl border text-xs font-medium transition-all ${
                              preferredContactMethod === method
                                ? 'bg-[#171717] text-white dark:bg-[#F5F5F5] dark:text-[#090909] border-[#171717] dark:border-[#F5F5F5]'
                                : 'bg-[#FFFFFF] dark:bg-[#1A1A1A] border-[#E2E2E2] dark:border-[#303030] text-[#666666] dark:text-[#A3A3A3] hover:border-[#858585]'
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
                        className="mt-0.5 rounded border-[#E2E2E2] dark:border-[#303030] text-[#171717] dark:text-[#F5F5F5] focus:ring-0 cursor-pointer"
                      />
                      <span className="text-xs text-[#666666] dark:text-[#A3A3A3] leading-relaxed">
                        I agree to the AVIO CLOUD Partner Network terms, including 20% commission on qualifying payments, 30-day attribution window, manual EFT payouts upon invoice reconciliation, and prohibition of self-referral.
                      </span>
                    </label>
                    {errors.terms && <p className="mt-1 text-[11px] text-red-500">{errors.terms}</p>}
                  </div>

                  <div className="pt-4">
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] hover:bg-[#303030] dark:hover:bg-[#E2E2E2] text-[#FFFFFF] dark:text-[#090909] text-xs font-bold uppercase tracking-wider transition-all shadow-sm cursor-pointer disabled:opacity-50"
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
        <section className="w-full max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 border-t border-[#E2E2E2] dark:border-[#303030]">
          <div className="text-center max-w-xl mx-auto mb-10">
            <h2 className="text-xs font-mono uppercase tracking-widest text-[#858585] dark:text-[#737373] font-bold">
              COMMON QUESTIONS
            </h2>
            <p className="text-2xl font-bold tracking-tight text-[#171717] dark:text-[#F5F5F5] mt-1">
              Frequently Asked Questions
            </p>
          </div>

          <div className="space-y-3">
            {FAQS.map((faq, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={faq.q}
                  className="rounded-2xl bg-[#FAFAFA] dark:bg-[#141414] border border-[#E2E2E2] dark:border-[#303030] overflow-hidden transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full px-5 py-4 text-left flex items-center justify-between gap-4 font-semibold text-xs sm:text-sm text-[#171717] dark:text-[#F5F5F5] cursor-pointer"
                  >
                    <span>{faq.q}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-[#858585] transition-transform duration-200 shrink-0 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-4 text-xs sm:text-sm text-[#666666] dark:text-[#A3A3A3] leading-relaxed border-t border-[#E2E2E2]/50 dark:border-[#303030]/50 pt-3">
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
