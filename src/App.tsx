import React, { lazy, Suspense, useEffect } from 'react';
import { RouterProvider, useRouter, Link } from './router/RouterContext';
import { PortalAuthProvider } from './context/PortalAuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { Header } from './components/Header';
import { Footer } from './components/Footer';
import { captureReferralCode } from './lib/referral';
import { PortalLoadingScreen } from './components/portal-ui';
import { SEOHead } from './components/SEOHead';
import { ArrowLeft } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

const PortalApp = lazy(() => import('./portal/PortalApp').then((module) => ({ default: module.PortalApp })));
const AffiliatePortalApp = lazy(() => import('./affiliate/AffiliatePortalApp').then((module) => ({ default: module.AffiliatePortalApp })));
const AdminPortal = lazy(() => import('./admin/AdminPortal').then((module) => ({ default: module.AdminPortal })));

function PortalRouteFallback({ fullScreen = true }: { fullScreen?: boolean }) {
  return <PortalLoadingScreen label="Loading secure workspace..." fullScreen={fullScreen} />;
}

const HomePage = lazy(() => import('./pages/HomePage').then((module) => ({ default: module.HomePage })));
const WebsiteDesignPage = lazy(() => import('./pages/WebsiteDesignPage').then((module) => ({ default: module.WebsiteDesignPage })));
const ManagedHostingPage = lazy(() => import('./pages/ManagedHostingPage').then((module) => ({ default: module.ManagedHostingPage })));
const CheckoutPage = lazy(() => import('./pages/CheckoutPage').then((module) => ({ default: module.CheckoutPage })));
const OurWorkPage = lazy(() => import('./pages/OurWorkPage').then((module) => ({ default: module.OurWorkPage })));
const ResourcesPage = lazy(() => import('./pages/ResourcesPage').then((module) => ({ default: module.ResourcesPage })));
const ResourceArticlePage = lazy(() => import('./pages/ResourceArticlePage').then((module) => ({ default: module.ResourceArticlePage })));
const ContactPage = lazy(() => import('./pages/ContactPage').then((module) => ({ default: module.ContactPage })));
const PrivacyPolicyPage = lazy(() => import('./pages/PrivacyPolicyPage').then((module) => ({ default: module.PrivacyPolicyPage })));
const TermsPage = lazy(() => import('./pages/TermsPage').then((module) => ({ default: module.TermsPage })));
const AffiliatePage = lazy(() => import('./pages/AffiliatePage').then((module) => ({ default: module.AffiliatePage })));
const LoginPage = lazy(() => import('./pages/LoginPage').then((module) => ({ default: module.LoginPage })));
const AffiliateLogin = lazy(() => import('./affiliate/AffiliateLogin').then((module) => ({ default: module.AffiliateLogin })));
const ResetPasswordPage = lazy(() => import('./pages/ResetPasswordPage').then((module) => ({ default: module.ResetPasswordPage })));
const AffiliateActivationPage = lazy(() => import('./pages/AffiliateActivationPage').then((module) => ({ default: module.AffiliateActivationPage })));
const PendingActivationPage = lazy(() => import('./pages/PendingActivationPage').then((module) => ({ default: module.PendingActivationPage })));
const SelectPortalPage = lazy(() => import('./pages/SelectPortalPage').then((module) => ({ default: module.SelectPortalPage })));
const AccessDeniedPage = lazy(() => import('./pages/AccessDeniedPage').then((module) => ({ default: module.AccessDeniedPage })));

function PageRouter() {
  const { path } = useRouter();

  // Smooth scroll to top on page navigation & capture referral codes from URL
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    captureReferralCode();
  }, [path]);

  const resourceSlugMatch = path.match(/^\/resources\/([^/]+)\/?$/);

  let Component = HomePage;
  if (path === '/website-design' || path === '/design') {
    Component = WebsiteDesignPage;
  } else if (path === '/managed-hosting') {
    Component = ManagedHostingPage;
  } else if (path === '/checkout') {
    Component = CheckoutPage;
  } else if (path === '/work') {
    Component = OurWorkPage;
  } else if (path === '/resources' || path === '/resources/') {
    Component = ResourcesPage;
  } else if (resourceSlugMatch) {
    const cleanSlug = decodeURIComponent(resourceSlugMatch[1]);
    return (
      <main className="flex-grow flex flex-col">
        <Suspense fallback={<PortalRouteFallback fullScreen={false} />}>
          <ResourceArticlePage slug={cleanSlug} key={cleanSlug} />
        </Suspense>
      </main>
    );
  } else if (path === '/contact' || path === '/start-project') {
    Component = ContactPage;
  } else if (path === '/affiliates' || path === '/affiliate') {
    Component = AffiliatePage;
  } else if (path === '/login' || path === '/portal/accept-invite' || path === '/affiliate/login') {
    return (
      <main className="flex-grow"><Suspense fallback={<PortalRouteFallback fullScreen={false} />}>
        {path === '/affiliate/login' ? <AffiliateLogin /> : <LoginPage />}
      </Suspense></main>
    );
  } else if (path === '/select-portal') {
    return (
      <main className="flex-grow"><Suspense fallback={<PortalRouteFallback fullScreen={false} />}>
        <SelectPortalPage />
      </Suspense></main>
    );
  } else if (path === '/access-denied') {
    return (
      <main className="flex-grow"><Suspense fallback={<PortalRouteFallback fullScreen={false} />}>
        <AccessDeniedPage />
      </Suspense></main>
    );
  } else if (path === '/affiliate-activate') {
    return (
      <main className="flex-grow"><Suspense fallback={<PortalRouteFallback fullScreen={false} />}>
        <AffiliateActivationPage />
      </Suspense></main>
    );
  } else if (path === '/reset-password') {
    return (
      <main className="flex-grow"><Suspense fallback={<PortalRouteFallback fullScreen={false} />}>
        <ResetPasswordPage />
      </Suspense></main>
    );
  } else if (path === '/pending-activation') {
    return (
      <main className="flex-grow"><Suspense fallback={<PortalRouteFallback fullScreen={false} />}>
        <PendingActivationPage />
      </Suspense></main>
    );
  } else if (path === '/privacy-policy') {
    Component = PrivacyPolicyPage;
  } else if (path === '/terms') {
    Component = TermsPage;
  } else if (!path.startsWith('/portal') && !path.startsWith('/admin') && path !== '/') {
    // 404 Fallback
    return (
      <>
        <SEOHead
          title="Page Not Found"
          description="The requested page does not exist or has been moved."
          path={path}
          noindex={true}
        />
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
      </>
    );
  }

  return (
    <main className="flex-grow flex flex-col">
      <Suspense fallback={<PortalRouteFallback fullScreen={false} />}><Component /></Suspense>
    </main>
  );
}

function AppContent() {
  const { path } = useRouter();

  // Admin Operational Console (private administrator area at /admin)
  if (path.startsWith('/admin')) {
    return <Suspense fallback={<PortalRouteFallback />}><AdminPortal /></Suspense>;
  }

  // Client Portal Application (excluding public invitation acceptance route)
  if (path.startsWith('/portal') && path !== '/portal/accept-invite') {
    return <Suspense fallback={<PortalRouteFallback />}><PortalApp /></Suspense>;
  }

  // Dedicated Affiliate Partner Portal (excluding login which renders with global header/footer)
  if (path.startsWith('/affiliate/') && path !== '/affiliate/login') {
    return <Suspense fallback={<PortalRouteFallback />}><AffiliatePortalApp /></Suspense>;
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
