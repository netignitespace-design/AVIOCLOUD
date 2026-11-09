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
import { PendingActivationPage } from './pages/PendingActivationPage';
import { PortalApp } from './portal/PortalApp';
import { AffiliatePortalApp } from './affiliate/AffiliatePortalApp';
import { AdminPortal } from './admin/AdminPortal';
import { captureReferralCode } from './lib/referral';
import { ArrowLeft } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Analytics } from '@vercel/analytics/react';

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
        <div className="max-w-md w-full text-center p-8 sm:p-10 rounded-3xl bg-[#FAFAFA] dark:bg-[#141414] border border-[#E2E2E2] dark:border-[#303030] flex flex-col items-center gap-4 shadow-sm">
          <span className="text-xs font-mono text-[#858585] dark:text-[#737373] uppercase tracking-wider font-semibold">404 Error</span>
          <h1 className="text-2xl font-bold text-[#171717] dark:text-[#F5F5F5]">Page Not Found</h1>
          <p className="text-sm text-[#666666] dark:text-[#A3A3A3]">
            The requested page does not exist or has been moved.
          </p>
          <Link
            href="/"
            className="mt-2 inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] hover:bg-[#303030] dark:hover:bg-[#E2E2E2] text-[#F5F5F5] dark:text-[#090909] text-xs font-bold uppercase tracking-wider transition-colors shadow-sm"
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
    <div className="min-h-screen flex flex-col bg-[#FFFFFF] dark:bg-[#090909] text-[#171717] dark:text-[#F5F5F5] transition-colors duration-250 selection:bg-[#171717] selection:text-white dark:selection:bg-[#F5F5F5] dark:selection:text-[#090909]">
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
          <Analytics />
        </PortalAuthProvider>
      </RouterProvider>
    </ThemeProvider>
  );
}
