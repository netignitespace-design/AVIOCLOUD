import React from 'react';
import { SEOHead } from '../components/SEOHead';
import { Link } from '../router/RouterContext';

export function TermsPage() {
  const lastUpdated = 'October 2026';

  return (
    <>
      <SEOHead
        title="Terms & Conditions | AVIO CLOUD"
        description="Terms of service and operational guidelines for AVIO CLOUD website design, custom development, and managed hosting services."
        path="/terms"
      />

      <section className="pt-16 pb-20 lg:pt-24 lg:pb-28 bg-[#FAFAFA] dark:bg-[#0A0A0A] text-[#171717] dark:text-[#F5F5F5] transition-colors">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-3 mb-10 pb-8 border-b border-[#E5E5E5] dark:border-[#262626]">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#737373] dark:text-[#8E8E8E]">Terms of Service</span>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#0A0A0A] dark:text-[#FFFFFF]">
              Terms & Conditions
            </h1>
            <p className="text-xs text-[#737373] dark:text-[#8E8E8E]">
              Last updated: {lastUpdated} · Standard Service & Website Terms
            </p>
          </div>

          <div className="p-4 rounded-xl bg-[#FFFFFF] dark:bg-[#141414] border border-[#E5E5E5] dark:border-[#262626] text-xs text-[#525252] dark:text-[#A3A3A3] mb-10 leading-relaxed shadow-xs">
            <strong className="text-[#0A0A0A] dark:text-[#FFFFFF]">Notice to Clients: </strong>
            These terms describe the general conditions applicable to AVIO CLOUD's web presence and baseline service engagements. Formal project agreements and signed proposals take precedence over general website terms.
          </div>

          <div className="flex flex-col gap-8 text-sm sm:text-base leading-relaxed text-[#404040] dark:text-[#D4D4D4]">
            <section className="flex flex-col gap-3">
              <h2 className="text-xl font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">1. Services & Proposals</h2>
              <p>
                AVIO CLOUD provides digital services encompassing website design, custom software development, and managed website hosting. All project timelines, precise deliverables, milestones, and project fees are confirmed in an individual written project proposal prior to commencement.
              </p>
              <p className="text-sm text-[#737373] dark:text-[#8E8E8E]">
                Advertised rates (e.g. Website Design from R9,000 once-off, Custom Development from R15,000 once-off) represent starting baselines. Final pricing reflects agreed scope, page count, and technical complexity.
              </p>
            </section>

            <section className="flex flex-col gap-3">
              <h2 className="text-xl font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">2. Client Responsibilities & Content Supply</h2>
              <p>
                Clients are responsible for supplying necessary business copy, branding assets, photographic materials, and access credentials in a timely manner. Project delivery schedules are contingent on prompt feedback and asset provision.
              </p>
              <p className="text-sm text-[#737373] dark:text-[#8E8E8E]">
                Clients warrant that any materials supplied to AVIO CLOUD do not infringe third-party copyright, intellectual property, or trade secrets.
              </p>
            </section>

            <section className="flex flex-col gap-3">
              <h2 className="text-xl font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">3. Managed Hosting Terms</h2>
              <p>
                Managed hosting services (Essential at R200/month, Plus at R500/month) are billed on a recurring monthly basis. Service includes environment management and support within the agreed scope confirmed during onboarding.
              </p>
              <ul className="list-disc pl-6 space-y-1 text-sm text-[#525252] dark:text-[#A3A3A3]">
                <li>
                  <strong className="text-[#0A0A0A] dark:text-[#FFFFFF]">Essential (R200/month):</strong> Website environment management, SSL configuration where supported, agreed backup arrangements, and basic technical support.
                </li>
                <li>
                  <strong className="text-[#0A0A0A] dark:text-[#FFFFFF]">Plus (R500/month):</strong> All Essential hosting features plus agreed monthly content assistance (refining website text, publishing updates, promotional copy support). Does not include unlimited development or advertising management.
                </li>
                <li>
                  <strong className="text-[#0A0A0A] dark:text-[#FFFFFF]">Third-Party Websites:</strong> Sites built by outside developers are subject to an initial technical compatibility audit before hosting transfer is agreed.
                </li>
              </ul>
            </section>

            <section className="flex flex-col gap-3">
              <h2 className="text-xl font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">4. Intellectual Property</h2>
              <p>
                Upon final payment for design and custom development projects, ownership of the bespoke website deliverables transfers to the client, subject to the licensing of any underlying open-source libraries or third-party frameworks utilized.
              </p>
            </section>

            <section className="flex flex-col gap-3">
              <h2 className="text-xl font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">5. Limitation of Liability</h2>
              <p>
                AVIO CLOUD works diligently to follow web standards and security best practices. However, to the maximum extent permitted by applicable South African law, AVIO CLOUD shall not be liable for indirect, incidental, or consequential damages resulting from downtime, network failures, or third-party provider outages.
              </p>
            </section>

            <section className="flex flex-col gap-3">
              <h2 className="text-xl font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">6. Governing Law</h2>
              <p>
                These terms and any disputes arising in connection with services shall be governed by and construed in accordance with the laws of the Republic of South Africa.
              </p>
            </section>

            <section className="flex flex-col gap-3">
              <h2 className="text-xl font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">7. Questions & Formal Agreements</h2>
              <p>
                For questions regarding project proposals or master service agreements, please submit an enquiry through our{' '}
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
