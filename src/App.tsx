import React from 'react';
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

function PageRouter() {
  const { path } = useRouter();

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
        <div className="max-w-md w-full text-center p-8 sm:p-10 rounded-3xl bg-[#171717] border border-[#262626] flex flex-col items-center gap-4">
          <span className="text-xs font-mono text-[#8E8E8E] uppercase tracking-wider font-semibold">404 Error</span>
          <h1 className="text-2xl font-bold text-[#FFFFFF]">Page Not Found</h1>
          <p className="text-sm text-[#8E8E8E]">
            The requested page does not exist or has been moved.
          </p>
          <Link
            href="/"
            className="mt-2 inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#FFFFFF] hover:bg-[#E5E5E5] text-[#0A0A0A] text-xs font-bold uppercase tracking-wider transition-colors shadow-sm"
          >
            <ArrowLeft className="w-4 h-4 text-[#0A0A0A]" />
            <span>Return to Home</span>
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="flex-grow">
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

  // Public Website Layout: Header -> Page Content (including /login & /admin/login) -> Footer
  return (
    <div className="min-h-screen flex flex-col bg-[#0A0A0A] text-[#F5F5F5]">
      <Header />
      <PageRouter />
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


