import React, { useState, useEffect } from 'react';
import { Link } from '../router/RouterContext';
import { SEOHead } from '../components/SEOHead';
import { Monitor, LayoutDashboard, Code2, ArrowRight, ArrowDown } from 'lucide-react';
import { DesignInquiryModal } from '../components/DesignInquiryModal';

export function WebsiteDesignPage() {
  const [isInquiryModalOpen, setIsInquiryModalOpen] = useState(false);
  const [selectedModalService, setSelectedModalService] = useState('Website Design');

  const handleOpenInquiry = (service: string) => {
    setSelectedModalService(service);
    setIsInquiryModalOpen(true);
  };

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const serviceParam = params.get('service') || params.get('inquire');
      if (serviceParam) {
        handleOpenInquiry(serviceParam);
      }
    }
  }, []);

  const handleScrollToServices = (e: React.MouseEvent) => {
    e.preventDefault();
    const element = document.getElementById('services');
    if (element) {
      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      element.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth' });
    }
  };

  return (
    <>
      <SEOHead
        title="Website Design & Custom Development | AVIO CLOUD"
        description="Whether you're establishing your online presence, streamlining your operations, or building something entirely new, let's find the right solution to move your business forward."
        path="/website-design"
      />

      {/* Section One: Hero */}
      <section className="pt-24 pb-12 sm:pt-28 sm:pb-16 lg:pt-32 lg:pb-20 bg-gradient-to-b from-[#F4F6F9] to-[#FFFFFF] dark:from-[#101827] dark:via-[#141E30] dark:to-[#0C1421] border-b border-[#D6DEE8] dark:border-[#526984]/30 text-[#172438] dark:text-[#F1F4F8] transition-colors duration-250 relative overflow-hidden">
        {/* Ambient radial glow */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[300px] bg-[#35577D]/12 dark:bg-[#35577D]/20 rounded-full blur-[100px] pointer-events-none -z-0" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          <div className="flex flex-col items-center text-center gap-4 sm:gap-5 max-w-3xl mx-auto">
            {/* Eyebrow */}
            <span className="text-xs font-mono font-medium text-[#526174] dark:text-[#7F91A8] tracking-wider uppercase">
              YOUR NEXT STEP STARTS HERE
            </span>

            {/* Headline */}
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-[#172438] dark:text-[#F1F4F8] leading-[1.08] text-balance">
              You have the vision. Let's build it.
            </h1>

            {/* Description */}
            <p className="text-base sm:text-lg text-[#526174] dark:text-[#AAB7C7] leading-relaxed max-w-2xl text-balance">
              Whether you're establishing your online presence, streamlining your operations, or building something entirely new, let's find the right solution to move your business forward.
            </p>

            {/* Primary CTA */}
            <div className="pt-2">
              <a
                href="#services"
                onClick={handleScrollToServices}
                className="btn-mirage-primary text-xs uppercase tracking-wider gap-2 px-8 py-3.5"
              >
                <span>Let's get started</span>
                <ArrowDown className="w-4 h-4 text-current transition-transform duration-200 group-hover:translate-y-0.5" />
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Section Two: Services & Starting Prices */}
      <section
        id="services"
        className="py-16 sm:py-20 lg:py-24 bg-[#FFFFFF] dark:bg-[#101827] border-b border-[#D6DEE8] dark:border-[#526984]/30 text-[#172438] dark:text-[#F1F4F8] transition-colors duration-250 scroll-mt-24"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* Section Header */}
          <div className="flex flex-col items-center text-center gap-3 max-w-2xl mx-auto mb-14">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#526174] dark:text-[#7F91A8]">
              Services & Starting Prices
            </span>
            <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-[#172438] dark:text-[#F1F4F8]">
              Clear options for every stage.
            </h2>
            <p className="text-base sm:text-lg text-[#526174] dark:text-[#AAB7C7] leading-relaxed text-balance">
              Transparent starting prices and flexible custom solutions tailored to your operational goals.
            </p>
          </div>

          {/* Three Cards Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-stretch">
            {/* Card One: Website Design */}
            <div
              onClick={() => handleOpenInquiry('Website Design')}
              className="flex flex-col justify-between p-8 sm:p-10 rounded-3xl bg-[#F4F6F9] dark:bg-[#172438]/80 border border-[#D6DEE8] dark:border-[#526984]/30 hover:border-[#35577D] dark:hover:border-[#35577D] transition-all duration-200 shadow-xs cursor-pointer group"
            >
              <div className="flex flex-col gap-6">
                {/* Icon & Label */}
                <div className="w-12 h-12 rounded-2xl bg-[#FFFFFF] dark:bg-[#1B2A40] border border-[#D6DEE8] dark:border-[#526984]/40 flex items-center justify-center text-[#172438] dark:text-[#F1F4F8] shadow-2xs group-hover:scale-105 transition-transform">
                  <Monitor className="w-6 h-6" />
                </div>

                <div>
                  <h3 className="text-2xl font-bold text-[#172438] dark:text-[#F1F4F8] mb-3">
                    Website Design
                  </h3>
                  <p className="text-sm text-[#526174] dark:text-[#AAB7C7] leading-relaxed">
                    Professional, modern websites designed to showcase your business, communicate your services, and give your customers a better online experience.
                  </p>
                </div>

                {/* Price Display */}
                <div className="py-4 border-y border-[#D6DEE8] dark:border-[#526984]/30">
                  <span className="text-xs text-[#758397] dark:text-[#7F91A8] uppercase tracking-wider font-mono block">
                    Starting Price
                  </span>
                  <div className="flex items-baseline gap-2 mt-1">
                    <span className="text-3xl font-extrabold text-[#172438] dark:text-[#F1F4F8] tabular-nums">
                      From R7,000
                    </span>
                    <span className="text-xs text-[#758397] dark:text-[#7F91A8] uppercase tracking-wider font-mono">
                      once-off
                    </span>
                  </div>
                </div>

                {/* Best Suited For */}
                <div>
                  <span className="text-xs font-semibold text-[#172438] dark:text-[#F1F4F8] uppercase tracking-wider block mb-1">
                    Best suited for:
                  </span>
                  <p className="text-xs sm:text-sm text-[#526174] dark:text-[#AAB7C7] leading-relaxed">
                    Businesses that need a professional online presence.
                  </p>
                </div>
              </div>

              {/* Card CTA */}
              <div className="pt-8 mt-8 border-t border-[#D6DEE8] dark:border-[#526984]/30">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleOpenInquiry('Website Design');
                  }}
                  className="btn-mirage-secondary w-full text-center justify-center cursor-pointer"
                >
                  <span>Start a Website Project</span>
                  <ArrowRight className="w-4 h-4 text-current transition-transform duration-200 group-hover:translate-x-0.5" />
                </button>
              </div>
            </div>

            {/* Card Two: Dashboards & Internal Platforms (Featured) */}
            <div
              onClick={() => handleOpenInquiry('Dashboards & Internal Platforms')}
              className="flex flex-col justify-between p-8 sm:p-10 rounded-3xl bg-[#FFFFFF] dark:bg-gradient-to-b dark:from-[#1B2A40] dark:to-[#141E30] border-2 border-[#35577D] dark:border-[#35577D]/80 hover:border-[#35577D] transition-all duration-200 shadow-xl dark:shadow-[#0C1421]/60 cursor-pointer group relative"
            >
              <div className="flex flex-col gap-6">
                {/* Icon & Label */}
                <div className="w-12 h-12 rounded-2xl bg-[#EDF1F5] dark:bg-[#223650] border border-[#D6DEE8] dark:border-[#526984]/50 flex items-center justify-center text-[#172438] dark:text-[#F1F4F8] shadow-2xs group-hover:scale-105 transition-transform">
                  <LayoutDashboard className="w-6 h-6" />
                </div>

                <div>
                  <h3 className="text-2xl font-bold text-[#172438] dark:text-[#F1F4F8] mb-3">
                    Dashboards & Internal Platforms
                  </h3>
                  <p className="text-sm text-[#526174] dark:text-[#AAB7C7] leading-relaxed">
                    Purpose-built digital tools that help businesses manage information, clients, workflows, and internal operations in one place.
                  </p>
                </div>

                {/* Price Display */}
                <div className="py-4 border-y border-[#D6DEE8] dark:border-[#526984]/30">
                  <span className="text-xs text-[#758397] dark:text-[#7F91A8] uppercase tracking-wider font-mono block">
                    Starting Price
                  </span>
                  <div className="flex items-baseline gap-2 mt-1">
                    <span className="text-3xl font-extrabold text-[#172438] dark:text-[#F1F4F8] tabular-nums">
                      From R15,000
                    </span>
                    <span className="text-xs text-[#758397] dark:text-[#7F91A8] uppercase tracking-wider font-mono">
                      once-off
                    </span>
                  </div>
                </div>

                {/* Best Suited For */}
                <div>
                  <span className="text-xs font-semibold text-[#172438] dark:text-[#F1F4F8] uppercase tracking-wider block mb-1">
                    Best suited for:
                  </span>
                  <p className="text-xs sm:text-sm text-[#526174] dark:text-[#AAB7C7] leading-relaxed">
                    Businesses that need a private platform or internal system to improve how they work.
                  </p>
                </div>
              </div>

              {/* Card CTA */}
              <div className="pt-8 mt-8 border-t border-[#D6DEE8] dark:border-[#526984]/30">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleOpenInquiry('Dashboards & Internal Platforms');
                  }}
                  className="btn-mirage-primary w-full text-center justify-center cursor-pointer"
                >
                  <span>Discuss Your Platform</span>
                  <ArrowRight className="w-4 h-4 text-current transition-transform duration-200 group-hover:translate-x-0.5" />
                </button>
              </div>
            </div>

            {/* Card Three: Custom Development */}
            <div
              onClick={() => handleOpenInquiry('Custom Development')}
              className="flex flex-col justify-between p-8 sm:p-10 rounded-3xl bg-[#F4F6F9] dark:bg-[#172438]/80 border border-[#D6DEE8] dark:border-[#526984]/30 hover:border-[#35577D] dark:hover:border-[#35577D] transition-all duration-200 shadow-xs cursor-pointer group"
            >
              <div className="flex flex-col gap-6">
                {/* Icon & Label */}
                <div className="w-12 h-12 rounded-2xl bg-[#FFFFFF] dark:bg-[#1B2A40] border border-[#D6DEE8] dark:border-[#526984]/40 flex items-center justify-center text-[#172438] dark:text-[#F1F4F8] shadow-2xs group-hover:scale-105 transition-transform">
                  <Code2 className="w-6 h-6" />
                </div>

                <div>
                  <h3 className="text-2xl font-bold text-[#172438] dark:text-[#F1F4F8] mb-3">
                    Custom Development
                  </h3>
                  <p className="text-sm text-[#526174] dark:text-[#AAB7C7] leading-relaxed">
                    Custom-built digital solutions for specialised requirements, complex workflows, integrations, and functionality that goes beyond a standard website or internal platform.
                  </p>
                </div>

                {/* Price Display */}
                <div className="py-4 border-y border-[#D6DEE8] dark:border-[#526984]/30">
                  <span className="text-xs text-[#758397] dark:text-[#7F91A8] uppercase tracking-wider font-mono block">
                    Pricing
                  </span>
                  <div className="flex items-baseline gap-2 mt-1">
                    <span className="text-3xl font-extrabold text-[#172438] dark:text-[#F1F4F8]">
                      Custom Quote
                    </span>
                    <span className="text-xs text-[#758397] dark:text-[#7F91A8] uppercase tracking-wider font-mono">
                      tailored scope
                    </span>
                  </div>
                </div>

                {/* Best Suited For */}
                <div>
                  <span className="text-xs font-semibold text-[#172438] dark:text-[#F1F4F8] uppercase tracking-wider block mb-1">
                    Best suited for:
                  </span>
                  <p className="text-xs sm:text-sm text-[#526174] dark:text-[#AAB7C7] leading-relaxed">
                    Businesses with specific technical requirements or a unique project idea.
                  </p>
                </div>
              </div>

              {/* Card CTA */}
              <div className="pt-8 mt-8 border-t border-[#D6DEE8] dark:border-[#526984]/30">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleOpenInquiry('Custom Development');
                  }}
                  className="btn-mirage-secondary w-full text-center justify-center cursor-pointer"
                >
                  <span>Book a Discovery Call</span>
                  <ArrowRight className="w-4 h-4 text-current transition-transform duration-200 group-hover:translate-x-0.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Indicative Pricing Note */}
          <p className="mt-8 text-center text-xs sm:text-sm text-[#758397] dark:text-[#7F91A8] max-w-xl mx-auto">
            Starting prices are indicative. Final pricing depends on your project requirements and scope.
          </p>
        </div>
      </section>

      {/* Section Three: A Simple Process */}
      <section className="py-16 sm:py-20 lg:py-24 bg-[#EDF1F5] dark:bg-[#0C1421] border-b border-[#D6DEE8] dark:border-[#526984]/30 text-[#172438] dark:text-[#F1F4F8] transition-colors duration-250">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* Section Header */}
          <div className="flex flex-col items-center text-center gap-3 max-w-2xl mx-auto mb-14">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#526174] dark:text-[#7F91A8]">
              How We Work
            </span>
            <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-[#172438] dark:text-[#F1F4F8]">
              From idea to launch.
            </h2>
            <p className="text-base sm:text-lg text-[#526174] dark:text-[#AAB7C7] leading-relaxed text-balance">
              A straightforward process designed to keep your project clear and moving forward.
            </p>
          </div>

          {/* 3 Step Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8">
            {/* Step 01 */}
            <div className="p-8 rounded-2xl bg-[#FFFFFF] dark:bg-[#172438]/80 border border-[#D6DEE8] dark:border-[#526984]/30 hover:border-[#35577D] dark:hover:border-[#35577D] transition-all duration-200 shadow-xs flex flex-col gap-4">
              <span className="text-xs font-mono font-bold text-[#35577D] dark:text-[#7F91A8] tracking-wider uppercase">
                Step 01
              </span>
              <h3 className="text-xl font-bold text-[#172438] dark:text-[#F1F4F8]">
                Tell Us What You Need
              </h3>
              <p className="text-sm text-[#526174] dark:text-[#AAB7C7] leading-relaxed">
                Share your goals, requirements, and vision in a brief discovery conversation. We clarify scope, deliverables, and timelines upfront.
              </p>
            </div>

            {/* Step 02 */}
            <div className="p-8 rounded-2xl bg-[#FFFFFF] dark:bg-[#172438]/80 border border-[#D6DEE8] dark:border-[#526984]/30 hover:border-[#35577D] dark:hover:border-[#35577D] transition-all duration-200 shadow-xs flex flex-col gap-4">
              <span className="text-xs font-mono font-bold text-[#35577D] dark:text-[#7F91A8] tracking-wider uppercase">
                Step 02
              </span>
              <h3 className="text-xl font-bold text-[#172438] dark:text-[#F1F4F8]">
                We Plan & Build
              </h3>
              <p className="text-sm text-[#526174] dark:text-[#AAB7C7] leading-relaxed">
                We design clear user interfaces and engineer reliable, high-performance code with structured milestones and regular progress updates.
              </p>
            </div>

            {/* Step 03 */}
            <div className="p-8 rounded-2xl bg-[#FFFFFF] dark:bg-[#172438]/80 border border-[#D6DEE8] dark:border-[#526984]/30 hover:border-[#35577D] dark:hover:border-[#35577D] transition-all duration-200 shadow-xs flex flex-col gap-4">
              <span className="text-xs font-mono font-bold text-[#35577D] dark:text-[#7F91A8] tracking-wider uppercase">
                Step 03
              </span>
              <h3 className="text-xl font-bold text-[#172438] dark:text-[#F1F4F8]">
                Launch With Confidence
              </h3>
              <p className="text-sm text-[#526174] dark:text-[#AAB7C7] leading-relaxed">
                After thorough testing across devices and browsers, we launch your platform smoothly with full technical handover and support.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Section Four: Final CTA */}
      <section className="py-16 sm:py-20 lg:py-24 bg-gradient-to-b from-[#F4F6F9] to-[#FFFFFF] dark:from-[#101827] dark:to-[#0C1421] border-b border-[#D6DEE8] dark:border-[#526984]/30 text-[#172438] dark:text-[#F1F4F8] transition-colors duration-250">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center flex flex-col items-center gap-5">
          <span className="text-xs font-semibold uppercase tracking-wider text-[#526174] dark:text-[#7F91A8]">
            Get In Touch
          </span>
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-[#172438] dark:text-[#F1F4F8] leading-tight text-balance">
            Have a project in mind?
          </h2>
          <p className="text-base sm:text-lg text-[#526174] dark:text-[#AAB7C7] max-w-xl leading-relaxed text-balance">
            Tell us about your goals, timeline, and requirements. We will recommend the best approach and provide a clear quotation.
          </p>
          <div className="pt-2 flex flex-col sm:flex-row items-center gap-3">
            <button
              type="button"
              onClick={() => handleOpenInquiry('Website Design')}
              className="btn-mirage-primary text-xs uppercase tracking-wider gap-2 px-8 py-3.5"
            >
              <span>Start a Project</span>
              <ArrowRight className="w-4 h-4 text-current" />
            </button>
            <Link
              href="/contact"
              className="btn-mirage-outline text-xs uppercase tracking-wider px-8 py-3.5"
            >
              <span>General Inquiries</span>
            </Link>
          </div>
        </div>
      </section>

      {/* Design Services Inquiry Modal */}
      <DesignInquiryModal
        isOpen={isInquiryModalOpen}
        onClose={() => setIsInquiryModalOpen(false)}
        initialService={selectedModalService}
      />
    </>
  );
}
