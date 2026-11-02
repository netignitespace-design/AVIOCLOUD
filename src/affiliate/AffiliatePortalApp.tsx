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

export function AffiliatePortalApp() {
  const { path, navigate } = useRouter();
  const { user, isLoading, logout } = usePortalAuth();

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
          Authenticating Partner Credentials...
        </span>
      </div>
    );
  }

  if (!user) {
    return null; // Will redirect via useEffect
  }

  // Role Guard: must be 'affiliate' or 'admin'
  if (user.role !== 'affiliate' && user.role !== 'admin') {
    return (
      <>
        <SEOHead
          title="Access Restricted | AVIO CLOUD Partner Network"
          description="Approved affiliate partner status required."
          path="/affiliate"
        />
        <div className="min-h-screen flex flex-col items-center justify-center p-4 sm:p-6 bg-[#FAFAFA] dark:bg-[#090909] text-[#171717] dark:text-[#F5F5F5] transition-colors">
          <div className="max-w-md w-full p-8 rounded-3xl bg-[#FFFFFF] dark:bg-[#141414] border border-[#E2E2E2] dark:border-[#303030] shadow-sm text-center flex flex-col items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <ShieldAlert className="w-6 h-6" />
            </div>

            <div>
              <span className="text-[10px] font-mono uppercase font-bold tracking-wider text-amber-600 dark:text-amber-400 block mb-1">
                ACCESS RESTRICTED
              </span>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#171717] dark:text-[#F5F5F5]">
                Approved Partner Account Required
              </h1>
              <p className="text-xs sm:text-sm text-[#666666] dark:text-[#A3A3A3] mt-2 leading-relaxed">
                Your authenticated account (<span className="font-mono text-[#171717] dark:text-[#F5F5F5]">{user.email}</span>) is registered with role <span className="font-mono uppercase font-bold text-amber-600 dark:text-amber-400">{user.role}</span>.
                Only approved affiliate partners have access to the partner dashboard and commission accounting.
              </p>
            </div>

            <div className="pt-2 w-full flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => navigate(user.role === 'client' ? '/portal' : '/')}
                className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] hover:bg-[#303030] dark:hover:bg-[#E2E2E2] text-[#FFFFFF] dark:text-[#090909] text-xs font-bold uppercase tracking-wider transition-all shadow-sm cursor-pointer"
              >
                <span>{user.role === 'client' ? 'Return to Client Portal' : 'Return to Home'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={async () => {
                  await logout();
                  navigate('/login');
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
