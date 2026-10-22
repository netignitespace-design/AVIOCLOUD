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

      <section className="pt-16 pb-20 lg:pt-24 lg:pb-28 bg-[#FAFAFA] dark:bg-[#0A0A0A] text-[#171717] dark:text-[#F5F5F5] transition-colors">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-3 mb-10 pb-8 border-b border-[#E5E5E5] dark:border-[#262626]">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#737373] dark:text-[#8E8E8E]">Legal Notice</span>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#0A0A0A] dark:text-[#FFFFFF]">
              Privacy Policy
            </h1>
            <p className="text-xs text-[#737373] dark:text-[#8E8E8E]">
              Last updated: {lastUpdated} · Standard Web & Enquiry Policy
            </p>
          </div>

          <div className="p-4 rounded-xl bg-[#FFFFFF] dark:bg-[#141414] border border-[#E5E5E5] dark:border-[#262626] text-xs text-[#525252] dark:text-[#A3A3A3] mb-10 leading-relaxed shadow-xs">
            <strong className="text-[#0A0A0A] dark:text-[#FFFFFF]">Notice to Visitors: </strong>
            This policy outlines AVIO CLOUD's current data practices regarding online enquiries. It has not been formally audited by external legal counsel and contains identified sections to be customized once specific company registration and physical office details are finalized.
          </div>

          <div className="flex flex-col gap-8 text-sm sm:text-base leading-relaxed text-[#404040] dark:text-[#D4D4D4]">
            <section className="flex flex-col gap-3">
              <h2 className="text-xl font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">1. Information Collected Through This Website</h2>
              <p>
                When you submit an enquiry through the AVIO CLOUD contact form, we collect the details you voluntarily provide:
              </p>
              <ul className="list-disc pl-6 space-y-1 text-sm text-[#525252] dark:text-[#A3A3A3]">
                <li>Your full name</li>
                <li>Your business or company name (if provided)</li>
                <li>Your email address</li>
                <li>Your phone or WhatsApp number (if provided)</li>
                <li>Your selected service area (Website Design, Custom Development, Managed Hosting, etc.)</li>
                <li>Your approximate project budget range (if provided)</li>
                <li>Your project description and requirements</li>
                <li>Your preferred contact channel</li>
              </ul>
              <p className="text-sm">
                We do not collect payment details, credit card numbers, or sensitive personal identity numbers through public website forms.
              </p>
            </section>

            <section className="flex flex-col gap-3">
              <h2 className="text-xl font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">2. How We Use Submitted Information</h2>
              <p>The information submitted via our forms is used solely to:</p>
              <ul className="list-disc pl-6 space-y-1 text-sm text-[#525252] dark:text-[#A3A3A3]">
                <li>Evaluate your project requirements and scope</li>
                <li>Prepare and send project proposals, estimates, and quotations</li>
                <li>Contact you regarding your specific enquiry via your requested contact method</li>
                <li>Coordinate ongoing website design, development, or hosting service delivery if engaged</li>
              </ul>
              <p className="text-sm">
                We do not sell, rent, or trade your contact information to third-party advertisers or data brokers.
              </p>
            </section>

            <section className="flex flex-col gap-3">
              <h2 className="text-xl font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">3. Third-Party Service Providers</h2>
              <p>
                In operating our website and processing incoming messages, we may utilize reputable infrastructure providers (such as cloud hosting platforms, DNS providers, and transactional email routing services like Resend or SMTP relays). These services process data in accordance with their standard data protection commitments.
              </p>
            </section>

            <section className="flex flex-col gap-3">
              <h2 className="text-xl font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">4. Data Retention & Protection</h2>
              <p>
                We retain enquiry records for as long as necessary to fulfill project evaluation, administrative correspondence, and contractual delivery. Reasonable security practices are applied to prevent unauthorized access or disclosure of correspondence.
              </p>
            </section>

            <section className="flex flex-col gap-3">
              <h2 className="text-xl font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">5. Business Entity Details & Legal Review (Pending Confirmation)</h2>
              <div className="p-4 rounded-xl bg-[#FFFFFF] dark:bg-[#141414] border border-[#E5E5E5] dark:border-[#262626] text-xs font-mono text-[#525252] dark:text-[#A3A3A3] space-y-1">
                <div className="text-[#0A0A0A] dark:text-[#FFFFFF]">[CONFIRMATION REQUIRED PRIOR TO FINAL LAUNCH]</div>
                <div>Company Name: AVIO CLOUD</div>
                <div>Jurisdiction: Republic of South Africa</div>
                <div>Company Registration: [To be added upon verification]</div>
                <div>Physical Address: [To be added upon verification]</div>
              </div>
            </section>

            <section className="flex flex-col gap-3">
              <h2 className="text-xl font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">6. Contact Regarding Privacy Inquiries</h2>
              <p>
                If you have questions regarding your submitted details, wish to update your information, or request deletion of an enquiry record, please contact us via our{' '}
                <Link href="/contact" className="text-[#0A0A0A] dark:text-[#FFFFFF] underline hover:text-[#525252] dark:hover:text-[#A3A3A3] font-medium">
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
