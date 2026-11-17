import React, { lazy, Suspense, useEffect } from 'react';
import { useRouter } from '../router/RouterContext';
import { usePortalAuth } from '../context/PortalAuthContext';
import { AffiliateLayout } from './AffiliateLayout';
import { SEOHead } from '../components/SEOHead';
import { Loader2, ShieldAlert, LogOut, ExternalLink } from 'lucide-react';
import { AffiliateLogin } from './AffiliateLogin';

const AffiliateOverviewView = lazy(() => import('./views/AffiliateOverviewView').then((module) => ({ default: module.AffiliateOverviewView })));
const AffiliateReferralsView = lazy(() => import('./views/AffiliateReferralsView').then((module) => ({ default: module.AffiliateReferralsView })));
const AffiliateCommissionsView = lazy(() => import('./views/AffiliateCommissionsView').then((module) => ({ default: module.AffiliateCommissionsView })));
const AffiliatePayoutsView = lazy(() => import('./views/AffiliatePayoutsView').then((module) => ({ default: module.AffiliatePayoutsView })));
const AffiliateBankingView = lazy(() => import('./views/AffiliateBankingView').then((module) => ({ default: module.AffiliateBankingView })));

function AffiliatePortalAppContent() {
  const { path, navigate } = useRouter();
  const { user, isLoading, logout } = usePortalAuth();

  // Route protection: unauthenticated users redirected to /affiliate/login
  useEffect(() => {
    if (!isLoading && !user) {
      navigate(`/affiliate/login?redirect=${encodeURIComponent(path)}`);
    }
  }, [user, isLoading, path, navigate]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#0A0A0A] flex flex-col items-center justify-center gap-4 text-[#737373]">
        <Loader2 className="w-8 h-8 animate-spin text-[#FFFFFF]" />
        <span className="text-xs uppercase font-mono tracking-widest text-[#A3A3A3]">
          Authenticating Partner Credentials...
        </span>
      </div>
    );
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
                Affiliate Portal Access Denied
              </h1>
              <p className="text-xs sm:text-sm text-[#666666] dark:text-[#A3A3A3] mt-2 leading-relaxed">
                This account does not have access to the Affiliate Portal. Please choose an available portal or contact support.
              </p>
            </div>
            <div className="pt-2 w-full flex flex-col gap-2.5">
              <button
                type="button"
                onClick={async () => {
                  await logout();
                  navigate('/affiliate/login');
                }}
                className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] text-white dark:text-black text-xs font-bold uppercase tracking-wider cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out & Use Correct Account</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    // Otherwise render AffiliateLogin for pending/unapproved affiliates
    return <AffiliateLogin />;
  }

  // Determine active view based on path
  if (path === '/affiliate/referrals') {
    return (
      <AffiliateLayout
        activeTab="referrals"
        pageTitle="Attributed Customer Leads"
        pageSubtitle="All prospective client inquiries and converted accounts locked to your unique referral code."
        breadcrumb="Attributed Leads"
        referralCode={user.affiliateCode}
      >
        <AffiliateReferralsView />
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
        <AffiliateCommissionsView />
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
        <AffiliatePayoutsView />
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
        <AffiliateBankingView />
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
      <AffiliateOverviewView />
    </AffiliateLayout>
  );
}


export function AffiliatePortalApp() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center bg-[#101827] text-[#AAB7C7]"><span className="text-xs font-mono uppercase tracking-wider">Loading partner workspace...</span></div>}>
      <AffiliatePortalAppContent />
    </Suspense>
  );
}
