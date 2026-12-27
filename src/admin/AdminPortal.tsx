import React, { lazy, Suspense, useEffect } from 'react';
import { useRouter } from '../router/RouterContext';
import { usePortalAuth } from '../context/PortalAuthContext';
import { AdminLayout } from './AdminLayout';
import { ShieldAlert, ArrowRight, LogOut } from 'lucide-react';
import { SEOHead } from '../components/SEOHead';
import { PortalFrame, PortalLoadingScreen, Card, Badge, Button } from '../components/portal-ui';

const AdminOverview = lazy(() => import('./AdminOverview').then((module) => ({ default: module.AdminOverview })));
const AdminLeads = lazy(() => import('./AdminLeads').then((module) => ({ default: module.AdminLeads })));
const AdminClients = lazy(() => import('./AdminClients').then((module) => ({ default: module.AdminClients })));
const AdminProjects = lazy(() => import('./AdminProjects').then((module) => ({ default: module.AdminProjects })));
const AdminSupport = lazy(() => import('./AdminSupport').then((module) => ({ default: module.AdminSupport })));
const AdminWebsites = lazy(() => import('./AdminWebsites').then((module) => ({ default: module.AdminWebsites })));
const PortalDomainManager = lazy(() => import('../portal/views/PortalDomainManager').then((module) => ({ default: module.PortalDomainManager })));
const PortalWebsiteStudioNativeBeta = lazy(() => import('../portal/views/PortalWebsiteStudioNativeBeta').then((module) => ({ default: module.PortalWebsiteStudioNativeBeta })));
const PortalWebsiteEnquiries = lazy(() => import('../portal/views/PortalWebsiteEnquiries').then((module) => ({ default: module.PortalWebsiteEnquiries })));
const AdminBilling = lazy(() => import('./AdminBilling').then((module) => ({ default: module.AdminBilling })));
const AdminServicePricing = lazy(() => import('./AdminServicePricing').then((module) => ({ default: module.AdminServicePricing })));
const AdminAffiliates = lazy(() => import('./AdminAffiliates').then((module) => ({ default: module.AdminAffiliates })));
const AdminFollowups = lazy(() => import('./AdminFollowups').then((module) => ({ default: module.AdminFollowups })));
const AdminPaymentSettings = lazy(() => import('./pages/AdminPaymentSettings').then((module) => ({ default: module.AdminPaymentSettings })));
const AdminSettingsHub = lazy(() => import('./pages/AdminSettingsHub').then((module) => ({ default: module.AdminSettingsHub })));
const LeadDetailView = lazy(() => import('./pages/LeadDetailView').then((module) => ({ default: module.LeadDetailView })));
const ClientDetailView = lazy(() => import('./pages/ClientDetailView').then((module) => ({ default: module.ClientDetailView })));
const AdminResources = lazy(() => import('./AdminResources').then((module) => ({ default: module.AdminResources })));
const AdminLogin = lazy(() => import('./AdminLogin').then((module) => ({ default: module.AdminLogin })));

export function AdminPortal() {
  const { path, navigate } = useRouter();
  const { user, isLoading, logout } = usePortalAuth();

  // Redirect handling for unauthenticated access to protected subroutes
  useEffect(() => {
    if (!isLoading && !user) {
      if (path !== '/admin' && path !== '/admin/login') {
        navigate(`/admin?redirect=${encodeURIComponent(path)}`);
      }
    }
  }, [user, isLoading, path, navigate]);

  // Loading state
  if (isLoading) {
    return <PortalLoadingScreen label="Verifying Admin Credentials..." />;
  }

  // 1. Unauthenticated Visitor
  if (!user) {
    return (
      <Suspense fallback={<PortalLoadingScreen label="Loading administrator sign in..." />}>
        <AdminLogin />
      </Suspense>
    );
  }

  // 2. Authenticated user WITHOUT administrator role (e.g. Management Client, Affiliate, or unauthorized account)
  const hasAdminRole = user.role === 'admin' || Boolean(user.availableRoles?.includes('admin'));
  if (!hasAdminRole) {
    return (
      <>
        <SEOHead
          title="Access Denied"
          description="Administrator privileges required."
          path="/admin"
          noindex={true}
        />
        <PortalFrame className="items-center justify-center p-4 sm:p-6">
          <Card padding="lg" className="max-w-md w-full text-center flex flex-col items-center gap-4">
            <div className="w-11 h-11 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <ShieldAlert className="w-5 h-5" />
            </div>

            <div className="flex flex-col items-center gap-1.5">
              <Badge tone="warning">ACCESS RESTRICTED</Badge>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--portal-text)] mt-1">
                Administrator Access Required
              </h1>
              <p className="text-xs sm:text-sm text-[var(--portal-text-secondary)] leading-relaxed">
                This account does not have access to the administration workspace. Please choose an available portal or contact support.
              </p>
            </div>

            <div className="pt-2 w-full flex flex-col gap-2.5">
              {user.availableRoles?.includes('client') ? (
                <Button
                  variant="primary"
                  size="lg"
                  fullWidth
                  rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
                  onClick={() => navigate('/portal')}
                >
                  Go to Client Portal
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
                  navigate('/admin');
                }}
              >
                Sign Out
              </Button>
            </div>
          </Card>
        </PortalFrame>
      </>
    );
  }

  // 3. Authenticated Administrator -> Dedicated Lead Profile Route
  if (path === '/admin/crm/leads' || path.startsWith('/admin/crm/leads/')) {
    const rawSegment = path.startsWith('/admin/crm/leads/')
      ? path.slice('/admin/crm/leads/'.length)
      : '';
    const cleanedSegment = rawSegment.split('?')[0].split('#')[0].replace(/\/+$/, '').trim();
    let leadId = cleanedSegment;
    try {
      leadId = decodeURIComponent(cleanedSegment);
    } catch {
      // keep raw cleaned segment if percent-encoding is malformed
    }
    return (
      <AdminLayout
        activeTab="pipeline"
        pageTitle="Lead Profile"
        pageSubtitle="Complete prospective customer dossier, engagement timeline, and sales stage."
        breadcrumb="CRM → Lead Profile"
      >
        <Suspense fallback={<PortalLoadingScreen fullScreen={false} label="Loading lead profile..." />}>
          <LeadDetailView
            key={leadId || 'missing-lead-id'}
            leadId={leadId}
            onBack={() => navigate('/admin/crm')}
          />
        </Suspense>
      </AdminLayout>
    );
  }

  const renderAdminWorkspace = () => {
    // 4. Authenticated Administrator -> Dedicated Client Profile Route
    if (path === '/admin/crm/clients' || path.startsWith('/admin/crm/clients/')) {
      const rawSegment = path.startsWith('/admin/crm/clients/')
        ? path.slice('/admin/crm/clients/'.length)
        : '';
      const cleanedSegment = rawSegment.split('?')[0].split('#')[0].replace(/\/+$/, '').trim();
      let clientId = cleanedSegment;
      try {
        clientId = decodeURIComponent(cleanedSegment);
      } catch {
        // keep raw cleaned segment if percent-encoding is malformed
      }
      return (
        <AdminLayout
          activeTab="clients"
          pageTitle="Client Profile"
          pageSubtitle="Complete account dossier, financial history, managed environments, and projects."
          breadcrumb="CRM → Client Profile"
        >
          <Suspense fallback={<PortalLoadingScreen fullScreen={false} label="Loading client profile..." />}>
            <ClientDetailView
              key={clientId || 'missing-client-id'}
              clientId={clientId}
              onBack={() => navigate('/admin/clients')}
            />
          </Suspense>
        </AdminLayout>
      );
    }

    // CRM Workspace: Pipeline
    if (path === '/admin/crm') {
      return (
        <AdminLayout
          activeTab="pipeline"
          pageTitle="Sales Pipeline"
          pageSubtitle="Manage incoming enquiries and sales opportunities."
          breadcrumb="CRM → Pipeline"
        >
          <Suspense fallback={<PortalLoadingScreen fullScreen={false} label="Loading pipeline..." />}>
            <AdminLeads />
          </Suspense>
        </AdminLayout>
      );
    }

    // CRM Workspace: Clients
    if (path === '/admin/clients') {
      return (
        <AdminLayout
          activeTab="clients"
          pageTitle="Client Directory"
          pageSubtitle="All registered client accounts and status management."
          breadcrumb="CRM → Clients"
        >
          <Suspense fallback={<PortalLoadingScreen fullScreen={false} label="Loading clients..." />}>
            <AdminClients />
          </Suspense>
        </AdminLayout>
      );
    }

    // CRM Workspace: Follow-ups
    if (path === '/admin/followups') {
      return (
        <AdminLayout
          activeTab="followups"
          pageTitle="Follow-ups"
          pageSubtitle="Manage scheduled actions and reminders."
          breadcrumb="CRM → Follow-ups"
        >
          <Suspense fallback={<PortalLoadingScreen fullScreen={false} label="Loading follow-ups..." />}>
            <AdminFollowups />
          </Suspense>
        </AdminLayout>
      );
    }

    if (path === '/admin/affiliates') {
      return (
        <AdminLayout
          activeTab="affiliates"
          pageTitle="Affiliate Partner Programme"
          pageSubtitle="Review incoming partner applications, verify promotional channels, approve referral codes, and audit lead attribution."
          breadcrumb="Affiliates"
        >
          <Suspense fallback={<PortalLoadingScreen fullScreen={false} label="Loading affiliates..." />}>
            <AdminAffiliates />
          </Suspense>
        </AdminLayout>
      );
    }

    if (path === '/admin/projects') {
      return (
        <AdminLayout
          activeTab="projects"
          pageTitle="Project Management"
          pageSubtitle="Active development pipelines, stage tracking, and client milestone delivery."
          breadcrumb="Projects"
        >
          <Suspense fallback={<PortalLoadingScreen fullScreen={false} label="Loading projects..." />}>
            <AdminProjects />
          </Suspense>
        </AdminLayout>
      );
    }

    if (path === '/admin/resources' || path.startsWith('/admin/resources/')) {
      return (
        <AdminLayout
          activeTab="resources"
          pageTitle="Resources & Editorial SEO"
          pageSubtitle="Author, schedule, and publish South African business guides, SEO metadata, and organic content."
          breadcrumb="Resources & SEO"
        >
          <Suspense fallback={<PortalLoadingScreen fullScreen={false} label="Loading resources CMS..." />}>
            <AdminResources />
          </Suspense>
        </AdminLayout>
      );
    }

    if (path === '/admin/support') {
      return (
        <AdminLayout
          activeTab="support"
          pageTitle="Operations Support Desk"
          pageSubtitle="All client engineering tickets, maintenance inquiries, and responses."
          breadcrumb="Support Desk"
        >
          <Suspense fallback={<PortalLoadingScreen fullScreen={false} label="Loading support desk..." />}>
            <AdminSupport />
          </Suspense>
        </AdminLayout>
      );
    }

    if (path === '/admin/domains') {
      return (
        <AdminLayout
          activeTab="domains"
          pageTitle="Domains & DNS"
          pageSubtitle="Manage domain inventory and website connections across client accounts."
          breadcrumb="Domains & DNS"
        >
          <Suspense fallback={<PortalLoadingScreen fullScreen={false} label="Loading domain workspace..." />}>
            <PortalDomainManager />
          </Suspense>
        </AdminLayout>
      );
    }

    if (path === '/admin/website-inquiries') {
      return (
        <AdminLayout pageTitle="Website enquiries" pageSubtitle="Review messages submitted through client websites." activeTab="website-inquiries">
          <PortalWebsiteEnquiries />
        </AdminLayout>
      );
    }

    if (path === '/admin/website-studio') {
      return (
        <AdminLayout
          activeTab="website-studio"
          pageTitle="Website Studio"
          pageSubtitle="Build and manage client websites inside AVIO CLOUD."
          breadcrumb="Website Studio"
          immersive
        >
          <Suspense fallback={<PortalLoadingScreen label="Loading Website Studio..." />}>
            <PortalWebsiteStudioNativeBeta />
          </Suspense>
        </AdminLayout>
      );
    }

    if (path === '/admin/services' || path === '/admin/websites') {
      return (
        <AdminLayout
          activeTab="services"
          pageTitle="Services & Subscriptions"
          pageSubtitle="All managed client environments, hosting plans, recurring subscriptions, and SSL status."
          breadcrumb="Services"
        >
          <Suspense fallback={<PortalLoadingScreen fullScreen={false} label="Loading services..." />}>
            <AdminWebsites />
          </Suspense>
        </AdminLayout>
      );
    }

    if (path === '/admin/pricing' || path.startsWith('/admin/pricing/')) {
      return (
        <AdminLayout
          activeTab="pricing"
          pageTitle="Service & Package Pricing"
          pageSubtitle="Authoritative service catalogue, ZAR pricing, VAT rules, availability, and audit history."
          breadcrumb="Service Pricing"
        >
          <Suspense fallback={<PortalLoadingScreen fullScreen={false} label="Loading pricing catalogue..." />}>
            <AdminServicePricing />
          </Suspense>
        </AdminLayout>
      );
    }

    if (path === '/admin/finance' || path === '/admin/billing') {
      return (
        <AdminLayout
          activeTab="finance"
          pageTitle="Finance & Accounting"
          pageSubtitle="All issued milestone invoices, settlement statuses, and verified EFT payment records."
          breadcrumb="Finance"
        >
          <Suspense fallback={<PortalLoadingScreen fullScreen={false} label="Loading finance..." />}>
            <AdminBilling />
          </Suspense>
        </AdminLayout>
      );
    }

    if (path.startsWith('/admin/settings')) {
      return (
        <AdminLayout
          activeTab="settings"
          pageTitle="Administration & Settings Hub"
          pageSubtitle="Manage your company profile, invoicing details, Paystack payment gateways, alerts, and security policies."
          breadcrumb="Settings"
        >
          <Suspense fallback={<PortalLoadingScreen fullScreen={false} label="Loading settings..." />}>
            <AdminSettingsHub />
          </Suspense>
        </AdminLayout>
      );
    }

    // Main Dashboard (/admin or /admin/dashboard)
    return (
      <AdminLayout
        activeTab="overview"
        pageTitle="Operations Console"
        pageSubtitle="Operational metrics, project pipelines, and support requests across all AVIO CLOUD clients."
        breadcrumb="Overview"
      >
        <Suspense fallback={<PortalLoadingScreen fullScreen={false} label="Loading console..." />}>
          <AdminOverview />
        </Suspense>
      </AdminLayout>
    );
  };

  return renderAdminWorkspace();
}
