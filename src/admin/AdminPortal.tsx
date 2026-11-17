import React, { lazy, Suspense, useEffect } from 'react';
import { useRouter } from '../router/RouterContext';
import { usePortalAuth } from '../context/PortalAuthContext';
import { AdminLayout } from './AdminLayout';
import { Loader2, ShieldAlert, ArrowRight, LogOut } from 'lucide-react';
import { SEOHead } from '../components/SEOHead';

const AdminOverview = lazy(() => import('./AdminOverview').then((module) => ({ default: module.AdminOverview })));
const AdminLeads = lazy(() => import('./AdminLeads').then((module) => ({ default: module.AdminLeads })));
const AdminClients = lazy(() => import('./AdminClients').then((module) => ({ default: module.AdminClients })));
const AdminProjects = lazy(() => import('./AdminProjects').then((module) => ({ default: module.AdminProjects })));
const AdminSupport = lazy(() => import('./AdminSupport').then((module) => ({ default: module.AdminSupport })));
const AdminWebsites = lazy(() => import('./AdminWebsites').then((module) => ({ default: module.AdminWebsites })));
const AdminBilling = lazy(() => import('./AdminBilling').then((module) => ({ default: module.AdminBilling })));
const AdminServicePricing = lazy(() => import('./AdminServicePricing').then((module) => ({ default: module.AdminServicePricing })));
const AdminAffiliates = lazy(() => import('./AdminAffiliates').then((module) => ({ default: module.AdminAffiliates })));
const AdminFollowups = lazy(() => import('./AdminFollowups').then((module) => ({ default: module.AdminFollowups })));
const AdminPaymentSettings = lazy(() => import('./pages/AdminPaymentSettings').then((module) => ({ default: module.AdminPaymentSettings })));
const AdminSettingsHub = lazy(() => import('./pages/AdminSettingsHub').then((module) => ({ default: module.AdminSettingsHub })));
const LeadDetailView = lazy(() => import('./pages/LeadDetailView').then((module) => ({ default: module.LeadDetailView })));
const ClientDetailView = lazy(() => import('./pages/ClientDetailView').then((module) => ({ default: module.ClientDetailView })));
const AdminLogin = lazy(() => import('./AdminLogin').then((module) => ({ default: module.AdminLogin })));

function AdminPortalContent() {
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
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-[#FFFFFF] dark:bg-[#090909] text-[#171717] dark:text-[#F5F5F5] transition-colors">
        <Loader2 className="w-6 h-6 animate-spin opacity-60" />
        <span className="text-xs font-mono uppercase tracking-wider text-[#858585] dark:text-[#737373]">
          Verifying Admin Credentials...
        </span>
      </div>
    );
  }

  // 1. Unauthenticated Visitor
  if (!user) {
    return <AdminLogin />;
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
        />
        <div className="min-h-screen flex flex-col items-center justify-center p-4 sm:p-6 bg-[#FAFAFA] dark:bg-[#090909] text-[#171717] dark:text-[#F5F5F5] transition-colors">
          <div className="max-w-md w-full p-8 rounded-2xl bg-[#FFFFFF] dark:bg-[#141414] border border-[#E2E8F0] dark:border-[#303030] shadow-sm text-center flex flex-col items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <ShieldAlert className="w-6 h-6" />
            </div>

            <div>
              <span className="text-[10px] font-mono uppercase font-bold tracking-wider text-amber-600 dark:text-amber-400 block mb-1">
                ACCESS RESTRICTED
              </span>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#171717] dark:text-[#F5F5F5]">
                Administrator Access Required
              </h1>
              <p className="text-xs sm:text-sm text-[#666666] dark:text-[#A3A3A3] mt-2 leading-relaxed">
                This account does not have access to the administration workspace. Please choose an available portal or contact support.
              </p>
            </div>

            <div className="pt-2 w-full flex flex-col gap-2.5">
              {user.availableRoles?.includes('client') ? (
                <button
                  type="button"
                  onClick={() => navigate('/portal')}
                  className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] hover:bg-[#303030] dark:hover:bg-[#E2E2E2] text-[#FFFFFF] dark:text-[#090909] text-xs font-bold uppercase tracking-wider transition-all shadow-sm cursor-pointer"
                >
                  <span>Go to Client Portal</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              ) : user.availableRoles?.includes('affiliate') ? (
                <button
                  type="button"
                  onClick={() => navigate('/affiliate/dashboard')}
                  className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] hover:bg-[#303030] dark:hover:bg-[#E2E2E2] text-[#FFFFFF] dark:text-[#090909] text-xs font-bold uppercase tracking-wider transition-all shadow-sm cursor-pointer"
                >
                  <span>Go to Affiliate Portal</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              ) : null}

              <button
                type="button"
                onClick={async () => {
                  await logout();
                  navigate('/admin');
                }}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-[#E2E2E2] dark:border-[#303030] bg-[#FAFAFA] dark:bg-[#202020] text-xs font-semibold text-[#666666] dark:text-[#A3A3A3] hover:text-[#171717] dark:hover:text-[#F5F5F5] transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        </div>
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
        <LeadDetailView
          key={leadId || 'missing-lead-id'}
          leadId={leadId}
          onBack={() => navigate('/admin/crm')}
        />
      </AdminLayout>
    );
  }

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
        <ClientDetailView
          key={clientId || 'missing-client-id'}
          clientId={clientId}
          onBack={() => navigate('/admin/clients')}
        />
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
        <AdminLeads />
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
        <AdminClients />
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
        <AdminFollowups />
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
        <AdminAffiliates />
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
        <AdminProjects />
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
        <AdminSupport />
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
        <AdminWebsites />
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
        <AdminServicePricing />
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
        <AdminBilling />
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
        <AdminSettingsHub />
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
      <AdminOverview />
    </AdminLayout>
  );
}


export function AdminPortal() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center bg-[#101827] text-[#AAB7C7]"><span className="text-xs font-mono uppercase tracking-wider">Loading administration workspace...</span></div>}>
      <AdminPortalContent />
    </Suspense>
  );
}
