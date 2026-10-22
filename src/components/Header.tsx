import React, { useState, useEffect } from 'react';
import { useRouter, Link } from '../router/RouterContext';
import { usePortalAuth } from '../context/PortalAuthContext';
import { Menu, X, ArrowUpRight, User } from 'lucide-react';

export function Header() {
  const { path } = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  // Dynamic scroll listener for monochrome header adaptation
  useEffect(() => {
    const handleScroll = () => {
      if (window.scrollY > 20) {
        setScrolled(true);
      } else {
        setScrolled(false);
      }
    };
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
      className={`sticky top-0 z-50 w-full transition-all duration-300 ${
        scrolled
          ? 'bg-[#0A0A0A]/90 backdrop-blur-xl border-b border-[#262626] shadow-[0_4px_30px_rgba(0,0,0,0.8)]'
          : 'bg-[#0A0A0A]/60 backdrop-blur-md border-b border-[#262626]/40'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between gap-8">
        {/* Zone 1: Brand Wordmark (links strictly to /) — words only: AVIOCLOUD */}
        <Link
          href="/"
          className="flex items-center group whitespace-nowrap shrink-0 text-lg font-black tracking-tight text-[#FFFFFF] rounded-md py-1"
          aria-label="AVIOCLOUD Home"
        >
          <span className="tracking-tight hover:text-[#E5E5E5] transition-colors">AVIOCLOUD</span>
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
                    ? 'text-[#FFFFFF] font-semibold'
                    : 'text-[#8E8E8E] hover:text-[#FFFFFF]'
                }`}
              >
                <span>{link.label}</span>
                {active && (
                  <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#FFFFFF] rounded-full"></span>
                )}
              </Link>
            );
          })}
        </nav>

        {/* Zone 3: Refined Product-Interface Control — Login / Portal */}
        <div className="hidden md:flex items-center gap-4 shrink-0">
          {user ? (
            <Link
              href={user.role === 'admin' ? '/admin' : '/portal'}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold tracking-wide bg-[#FFFFFF] hover:bg-[#E5E5E5] text-[#0A0A0A] transition-all shadow-sm"
            >
              <span className={`w-1.5 h-1.5 rounded-full ${user.role === 'admin' ? 'bg-[#3B82F6]' : 'bg-[#10B981]'}`}></span>
              <span>{user.role === 'admin' ? 'Admin Console' : 'Client Portal'}</span>
            </Link>
          ) : (
            <Link
              href="/login"
              className={`inline-flex items-center justify-center px-4 py-2 rounded-xl text-xs font-semibold tracking-wide transition-all duration-200 whitespace-nowrap shrink-0 border ${
                isActive('/login')
                  ? 'bg-[#1F1F1F] text-[#FFFFFF] border-[#FFFFFF]'
                  : 'bg-[#0A0A0A] hover:bg-[#171717] text-[#FFFFFF] border-[#333333] hover:border-[#737373]'
              }`}
            >
              <span>Login</span>
            </Link>
          )}
        </div>

        {/* Mobile Hamburger Button */}
        <div className="flex md:hidden items-center">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="p-2 text-[#8E8E8E] hover:text-[#FFFFFF] focus-visible:ring-2 focus-visible:ring-[#FFFFFF] rounded-md transition-colors"
            aria-expanded={mobileMenuOpen}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          >
            {mobileMenuOpen ? <X className="w-6 h-6 text-[#FFFFFF]" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-x-0 top-20 bottom-0 bg-[#0A0A0A]/98 backdrop-blur-2xl border-b border-[#262626] z-40 flex flex-col p-6 overflow-y-auto md:hidden animate-in fade-in duration-200">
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
                      ? 'bg-[#171717] text-[#FFFFFF] font-semibold border border-[#292929]'
                      : 'text-[#8E8E8E] hover:text-[#FFFFFF] hover:bg-[#171717]/50'
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>

          <div className="mt-auto pt-8 border-t border-[#262626] flex flex-col gap-4">
            {user ? (
              <Link
                href={user.role === 'admin' ? '/admin' : '/portal'}
                onClick={() => setMobileMenuOpen(false)}
                className="w-full flex items-center justify-center gap-2 py-3.5 rounded-xl bg-[#FFFFFF] hover:bg-[#E5E5E5] text-[#0A0A0A] text-sm font-bold tracking-wide transition-colors"
              >
                <span className={`w-2 h-2 rounded-full ${user.role === 'admin' ? 'bg-[#3B82F6]' : 'bg-[#10B981]'}`}></span>
                <span>{user.role === 'admin' ? 'Open Admin Console' : 'Open Client Portal'}</span>
              </Link>
            ) : (
              <Link
                href="/login"
                onClick={() => setMobileMenuOpen(false)}
                className="w-full flex items-center justify-center py-3.5 rounded-xl bg-[#0A0A0A] hover:bg-[#171717] text-[#FFFFFF] text-sm font-semibold tracking-wide border border-[#333333] hover:border-[#737373] transition-colors"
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
