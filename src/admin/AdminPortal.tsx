import React, { useEffect } from 'react';
import { useRouter } from '../router/RouterContext';
import { usePortalAuth } from '../context/PortalAuthContext';
import { AdminLayout } from './AdminLayout';
import { AdminOverview } from './AdminOverview';
import { AdminLeads } from './AdminLeads';
import { AdminClients } from './AdminClients';
import { AdminProjects } from './AdminProjects';
import { AdminSupport } from './AdminSupport';
import { AdminWebsites } from './AdminWebsites';
import { AdminBilling } from './AdminBilling';
import { Loader2 } from 'lucide-react';

export function AdminPortal() {
  const { path, navigate } = useRouter();
  const { user, isLoading } = usePortalAuth();

  // Protect admin route
  useEffect(() => {
    if (!isLoading) {
      if (!user) {
        navigate(`/admin/login?redirect=${encodeURIComponent(path)}`);
      } else if (user.role === 'pending') {
        navigate('/pending-activation');
      } else if (user.role !== 'admin') {
        navigate('/portal');
      }
    }
  }, [user, isLoading, path, navigate]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 opacity-60">
        <Loader2 className="w-6 h-6 animate-spin" />
        <span className="text-xs font-mono uppercase tracking-wider">Verifying Admin Credentials...</span>
      </div>
    );
  }

  if (!user || user.role !== 'admin') {
    return null;
  }

  if (path === '/admin/leads') {
    return (
      <AdminLayout
        activeTab="leads"
        pageTitle="Management Leads & Onboarding"
        pageSubtitle="Review incoming website management inquiries, approve onboarding, and dispatch secure portal access."
        breadcrumb="Leads"
      >
        <AdminLeads />
      </AdminLayout>
    );
  }

  if (path === '/admin/clients') {
    return (
      <AdminLayout
        activeTab="clients"
        pageTitle="Client Accounts"
        pageSubtitle="Registered business accounts, primary contacts, and environment links."
        breadcrumb="Clients"
      >
        <AdminClients />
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

  if (path === '/admin/websites') {
    return (
      <AdminLayout
        activeTab="websites"
        pageTitle="Managed Environments"
        pageSubtitle="All client production web instances, SSL encryption status, and automated backup schedules."
        breadcrumb="Websites"
      >
        <AdminWebsites />
      </AdminLayout>
    );
  }

  if (path === '/admin/billing') {
    return (
      <AdminLayout
        activeTab="billing"
        pageTitle="Financial Statements"
        pageSubtitle="All issued milestone invoices, settlement statuses, and EFT payment records."
        breadcrumb="Billing"
      >
        <AdminBilling />
      </AdminLayout>
    );
  }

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
