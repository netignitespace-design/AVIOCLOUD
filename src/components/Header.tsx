import React, { useState, useEffect } from 'react';
import { useRouter, Link } from '../router/RouterContext';
import { usePortalAuth } from '../context/PortalAuthContext';
import { ThemeToggle } from './ThemeToggle';
import { Menu, X } from 'lucide-react';

export function Header() {
  const { path } = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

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

    // Check initial position
    setScrolled(window.scrollY > 20);

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Close mobile menu on route change
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [path]);

  // Handle escape key to close menu
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Prevent background scroll when mobile menu is open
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
    <header
      className={`sticky top-0 z-50 w-full transition-all duration-300 ease-out ${
        scrolled
          ? 'bg-[#FFFFFF]/85 dark:bg-[#090909]/85 backdrop-blur-xl border-b border-[#E2E2E2] dark:border-[#303030] shadow-[0_4px_20px_-4px_rgba(0,0,0,0.03)] dark:shadow-[0_8px_24px_rgba(0,0,0,0.4)] header-scrolled-fallback'
          : 'bg-transparent border-b border-transparent'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between gap-8">
        {/* Zone 1: Brand Wordmark (links strictly to /) */}
        <Link
          href="/"
          className="flex items-center group whitespace-nowrap shrink-0 text-lg font-black tracking-tight text-[#171717] dark:text-[#F5F5F5] rounded-md py-1"
          aria-label="AVIOCLOUD Home"
        >
          <span className="tracking-tight hover:text-[#666666] dark:hover:text-[#A3A3A3] transition-colors">
            AVIOCLOUD
          </span>
        </Link>

        {/* Zone 2: Navigation Links (Design, Management, Portfolio, Contact) */}
        <nav className="hidden md:flex items-center gap-8 text-sm font-medium" aria-label="Main Navigation">
          {navLinks.map((link) => {
            const active = isActive(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`relative whitespace-nowrap shrink-0 transition-colors py-1 text-sm tracking-normal ${
                  active
                    ? 'text-[#171717] dark:text-[#F5F5F5] font-semibold'
                    : 'text-[#666666] dark:text-[#A3A3A3] hover:text-[#171717] dark:hover:text-[#F5F5F5]'
                }`}
              >
                <span>{link.label}</span>
                {active && (
                  <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#171717] dark:bg-[#F5F5F5] rounded-full"></span>
                )}
              </Link>
            );
          })}
        </nav>

        {/* Zone 3: Product-Interface Control: Theme Toggle & Login / Portal */}
        <div className="hidden md:flex items-center gap-3 shrink-0">
          <ThemeToggle />

          {user ? (
            <Link
              href={user.role === 'admin' ? '/admin' : '/portal'}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold tracking-wide bg-[#171717] dark:bg-[#F5F5F5] hover:bg-[#303030] dark:hover:bg-[#E2E2E2] text-[#F5F5F5] dark:text-[#090909] transition-all shadow-xs"
            >
              <span className={`w-1.5 h-1.5 rounded-full ${user.role === 'admin' ? 'bg-[#3B82F6]' : 'bg-[#10B981]'}`}></span>
              <span>{user.role === 'admin' ? 'Admin Console' : 'Client Portal'}</span>
            </Link>
          ) : (
            <Link
              href="/login"
              className={`inline-flex items-center justify-center px-4 py-2 rounded-xl text-xs font-semibold tracking-wide transition-all duration-200 whitespace-nowrap shrink-0 border ${
                isActive('/login')
                  ? 'bg-[#171717] dark:bg-[#202020] text-[#F5F5F5] border-[#171717] dark:border-[#F5F5F5]'
                  : 'bg-[#FFFFFF] dark:bg-[#141414] hover:bg-[#F1F1F1] dark:hover:bg-[#202020] text-[#171717] dark:text-[#F5F5F5] border-[#E2E2E2] dark:border-[#303030] hover:border-[#858585] dark:hover:border-[#737373] shadow-xs'
              }`}
            >
              <span>Login</span>
            </Link>
          )}
        </div>

        {/* Mobile Header: Theme Toggle + Hamburger Button */}
        <div className="flex md:hidden items-center gap-2">
          <ThemeToggle />
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="p-2 text-[#666666] dark:text-[#A3A3A3] hover:text-[#171717] dark:hover:text-[#F5F5F5] focus-visible:ring-2 focus-visible:ring-[#171717] dark:focus-visible:ring-[#F5F5F5] rounded-md transition-colors cursor-pointer"
            aria-expanded={mobileMenuOpen}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          >
            {mobileMenuOpen ? (
              <X className="w-6 h-6 text-[#171717] dark:text-[#F5F5F5]" />
            ) : (
              <Menu className="w-6 h-6" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile Drawer with frosted background */}
      {mobileMenuOpen && (
        <div className="fixed inset-x-0 top-20 bottom-0 bg-[#FFFFFF]/95 dark:bg-[#090909]/95 backdrop-blur-2xl border-b border-[#E2E2E2] dark:border-[#303030] z-40 flex flex-col p-6 overflow-y-auto md:hidden animate-in fade-in duration-200">
          <nav className="flex flex-col gap-2 pt-2" aria-label="Mobile Navigation">
            {navLinks.map((link) => {
              const active = isActive(link.href);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`text-lg font-medium px-4 py-3.5 rounded-xl transition-colors ${
                    active
                      ? 'bg-[#F1F1F1] dark:bg-[#141414] text-[#171717] dark:text-[#F5F5F5] font-semibold border border-[#E2E2E2] dark:border-[#303030]'
                      : 'text-[#666666] dark:text-[#A3A3A3] hover:text-[#171717] dark:hover:text-[#F5F5F5] hover:bg-[#FAFAFA] dark:hover:bg-[#141414]/50'
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>

          <div className="mt-auto pt-6 border-t border-[#E2E2E2] dark:border-[#303030] flex flex-col gap-4">
            <div className="flex items-center justify-between p-3.5 rounded-xl bg-[#FAFAFA] dark:bg-[#141414] border border-[#E2E2E2] dark:border-[#303030]">
              <span className="text-xs font-semibold text-[#666666] dark:text-[#A3A3A3] uppercase tracking-wider">
                Appearance
              </span>
              <ThemeToggle showLabel={true} />
            </div>

            {user ? (
              <Link
                href={user.role === 'admin' ? '/admin' : '/portal'}
                onClick={() => setMobileMenuOpen(false)}
                className="w-full flex items-center justify-center gap-2 py-3.5 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] hover:bg-[#303030] dark:hover:bg-[#E2E2E2] text-[#F5F5F5] dark:text-[#090909] text-sm font-bold tracking-wide transition-colors shadow-xs"
              >
                <span className={`w-2 h-2 rounded-full ${user.role === 'admin' ? 'bg-[#3B82F6]' : 'bg-[#10B981]'}`}></span>
                <span>{user.role === 'admin' ? 'Open Admin Console' : 'Open Client Portal'}</span>
              </Link>
            ) : (
              <Link
                href="/login"
                onClick={() => setMobileMenuOpen(false)}
                className="w-full flex items-center justify-center py-3.5 rounded-xl bg-[#171717] dark:bg-[#141414] hover:bg-[#303030] dark:hover:bg-[#202020] text-[#F5F5F5] text-sm font-semibold tracking-wide border border-[#171717] dark:border-[#303030] transition-colors"
              >
                <span>Login</span>
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
