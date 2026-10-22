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
import { LoginPage } from './pages/LoginPage';
import { PortalApp } from './portal/PortalApp';
import { AdminPortal } from './admin/AdminPortal';
import { ArrowLeft } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

function PageRouter() {
  const { path } = useRouter();

  // Smooth scroll to top on page navigation
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [path]);

  let Component = HomePage;
  if (path === '/website-design') {
    Component = WebsiteDesignPage;
  } else if (path === '/managed-hosting') {
    Component = ManagedHostingPage;
  } else if (path === '/work') {
    Component = OurWorkPage;
  } else if (path === '/contact' || path === '/start-project') {
    Component = ContactPage;
  } else if (path === '/login') {
    return (
      <main className="flex-grow">
        <LoginPage isAdminMode={false} />
      </main>
    );
  } else if (path === '/admin/login') {
    return (
      <main className="flex-grow">
        <LoginPage isAdminMode={true} />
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
        <div className="max-w-md w-full text-center p-8 sm:p-10 rounded-3xl bg-white/90 dark:bg-[#15151B]/95 border border-[#E2E8F0] dark:border-white/[0.08] flex flex-col items-center gap-4 shadow-xl">
          <span className="text-xs font-mono text-[#71717A] dark:text-[#A1A1AA] uppercase tracking-wider font-semibold">404 Error</span>
          <h1 className="text-2xl font-bold text-[#0F172A] dark:text-[#FFFFFF]">Page Not Found</h1>
          <p className="text-sm text-[#475569] dark:text-[#A1A1AA]">
            The requested page does not exist or has been moved.
          </p>
          <Link
            href="/"
            className="mt-2 inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#0F172A] dark:bg-[#FFFFFF] hover:bg-[#1E293B] dark:hover:bg-[#E2E8F0] text-[#FFFFFF] dark:text-[#0F172A] text-xs font-bold uppercase tracking-wider transition-colors shadow-sm"
          >
            <ArrowLeft className="w-4 h-4 text-[#FFFFFF] dark:text-[#0F172A]" />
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

  // Admin Operational Console (excluding /admin/login which renders with site header/footer)
  if (path.startsWith('/admin') && path !== '/admin/login') {
    return <AdminPortal />;
  }

  // Client Portal Application
  if (path.startsWith('/portal')) {
    return <PortalApp />;
  }

  // Public Website Layout: Header -> Animated Page Content -> Footer
  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-b from-[#FFFFFF] via-[#F8F9FA] to-[#F1F3F5] dark:from-[#09090B] dark:via-[#0F0F14] dark:to-[#08080A] text-[#171717] dark:text-[#F5F5F5] transition-colors duration-300 selection:bg-[#0A0A0A] selection:text-white dark:selection:bg-white dark:selection:text-black">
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


