import React, { lazy, Suspense, useEffect } from 'react';
import { useRouter } from '../router/RouterContext';
import { usePortalAuth } from '../context/PortalAuthContext';
import { PortalLayout } from './PortalLayout';
import { Loader2, ShieldAlert, LogOut } from 'lucide-react';

const PortalOverview = lazy(() => import('./views/PortalOverview').then((module) => ({ default: module.PortalOverview })));
const PortalProjects = lazy(() => import('./views/PortalProjects').then((module) => ({ default: module.PortalProjects })));
const PortalSupport = lazy(() => import('./views/PortalSupport').then((module) => ({ default: module.PortalSupport })));
const PortalServices = lazy(() => import('./views/PortalServices').then((module) => ({ default: module.PortalServices })));
const PortalWebsite = lazy(() => import('./views/PortalWebsite').then((module) => ({ default: module.PortalWebsite })));
const PortalBilling = lazy(() => import('./views/PortalBilling').then((module) => ({ default: module.PortalBilling })));
const PortalSettings = lazy(() => import('./views/PortalSettings').then((module) => ({ default: module.PortalSettings })));

function PortalAppContent() {
  const { path, navigate } = useRouter();
  const { user, isLoading, logout } = usePortalAuth();

  // Route protection: unauthenticated users redirected to login
  useEffect(() => {
    if (!isLoading && !user) {
      navigate(`/login?redirect=${encodeURIComponent(path)}`);
    }
  }, [user, isLoading, path, navigate]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#0A0A0A] flex flex-col items-center justify-center gap-4 text-[#737373]">
        <Loader2 className="w-8 h-8 animate-spin text-[#FFFFFF]" />
        <span className="text-xs uppercase font-mono tracking-widest text-[#A3A3A3]">
          Authenticating Client Session...
        </span>
      </div>
    );
  }

  if (!user) {
    return null; // Will redirect via useEffect
  }

  // Strict Role Guard: Only accounts with client role allowed in Client Portal. Admins & Affiliates receive Access Denied.
  const hasClientRole = user.role === 'client' || Boolean(user.availableRoles?.includes('client'));
  if (!hasClientRole) {
    return (
      <div className="min-h-screen bg-[#FAFAFA] dark:bg-[#090909] text-[#171717] dark:text-[#F5F5F5] flex flex-col items-center justify-center p-4">
        <div className="max-w-md w-full p-8 rounded-2xl bg-[#FFFFFF] dark:bg-[#141414] border border-[#E2E2E2] dark:border-[#303030] shadow-sm text-center flex flex-col items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-500 flex items-center justify-center">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div>
            <span className="text-[10px] font-mono uppercase font-bold tracking-wider text-red-600 dark:text-red-400 block mb-1">
              ACCESS RESTRICTED
            </span>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
              Client Portal Access Denied
            </h1>
            <p className="text-xs sm:text-sm text-[#666666] dark:text-[#A3A3A3] mt-2 leading-relaxed">
              This account does not have access to the client workspace. Please choose an available portal or contact support.
            </p>
          </div>
          <div className="pt-2 w-full flex flex-col gap-2.5">
            {user.availableRoles?.includes('admin') ? (
              <button
                type="button"
                onClick={() => navigate('/admin/dashboard')}
                className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] text-white dark:text-black text-xs font-bold uppercase tracking-wider cursor-pointer"
              >
                <span>Go to Admin Portal</span>
              </button>
            ) : user.availableRoles?.includes('affiliate') ? (
              <button
                type="button"
                onClick={() => navigate('/affiliate/dashboard')}
                className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] text-white dark:text-black text-xs font-bold uppercase tracking-wider cursor-pointer"
              >
                <span>Go to Affiliate Portal</span>
              </button>
            ) : null}
            <button
              type="button"
              onClick={async () => {
                await logout();
                navigate('/login');
              }}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-[#E2E2E2] dark:border-[#303030] bg-[#FAFAFA] dark:bg-[#202020] text-xs font-semibold text-[#666666] dark:text-[#A3A3A3] hover:text-[#171717] dark:hover:text-[#F5F5F5] transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out & Use Correct Account</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Determine active view based on path
  if (path === '/portal/projects') {
    return (
      <PortalLayout
        activeTab="projects"
        pageTitle="My Projects"
        pageSubtitle="Track active sprint deliverables, review staged designs, sign off deliverables, and inspect milestone progression."
        breadcrumb="My Projects"
      >
        <PortalProjects />
      </PortalLayout>
    );
  }

  if (path === '/portal/support') {
    return (
      <PortalLayout
        activeTab="support"
        pageTitle="Client Support Desk"
        pageSubtitle="Direct, private communication with AVIO CLOUD engineering for updates, technical maintenance, DNS adjustments, and inquiries."
        breadcrumb="Support Desk"
      >
        <PortalSupport />
      </PortalLayout>
    );
  }

  if (path === '/portal/services') {
    return (
      <PortalLayout
        activeTab="services"
        pageTitle="Explore Services"
        pageSubtitle="Choose additional services without leaving your client workspace."
      >
        <PortalServices />
      </PortalLayout>
    );
  }

  if (path === '/portal/website') {
    return (
      <PortalLayout
        activeTab="website"
        pageTitle="My Website & Cloud Infrastructure"
        pageSubtitle="Verified specifications for your production web environments, SSL certificates, backup frequency, and hosting subscriptions."
        breadcrumb="My Website"
      >
        <PortalWebsite />
      </PortalLayout>
    );
  }

  if (path === '/portal/billing') {
    return (
      <PortalLayout
        activeTab="billing"
        pageTitle="Billing, Invoices & Agreements"
        pageSubtitle="View official tax invoices, payment receipts, approved proposals, and South African banking settlement details."
        breadcrumb="Billing & Documents"
      >
        <PortalBilling />
      </PortalLayout>
    );
  }

  if (path === '/portal/settings') {
    return (
      <PortalLayout
        activeTab="settings"
        pageTitle="Account & Security Settings"
        pageSubtitle="Manage your contact information, notification preferences, credentials, and session state."
        breadcrumb="Account Settings"
      >
        <PortalSettings />
      </PortalLayout>
    );
  }

  // Default: Overview
  return (
    <PortalLayout
      activeTab="overview"
      pageTitle="Client Workspace Overview"
      pageSubtitle={`Welcome to the AVIO CLOUD portal, ${user.fullName}. Review active project milestones, open tickets, and hosting health.`}
      breadcrumb="Overview"
    >
      <PortalOverview />
    </PortalLayout>
  );
}


export function PortalApp() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center bg-[#101827] text-[#AAB7C7]"><span className="text-xs font-mono uppercase tracking-wider">Loading workspace...</span></div>}>
      <PortalAppContent />
    </Suspense>
  );
}
