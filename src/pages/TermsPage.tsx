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

      <section className="pt-16 pb-16 sm:pt-20 sm:pb-20 lg:pt-24 lg:pb-24 bg-light-bg dark:bg-[#101827] text-light-text dark:text-[#F1F4F8] transition-colors">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-2.5 mb-6 pb-6 border-b border-light-border dark:border-[#526984]/30">
            <span className="text-xs font-semibold uppercase tracking-wider text-light-text-muted dark:text-[#7F91A8]">Terms of Service</span>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-light-text dark:text-[#F1F4F8]">
              Terms & Conditions
            </h1>
            <p className="text-xs text-light-text-secondary dark:text-[#AAB7C7]">
              Last updated: {lastUpdated} · Standard Service & Website Terms
            </p>
          </div>

          <div className="p-5 rounded-2xl bg-light-surface dark:bg-[#172438] border border-light-border dark:border-[#526984]/40 text-xs text-light-text-secondary dark:text-[#AAB7C7] mb-10 leading-relaxed shadow-xs">
            <strong className="text-light-text dark:text-[#F1F4F8]">Notice to Clients: </strong>
            These terms describe the general conditions applicable to AVIO CLOUD's web presence and baseline service engagements. Formal project agreements and signed proposals take precedence over general website terms.
          </div>

          <div className="flex flex-col gap-8 text-sm sm:text-base leading-relaxed text-light-text dark:text-[#F1F4F8]">
            <section className="flex flex-col gap-3">
              <h2 className="text-xl font-bold text-light-text dark:text-[#F1F4F8]">1. Services & Proposals</h2>
              <p className="text-light-text-secondary dark:text-[#AAB7C7]">
                AVIO CLOUD provides digital services encompassing website design, custom software development, and managed website hosting. All project timelines, precise deliverables, milestones, and project fees are confirmed in an individual written project proposal prior to commencement.
              </p>
              <p className="text-sm text-light-text-muted dark:text-[#7F91A8]">
                Advertised rates (e.g. Website Design from R7,000 once-off, Dashboards and Internal Platforms from R15,000 once-off) represent starting baselines. Final pricing reflects agreed scope, page count, and technical complexity.
              </p>
            </section>

            <section className="flex flex-col gap-3">
              <h2 className="text-xl font-bold text-light-text dark:text-[#F1F4F8]">2. Client Responsibilities & Content Supply</h2>
              <p className="text-light-text-secondary dark:text-[#AAB7C7]">
                Clients are responsible for supplying necessary business copy, branding assets, photographic materials, and access credentials in a timely manner. Project delivery schedules are contingent on prompt feedback and asset provision.
              </p>
              <p className="text-sm text-light-text-muted dark:text-[#7F91A8]">
                Clients warrant that any materials supplied to AVIO CLOUD do not infringe third-party copyright, intellectual property, or trade secrets.
              </p>
            </section>

            <section className="flex flex-col gap-3">
              <h2 className="text-xl font-bold text-light-text dark:text-[#F1F4F8]">3. Management & Support Terms</h2>
              <p className="text-light-text-secondary dark:text-[#AAB7C7]">
                Management services (Essential Hosting at R200/month, Active Upkeep at R1,000/month, Systems Management starting from R5,000/month) are billed on a recurring monthly basis. Service includes environment management and support within the agreed scope confirmed during onboarding.
              </p>
              <ul className="list-disc pl-6 space-y-1 text-sm text-light-text-secondary dark:text-[#AAB7C7]">
                <li>
                  <strong className="text-light-text dark:text-[#F1F4F8]">Essential Hosting (R200/month):</strong> Website environment management, SSL configuration where supported, agreed backup arrangements, and baseline technical support.
                </li>
                <li>
                  <strong className="text-light-text dark:text-[#F1F4F8]">Active Upkeep (R1,000/month):</strong> All Essential hosting features plus regular monthly content assistance (refining website text, publishing updates, promotional copy support). Does not include unlimited development or advertising management.
                </li>
                <li>
                  <strong className="text-light-text dark:text-[#F1F4F8]">Third-Party Websites:</strong> Sites built by outside developers are subject to an initial technical compatibility audit before management transfer is agreed.
                </li>
              </ul>
            </section>

            <section className="flex flex-col gap-3">
              <h2 className="text-xl font-bold text-light-text dark:text-[#F1F4F8]">4. Intellectual Property</h2>
              <p className="text-light-text-secondary dark:text-[#AAB7C7]">
                Upon final payment for design and custom development projects, ownership of the bespoke website deliverables transfers to the client, subject to the licensing of any underlying open-source libraries or third-party frameworks utilized.
              </p>
            </section>

            <section className="flex flex-col gap-3">
              <h2 className="text-xl font-bold text-light-text dark:text-[#F1F4F8]">5. Limitation of Liability</h2>
              <p className="text-light-text-secondary dark:text-[#AAB7C7]">
                AVIO CLOUD works diligently to follow web standards and security best practices. However, to the maximum extent permitted by applicable South African law, AVIO CLOUD shall not be liable for indirect, incidental, or consequential damages resulting from downtime, network failures, or third-party provider outages.
              </p>
            </section>

            <section className="flex flex-col gap-3">
              <h2 className="text-xl font-bold text-light-text dark:text-[#F1F4F8]">6. Governing Law</h2>
              <p className="text-light-text-secondary dark:text-[#AAB7C7]">
                These terms and any disputes arising in connection with services shall be governed by and construed in accordance with the laws of the Republic of South Africa.
              </p>
            </section>

            <section className="flex flex-col gap-3">
              <h2 className="text-xl font-bold text-light-text dark:text-[#F1F4F8]">7. Questions & Formal Agreements</h2>
              <p className="text-light-text-secondary dark:text-[#AAB7C7]">
                For questions regarding project proposals or master service agreements, please submit an enquiry through our{' '}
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
