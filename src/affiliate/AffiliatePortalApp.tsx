import React, { useEffect } from 'react';
import { useRouter } from '../router/RouterContext';
import { usePortalAuth } from '../context/PortalAuthContext';
import { AffiliateLayout } from './AffiliateLayout';
import { AffiliateOverviewView } from './views/AffiliateOverviewView';
import { AffiliateReferralsView } from './views/AffiliateReferralsView';
import { AffiliateCommissionsView } from './views/AffiliateCommissionsView';
import { AffiliatePayoutsView } from './views/AffiliatePayoutsView';
import { AffiliateBankingView } from './views/AffiliateBankingView';
import { SEOHead } from '../components/SEOHead';
import { Loader2, ShieldAlert, ArrowRight, LogOut, CheckCircle2 } from 'lucide-react';

import { AffiliateLogin } from './AffiliateLogin';

export function AffiliatePortalApp() {
  const { path, navigate } = useRouter();
  const { user, isLoading, logout } = usePortalAuth();

  // If path is /affiliate/login, render dedicated AffiliateLogin component
  if (path === '/affiliate/login') {
    return <AffiliateLogin />;
  }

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

  // Role Guard: must be 'admin' or approved 'affiliate'
  const isApprovedAffiliate = Boolean(
    user.role === 'admin' ||
      (user.role === 'affiliate' && (user.affiliateStatus === 'Approved' || !user.affiliateStatus)) ||
      (user.isAffiliate && user.affiliateStatus === 'Approved')
  );

  if (!isApprovedAffiliate) {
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
    >
      <AffiliateOverviewView />
    </AffiliateLayout>
  );
}
