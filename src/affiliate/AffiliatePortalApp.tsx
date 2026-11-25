import React, { lazy, Suspense, useEffect } from 'react';
import { useRouter } from '../router/RouterContext';
import { usePortalAuth } from '../context/PortalAuthContext';
import { AffiliateLayout } from './AffiliateLayout';
import { ShieldAlert, LogOut } from 'lucide-react';
import { AffiliateLogin } from './AffiliateLogin';
import { PortalFrame, PortalLoadingScreen, Card, Badge, Button } from '../components/portal-ui';

const AffiliateOverviewView = lazy(() =>
  import('./views/AffiliateOverviewView').then((module) => ({ default: module.AffiliateOverviewView }))
);
const AffiliateReferralsView = lazy(() =>
  import('./views/AffiliateReferralsView').then((module) => ({ default: module.AffiliateReferralsView }))
);
const AffiliateCommissionsView = lazy(() =>
  import('./views/AffiliateCommissionsView').then((module) => ({ default: module.AffiliateCommissionsView }))
);
const AffiliatePayoutsView = lazy(() =>
  import('./views/AffiliatePayoutsView').then((module) => ({ default: module.AffiliatePayoutsView }))
);
const AffiliateBankingView = lazy(() =>
  import('./views/AffiliateBankingView').then((module) => ({ default: module.AffiliateBankingView }))
);
const AffiliateSettingsView = lazy(() =>
  import('./views/AffiliateSettingsView').then((module) => ({ default: module.AffiliateSettingsView }))
);

export function AffiliatePortalApp() {
  const { path, navigate } = useRouter();
  const { user, isLoading, logout, switchRole, refreshUser } = usePortalAuth();

  // Route protection: unauthenticated users redirected to /affiliate/login
  useEffect(() => {
    if (!isLoading && !user) {
      navigate(`/affiliate/login?redirect=${encodeURIComponent(path)}`);
    }
  }, [user, isLoading, path, navigate]);

  // Entering the affiliate area selects the affiliate identity for multi-role
  // accounts, so its profile name/phone are used throughout this portal.
  useEffect(() => {
    if (
      !isLoading &&
      user &&
      path.startsWith('/affiliate') &&
      user.availableRoles?.includes('affiliate') &&
      user.role !== 'affiliate'
    ) {
      switchRole('affiliate');
      void refreshUser('affiliate');
    }
  }, [user, isLoading, path, switchRole, refreshUser]);

  if (isLoading) {
    return <PortalLoadingScreen label="Authenticating Partner Credentials..." />;
  }

  if (!user) {
    return null; // Will redirect via useEffect
  }

  // Strict Role Guard: Only approved affiliates allowed. Admins and clients are strictly rejected.
  const hasAffiliateRole = user.role === 'affiliate' || Boolean(user.availableRoles?.includes('affiliate'));
  const isApprovedAffiliate = Boolean(
    hasAffiliateRole && (user.affiliateStatus === 'Approved' || !user.affiliateStatus)
  );

  if (!isApprovedAffiliate) {
    // If admin or client trying to access Affiliate Portal, show strict Access Denied
    if (user.role === 'admin' || user.role === 'client') {
      return (
        <PortalFrame className="items-center justify-center p-4 sm:p-6">
          <Card padding="lg" className="max-w-md w-full text-center flex flex-col items-center gap-4">
            <div className="w-11 h-11 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-600 dark:text-rose-400 flex items-center justify-center">
              <ShieldAlert className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="flex flex-col items-center gap-1.5">
              <Badge tone="danger">ACCESS RESTRICTED</Badge>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--portal-text)] mt-1">
                Affiliate Portal Access Denied
              </h1>
              <p className="text-xs sm:text-sm text-[var(--portal-text-secondary)] leading-relaxed">
                This account does not have access to the Affiliate Portal. Please choose an available portal or contact support.
              </p>
            </div>
            <div className="pt-2 w-full flex flex-col gap-2.5">
              <Button
                variant="primary"
                size="lg"
                fullWidth
                leftIcon={<LogOut className="w-3.5 h-3.5" />}
                onClick={async () => {
                  await logout();
                  navigate('/affiliate/login');
                }}
              >
                Sign Out & Use Correct Account
              </Button>
            </div>
          </Card>
        </PortalFrame>
      );
    }

    // Otherwise render AffiliateLogin for pending/unapproved affiliates
    return <AffiliateLogin />;
  }

  if (path === '/affiliate/referrals') {
    return (
      <AffiliateLayout
        activeTab="referrals"
        pageTitle="Attributed Customer Leads"
        pageSubtitle="All prospective client inquiries and converted accounts locked to your unique referral code."
        breadcrumb="Attributed Leads"
        referralCode={user.affiliateCode}
      >
        <Suspense fallback={<PortalLoadingScreen fullScreen={false} label="Loading attributed leads..." />}>
          <AffiliateReferralsView />
        </Suspense>
      </AffiliateLayout>
    );
  }

  if (path === '/affiliate/commissions') {
    return (
      <AffiliateLayout
        activeTab="commissions"
        pageTitle="Commission Ledger"
        pageSubtitle="Itemised 20% commission accounting on qualifying payments excluding VAT."
        breadcrumb="Commissions"
        referralCode={user.affiliateCode}
      >
        <Suspense fallback={<PortalLoadingScreen fullScreen={false} label="Loading commission ledger..." />}>
          <AffiliateCommissionsView />
        </Suspense>
      </AffiliateLayout>
    );
  }

  if (path === '/affiliate/payouts') {
    return (
      <AffiliateLayout
        activeTab="payouts"
        pageTitle="EFT Payout History"
        pageSubtitle="Official record of completed Electronic Funds Transfer settlements and bank references."
        breadcrumb="Payout History"
        referralCode={user.affiliateCode}
      >
        <Suspense fallback={<PortalLoadingScreen fullScreen={false} label="Loading payout history..." />}>
          <AffiliatePayoutsView />
        </Suspense>
      </AffiliateLayout>
    );
  }

  if (path === '/affiliate/settings') {
    return (
      <AffiliateLayout activeTab="settings" pageTitle="Account Settings"
        pageSubtitle="Manage your personal details and account security." referralCode={user.affiliateCode}>
        <Suspense fallback={<PortalLoadingScreen fullScreen={false} label="Loading account settings..." />}>
          <AffiliateSettingsView />
        </Suspense>
      </AffiliateLayout>
    );
  }

  if (path === '/affiliate/banking') {
    return (
      <AffiliateLayout
        activeTab="banking"
        pageTitle="EFT Banking Configuration"
        pageSubtitle="Manage your nominated South African bank account for manual EFT commission disbursements."
        breadcrumb="Banking Details"
        referralCode={user.affiliateCode}
      >
        <Suspense fallback={<PortalLoadingScreen fullScreen={false} label="Loading banking configuration..." />}>
          <AffiliateBankingView />
        </Suspense>
      </AffiliateLayout>
    );
  }

  // Default: Overview Dashboard (/affiliate or /affiliate/dashboard)
  return (
    <AffiliateLayout
      activeTab="overview"
      pageTitle="Partner Network Console"
      pageSubtitle="Live tracking metrics, unique referral link, and commission earnings breakdown."
      breadcrumb="Overview"
      referralCode={user.affiliateCode}
    >
      <Suspense fallback={<PortalLoadingScreen fullScreen={false} label="Loading partner console..." />}>
        <AffiliateOverviewView />
      </Suspense>
    </AffiliateLayout>
  );
}
