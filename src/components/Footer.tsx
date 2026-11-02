import React from 'react';
import { Link } from '../router/RouterContext';
import { ThemeToggle } from './ThemeToggle';
import { ArrowUpRight } from 'lucide-react';

export function Footer() {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="w-full bg-[#FAFAFA] dark:bg-[#090909] border-t border-[#E2E2E2] dark:border-[#303030] text-[#666666] dark:text-[#A3A3A3] text-sm transition-colors duration-300">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-4 sm:pt-9 sm:pb-4 lg:pt-10 lg:pb-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
          {/* Brand Column */}
          <div className="md:col-span-5 flex flex-col gap-3">
            {/* Brand Wordmark header container aligned with column headings */}
            <div className="h-7 flex items-center">
              <Link
                href="/"
                className="flex items-center group whitespace-nowrap text-base sm:text-lg font-black tracking-tight text-[#171717] dark:text-[#F5F5F5] focus-visible:ring-2 focus-visible:ring-[#171717] dark:focus-visible:ring-[#F5F5F5] rounded-md"
                aria-label="AVIOCLOUD Home"
              >
                <span className="tracking-tight hover:text-[#666666] dark:hover:text-[#A3A3A3] transition-colors">
                  AVIOCLOUD
                </span>
              </Link>
            </div>
            <p className="text-xs sm:text-sm leading-relaxed text-[#666666] dark:text-[#A3A3A3] max-w-sm">
              Digital services agency based in South Africa. We design websites, develop tailored digital tools, and manage hosting to help businesses build and maintain a strong online presence.
            </p>
            <div className="text-[11px] sm:text-xs text-[#858585] dark:text-[#737373] pt-0.5 flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-[#858585] dark:bg-[#737373]"></span>
              <span>Confirmed starting rates in South African Rand (ZAR).</span>
            </div>
          </div>

          {/* Navigation Links */}
          <div className="md:col-span-3 flex flex-col gap-3">
            <div className="h-7 flex items-center">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5]">
                Navigation
              </h4>
            </div>
            <ul className="flex flex-col gap-2 text-xs sm:text-sm">
              <li>
                <Link href="/website-design" className="hover:text-[#171717] dark:hover:text-[#F5F5F5] transition-colors">
                  Design
                </Link>
              </li>
              <li>
                <Link href="/managed-hosting" className="hover:text-[#171717] dark:hover:text-[#F5F5F5] transition-colors">
                  Management
                </Link>
              </li>
              <li>
                <Link href="/work" className="hover:text-[#171717] dark:hover:text-[#F5F5F5] transition-colors">
                  Portfolio
                </Link>
              </li>
              <li>
                <Link href="/contact" className="hover:text-[#171717] dark:hover:text-[#F5F5F5] transition-colors">
                  Contact
                </Link>
              </li>
              <li>
                <Link href="/affiliates" className="text-emerald-600 dark:text-emerald-400 font-medium hover:text-emerald-700 dark:hover:text-emerald-300 transition-colors">
                  Become an Affiliate (20%)
                </Link>
              </li>
              <li>
                <Link href="/login" className="hover:text-[#171717] dark:hover:text-[#F5F5F5] transition-colors">
                  Client Login
                </Link>
              </li>
            </ul>
          </div>

          {/* Enquiries */}
          <div className="md:col-span-4 flex flex-col gap-3">
            <div className="h-7 flex items-center">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5]">
                Project Consultations
              </h4>
            </div>
            <p className="text-xs sm:text-sm text-[#666666] dark:text-[#A3A3A3] leading-relaxed">
              Have a website redesign, custom portal, or managed cloud hosting requirement? Share your project details through our contact form.
            </p>
            <div className="pt-1">
              <Link
                href="/contact"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FFFFFF] dark:bg-[#141414] hover:bg-[#F1F1F1] dark:hover:bg-[#202020] text-[#171717] dark:text-[#F5F5F5] text-xs font-semibold border border-[#E2E2E2] dark:border-[#303030] transition-colors shadow-xs"
              >
                <span>Request a Consultation</span>
                <ArrowUpRight className="w-3.5 h-3.5 text-[#171717] dark:text-[#F5F5F5]" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>

        {/* Bottom Bar: Slim, compact, sleek */}
        <div className="mt-6 pt-3.5 border-t border-[#E2E2E2] dark:border-[#303030] flex flex-col sm:flex-row items-center justify-between gap-2.5 text-[11px] sm:text-xs text-[#858585] dark:text-[#737373]">
          <p>© {currentYear} AVIO CLOUD. All rights reserved.</p>

          <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4">
            <Link href="/affiliates" className="hover:text-[#171717] dark:hover:text-[#F5F5F5] transition-colors">
              Affiliate Programme
            </Link>
            <span aria-hidden="true" className="text-[#D4D4D4] dark:text-[#404040]">·</span>
            <Link href="/privacy-policy" className="hover:text-[#171717] dark:hover:text-[#F5F5F5] transition-colors">
              Privacy Policy
            </Link>
            <span aria-hidden="true" className="text-[#D4D4D4] dark:text-[#404040]">·</span>
            <Link href="/terms" className="hover:text-[#171717] dark:hover:text-[#F5F5F5] transition-colors">
              Terms & Conditions
            </Link>
            <span aria-hidden="true" className="text-[#D4D4D4] dark:text-[#404040]">·</span>
            <ThemeToggle showLabel={true} className="py-0.5 px-2 text-[11px]" />
          </div>
        </div>
      </div>
    </footer>
  );
}
