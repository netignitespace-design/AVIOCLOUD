import React from 'react';
import { SEOHead } from '../components/SEOHead';
import { Link } from '../router/RouterContext';

export function PrivacyPolicyPage() {
  const lastUpdated = 'October 2026';

  return (
    <>
      <SEOHead
        title="Privacy Policy | AVIO CLOUD"
        description="Privacy policy and data handling practices for AVIO CLOUD website enquiries and services in South Africa."
        path="/privacy-policy"
      />

      <section className="pt-16 pb-16 sm:pt-20 sm:pb-20 lg:pt-24 lg:pb-24 bg-light-bg dark:bg-[#101827] text-light-text dark:text-[#F1F4F8] transition-colors">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-2.5 mb-6 pb-6 border-b border-light-border dark:border-[#526984]/30">
            <span className="text-xs font-semibold uppercase tracking-wider text-light-text-muted dark:text-[#7F91A8]">Legal Notice</span>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-light-text dark:text-[#F1F4F8]">
              Privacy Policy
            </h1>
            <p className="text-xs text-light-text-secondary dark:text-[#AAB7C7]">
              Last updated: {lastUpdated} · Standard Web & Enquiry Policy
            </p>
          </div>

          <div className="p-5 rounded-2xl bg-light-surface dark:bg-[#172438] border border-light-border dark:border-[#526984]/40 text-xs text-light-text-secondary dark:text-[#AAB7C7] mb-10 leading-relaxed shadow-xs">
            <strong className="text-light-text dark:text-[#F1F4F8]">Notice to Visitors: </strong>
            This policy outlines AVIO CLOUD's current data practices regarding online enquiries. It has not been formally audited by external legal counsel and contains identified sections to be customized once specific company registration and physical office details are finalized.
          </div>

          <div className="flex flex-col gap-8 text-sm sm:text-base leading-relaxed text-light-text dark:text-[#F1F4F8]">
            <section className="flex flex-col gap-3">
              <h2 className="text-xl font-bold text-light-text dark:text-[#F1F4F8]">1. Information Collected Through This Website</h2>
              <p className="text-light-text-secondary dark:text-[#AAB7C7]">
                When you submit an enquiry through the AVIO CLOUD contact form, we collect the details you voluntarily provide:
              </p>
              <ul className="list-disc pl-6 space-y-1 text-sm text-light-text-secondary dark:text-[#AAB7C7]">
                <li>Your full name</li>
                <li>Your business or company name (if provided)</li>
                <li>Your email address</li>
                <li>Your phone or WhatsApp number (if provided)</li>
                <li>Your selected service area (Website Design, Custom Development, Managed Hosting, etc.)</li>
                <li>Your approximate project budget range (if provided)</li>
                <li>Your project description and requirements</li>
                <li>Your preferred contact channel</li>
              </ul>
              <p className="text-sm text-light-text-secondary dark:text-[#AAB7C7]">
                We do not collect payment details, credit card numbers, or sensitive personal identity numbers through public website forms.
              </p>
            </section>

            <section className="flex flex-col gap-3">
              <h2 className="text-xl font-bold text-light-text dark:text-[#F1F4F8]">2. How We Use Submitted Information</h2>
              <p className="text-light-text-secondary dark:text-[#AAB7C7]">The information submitted via our forms is used solely to:</p>
              <ul className="list-disc pl-6 space-y-1 text-sm text-light-text-secondary dark:text-[#AAB7C7]">
                <li>Evaluate your project requirements and scope</li>
                <li>Prepare and send project proposals, estimates, and quotations</li>
                <li>Contact you regarding your specific enquiry via your requested contact method</li>
                <li>Coordinate ongoing website design, development, or hosting service delivery if engaged</li>
              </ul>
              <p className="text-sm text-light-text-secondary dark:text-[#AAB7C7]">
                We do not sell, rent, or trade your contact information to third-party advertisers or data brokers.
              </p>
            </section>

            <section className="flex flex-col gap-3">
              <h2 className="text-xl font-bold text-light-text dark:text-[#F1F4F8]">3. Third-Party Service Providers</h2>
              <p className="text-light-text-secondary dark:text-[#AAB7C7]">
                In operating our website and processing incoming messages, we may utilize reputable infrastructure providers (such as cloud hosting platforms, DNS providers, and transactional email routing services like Resend or SMTP relays). These services process data in accordance with their standard data protection commitments.
              </p>
            </section>

            <section className="flex flex-col gap-3">
              <h2 className="text-xl font-bold text-light-text dark:text-[#F1F4F8]">4. Data Retention & Protection</h2>
              <p className="text-light-text-secondary dark:text-[#AAB7C7]">
                We retain enquiry records for as long as necessary to fulfill project evaluation, administrative correspondence, and contractual delivery. Reasonable security practices are applied to prevent unauthorized access or disclosure of correspondence.
              </p>
            </section>

            <section className="flex flex-col gap-3">
              <h2 className="text-xl font-bold text-light-text dark:text-[#F1F4F8]">5. Business Entity Details & Legal Review (Pending Confirmation)</h2>
              <div className="p-4 rounded-xl bg-light-surface dark:bg-[#172438] border border-light-border dark:border-[#526984]/40 text-xs font-mono text-light-text-secondary dark:text-[#AAB7C7] space-y-1">
                <div className="text-light-text dark:text-[#F1F4F8] font-semibold">[CONFIRMATION REQUIRED PRIOR TO FINAL LAUNCH]</div>
                <div>Company Name: AVIO CLOUD</div>
                <div>Jurisdiction: Republic of South Africa</div>
                <div>Company Registration: [To be added upon verification]</div>
                <div>Physical Address: [To be added upon verification]</div>
              </div>
            </section>

            <section className="flex flex-col gap-3">
              <h2 className="text-xl font-bold text-light-text dark:text-[#F1F4F8]">6. Contact Regarding Privacy Inquiries</h2>
              <p className="text-light-text-secondary dark:text-[#AAB7C7]">
                If you have questions regarding your submitted details, wish to update your information, or request deletion of an enquiry record, please contact us via our{' '}
                <Link href="/contact" className="text-light-text dark:text-[#F1F4F8] underline hover:text-[#35577D] font-medium">
                  Contact page
                </Link>.
              </p>
            </section>
          </div>
        </div>
      </section>
    </>
  );
}
