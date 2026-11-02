import React, { useEffect } from 'react';
import { useRouter } from '../router/RouterContext';
import { usePortalAuth } from '../context/PortalAuthContext';
import { PortalLayout } from './PortalLayout';
import { PortalOverview } from './views/PortalOverview';
import { PortalProjects } from './views/PortalProjects';
import { PortalSupport } from './views/PortalSupport';
import { PortalWebsite } from './views/PortalWebsite';
import { PortalBilling } from './views/PortalBilling';
import { PortalSettings } from './views/PortalSettings';
import { Loader2 } from 'lucide-react';

export function PortalApp() {
  const { path, navigate } = useRouter();
  const { user, isLoading } = usePortalAuth();

  // Route protection
  useEffect(() => {
    if (!isLoading) {
      if (!user) {
        navigate(`/login?redirect=${encodeURIComponent(path)}`);
      } else if (user.role === 'affiliate') {
        navigate('/affiliate/dashboard');
      } else if (user.role === 'pending') {
        navigate('/pending-activation');
      }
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

  if (!user || user.role === 'pending') {
    return null; // Will redirect via useEffect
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
