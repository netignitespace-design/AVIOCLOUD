import React from 'react';
import { Link } from '../router/RouterContext';
import { ArrowUpRight } from 'lucide-react';

export function Footer() {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="w-full bg-[#000000] border-t border-[#262626] text-[#8E8E8E] text-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-24">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-12 lg:gap-8">
          {/* Brand Column */}
          <div className="md:col-span-5 flex flex-col gap-4">
            {/* Brand Wordmark — words only: AVIOCLOUD */}
            <Link
              href="/"
              className="flex items-center group whitespace-nowrap text-lg font-black tracking-tight text-[#FFFFFF] focus-visible:ring-2 focus-visible:ring-[#FFFFFF] rounded-md py-1 w-fit"
              aria-label="AVIOCLOUD Home"
            >
              <span className="tracking-tight hover:text-[#E5E5E5] transition-colors">AVIOCLOUD</span>
            </Link>
            <p className="text-sm leading-relaxed text-[#8E8E8E] max-w-sm">
              Digital services agency based in South Africa. We design websites, develop tailored digital tools, and manage hosting to help businesses build and maintain a strong online presence.
            </p>
            <div className="text-xs text-[#737373] pt-2 flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-[#737373]"></span>
              <span>Confirmed starting rates in South African Rand (ZAR).</span>
            </div>
          </div>

          {/* Navigation Links */}
          <div className="md:col-span-3 flex flex-col gap-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-[#FFFFFF]">Navigation</h4>
            <ul className="flex flex-col gap-2.5 text-sm">
              <li>
                <Link href="/website-design" className="hover:text-[#FFFFFF] transition-colors">
                  Design
                </Link>
              </li>
              <li>
                <Link href="/managed-hosting" className="hover:text-[#FFFFFF] transition-colors">
                  Management
                </Link>
              </li>
              <li>
                <Link href="/work" className="hover:text-[#FFFFFF] transition-colors">
                  Portfolio
                </Link>
              </li>
              <li>
                <Link href="/contact" className="hover:text-[#FFFFFF] transition-colors">
                  Contact
                </Link>
              </li>
              <li>
                <Link href="/login" className="hover:text-[#FFFFFF] transition-colors">
                  Client Login
                </Link>
              </li>
            </ul>
          </div>

          {/* Enquiries */}
          <div className="md:col-span-4 flex flex-col gap-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-[#FFFFFF]">Project Consultations</h4>
            <p className="text-sm text-[#8E8E8E] leading-relaxed">
              Have a website redesign, custom portal, or managed cloud hosting requirement? Share your project details through our contact form.
            </p>
            <div className="pt-2">
              <Link
                href="/contact"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#171717] hover:bg-[#262626] text-[#FFFFFF] text-xs font-semibold border border-[#292929] transition-colors"
              >
                <span>Request a Consultation</span>
                <ArrowUpRight className="w-3.5 h-3.5 text-[#FFFFFF]" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="mt-16 pt-8 border-t border-[#262626] flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#737373]">
          <p>© {currentYear} AVIO CLOUD. All rights reserved.</p>
          <div className="flex items-center gap-4 sm:gap-6">
            <Link href="/privacy-policy" className="hover:text-[#FFFFFF] transition-colors">
              Privacy Policy
            </Link>
            <span aria-hidden="true" className="text-[#404040]">·</span>
            <Link href="/terms" className="hover:text-[#FFFFFF] transition-colors">
              Terms & Conditions
            </Link>
            <span aria-hidden="true" className="text-[#404040]">·</span>
            <Link href="/admin/login" className="hover:text-[#FFFFFF] text-[#525252] transition-colors">
              Admin login
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
