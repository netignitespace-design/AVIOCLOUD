import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useRouter, Link } from '../router/RouterContext';
import { usePortalAuth } from '../context/PortalAuthContext';
import { ThemeToggle } from './ThemeToggle';
import { Menu, X } from 'lucide-react';

export function Header() {
  const { path } = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Dynamic scroll listener with 20px threshold for adaptive frosted glass
  useEffect(() => {
    let ticking = false;
    const handleScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          setScrolled(window.scrollY > 20);
          ticking = false;
        });
        ticking = true;
      }
    };

    setScrolled(window.scrollY > 20);

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [path]);

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 1024) {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    if (mobileMenuOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [mobileMenuOpen]);

  const { user } = usePortalAuth();

  const navLinks = [
    { label: 'Design', href: '/website-design' },
    { label: 'Management', href: '/managed-hosting' },
    { label: 'Portfolio', href: '/work' },
    { label: 'Contact', href: '/contact' }
  ];

  const isActive = (href: string) => {
    if (href === '/') return path === '/';
    return path.startsWith(href);
  };

  return (
    <header className="fixed top-4 z-50 w-full px-4 sm:px-6 lg:px-8">
      <div
        className={`max-w-7xl mx-auto rounded-full transition-all duration-300 ease-out border backdrop-blur-xl ${
          mobileMenuOpen
            ? 'bg-[#FFFFFF]/95 dark:bg-[#101827]/95 border-[#D6DEE8] dark:border-[#526984]/60 shadow-xl'
            : scrolled
            ? 'bg-[#FFFFFF]/88 dark:bg-[#101827]/90 border-[#D6DEE8]/80 dark:border-[#526984]/45 shadow-lg shadow-[#172438]/5 dark:shadow-[#0C1421]/30'
            : 'bg-[#FFFFFF]/75 dark:bg-[#101827]/75 border-[#D6DEE8]/50 dark:border-[#526984]/35 shadow-xs'
        }`}
      >
        <div className="flex items-center justify-between gap-8 h-16 px-6">
          {/* Zone 1: Brand Wordmark (links strictly to /) */}
          <Link
            href="/"
            onClick={() => setMobileMenuOpen(false)}
            className="flex items-center group whitespace-nowrap shrink-0 text-lg font-black tracking-tight text-[#172438] dark:text-[#F1F4F8] rounded-md py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5A1F]"
            aria-label="AVIOCLOUD Home"
          >
            <span className="tracking-tight hover:text-[#FF5A1F] dark:hover:text-[#FF5A1F] transition-colors">
              AVIOCLOUD
            </span>
          </Link>

          {/* Zone 2: Navigation Links */}
          <nav className="hidden lg:flex items-center gap-6 text-sm font-medium" aria-label="Main Navigation">
            {navLinks.map((link) => {
              const active = isActive(link.href);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`relative whitespace-nowrap shrink-0 transition-all duration-300 py-2 px-3 text-sm tracking-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5A1F] rounded ${
                    active
                      ? 'text-[#172438] dark:text-[#F1F4F8] font-bold'
                      : 'text-[#526174] dark:text-[#AAB7C7] hover:text-[#172438] dark:hover:text-[#F1F4F8]'
                  }`}
                >
                  <span className="relative z-10">{link.label}</span>
                  {active && (
                    <span
                      className="absolute bottom-[-2px] left-1/2 -translate-x-1/2 w-[130%] h-3.5 bg-[#FF5A1F]/30 dark:bg-[#FF5A1F]/45 rounded-full blur-md pointer-events-none transition-all duration-300 -z-0"
                      aria-hidden="true"
                    />
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Zone 3: Controls (Theme Toggle & Login / Portal) */}
          <div className="hidden lg:flex items-center gap-3 shrink-0">
            <ThemeToggle />

            {(() => {
              const isAffiliateRoute = path === '/affiliates' || path.startsWith('/affiliate');
              if (isAffiliateRoute) {
                const isApprovedAffiliate = Boolean(
                  user &&
                    (user.role === 'admin' ||
                      (user.role === 'affiliate' && (user.affiliateStatus === 'Approved' || !user.affiliateStatus)) ||
                      (user.isAffiliate && user.affiliateStatus === 'Approved'))
                );
                if (isApprovedAffiliate) {
                  return (
                    <Link
                      href="/affiliate/dashboard"
                      className="btn-mirage-primary text-xs px-5 py-2"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 mr-2" />
                      <span>Affiliate Portal</span>
                    </Link>
                  );
                }
                return (
                  <Link
                    href="/affiliate/login"
                    className="btn-mirage-secondary text-xs px-5 py-2"
                  >
                    <span>Affiliate Login</span>
                  </Link>
                );
              }

              if (user && user.role === 'client') {
                return (
                  <Link
                    href="/portal"
                    className="btn-mirage-primary text-xs px-5 py-2"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 mr-2" />
                    <span>Client Portal</span>
                  </Link>
                );
              }

              return (
                <Link
                  href="/login"
                  className="btn-mirage-secondary text-xs px-5 py-2"
                >
                  <span>Client Login</span>
                </Link>
              );
            })()}
          </div>

          {/* Mobile Header: Theme Toggle + Hamburger Button */}
          <div className="flex lg:hidden items-center gap-2">
            <ThemeToggle />
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="p-2 text-[#526174] dark:text-[#AAB7C7] hover:text-[#172438] dark:hover:text-[#F1F4F8] focus-visible:ring-2 focus-visible:ring-[#FF5A1F] rounded-full transition-colors cursor-pointer"
              aria-expanded={mobileMenuOpen}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            >
              {mobileMenuOpen ? (
                <X className="w-6 h-6 text-[#172438] dark:text-[#F1F4F8]" />
              ) : (
                <Menu className="w-6 h-6" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && mounted && typeof document !== 'undefined' &&
          createPortal(
            <div
              id="mobile-navigation-drawer"
              role="dialog"
              aria-modal="true"
              aria-label="Mobile Navigation"
              className="fixed inset-x-0 top-16 bottom-0 z-40 bg-[#FFFFFF] dark:bg-[#101827] border-b border-[#D6DEE8] dark:border-[#526984]/40 flex flex-col p-6 pb-12 overflow-y-auto overscroll-contain lg:hidden animate-in fade-in duration-200"
              style={{
                height: 'calc(100dvh - 4rem)',
                maxHeight: 'calc(100dvh - 4rem)',
              }}
            >
              <nav className="flex flex-col gap-2 pt-2" aria-label="Mobile Navigation">
                {navLinks.map((link) => {
                  const active = isActive(link.href);
                  return (
                    <Link
                      key={link.href}
                      href={link.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className={`text-lg font-medium px-4 py-3.5 rounded-2xl transition-colors ${
                        active
                          ? 'bg-[#EDF1F5] dark:bg-[#1B2A40] text-[#172438] dark:text-[#F1F4F8] font-bold border border-[#D6DEE8] dark:border-[#526984]/50'
                          : 'text-[#526174] dark:text-[#AAB7C7] hover:text-[#172438] dark:hover:text-[#F1F4F8] hover:bg-[#F4F6F9] dark:hover:bg-[#172438]'
                      }`}
                    >
                      {link.label}
                    </Link>
                  );
                })}
              </nav>

              <div className="mt-auto pt-6 border-t border-[#D6DEE8] dark:border-[#526984]/30 flex flex-col gap-4">
                <div className="flex items-center justify-between p-3.5 rounded-2xl bg-[#F4F6F9] dark:bg-[#172438] border border-[#D6DEE8] dark:border-[#526984]/30">
                  <span className="text-xs font-semibold text-[#526174] dark:text-[#AAB7C7] uppercase tracking-wider">
                    Appearance
                  </span>
                  <ThemeToggle showLabel={true} />
                </div>

                {(() => {
                  const isAffiliateRoute = path === '/affiliates' || path.startsWith('/affiliate');
                  if (isAffiliateRoute) {
                    const isApprovedAffiliate = Boolean(
                      user &&
                        (user.role === 'admin' ||
                          (user.role === 'affiliate' && (user.affiliateStatus === 'Approved' || !user.affiliateStatus)) ||
                          (user.isAffiliate && user.affiliateStatus === 'Approved'))
                    );
                    if (isApprovedAffiliate) {
                      return (
                        <Link
                          href="/affiliate/dashboard"
                          onClick={() => setMobileMenuOpen(false)}
                          className="btn-mirage-primary w-full py-3.5 text-sm"
                        >
                          <span className="w-2 h-2 rounded-full bg-emerald-400 mr-2" />
                          <span>Open Affiliate Portal</span>
                        </Link>
                      );
                    }
                    return (
                      <Link
                        href="/affiliate/login"
                        onClick={() => setMobileMenuOpen(false)}
                        className="btn-mirage-secondary w-full py-3.5 text-sm"
                      >
                        <span>Affiliate Login</span>
                      </Link>
                    );
                  }

                  if (user && user.role === 'client') {
                    return (
                      <Link
                        href="/portal"
                        onClick={() => setMobileMenuOpen(false)}
                        className="btn-mirage-primary w-full py-3.5 text-sm"
                      >
                        <span className="w-2 h-2 rounded-full bg-emerald-400 mr-2" />
                        <span>Open Client Portal</span>
                      </Link>
                    );
                  }

                  return (
                    <Link
                      href="/login"
                      onClick={() => setMobileMenuOpen(false)}
                      className="btn-mirage-secondary w-full py-3.5 text-sm"
                    >
                      <span>Client Login</span>
                    </Link>
                  );
                })()}
              </div>
            </div>,
            document.body
          )}
      </div>
    </header>
  );
}
