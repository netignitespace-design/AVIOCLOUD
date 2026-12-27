import React, { lazy, Suspense, useEffect } from 'react';
import { useRouter } from '../router/RouterContext';
import { usePortalAuth } from '../context/PortalAuthContext';
import { PortalLayout } from './PortalLayout';
import { ShieldAlert, LogOut, ArrowRight } from 'lucide-react';
import { PortalFrame, PortalLoadingScreen, Card, Badge, Button } from '../components/portal-ui';

const PortalOverview = lazy(() => import('./views/PortalOverview').then((module) => ({ default: module.PortalOverview })));
const PortalProjects = lazy(() => import('./views/PortalProjects').then((module) => ({ default: module.PortalProjects })));
const PortalSupport = lazy(() => import('./views/PortalSupport').then((module) => ({ default: module.PortalSupport })));
const PortalServices = lazy(() => import('./views/PortalServices').then((module) => ({ default: module.PortalServices })));
const PortalWebsite = lazy(() => import('./views/PortalWebsite').then((module) => ({ default: module.PortalWebsite })));
const PortalWebsiteEnquiries = lazy(() => import('./views/PortalWebsiteEnquiries').then((module) => ({ default: module.PortalWebsiteEnquiries })));
const PortalWebsiteServices = lazy(() => import('./views/PortalWebsiteServices').then((module) => ({ default: module.PortalWebsiteServices })));
const PortalDomainManager = lazy(() => import('./views/PortalDomainManager').then((module) => ({ default: module.PortalDomainManager })));
const PortalWebsitePlatformBeta = lazy(() => import('./views/PortalWebsitePlatformBeta').then((module) => ({ default: module.PortalWebsitePlatformBeta })));
const PortalWebsiteStudioNativeBeta = lazy(() => import('./views/PortalWebsiteStudioNativeBeta').then((module) => ({ default: module.PortalWebsiteStudioNativeBeta })));
const PortalWebsiteStudioNativeLab = lazy(() => import('./views/PortalWebsiteStudioNativeLab').then((module) => ({ default: module.PortalWebsiteStudioNativeLab })));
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
    return <PortalLoadingScreen label="Authenticating Client Session..." />;
  }

  if (!user) {
    return null; // Will redirect via useEffect
  }

  // Strict Role Guard: Only accounts with client role allowed in Client Portal. Admins & Affiliates receive Access Denied.
  const hasClientRole = user.role === 'client' || Boolean(user.availableRoles?.includes('client'));
  if (!hasClientRole) {
    return (
      <PortalFrame className="items-center justify-center p-4">
        <Card padding="lg" className="max-w-md w-full text-center flex flex-col items-center gap-4">
          <div className="w-11 h-11 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-600 dark:text-rose-400 flex items-center justify-center">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div className="flex flex-col items-center gap-1.5">
            <Badge tone="danger">ACCESS RESTRICTED</Badge>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--portal-text)] mt-1">
              Client Portal Access Denied
            </h1>
            <p className="text-xs sm:text-sm text-[var(--portal-text-secondary)] leading-relaxed">
              This account does not have access to the client workspace. Please choose an available portal or contact support.
            </p>
          </div>
          <div className="pt-2 w-full flex flex-col gap-2.5">
            {user.availableRoles?.includes('admin') ? (
              <Button
                variant="primary"
                size="lg"
                fullWidth
                rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
                onClick={() => navigate('/admin/dashboard')}
              >
                Go to Admin Portal
              </Button>
            ) : user.availableRoles?.includes('affiliate') ? (
              <Button
                variant="primary"
                size="lg"
                fullWidth
                rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
                onClick={() => navigate('/affiliate/dashboard')}
              >
                Go to Affiliate Portal
              </Button>
            ) : null}
            <Button
              variant="secondary"
              size="md"
              fullWidth
              leftIcon={<LogOut className="w-3.5 h-3.5" />}
              onClick={async () => {
                await logout();
                navigate('/login');
              }}
            >
              Sign Out & Use Correct Account
            </Button>
          </div>
        </Card>
      </PortalFrame>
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
        breadcrumb="Explore Services"
      >
        <PortalServices />
      </PortalLayout>
    );
  }

  if (path === '/portal/domains') {
    return (
      <PortalLayout
        activeTab="domains"
        pageTitle="Domains & DNS"
        pageSubtitle="Connect domains, review DNS and manage website security from one place."
        breadcrumb="Domains & DNS"
      >
        <PortalDomainManager />
      </PortalLayout>
    );
  }

  if (path === '/portal/website/platform') {
    return (
      <PortalLayout
        activeTab="website"
        pageTitle="Websites & Domains"
        pageSubtitle="Explore the AVIO CLOUD website platform beta."
      >
        <PortalWebsitePlatformBeta />
      </PortalLayout>
    );
  }

  if (path === '/portal/website/studio/native-lab') {
    return (
      <PortalLayout
        activeTab="website"
        pageTitle="Native Website Studio"
        pageSubtitle="AVIO-owned editor sandbox. Changes are local to this session."
        immersive
      >
        <PortalWebsiteStudioNativeLab />
      </PortalLayout>
    );
  }

  if (path === '/portal/website/studio') {
    return (
      <PortalLayout
        activeTab="website"
        pageTitle="Website Studio"
        pageSubtitle="Build and edit your website in a full-screen workspace."
        immersive
      >
        <PortalWebsiteStudioNativeBeta />
      </PortalLayout>
    );
  }

  if (path === '/portal/website/inquiries') {
    return (
      <PortalLayout pageTitle="Website enquiries" pageSubtitle="Review and manage messages submitted through your websites." activeTab="website">
        <PortalWebsiteEnquiries />
      </PortalLayout>
    );
  }

  if (path === '/portal/website') {
    return (
      <PortalLayout
        activeTab="website"
        pageTitle="Websites"
        pageSubtitle="Manage each website, open the editor, and connect its domain."
        breadcrumb="My Websites"
      >
        <PortalWebsite />
      </PortalLayout>
    );
  }

  if (path === '/portal/website/services') {
    return (
      <PortalLayout
        activeTab="website"
        pageTitle="Service Agreements"
        pageSubtitle="Review your website hosting, maintenance and management services."
        breadcrumb="Websites"
      >
        <PortalWebsiteServices />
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
    <Suspense fallback={<PortalLoadingScreen label="Loading workspace..." />}>
      <PortalAppContent />
    </Suspense>
  );
}
