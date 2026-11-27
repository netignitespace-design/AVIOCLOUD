import React from 'react';
import { Link } from '../router/RouterContext';
import { ThemeToggle } from './ThemeToggle';
import { ArrowUpRight } from 'lucide-react';

export function Footer() {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="w-full bg-[#EDF1F5] dark:bg-[#0C1421] border-t border-[#D6DEE8] dark:border-[#526984]/30 text-[#526174] dark:text-[#AAB7C7] text-sm transition-colors duration-250">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-5 sm:pt-12 sm:pb-6">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
          {/* Brand Column */}
          <div className="md:col-span-5 flex flex-col gap-3">
            <div className="h-7 flex items-center">
              <Link
                href="/"
                className="flex items-center group whitespace-nowrap text-base sm:text-lg font-black tracking-tight text-[#172438] dark:text-[#F1F4F8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5A1F] rounded-md"
                aria-label="AVIOCLOUD Home"
              >
                <span className="tracking-tight hover:text-[#FF5A1F] dark:hover:text-[#FF5A1F] transition-colors">
                  AVIOCLOUD
                </span>
              </Link>
            </div>
            <p className="text-xs sm:text-sm leading-relaxed text-[#526174] dark:text-[#AAB7C7] max-w-sm">
              Digital services agency based in South Africa. We design websites, develop tailored digital tools, and manage hosting to help businesses build and maintain a strong online presence.
            </p>
            <div className="text-[11px] sm:text-xs text-[#758397] dark:text-[#7F91A8] pt-1 flex items-center gap-1.5 font-mono">
              <span className="w-1.5 h-1.5 rounded-full bg-[#FF5A1F]" />
              <span>Confirmed starting rates in South African Rand (ZAR).</span>
            </div>
          </div>

          {/* Navigation Links */}
          <div className="md:col-span-3 flex flex-col gap-3">
            <div className="h-7 flex items-center">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#172438] dark:text-[#F1F4F8]">
                Navigation
              </h4>
            </div>
            <ul className="flex flex-col gap-2.5 text-xs sm:text-sm">
              <li>
                <Link href="/website-design" className="hover:text-[#172438] dark:hover:text-[#F1F4F8] transition-colors">
                  Design
                </Link>
              </li>
              <li>
                <Link href="/managed-hosting" className="hover:text-[#172438] dark:hover:text-[#F1F4F8] transition-colors">
                  Management
                </Link>
              </li>
              <li>
                <Link href="/work" className="hover:text-[#172438] dark:hover:text-[#F1F4F8] transition-colors">
                  Portfolio
                </Link>
              </li>
              <li>
                <Link href="/resources" className="hover:text-[#172438] dark:hover:text-[#F1F4F8] transition-colors">
                  Resources
                </Link>
              </li>
              <li>
                <Link href="/contact" className="hover:text-[#172438] dark:hover:text-[#F1F4F8] transition-colors">
                  Contact
                </Link>
              </li>
              <li>
                <Link href="/affiliates" className="hover:text-[#172438] dark:hover:text-[#F1F4F8] transition-colors">
                  Become an Affiliate
                </Link>
              </li>
              <li>
                <Link href="/login" className="hover:text-[#172438] dark:hover:text-[#F1F4F8] transition-colors">
                  Client Login
                </Link>
              </li>
            </ul>
          </div>

          {/* Enquiries */}
          <div className="md:col-span-4 flex flex-col gap-3">
            <div className="h-7 flex items-center">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#172438] dark:text-[#F1F4F8]">
                Project Consultations
              </h4>
            </div>
            <p className="text-xs sm:text-sm text-[#526174] dark:text-[#AAB7C7] leading-relaxed">
              Have a website redesign, custom portal, or managed cloud hosting requirement? Share your project details through our contact form.
            </p>
            <div className="pt-1">
              <Link
                href="/contact"
                className="btn-mirage-secondary text-xs px-5 py-2.5 gap-1.5"
              >
                <span>Request a Consultation</span>
                <ArrowUpRight className="w-3.5 h-3.5 text-current" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="mt-8 pt-4 border-t border-[#D6DEE8] dark:border-[#526984]/25 flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px] sm:text-xs text-[#758397] dark:text-[#7F91A8]">
          <p>© {currentYear} AVIO CLOUD. All rights reserved.</p>

          <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4">
            <Link href="/affiliates" className="hover:text-[#172438] dark:hover:text-[#F1F4F8] transition-colors">
              Affiliate Programme
            </Link>
            <span aria-hidden="true" className="text-[#D6DEE8] dark:text-[#526984]/60">·</span>
            <Link href="/privacy-policy" className="hover:text-[#172438] dark:hover:text-[#F1F4F8] transition-colors">
              Privacy Policy
            </Link>
            <span aria-hidden="true" className="text-[#D6DEE8] dark:text-[#526984]/60">·</span>
            <Link href="/terms" className="hover:text-[#172438] dark:hover:text-[#F1F4F8] transition-colors">
              Terms & Conditions
            </Link>
            <span aria-hidden="true" className="text-[#D6DEE8] dark:text-[#526984]/60">·</span>
            <ThemeToggle showLabel={true} className="py-0.5 px-2.5 text-[11px]" />
          </div>
        </div>
      </div>
    </footer>
  );
}
