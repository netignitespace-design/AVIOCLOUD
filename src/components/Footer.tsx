import React from 'react';
import { Link } from '../router/RouterContext';
import { ThemeToggle } from './ThemeToggle';
import { ArrowUpRight } from 'lucide-react';

export function Footer() {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="w-full bg-[#FAFAFA] dark:bg-[#090909] border-t border-[#E2E2E2] dark:border-[#303030] text-[#666666] dark:text-[#A3A3A3] text-sm transition-colors duration-300">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-20">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-12 lg:gap-8">
          {/* Brand Column */}
          <div className="md:col-span-5 flex flex-col gap-4">
            {/* Brand Wordmark */}
            <Link
              href="/"
              className="flex items-center group whitespace-nowrap text-lg font-black tracking-tight text-[#171717] dark:text-[#F5F5F5] focus-visible:ring-2 focus-visible:ring-[#171717] dark:focus-visible:ring-[#F5F5F5] rounded-md py-1 w-fit"
              aria-label="AVIOCLOUD Home"
            >
              <span className="tracking-tight hover:text-[#666666] dark:hover:text-[#A3A3A3] transition-colors">
                AVIOCLOUD
              </span>
            </Link>
            <p className="text-sm leading-relaxed text-[#666666] dark:text-[#A3A3A3] max-w-sm">
              Digital services agency based in South Africa. We design websites, develop tailored digital tools, and manage hosting to help businesses build and maintain a strong online presence.
            </p>
            <div className="text-xs text-[#858585] dark:text-[#737373] pt-2 flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-[#858585] dark:bg-[#737373]"></span>
              <span>Confirmed starting rates in South African Rand (ZAR).</span>
            </div>
          </div>

          {/* Navigation Links */}
          <div className="md:col-span-3 flex flex-col gap-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5]">
              Navigation
            </h4>
            <ul className="flex flex-col gap-2.5 text-sm">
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
                <Link href="/login" className="hover:text-[#171717] dark:hover:text-[#F5F5F5] transition-colors">
                  Client Login
                </Link>
              </li>
            </ul>
          </div>

          {/* Enquiries */}
          <div className="md:col-span-4 flex flex-col gap-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5]">
              Project Consultations
            </h4>
            <p className="text-sm text-[#666666] dark:text-[#A3A3A3] leading-relaxed">
              Have a website redesign, custom portal, or managed cloud hosting requirement? Share your project details through our contact form.
            </p>
            <div className="pt-2">
              <Link
                href="/contact"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#FFFFFF] dark:bg-[#141414] hover:bg-[#F1F1F1] dark:hover:bg-[#202020] text-[#171717] dark:text-[#F5F5F5] text-xs font-semibold border border-[#E2E2E2] dark:border-[#303030] transition-colors shadow-xs"
              >
                <span>Request a Consultation</span>
                <ArrowUpRight className="w-3.5 h-3.5 text-[#171717] dark:text-[#F5F5F5]" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="mt-16 pt-8 border-t border-[#E2E2E2] dark:border-[#303030] flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#858585] dark:text-[#737373]">
          <p>© {currentYear} AVIO CLOUD. All rights reserved.</p>

          <div className="flex items-center gap-4 sm:gap-6">
            <Link href="/privacy-policy" className="hover:text-[#171717] dark:hover:text-[#F5F5F5] transition-colors">
              Privacy Policy
            </Link>
            <span aria-hidden="true" className="text-[#E2E2E2] dark:border-[#303030]">·</span>
            <Link href="/terms" className="hover:text-[#171717] dark:hover:text-[#F5F5F5] transition-colors">
              Terms & Conditions
            </Link>
            <span aria-hidden="true" className="text-[#E2E2E2] dark:border-[#303030]">·</span>
            <Link href="/admin/login" className="hover:text-[#171717] dark:hover:text-[#F5F5F5] text-[#858585] dark:text-[#737373] transition-colors">
              Admin login
            </Link>
            <span aria-hidden="true" className="text-[#E2E2E2] dark:border-[#303030]">·</span>
            <ThemeToggle showLabel={true} className="py-1 px-2 text-[11px]" />
          </div>
        </div>
      </div>
    </footer>
  );
}
