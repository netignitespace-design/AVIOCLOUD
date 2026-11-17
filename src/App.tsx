import React, { useEffect } from 'react';
import { RouterProvider, useRouter, Link } from './router/RouterContext';
import { PortalAuthProvider } from './context/PortalAuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { Header } from './components/Header';
import { Footer } from './components/Footer';
import { HomePage } from './pages/HomePage';
import { WebsiteDesignPage } from './pages/WebsiteDesignPage';
import { ManagedHostingPage } from './pages/ManagedHostingPage';
import { OurWorkPage } from './pages/OurWorkPage';
import { ContactPage } from './pages/ContactPage';
import { PrivacyPolicyPage } from './pages/PrivacyPolicyPage';
import { TermsPage } from './pages/TermsPage';
import { AffiliatePage } from './pages/AffiliatePage';
import { LoginPage } from './pages/LoginPage';
import { AffiliateLogin } from './affiliate/AffiliateLogin';
import { ResetPasswordPage } from './pages/ResetPasswordPage';
import { AffiliateActivationPage } from './pages/AffiliateActivationPage';
import { PendingActivationPage } from './pages/PendingActivationPage';
import { SelectPortalPage } from './pages/SelectPortalPage';
import { AccessDeniedPage } from './pages/AccessDeniedPage';
import { PortalApp } from './portal/PortalApp';
import { AffiliatePortalApp } from './affiliate/AffiliatePortalApp';
import { AdminPortal } from './admin/AdminPortal';
import { captureReferralCode } from './lib/referral';
import { ArrowLeft } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

function PageRouter() {
  const { path } = useRouter();

  // Smooth scroll to top on page navigation & capture referral codes from URL
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    captureReferralCode();
  }, [path]);

  let Component = HomePage;
  if (path === '/website-design' || path === '/design') {
    Component = WebsiteDesignPage;
  } else if (path === '/managed-hosting') {
    Component = ManagedHostingPage;
  } else if (path === '/work') {
    Component = OurWorkPage;
  } else if (path === '/contact' || path === '/start-project') {
    Component = ContactPage;
  } else if (path === '/affiliates' || path === '/affiliate') {
    Component = AffiliatePage;
  } else if (path === '/login' || path === '/affiliate/login') {
    return (
      <main className="flex-grow">
        {path === '/affiliate/login' ? <AffiliateLogin /> : <LoginPage />}
      </main>
    );
  } else if (path === '/select-portal') {
    return (
      <main className="flex-grow">
        <SelectPortalPage />
      </main>
    );
  } else if (path === '/access-denied') {
    return (
      <main className="flex-grow">
        <AccessDeniedPage />
      </main>
    );
  } else if (path === '/affiliate-activate') {
    return (
      <main className="flex-grow">
        <AffiliateActivationPage />
      </main>
    );
  } else if (path === '/reset-password') {
    return (
      <main className="flex-grow">
        <ResetPasswordPage />
      </main>
    );
  } else if (path === '/pending-activation') {
    return (
      <main className="flex-grow">
        <PendingActivationPage />
      </main>
    );
  } else if (path === '/privacy-policy') {
    Component = PrivacyPolicyPage;
  } else if (path === '/terms') {
    Component = TermsPage;
  } else if (!path.startsWith('/portal') && !path.startsWith('/admin') && path !== '/') {
    // 404 Fallback
    return (
      <main className="min-h-[70vh] flex items-center justify-center py-20 px-4">
        <div className="max-w-md w-full text-center p-8 sm:p-10 rounded-3xl bg-light-surface dark:bg-[#1B2A40] border border-light-border dark:border-[#526984]/40 flex flex-col items-center gap-4 shadow-xl">
          <span className="text-xs font-mono text-light-text-muted dark:text-[#7F91A8] uppercase tracking-wider font-semibold">404 Error</span>
          <h1 className="text-2xl font-bold text-light-text dark:text-[#F1F4F8]">Page Not Found</h1>
          <p className="text-sm text-light-text-secondary dark:text-[#AAB7C7]">
            The requested page does not exist or has been moved.
          </p>
          <Link
            href="/"
            className="mt-2 inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[var(--btn-primary-bg)] dark:bg-gradient-to-r dark:from-[#141E30] dark:to-[#35577D] dark:border dark:border-[#526984]/50 dark:hover:from-[#19273D] dark:hover:to-[#3F6793] text-[var(--btn-primary-text)] dark:text-[#F1F4F8] text-xs font-bold uppercase tracking-wider transition-all shadow-md"
          >
            <ArrowLeft className="w-4 h-4 text-current" />
            <span>Return to Home</span>
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="flex-grow flex flex-col">
      <Component />
    </main>
  );
}

function AppContent() {
  const { path } = useRouter();

  // Admin Operational Console (private administrator area at /admin)
  if (path.startsWith('/admin')) {
    return <AdminPortal />;
  }

  // Client Portal Application
  if (path.startsWith('/portal')) {
    return <PortalApp />;
  }

  // Dedicated Affiliate Partner Portal (excluding login which renders with global header/footer)
  if (path.startsWith('/affiliate/') && path !== '/affiliate/login') {
    return <AffiliatePortalApp />;
  }

  // Public Website Layout: Header -> Animated Page Content -> Footer
  return (
    <div className="min-h-screen flex flex-col bg-light-bg dark:bg-[#101827] text-light-text dark:text-[#F1F4F8] transition-colors duration-250 selection:bg-[#171717] selection:text-white dark:selection:bg-[#35577D] dark:selection:text-[#F1F4F8]">
      <Header />
      <AnimatePresence mode="wait">
        <motion.div
          key={path}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          className="flex-grow flex flex-col"
        >
          <PageRouter />
        </motion.div>
      </AnimatePresence>
      <Footer />
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <RouterProvider>
        <PortalAuthProvider>
          <AppContent />
        </PortalAuthProvider>
      </RouterProvider>
    </ThemeProvider>
  );
}
