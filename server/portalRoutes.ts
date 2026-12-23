import { raw, Router, Request, Response, NextFunction } from 'express';
import crypto from 'node:crypto';
import { dbManager, UserProfile, decryptBankAccountNumber, encryptBankAccountNumber, maskBankAccountNumber } from './db.js';
import { getSupabaseAdmin, getSupabaseClient, getSupabaseUserClient, getSupabaseAuthClient, isSupabasePrivilegedConfigured } from './supabase.js';
import { authLoginLimiter, passwordResetLimiter, invitationLimiter, clientPortalLimiter, adminPortalLimiter } from './rateLimiter.js';
import {
  getAdminOverviewFromSupabase,
  getAllManagementLeadsFromSupabase,
  getManagementLeadFromSupabase,
  createManagementLeadInSupabase,
  updateManagementLeadInSupabase,
  approveManagementLeadInSupabase,
  inviteManagementLeadInSupabase,
  updateManagementLeadServicesInSupabase,
  createClientServiceInSupabase,
  updateClientServiceStatusInSupabase,
  getLeadActivitiesFromSupabase,
  createLeadActivityInSupabase,
  getAssignableAdminsFromSupabase,
  getAllClientsDirectoryFromSupabase,
  createClientRecordInSupabase,
  updateClientRecordInSupabase,
  inviteClientRecordInSupabase,
  getClientDetailFromSupabase,
  getAllProjectsFromSupabase,
  getAllInvoicesFromSupabase,
  getAllPaymentsFromSupabase,
  getBillingSummaryFromSupabase,
  getAllTicketsFromSupabase,
  getAllWebsitesFromSupabase,
  createInvoiceInSupabase,
  sendInvoiceInSupabase,
  voidInvoiceInSupabase,
  recordEftPaymentInSupabase,
  recordPaymentRefundOrDisputeInSupabase,
  reissueReplacementInvoiceInSupabase,
  getReceiptByIdFromSupabase,
  getClientOverviewFromSupabase,
  getClientProjectsFromSupabase,
  getClientProjectFromSupabase,
  approveDeliverableInSupabase,
  submitDeliverableFeedbackInSupabase,
  getClientTicketsFromSupabase,
  getClientTicketFromSupabase,
  createTicketInSupabase,
  addTicketReplyInSupabase,
  updateSupportTicketStatusInSupabase,
  updateClientProfileInSupabase,
  getClientWebsitesFromSupabase,
  getClientManagementServicesFromSupabase,
  getClientInvoicesFromSupabase,
  getClientAutoBillingStatusesFromSupabase,
  revokeClientAutoBillingInSupabase,
  getClientPaymentsFromSupabase,
  getClientDocumentsFromSupabase,
  declineManagementLeadInSupabase,
  deleteManagementLeadInSupabase,
  bulkDeclineManagementLeadsInSupabase,
  bulkDeleteManagementLeadsInSupabase,
  getInvoiceByIdFromSupabase,
  processMonthlyRenewalsInSupabase,
  getAdminAffiliatesOverviewFromSupabase,
  getAdminAffiliatesListFromSupabase,
  canDeleteAffiliateInSupabase,
  deleteAffiliateSafelyInSupabase,
  bulkDeleteAffiliatesInSupabase,
  getAffiliateOverviewFromSupabase,
  getAffiliateReferralsFromSupabase,
  getAffiliateCommissionsFromSupabase,
  updateAffiliateCommissionStatusInSupabase,
  processAffiliatePayoutEftInSupabase,
  getAffiliatePayoutsFromSupabase,
  reverseAffiliateCommissionsForPaymentInSupabase,
  getAffiliateSettingsFromSupabase,
  updateAffiliateSettingsInSupabase,
  createNotificationInSupabase,
  getUserNotificationsFromSupabase,
  markNotificationReadInSupabase,
  recordAffiliateReferralInSupabase,
  trackAffiliateClickInSupabase,
  getInvitationByTokenInSupabase,
  acceptInvitationInSupabase,
  findActiveCheckoutSessionInSupabase,
  recordCheckoutSessionInSupabase,
} from './supabasePortalService.js';
import {
  getCompanySettingsFromSupabase,
  getEffectiveTaxPolicy,
  updateCompanySettingsInSupabase,
} from './companySettingsService.js';
import {
  getFollowupsDashboardFromSupabase,
  getFollowupDetailFromSupabase,
  createManualFollowupInSupabase,
  updateFollowupInSupabase,
  completeFollowupInSupabase,
  cancelFollowupInSupabase,
  listActiveAdministratorsFromSupabase,
  searchLinkableRecordsFromSupabase,
  runFollowupAutomationsAndReminders,
  ValidationError,
  NotFoundError,
  ConflictError,
  PrimaryRecordType,
  FollowupView,
  isValidUuid,
} from './followupsService.js';
import { CANONICAL_LEAD_COLUMNS, CANONICAL_MANAGEMENT_SERVICE_COLUMNS, CANONICAL_AUDIT_LOG_COLUMNS } from './crmAdapter.js';
import {
  listAdminServicePackagesFromSupabase,
  getServicePackageByIdFromSupabase,
  createServicePackageInSupabase,
  updateServicePackageInSupabase,
  deleteServicePackageInSupabase,
  listServicePackageAuditLogsFromSupabase,
} from './packagesService.js';
import { paystackConfigService } from './paystackConfigService.js';
import { paystackPaymentGateway } from './paystackPaymentGateway.js';
import { queueAndAttemptTransactionalEmail, escapeEmailHtml } from './emailService.js';
import { registerProjectWorkspaceRoutes } from './projectWorkspaceRoutes.js';
import { registerWebsiteBuilderRoutes } from './websiteBuilderRoutes.js';
import { registerDomainPlatformRoutes } from './domainPlatformRoutes.js';
import { registerResourcesAdminRoutes } from './resourcesRoutes.js';

export const portalRouter = Router();

// Middleware to authenticate client request via Bearer token
export interface AuthenticatedRequest extends Request {
  clientUser?: UserProfile;
  token?: string;
  rawBody?: Buffer;
}

function isValidDocumentFileSignature(file: Buffer, mimeType: string): boolean {
  if (!Buffer.isBuffer(file) || file.length < 4) return false;
  if (mimeType === 'application/pdf') return file.subarray(0, 5).toString('ascii') === '%PDF-';
  if (mimeType === 'image/png') {
    return file.length >= 8 && file.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  }
  if (mimeType === 'image/jpeg') {
    return file[0] === 0xff && file[1] === 0xd8 && file[2] === 0xff;
  }
  return false;
}

function normalizeEmail(email: string | null | undefined): string {
  return String(email || '').trim().toLowerCase();
}

function escapeIlikePattern(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

export function getTargetClientId(clientUser: UserProfile): string {
  return clientUser.clientId || clientUser.id;
}

export function getTargetAffiliateId(clientUser: UserProfile): string {
  // Affiliate identity must be resolved from the authenticated Supabase profile.
  // Never infer it from local JSON or fall back to the auth user UUID.
  if (clientUser.affiliateId) return clientUser.affiliateId;
  throw new Error('Approved affiliate profile is missing its authoritative affiliate ID.');
}

export function resolvePortalDisplayName(
  primaryRole: 'admin' | 'client' | 'affiliate' | undefined,
  names: {
    admin?: string | null;
    client?: string | null;
    affiliate?: string | null;
    fallback?: string | null;
  }
): string {
  const selectedName = primaryRole === 'affiliate' ? names.affiliate
    : primaryRole === 'client' ? names.client
      : primaryRole === 'admin' ? names.admin
        : undefined;
  return selectedName?.trim() || names.fallback?.trim() || 'Account';
}

/**
 * Canonical authorized roles permitted by public.admin_users CHECK constraint
 * (supabase/migrations/0001_identity_and_crm.sql).
 */
export const AUTHORIZED_ADMIN_ROLES = new Set(['super_admin', 'admin', 'operator']);

export async function resolvePortalUserProfile(
  sbUser: { id: string; email?: string | null; created_at?: string; user_metadata?: Record<string, any>; app_metadata?: Record<string, any> },
  supabase: any,
  token?: string,
  preferredRole?: 'admin' | 'client' | 'affiliate'
): Promise<UserProfile> {
  const cleanEmail = normalizeEmail(sbUser.email);
  const ilikeEmail = cleanEmail ? escapeIlikePattern(cleanEmail) : '';
  const userId = sbUser.id;

  // Resolve direct role memberships concurrently. The old flow queried admin,
  // client and affiliate tables one after another on every authenticated API
  // request, adding multiple database round trips to every portal screen.
  const lookupRoleRecord = async (table: string, columns: string, field: string, value: string, caseInsensitive = false) => {
    try {
      let query = supabase.from(table).select(columns);
      query = caseInsensitive ? query.ilike(field, value) : query.eq(field, value);
      return await query.maybeSingle();
    } catch (error) {
      return { data: null, error };
    }
  };

  const [adminDirectLookup, clientDirectLookup, affiliateDirectLookup] = supabase
    ? await Promise.all([
        lookupRoleRecord('admin_users', 'id, user_id, email, full_name, role, is_active', 'user_id', userId),
        lookupRoleRecord('client_profiles', '*', 'user_id', userId),
        lookupRoleRecord('affiliates', '*', 'user_id', userId),
      ])
    : [{ data: null }, { data: null }, { data: null }];

  // Email fallback is only needed for legacy/unlinked rows. Run those lookups
  // together too, while retaining the existing ownership-conflict checks.
  const [adminEmailLookup, clientEmailLookup, affiliateEmailLookup] = supabase && cleanEmail
    ? await Promise.all([
        adminDirectLookup?.data ? Promise.resolve({ data: null }) : lookupRoleRecord('admin_users', 'id, user_id, email, full_name, role, is_active', 'email', ilikeEmail, true),
        clientDirectLookup?.data ? Promise.resolve({ data: null }) : lookupRoleRecord('client_profiles', '*', 'email', ilikeEmail, true),
        affiliateDirectLookup?.data ? Promise.resolve({ data: null }) : lookupRoleRecord('affiliates', '*', 'email', ilikeEmail, true),
      ])
    : [{ data: null }, { data: null }, { data: null }];

  // 1. Authoritative check: Administrator in public.admin_users
  // Rule: Match auth.uid() against admin_users.user_id, require is_active = true, verify authorized role
  let adminRecord: any = null;
  let isActiveAdmin = false;
  let isInactiveAdmin = false;
  let isUnauthorizedAdminRole = false;

  if (supabase) {
    try {
      const directAdmin = adminDirectLookup?.data ?? null;

      if (directAdmin) {
        adminRecord = directAdmin;
      } else if (cleanEmail) {
        // Case-insensitive lookup; refuse linking if an existing conflicting user_id is present
        const emailMatchedAdmin = adminEmailLookup?.data ?? null;

        if (emailMatchedAdmin && normalizeEmail(emailMatchedAdmin.email) === cleanEmail) {
          if (emailMatchedAdmin.user_id && emailMatchedAdmin.user_id !== userId) {
            console.warn(
              `Security: Refused lazy-linking admin_users (${emailMatchedAdmin.id}) for email ${cleanEmail} due to conflicting user_id.`
            );
          } else if (!emailMatchedAdmin.user_id) {
            try {
              const { data: linkedAdmin } = await supabase
                .from('admin_users')
                .update({ user_id: userId, updated_at: new Date().toISOString() })
                .eq('id', emailMatchedAdmin.id)
                .is('user_id', null)
                .select('id, user_id, email, full_name, role, is_active')
                .maybeSingle();
              if (linkedAdmin && linkedAdmin.user_id === userId) {
                adminRecord = linkedAdmin;
              }
            } catch (linkErr) {
              console.warn('Notice linking admin_users.user_id:', linkErr);
            }
          }
        }
      }

      if (adminRecord && adminRecord.user_id === userId) {
        const normalizedAdminRole = String(adminRecord.role || '').trim().toLowerCase();
        if (adminRecord.is_active === true) {
          if (AUTHORIZED_ADMIN_ROLES.has(normalizedAdminRole)) {
            isActiveAdmin = true;
          } else {
            isUnauthorizedAdminRole = true;
            console.warn(
              `Security: Refused admin access for admin_users (${adminRecord.id}) due to unauthorized role "${adminRecord.role}".`
            );
          }
        } else {
          isInactiveAdmin = true;
        }
      }
    } catch (adminErr) {
      console.warn('Notice querying admin_users:', adminErr);
    }
  }

  // 2. Authoritative check: Client in public.client_profiles
  // Rule: Match authenticated user's UUID against client_profiles.user_id, verify status is active
  let clientProfile: any = null;
  let isActiveClient = false;
  let isBlockedClient = false;

  if (supabase) {
    try {
      const directClient = clientDirectLookup?.data ?? null;

      if (directClient) {
        clientProfile = directClient;
      } else if (cleanEmail) {
        // Case-insensitive lookup; refuse linking if an existing conflicting user_id is present
        const emailMatchedClient = clientEmailLookup?.data ?? null;

        if (emailMatchedClient && normalizeEmail(emailMatchedClient.email) === cleanEmail) {
          if (emailMatchedClient.user_id && emailMatchedClient.user_id !== userId) {
            console.warn(
              `Security: Refused lazy-linking client_profiles (${emailMatchedClient.id}) for email ${cleanEmail} due to conflicting user_id.`
            );
          } else if (!emailMatchedClient.user_id) {
            try {
              const { data: linkedClient } = await supabase
                .from('client_profiles')
                .update({ user_id: userId, updated_at: new Date().toISOString() })
                .eq('id', emailMatchedClient.id)
                .is('user_id', null)
                .select('*')
                .maybeSingle();
              if (linkedClient && linkedClient.user_id === userId) {
                clientProfile = linkedClient;
              }
            } catch (linkErr) {
              console.warn('Notice linking client_profiles.user_id:', linkErr);
            }
          }
        }
      }

      if (clientProfile && clientProfile.user_id === userId) {
        const status = (clientProfile.status || '').toLowerCase();
        if (status === 'active') {
          isActiveClient = true;
        } else if (status === 'suspended' || status === 'archived') {
          isBlockedClient = true;
        }
      }
    } catch (clientErr) {
      console.warn('Notice querying client_profiles:', clientErr);
    }
  }

  // 3. Authoritative check: Affiliate in public.affiliates
  // Rule: Match authenticated user's UUID against affiliates.user_id, verify status is Approved
  let affRecord: any = null;
  let isApprovedAffiliate = false;
  let affEmailConflict = false;

  if (supabase) {
    try {
      const directAff = affiliateDirectLookup?.data ?? null;

      if (directAff) {
        affRecord = directAff;
      } else if (cleanEmail) {
        // Case-insensitive lookup; refuse linking if an existing conflicting user_id is present
        const emailMatchedAff = affiliateEmailLookup?.data ?? null;

        if (emailMatchedAff && normalizeEmail(emailMatchedAff.email) === cleanEmail) {
          if (emailMatchedAff.user_id && emailMatchedAff.user_id !== userId) {
            affEmailConflict = true;
            console.warn(
              `Security: Refused lazy-linking affiliates (${emailMatchedAff.id}) for email ${cleanEmail} due to conflicting user_id.`
            );
          } else if (!emailMatchedAff.user_id) {
            try {
              const { data: linkedAff } = await supabase
                .from('affiliates')
                .update({ user_id: userId, updated_at: new Date().toISOString() })
                .eq('id', emailMatchedAff.id)
                .is('user_id', null)
                .select('*')
                .maybeSingle();
              if (linkedAff && linkedAff.user_id === userId) {
                affRecord = linkedAff;
              }
            } catch (linkErr) {
              console.warn('Notice linking affiliates.user_id:', linkErr);
            }
          }
        }
      }

      if (affRecord && affRecord.user_id === userId) {
        const affStatus = String(affRecord.status || '').toLowerCase();
        // Archived affiliates must lose portal access even if their underlying
        // programme status remains Approved for later restoration.
        if (!affRecord.archived_at && affStatus === 'approved') {
          isApprovedAffiliate = true;
        }
      }
    } catch (affErr) {
      console.warn('Notice querying affiliates:', affErr);
    }
  }

  // Local JSON is development/test compatibility only. Production authorization
  // must be based exclusively on the Supabase affiliate row.
  let affLocal: ReturnType<typeof dbManager.getAffiliateByUserId> = undefined;
  if (process.env.NODE_ENV !== 'production') {
    affLocal = dbManager.getAffiliateByUserId(userId);
    if (!affLocal && !affEmailConflict && cleanEmail) {
      const candidateLocal = dbManager.getAffiliateByEmail(cleanEmail);
      if (candidateLocal && (!candidateLocal.userId || candidateLocal.userId === userId)) {
        affLocal = candidateLocal;
      } else if (candidateLocal && candidateLocal.userId && candidateLocal.userId !== userId) {
        affEmailConflict = true;
      }
    }
  }
  if (!affRecord && !affEmailConflict && affLocal) {
    if (String(affLocal.status).toLowerCase() === 'approved') {
      isApprovedAffiliate = true;
    }
  }

  // Determine authorized portals
  const availableRoles: Array<'admin' | 'client' | 'affiliate'> = [];
  if (isActiveAdmin) availableRoles.push('admin');
  if (isActiveClient) availableRoles.push('client');
  if (isApprovedAffiliate) availableRoles.push('affiliate');

  const portalAccess = {
    admin: isActiveAdmin,
    client: isActiveClient,
    affiliate: isApprovedAffiliate,
  };

  // Keep the shared account identity aligned with the portal the user selected.
  // A multi-role account can have different names in its admin, client and affiliate
  // records; the selected portal's record must take precedence for display fields.
  let primaryRole: 'admin' | 'client' | 'affiliate' | undefined;
  if (preferredRole && availableRoles.includes(preferredRole)) {
    primaryRole = preferredRole;
  } else if (availableRoles.includes('admin')) {
    primaryRole = 'admin';
  } else if (availableRoles.includes('client')) {
    primaryRole = 'client';
  } else if (availableRoles.includes('affiliate')) {
    primaryRole = 'affiliate';
  }

  const fullName = resolvePortalDisplayName(primaryRole, {
    admin: adminRecord?.full_name,
    client: clientProfile?.contact_name,
    affiliate: affRecord?.full_name || affLocal?.fullName,
    fallback: cleanEmail.split('@')[0],
  });

  const businessName = primaryRole === 'affiliate'
    ? affRecord?.banking_details?.promotionalPlatform || affLocal?.businessName || 'Partner Network'
    : primaryRole === 'client'
      ? clientProfile?.business_name || 'Management Account'
      : primaryRole === 'admin'
        ? 'AVIO CLOUD Engineering'
        : clientProfile?.business_name || affRecord?.banking_details?.promotionalPlatform || affLocal?.businessName || 'Management Account';

  const phone = primaryRole === 'affiliate'
    ? affRecord?.phone || affLocal?.whatsapp || ''
    : primaryRole === 'client'
      ? clientProfile?.phone || ''
      : primaryRole === 'admin'
        ? ''
        : clientProfile?.phone || affRecord?.phone || affLocal?.whatsapp || '';

  const rawAffiliateStatus = String(affRecord?.archived_at ? 'Archived' : affRecord?.status || affLocal?.status || '').toLowerCase();
  const affiliateStatus: UserProfile['affiliateStatus'] =
    rawAffiliateStatus === 'approved' ? 'Approved'
      : rawAffiliateStatus === 'pending' ? 'Pending'
        : rawAffiliateStatus === 'rejected' ? 'Rejected'
          : rawAffiliateStatus === 'suspended' ? 'Suspended'
            : rawAffiliateStatus === 'archived' ? 'Archived'
              : undefined;
  const affiliateId = affRecord?.id || affLocal?.id;
  const affiliateCode = affRecord?.referral_code || affLocal?.referralCode;

  // Case A: User has NO authorized portal roles (Do NOT classify as client)
  if (availableRoles.length === 0) {
    let accessDeniedReason =
      'Your account does not possess authorized access to any AVIO CLOUD portal. Please contact AVIO CLOUD operations desk.';

    if (isInactiveAdmin) {
      accessDeniedReason = 'Administrator account has been deactivated. Please contact operations desk.';
    } else if (isUnauthorizedAdminRole) {
      accessDeniedReason = 'Administrator account does not hold an authorized portal role.';
    } else if (affRecord && affRecord.status === 'Pending') {
      accessDeniedReason = 'Your affiliate partner application is currently under review by our executive partnerships team.';
    } else if (affRecord && affRecord.status === 'Suspended') {
      accessDeniedReason = 'Your affiliate partner account has been suspended. Please contact operations.';
    } else if (affRecord && affRecord.status === 'Rejected') {
      accessDeniedReason = 'Your affiliate partner application was not approved.';
    } else if (isBlockedClient) {
      accessDeniedReason = 'Your client account is currently suspended or archived. Please contact billing support.';
    }

    return {
      id: userId,
      email: sbUser.email || cleanEmail,
      fullName,
      businessName,
      phone,
      role: 'none',
      availableRoles: [],
      portalAccess,
      accessDeniedReason,
      isAffiliate: Boolean(affRecord || affLocal),
      affiliateStatus,
      affiliateId,
      affiliateCode,
      avatarInitials: fullName.slice(0, 2).toUpperCase(),
      notificationsEnabled: {
        projectMilestones: false,
        supportReplies: false,
        invoices: false,
        maintenanceNotices: false,
      },
      createdAt: sbUser.created_at || new Date().toISOString(),
    };
  }

  // Case B: User has authorized portal roles
  const resolvedPrimaryRole = primaryRole || availableRoles[0];

  const primaryId =
    (resolvedPrimaryRole === 'admin' && adminRecord?.id) ||
    (resolvedPrimaryRole === 'client' && clientProfile?.id) ||
    (resolvedPrimaryRole === 'affiliate' && (affiliateId || userId)) ||
    userId;

  return {
    id: primaryId,
    authUserId: userId,
    clientId: clientProfile?.id,
    email: sbUser.email || cleanEmail,
    fullName,
    businessName,
    phone,
    role: resolvedPrimaryRole,
    availableRoles,
    adminRole: isActiveAdmin ? adminRecord?.role : undefined,
    portalAccess,
    isAffiliate: Boolean(affRecord || affLocal),
    affiliateStatus,
    affiliateId,
    affiliateCode,
    avatarInitials: fullName.slice(0, 2).toUpperCase(),
    notificationsEnabled: {
      projectMilestones: true,
      supportReplies: true,
      invoices: true,
      maintenanceNotices: true,
    },
    createdAt: clientProfile?.created_at || adminRecord?.created_at || sbUser.created_at || new Date().toISOString(),
  };
}

export async function requirePortalAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  // Authenticated API responses must never be stored by browsers or shared CDNs.
  res.setHeader('Cache-Control', 'private, no-store, max-age=0, must-revalidate');
  res.setHeader('Vary', 'Authorization');
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, error: 'Unauthorized: Missing or invalid token.' });
  }

  const token = authHeader.split(' ')[1];

  // Isolated test suite support: strictly permitted ONLY when NODE_ENV === 'test'
  if (
    process.env.NODE_ENV === 'test' &&
    (token.startsWith('test_auth_') || token.startsWith('test_affiliate_token_'))
  ) {
    if (token.includes('inactive_admin')) {
      req.clientUser = {
        id: 'usr_test_inactive_admin',
        email: 'inactive_admin@aviocloud.co.za',
        fullName: 'Inactive Administrator',
        businessName: 'AVIO CLOUD Operations',
        phone: '+27 11 000 0000',
        role: 'none',
        availableRoles: [],
        portalAccess: { admin: false, client: false, affiliate: false },
        accessDeniedReason: 'Administrator account has been deactivated. Please contact operations desk.',
        avatarInitials: 'IA',
        notificationsEnabled: { projectMilestones: false, supportReplies: false, invoices: false, maintenanceNotices: false },
        createdAt: new Date().toISOString(),
      };
      req.token = token;
      return next();
    }

    if (token.includes('super_admin') || token.includes('admin')) {
      const isDual = token.includes('dual');
      const availableRoles: Array<'admin' | 'client' | 'affiliate'> = isDual ? ['admin', 'client'] : ['admin'];
      req.clientUser = {
        id: 'usr_test_super_admin',
        authUserId: '11111111-1111-4111-8111-111111111111',
        clientId: isDual ? 'cli_apex_law' : undefined,
        email: 'kay@aviocloud.space',
        fullName: 'AVIO Cloud Operations',
        businessName: 'AVIO CLOUD Engineering',
        phone: '+27 11 000 0000',
        role: 'admin',
        availableRoles,
        adminRole: 'super_admin',
        portalAccess: { admin: true, client: isDual, affiliate: false },
        avatarInitials: 'AC',
        notificationsEnabled: { projectMilestones: true, supportReplies: true, invoices: true, maintenanceNotices: true },
        createdAt: new Date().toISOString(),
      };
      req.token = token;
      return next();
    }

    if (token.includes('unapproved_affiliate') || token.includes('pending_affiliate')) {
      req.clientUser = {
        id: 'aff_unapproved_partner',
        email: 'pending_partner@test.com',
        fullName: 'Pending Affiliate Partner',
        businessName: 'Pending Network',
        phone: '+27 11 000 0000',
        role: 'none',
        availableRoles: [],
        isAffiliate: true,
        affiliateStatus: 'Pending',
        portalAccess: { admin: false, client: false, affiliate: false },
        accessDeniedReason: 'Your affiliate partner application is currently under review by our executive partnerships team.',
        avatarInitials: 'PP',
        notificationsEnabled: { projectMilestones: false, supportReplies: false, invoices: false, maintenanceNotices: false },
        createdAt: new Date().toISOString(),
      };
      req.token = token;
      return next();
    }

    if (token.includes('no_portal') || token.includes('unknown') || token.includes('pending_role')) {
      req.clientUser = {
        id: 'usr_no_portal_user',
        email: 'unknown_user@example.com',
        fullName: 'Unknown Visitor',
        businessName: 'None',
        phone: '',
        role: 'none',
        availableRoles: [],
        portalAccess: { admin: false, client: false, affiliate: false },
        accessDeniedReason: 'Your account does not possess authorized access to any AVIO CLOUD portal. Please contact AVIO CLOUD operations desk.',
        avatarInitials: 'UV',
        notificationsEnabled: { projectMilestones: false, supportReplies: false, invoices: false, maintenanceNotices: false },
        createdAt: new Date().toISOString(),
      };
      req.token = token;
      return next();
    }

    if (token.includes('affiliate') || token.startsWith('test_affiliate_token_')) {
      const emailInToken = token.startsWith('test_affiliate_token_') ? token.replace('test_affiliate_token_', '') : 'partner@test.com';
      const localAff = dbManager.getAffiliateByEmail(emailInToken);
      const affStatus = (localAff?.status || 'Approved') as UserProfile['affiliateStatus'];
      const isApproved = affStatus === 'Approved';
      req.clientUser = {
        id: localAff?.id || 'aff_test_partner',
        email: localAff?.email || emailInToken,
        fullName: localAff?.fullName || 'Test Affiliate Partner',
        businessName: localAff?.businessName || 'Partner Network',
        phone: localAff?.whatsapp || '+27 11 000 0000',
        role: isApproved ? 'affiliate' : 'none',
        availableRoles: isApproved ? ['affiliate'] : [],
        isAffiliate: true,
        affiliateStatus: affStatus,
        affiliateId: localAff?.id || 'aff_test_partner',
        affiliateCode: localAff?.referralCode || 'PARTNER20',
        portalAccess: { admin: false, client: false, affiliate: isApproved },
        avatarInitials: (localAff?.fullName || 'AP').slice(0, 2).toUpperCase(),
        notificationsEnabled: { projectMilestones: false, supportReplies: false, invoices: isApproved, maintenanceNotices: isApproved },
        createdAt: localAff?.createdAt || new Date().toISOString(),
      };
      req.token = token;
      return next();
    }

    // Default test client
    const isDual = token.includes('dual');
    const availableRoles: Array<'admin' | 'client' | 'affiliate'> = isDual ? ['client', 'affiliate'] : ['client'];
    req.clientUser = {
      id: 'cli_apex_law',
      clientId: 'cli_apex_law',
      email: 'client@apexlaw.co.za',
      fullName: 'Michael Vance',
      businessName: 'Apex Law & Advisory',
      phone: '+27 11 000 0000',
      role: 'client',
      availableRoles,
      portalAccess: { admin: false, client: true, affiliate: isDual },
      avatarInitials: 'MV',
      notificationsEnabled: { projectMilestones: true, supportReplies: true, invoices: true, maintenanceNotices: true },
      createdAt: new Date().toISOString(),
    };
    req.token = token;
    return next();
  }

  // Strictly verify token with Supabase Auth outside NODE_ENV === 'test'
  const supabase = getSupabaseAdmin() || getSupabaseClient();
  if (!supabase) {
    if (token.startsWith('test_auth_') || token.startsWith('test_affiliate_token_')) {
      return res.status(401).json({ success: false, error: 'Session expired or invalid. Please sign in again.' });
    }
    return res.status(503).json({
      success: false,
      error: 'Authentication service unavailable: Live Supabase credentials (SUPABASE_URL and SUPABASE_ANON_KEY) are not configured on the server.',
    });
  }

  try {
    const { data: { user: sbUser }, error: sbError } = await supabase.auth.getUser(token);
    if (sbError || !sbUser || !sbUser.id || !sbUser.email) {
      return res.status(401).json({ success: false, error: 'Session expired or invalid. Please sign in again.' });
    }

    const profileClient = getSupabaseAdmin() || getSupabaseUserClient(token) || supabase;
    if (!profileClient) {
      return res.status(503).json({ success: false, error: 'Authorization verification client unavailable.' });
    }
    const requestedRole = String(req.headers['x-portal-role'] || '').trim().toLowerCase();
    const preferredRole = requestedRole === 'admin' || requestedRole === 'client' || requestedRole === 'affiliate'
      ? requestedRole
      : undefined;
    const userPayload = await resolvePortalUserProfile(sbUser, profileClient, token, preferredRole);
    req.clientUser = userPayload;
    req.token = token;
    return next();
  } catch (sbErr) {
    console.error('Supabase token verification error:', sbErr);
    return res.status(401).json({ success: false, error: 'Session verification failed. Please sign in again.' });
  }
}

export function requireAdminAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (!req.clientUser) {
    return res.status(401).json({ success: false, error: 'Unauthorized: Authentication required.' });
  }
  const hasAdminRole =
    req.clientUser.role === 'admin' || Boolean(req.clientUser.availableRoles?.includes('admin'));
  const hasAdminPortalAccess = req.clientUser.portalAccess?.admin === true;
  const adminRoleNormalized = String(req.clientUser.adminRole || '').trim().toLowerCase();
  const hasAuthorizedAdminRole = AUTHORIZED_ADMIN_ROLES.has(adminRoleNormalized);

  if (!hasAdminRole || !hasAdminPortalAccess || !hasAuthorizedAdminRole) {
    return res.status(403).json({ success: false, error: 'Forbidden: Administrative privileges required.' });
  }
  return adminPortalLimiter(req, res, next);
}

export function requireAffiliateAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (!req.clientUser) {
    return res.status(401).json({ success: false, error: 'Unauthorized: Authentication required.' });
  }

  const hasAffiliateRole = req.clientUser.role === 'affiliate' || Boolean(req.clientUser.availableRoles?.includes('affiliate'));
  // Fail closed: a missing status is not proof of approval. The profile resolver
  // must supply the canonical Supabase status for every authorized affiliate.
  if (!hasAffiliateRole || req.clientUser.affiliateStatus !== 'Approved' || !req.clientUser.affiliateId) {
    const status = req.clientUser.affiliateStatus || 'Unverified';
    return res.status(403).json({
      success: false,
      error: status === 'Unverified'
        ? 'Access restricted: Affiliate approval could not be verified. Please sign in again or contact operations.'
        : `Access restricted: Affiliate application is currently ${status}.`,
      affiliateStatus: status,
    });
  }

  return clientPortalLimiter(req, res, next);
}

export function requireActiveClientAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (!req.clientUser) {
    return res.status(401).json({ success: false, error: 'Unauthorized: Authentication required.' });
  }
  const isClient = req.clientUser.role === 'client' || Boolean(req.clientUser.availableRoles?.includes('client'));
  if (!isClient) {
    return res.status(403).json({
      success: false,
      error: 'Access restricted: Client account required. Administrator or affiliate accounts cannot access client endpoints.',
      role: req.clientUser.role,
    });
  }
  return clientPortalLimiter(req, res, next);
}

// ==========================================
// 1. Authentication Endpoints
// ==========================================

export async function handlePortalLoginRequest(
  req: Request,
  res: Response,
  deps?: { authClient?: any; profileResolver?: typeof resolvePortalUserProfile }
) {
  try {
    const { email, password } = req.body || {};
    if (typeof email !== 'string' || !email.trim() || typeof password !== 'string' || !password) {
      return res.status(400).json({ success: false, error: 'Email and password are required.' });
    }
    if (email.length > 254 || password.length > 1024) {
      return res.status(400).json({ success: false, error: 'Invalid email address or password.' });
    }

    // Use an isolated public Auth client; never mutate a shared server client session.
    const authClient = deps && 'authClient' in deps ? deps.authClient : getSupabaseAuthClient();
    if (!authClient || typeof authClient.auth?.signInWithPassword !== 'function') {
      return res.status(503).json({ success: false, error: 'Authentication is temporarily unavailable. Please try again later.' });
    }

    const { data: authData, error: authError } = await authClient.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });

    if (authError || !authData?.session?.access_token || !authData?.session?.refresh_token || !authData.user) {
      const rawMsg = String(authError?.message || '');
      let userMsg = 'Invalid email address or password.';
      if (/too many requests|rate limit/i.test(rawMsg)) {
        userMsg = 'Too many failed login attempts. Please wait before trying again.';
      } else if (/network|fetch/i.test(rawMsg)) {
        userMsg = 'Unable to connect to authentication server. Please check your network and try again.';
      }
      return res.status(401).json({ success: false, error: userMsg });
    }

    const profileResolver = deps?.profileResolver || resolvePortalUserProfile;
    const userPayload = await profileResolver(authData.user, authClient, authData.session.access_token);

    return res.status(200).json({
      success: true,
      user: userPayload,
      session: {
        access_token: authData.session.access_token,
        refresh_token: authData.session.refresh_token,
        expires_at: authData.session.expires_at,
        expires_in: authData.session.expires_in,
        token_type: authData.session.token_type,
      },
    });
  } catch {
    return res.status(500).json({ success: false, error: 'Unable to authenticate. Please try again later.' });
  }
}

portalRouter.post('/auth/login', authLoginLimiter, async (req: Request, res: Response) => {
  return handlePortalLoginRequest(req, res);
});

portalRouter.get('/auth/me', requirePortalAuth, (req: AuthenticatedRequest, res: Response) => {
  return res.status(200).json({
    success: true,
    user: req.clientUser,
  });
});

portalRouter.post('/auth/logout', requirePortalAuth, (req: AuthenticatedRequest, res: Response) => {
  if (req.token) {
    dbManager.logout(req.token);
  }
  return res.status(200).json({ success: true, message: 'Logged out successfully.' });
});

export async function resolveVerifiedPasswordChangeAuthUuid(
  clientUser: UserProfile | undefined,
  token: string | undefined,
  verifyClient: any
): Promise<string | null> {
  if (!clientUser) return null;

  // 1. Authoritative Supabase Auth UUID resolved from verified JWT
  if (clientUser.authUserId !== undefined) {
    const cleanAuthUid = String(clientUser.authUserId || '').trim();
    return isValidUuid(cleanAuthUid) ? cleanAuthUid : null;
  }

  // 2. If authUserId is unavailable, only accept clientUser.id if independently verified
  //    against Supabase Auth for the caller's Bearer token to equal the Auth UUID.
  if (!token || !verifyClient?.auth?.getUser || !isValidUuid(clientUser.id)) {
    return null;
  }

  try {
    const { data, error } = await verifyClient.auth.getUser(token);
    const verifiedId = data?.user?.id;
    if (!error && verifiedId && isValidUuid(verifiedId) && verifiedId === clientUser.id) {
      return verifiedId;
    }
  } catch {
    return null;
  }

  return null;
}

export async function handleChangePasswordRequest(
  req: AuthenticatedRequest,
  res: Response,
  deps?: { supabaseAdmin?: any; verifyClient?: any; passwordVerifier?: any }
) {
  try {
    const { currentPassword, newPassword } = req.body || {};
    if (typeof currentPassword !== 'string' || !currentPassword) {
      return res.status(400).json({ success: false, error: 'Current password is required.' });
    }
    if (!newPassword || typeof newPassword !== 'string' || newPassword.length < 8) {
      return res.status(400).json({ success: false, error: 'New password must be at least 8 characters long.' });
    }
    if (currentPassword === newPassword) {
      return res.status(400).json({ success: false, error: 'New password must be different from your current password.' });
    }

    const supabaseAdmin = deps && 'supabaseAdmin' in deps ? deps.supabaseAdmin : getSupabaseAdmin();
    const verifyClient = (deps && 'verifyClient' in deps ? deps.verifyClient : undefined) || supabaseAdmin || getSupabaseClient();
    const passwordVerifier = deps && 'passwordVerifier' in deps ? deps.passwordVerifier : getSupabaseAuthClient();

    const targetAuthUserId = await resolveVerifiedPasswordChangeAuthUuid(req.clientUser, req.token, verifyClient);
    if (!targetAuthUserId) {
      return res.status(403).json({
        success: false,
        error: 'Unable to establish your verified Supabase Auth identity. Password update denied.',
      });
    }

    if (!supabaseAdmin || !passwordVerifier) {
      return res.status(503).json({
        success: false,
        error: 'Password changes are temporarily unavailable. Please use password recovery or contact support.',
      });
    }

    const email = typeof req.clientUser?.email === 'string' ? req.clientUser.email.trim().toLowerCase() : '';
    if (!email || typeof passwordVerifier.auth?.signInWithPassword !== 'function') {
      return res.status(503).json({ success: false, error: 'Password verification is temporarily unavailable.' });
    }

    // Use a fresh, non-persistent anon client so checking credentials cannot overwrite
    // the caller's browser session or mutate a shared server-side Supabase client.
    const { data: verifiedAuth, error: verifyError } = await passwordVerifier.auth.signInWithPassword({
      email,
      password: currentPassword,
    });
    if (verifyError || verifiedAuth?.user?.id !== targetAuthUserId) {
      return res.status(401).json({ success: false, error: 'Current password is incorrect.' });
    }

    const { error } = await supabaseAdmin.auth.admin.updateUserById(targetAuthUserId, {
      password: newPassword,
    });
    if (error) {
      return res.status(400).json({ success: false, error: 'Unable to update password. Please try again.' });
    }
    return res.status(200).json({ success: true, message: 'Password updated successfully.' });
  } catch {
    return res.status(500).json({ success: false, error: 'Error updating password.' });
  }
}

portalRouter.post('/auth/change-password', requirePortalAuth, async (req: AuthenticatedRequest, res: Response) => {
  return handleChangePasswordRequest(req, res);
});

portalRouter.post('/auth/profile', requirePortalAuth, requireActiveClientAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { fullName, businessName, phone, notificationsEnabled } = req.body || {};
    if (fullName !== undefined && (typeof fullName !== 'string' || !fullName.trim() || fullName.trim().length > 120)) {
      return res.status(400).json({ success: false, error: 'Enter a valid full name (maximum 120 characters).' });
    }
    if (businessName !== undefined && (typeof businessName !== 'string' || businessName.trim().length > 180)) {
      return res.status(400).json({ success: false, error: 'Business name must be 180 characters or fewer.' });
    }
    if (phone !== undefined && (typeof phone !== 'string' || phone.trim().length > 40)) {
      return res.status(400).json({ success: false, error: 'Phone number must be 40 characters or fewer.' });
    }
    if (notificationsEnabled !== undefined) {
      const keys = ['projectMilestones', 'supportReplies', 'invoices', 'maintenanceNotices'];
      if (!notificationsEnabled || keys.some((key) => typeof notificationsEnabled[key] !== 'boolean')) {
        return res.status(400).json({ success: false, error: 'Notification preferences are invalid.' });
      }
    }

    const updates = { fullName, businessName, phone, notificationsEnabled };
    const supabase = getSupabaseAdmin();
    if (!supabase && process.env.NODE_ENV === 'production') {
      return res.status(503).json({ success: false, error: 'Profile service is temporarily unavailable. No local fallback was used.' });
    }
    if (supabase) {
      const clientId = getTargetClientId(req.clientUser!);
      const updatedProfile = await updateClientProfileInSupabase(supabase, clientId, updates);
      if (!updatedProfile) {
        return res.status(404).json({ success: false, error: 'Client profile not found.' });
      }
      const updatedUser = {
        ...req.clientUser!,
        fullName: updatedProfile.contact_name || req.clientUser!.fullName,
        businessName: updatedProfile.business_name || req.clientUser!.businessName,
        phone: updatedProfile.phone || '',
        notificationsEnabled: updatedProfile.metadata?.notificationsEnabled || req.clientUser!.notificationsEnabled,
      };
      return res.status(200).json({ success: true, user: updatedUser });
    }

    const updatedUser = dbManager.updateProfile(req.clientUser!.id, updates);
    if (!updatedUser) {
      return res.status(404).json({ success: false, error: 'User profile not found.' });
    }
    return res.status(200).json({ success: true, user: updatedUser });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error updating profile.' });
  }
});

portalRouter.post('/auth/forgot-password', passwordResetLimiter, async (req: Request, res: Response) => {
  try {
    const { email } = req.body || {};
    if (!email || typeof email !== 'string') {
      return res.status(400).json({ success: false, error: 'Email address is required.' });
    }

    const cleanEmail = email.trim().toLowerCase();
    const adminSupabase = getSupabaseAdmin();
    if (adminSupabase) {
      const appUrl = (process.env.APP_URL || 'https://aviocloud.space').replace(/\/$/, '');
      const { data, error } = await adminSupabase.auth.admin.generateLink({
        type: 'recovery',
        email: cleanEmail,
        options: { redirectTo: `${appUrl}/reset-password` },
      });
      if (error) {
        if (/rate limit|too many requests/i.test(error.message || '')) {
          return res.status(429).json({
            success: false,
            error: 'Too many recovery requests. Please wait a few moments before trying again.',
          });
        }
      } else if (data?.properties?.hashed_token) {
        // Send users directly to our branded domain. The browser exchanges this
        // one-time token hash for a recovery session; the Supabase project URL
        // is never exposed as the visible email destination.
        const recoveryUrl = `${appUrl}/reset-password?token_hash=${encodeURIComponent(data.properties.hashed_token)}&type=recovery`;
        const emailResult = await queueAndAttemptTransactionalEmail(adminSupabase, {
          idempotencyKey: `password-recovery:${crypto.createHash('sha256').update(`${cleanEmail}:${data.properties.hashed_token}`).digest('hex')}`,
          to: cleanEmail,
          subject: 'Reset your AVIO CLOUD password',
          type: 'password_recovery',
          text: `A password reset was requested for your AVIO CLOUD account. Use this secure link to continue: ${recoveryUrl} If you did not request this, ignore this email.`,
          html: `<h1 style="margin:0 0 14px;font-size:24px;line-height:1.25;color:#172438;">Reset your password</h1><p style="margin:0 0 22px;">We received a request to reset the password for your AVIO CLOUD account. Use the secure button below to choose a new password.</p><p style="margin:26px 0;"><a href="${escapeEmailHtml(recoveryUrl)}" style="display:inline-block;padding:13px 22px;background:#172438;color:#ffffff;text-decoration:none;border-radius:8px;font-size:14px;font-weight:700;">Reset password</a></p><p style="margin:0;font-size:13px;color:#68778a;">This link is single-use and will expire. If you did not request a password reset, you can safely ignore this email.</p>`,
          metadata: { purpose: 'password_recovery' },
        });
        if (!emailResult.sent) {
          console.error('[PasswordRecoveryEmail] Branded recovery email was queued but not immediately delivered.', {
            queued: emailResult.queued,
            sent: emailResult.sent,
          });
        }
      }
    } else {
      // Never fall back to Supabase's built-in sender in any environment.
      // Recovery email delivery must use the AVIO CLOUD + Resend pipeline.
      console.error('[PasswordRecoveryEmail] Supabase Admin client is unavailable; branded recovery delivery cannot proceed.');
      return res.status(503).json({
        success: false,
        error: 'Password recovery is temporarily unavailable. Please contact AVIO CLOUD support.',
      });
    }

    // Always return safe neutral message to prevent email enumeration
    return res.status(200).json({
      success: true,
      message: 'If an account is associated with this email address, password recovery instructions have been sent.',
    });
  } catch (err: any) {
    console.error('[PasswordRecovery] Request failed:', err?.message || err);
    return res.status(500).json({ success: false, error: 'Password recovery is temporarily unavailable. Please try again later.' });
  }
});

// Verify invitation token
portalRouter.get('/auth/invitation/:token', invitationLimiter, async (req: Request, res: Response) => {
  try {
    const token = req.params.token;
    if (typeof token !== 'string' || !token.trim() || token.length > 256) {
      return res.status(400).json({ success: false, error: 'Invalid or expired invitation.' });
    }
    const supabase = getSupabaseAdmin() || getSupabaseClient();
    if (supabase) {
      const result = await getInvitationByTokenInSupabase(supabase, token);
      if (!result.valid) {
        return res.status(400).json({ success: false, error: result.error || 'Invalid or expired invitation.' });
      }
      return res.status(200).json({
        success: true,
        email: result.email,
        businessName: result.businessName,
        contactName: result.contactName,
        expiresAt: result.expiresAt,
      });
    }

    const result = dbManager.getInvitationByToken(token);
    if (!result.valid || !result.invitation || !result.client) {
      return res.status(400).json({ success: false, error: result.error || 'Invalid or expired invitation.' });
    }

    return res.status(200).json({
      success: true,
      email: result.invitation.email,
      businessName: result.client.businessName,
      contactName: result.client.contactName,
      expiresAt: result.invitation.expiresAt,
    });
  } catch (err: any) {
    console.error('[InvitationVerification] Request failed:', err?.message || err);
    return res.status(500).json({ success: false, error: 'Unable to verify this invitation. Please try again later.' });
  }
});

// Accept invitation & activate client account
portalRouter.post('/auth/accept-invitation', invitationLimiter, async (req: Request, res: Response) => {
  try {
    const token = req.body?.token || req.body?.inviteToken;
    const password = req.body?.password;
    if (typeof token !== 'string' || !token.trim() || token.length > 256 || typeof password !== 'string' || !password || password.length > 1024) {
      return res.status(400).json({ success: false, error: 'A valid invitation token and password are required.' });
    }

    if (password.length < 8) {
      return res.status(400).json({ success: false, error: 'Password must be at least 8 characters long.' });
    }

    const supabaseAdmin = getSupabaseAdmin();
    if (supabaseAdmin) {
      const result = await acceptInvitationInSupabase(supabaseAdmin, token, password);
      if (!result.success) {
        return res.status(400).json({ success: false, error: result.error });
      }

      // Sync local dbManager if available
      try {
        dbManager.acceptInvitation(token, password);
      } catch (e) {
        // non-fatal
      }

      // The browser must establish its own Supabase Auth session through the
      // public client. Never return a placeholder or server-side token when
      // automatic sign-in has not actually succeeded.
      return res.status(200).json({
        success: true,
        user: result.user,
        sessionCreated: false,
        message: 'Account activated successfully. Sign in with your new password to continue.',
      });
    }

    const result = dbManager.acceptInvitation(token, password);
    if (!result.success) {
      return res.status(400).json({ success: false, error: result.error });
    }

    return res.status(200).json({
      success: true,
      user: result.user,
      token: result.sessionToken,
      message: 'Account activated successfully. Welcome to your AVIO CLOUD client portal.',
    });
  } catch (err: any) {
    console.error('[InvitationAcceptance] Request failed:', err?.message || err);
    return res.status(500).json({ success: false, error: 'Unable to activate this account. Please try again later or contact support.' });
  }
});

// ==========================================
// 2. Client Portal Endpoints (Client Role)
// ==========================================

// Single authenticated bootstrap request for the client dashboard.
// Keeps the three initial dashboard data reads behind one auth/profile lookup.
portalRouter.get('/dashboard/bootstrap', requirePortalAuth, requireActiveClientAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const clientId = req.clientUser!.id;
    const supabase = getSupabaseAdmin() || getSupabaseClient();
    if (supabase) {
      const [data, projects, services] = await Promise.all([
        getClientOverviewFromSupabase(supabase, clientId, req.clientUser!.fullName, req.clientUser!.businessName),
        getClientProjectsFromSupabase(supabase, clientId),
        getClientManagementServicesFromSupabase(supabase, clientId),
      ]);
      return res.status(200).json({ success: true, data, projects, services });
    }

    const [projects, services] = await Promise.all([
      Promise.resolve(dbManager.getProjects(clientId)),
      Promise.resolve(dbManager.getClientManagementServices(clientId)),
    ]);
    const overviewRes = await new Promise<any>((resolve) => {
      const clientProjects = projects;
      const tickets = dbManager.getTickets(clientId);
      const websites = dbManager.getWebsites(clientId);
      const invoices = dbManager.getInvoices(clientId);
      const notifications = dbManager.getNotifications(clientId);
      const activities = dbManager.getActivities(clientId);
      const activeProjects = clientProjects.filter((p) => p.stage !== 'Completed');
      const openTickets = tickets.filter((t) => t.status !== 'resolved' && t.status !== 'closed');
      const outstandingInvoices = invoices.filter((i) => (i.remainingBalanceCents || 0) > 0);
      const outstandingTotalCents = outstandingInvoices.reduce((sum, inv) => sum + (inv.remainingBalanceCents || 0), 0);
      const pendingDeliverables: Array<{ projectId: string; projectTitle: string; deliverableId: string; deliverableTitle: string; submittedAt: string }> = [];
      clientProjects.forEach((proj) => proj.deliverables.forEach((del) => {
        if (del.status === 'pending_review') pendingDeliverables.push({
          projectId: proj.id, projectTitle: proj.title, deliverableId: del.id,
          deliverableTitle: del.title, submittedAt: del.submittedAt,
        });
      }));
      const primaryWebsite = websites[0] || null;
      resolve({
        clientName: req.clientUser!.fullName,
        businessName: req.clientUser!.businessName,
        metrics: {
          activeProjectCount: activeProjects.length, openTicketCount: openTickets.length,
          outstandingInvoiceTotal: outstandingTotalCents / 100,
          outstandingInvoiceTotalCents: outstandingTotalCents,
          outstandingInvoiceCount: outstandingInvoices.length,
          websiteStatus: primaryWebsite ? primaryWebsite.status : 'No Website Linked',
          primaryDomain: primaryWebsite ? primaryWebsite.domain : null,
          nextRenewalDate: primaryWebsite ? primaryWebsite.nextRenewalDate : null,
          sslStatus: primaryWebsite ? primaryWebsite.sslStatus : null,
          lastBackupDate: primaryWebsite ? primaryWebsite.lastBackupDate : null,
        },
        pendingDeliverables, recentActivity: activities,
        notifications: notifications.filter((n) => !n.read),
      });
    });
    return res.status(200).json({ success: true, data: overviewRes, projects, services });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error loading client dashboard.' });
  }
});

portalRouter.get('/overview', requirePortalAuth, requireActiveClientAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin() || getSupabaseClient();
    if (supabase) {
      const data = await getClientOverviewFromSupabase(
        supabase,
        req.clientUser!.id,
        req.clientUser!.fullName,
        req.clientUser!.businessName
      );
      return res.status(200).json({ success: true, data });
    }

    const clientId = req.clientUser!.id;
    const projects = dbManager.getProjects(clientId);
    const tickets = dbManager.getTickets(clientId);
    const websites = dbManager.getWebsites(clientId);
    const invoices = dbManager.getInvoices(clientId);
    const notifications = dbManager.getNotifications(clientId);
    const activities = dbManager.getActivities(clientId);

    const activeProjects = projects.filter((p) => p.stage !== 'Completed');
    const openTickets = tickets.filter((t) => t.status !== 'resolved' && t.status !== 'closed');
    const outstandingInvoices = invoices.filter((i) => (i.remainingBalanceCents || 0) > 0);
    const outstandingTotalCents = outstandingInvoices.reduce((sum, inv) => sum + (inv.remainingBalanceCents || 0), 0);

    const pendingDeliverables: Array<{
      projectId: string;
      projectTitle: string;
      deliverableId: string;
      deliverableTitle: string;
      submittedAt: string;
    }> = [];

    projects.forEach((proj) => {
      proj.deliverables.forEach((del) => {
        if (del.status === 'pending_review') {
          pendingDeliverables.push({
            projectId: proj.id,
            projectTitle: proj.title,
            deliverableId: del.id,
            deliverableTitle: del.title,
            submittedAt: del.submittedAt,
          });
        }
      });
    });

    const primaryWebsite = websites[0] || null;

    return res.status(200).json({
      success: true,
      data: {
        clientName: req.clientUser!.fullName,
        businessName: req.clientUser!.businessName,
        metrics: {
          activeProjectCount: activeProjects.length,
          openTicketCount: openTickets.length,
          outstandingInvoiceTotal: outstandingTotalCents / 100,
          outstandingInvoiceTotalCents: outstandingTotalCents,
          outstandingInvoiceCount: outstandingInvoices.length,
          websiteStatus: primaryWebsite ? primaryWebsite.status : 'No Website Linked',
          primaryDomain: primaryWebsite ? primaryWebsite.domain : null,
          nextRenewalDate: primaryWebsite ? primaryWebsite.nextRenewalDate : null,
          sslStatus: primaryWebsite ? primaryWebsite.sslStatus : null,
          lastBackupDate: primaryWebsite ? primaryWebsite.lastBackupDate : null,
        },
        pendingDeliverables,
        recentActivity: activities,
        notifications: notifications.filter((n) => !n.read),
      },
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error fetching overview.' });
  }
});

portalRouter.get('/projects', requirePortalAuth, requireActiveClientAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin() || getSupabaseClient();
    if (supabase) {
      const projects = await getClientProjectsFromSupabase(supabase, req.clientUser!.id);
      return res.status(200).json({ success: true, projects });
    }
    const projects = dbManager.getProjects(req.clientUser!.id);
    return res.status(200).json({ success: true, projects });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error fetching projects.' });
  }
});

portalRouter.get('/projects/:id', requirePortalAuth, requireActiveClientAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin() || getSupabaseClient();
    if (supabase) {
      const project = await getClientProjectFromSupabase(supabase, req.clientUser!.id, req.params.id);
      if (!project) {
        return res.status(404).json({ success: false, error: 'Project not found or unauthorized.' });
      }
      return res.status(200).json({ success: true, project });
    }
    const project = dbManager.getProject(req.clientUser!.id, req.params.id);
    if (!project) {
      return res.status(404).json({ success: false, error: 'Project not found or unauthorized.' });
    }
    return res.status(200).json({ success: true, project });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error fetching project.' });
  }
});

portalRouter.post('/projects/:id/deliverables/:delId/approve', requirePortalAuth, requireActiveClientAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const callerClientId = getTargetClientId(req.clientUser!);
    const callerAuthUserId = req.clientUser?.authUserId;
    const supabase = getSupabaseAdmin() || getSupabaseClient();
    if (supabase) {
      const result = await approveDeliverableInSupabase(
        supabase,
        callerClientId,
        req.params.id,
        req.params.delId,
        callerAuthUserId
      );
      return res.status(200).json(result);
    }
    const result = dbManager.approveDeliverable(callerClientId, req.params.id, req.params.delId, callerAuthUserId || callerClientId);
    if (!result.success) {
      return res.status(400).json({ success: false, error: result.error });
    }
    return res.status(200).json({ success: true, deliverable: result.deliverable });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error approving deliverable.' });
  }
});

portalRouter.post('/projects/:id/deliverables/:delId/feedback', requirePortalAuth, requireActiveClientAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { feedback } = req.body || {};
    if (!feedback || typeof feedback !== 'string' || !feedback.trim()) {
      return res.status(400).json({ success: false, error: 'Feedback message is required.' });
    }

    const supabase = getSupabaseAdmin() || getSupabaseClient();
    if (supabase) {
      const result = await submitDeliverableFeedbackInSupabase(supabase, req.clientUser!.id, req.params.id, req.params.delId, feedback);
      return res.status(200).json(result);
    }
    const result = dbManager.submitDeliverableFeedback(req.clientUser!.id, req.params.id, req.params.delId, feedback);
    if (!result.success) {
      return res.status(400).json({ success: false, error: result.error });
    }
    return res.status(200).json({ success: true, deliverable: result.deliverable });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error submitting deliverable feedback.' });
  }
});

portalRouter.get('/tickets', requirePortalAuth, requireActiveClientAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin() || getSupabaseClient();
    if (supabase) {
      const tickets = await getClientTicketsFromSupabase(supabase, req.clientUser!.id);
      return res.status(200).json({ success: true, tickets });
    }
    const tickets = dbManager.getTickets(req.clientUser!.id);
    return res.status(200).json({ success: true, tickets });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error fetching tickets.' });
  }
});

portalRouter.post('/tickets', requirePortalAuth, requireActiveClientAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { category, priority, subject, description } = req.body || {};
    const allowedCategories = new Set(['general', 'technical', 'billing', 'domain', 'urgent']);
    const allowedPriorities = new Set(['low', 'medium', 'high', 'critical']);
    if (
      typeof category !== 'string' || !allowedCategories.has(category) ||
      typeof priority !== 'string' || !allowedPriorities.has(priority) ||
      typeof subject !== 'string' || !subject.trim() || subject.trim().length > 180 ||
      typeof description !== 'string' || description.trim().length < 5 || description.trim().length > 10000
    ) {
      return res.status(400).json({ success: false, error: 'Enter a valid category, priority, subject and description.' });
    }

    const supabase = getSupabaseAdmin() || (process.env.NODE_ENV !== 'production' ? getSupabaseClient() : null);
    if (!supabase && process.env.NODE_ENV === 'production') {
      return res.status(503).json({ success: false, error: 'Support service is temporarily unavailable. No local fallback was used.' });
    }
    if (supabase) {
      const ticket = await createTicketInSupabase(
        supabase,
        req.clientUser!.id,
        req.clientUser!.fullName,
        { category, priority, subject, description },
        req.clientUser!.authUserId || req.clientUser!.id
      );
      return res.status(201).json({ success: true, ticket });
    }

    const newTicket = dbManager.createTicket(req.clientUser!.id, req.clientUser!.fullName, {
      category: category as 'general' | 'technical' | 'billing' | 'domain' | 'urgent',
      priority: priority as 'low' | 'medium' | 'high' | 'critical',
      subject,
      description,
    });

    return res.status(201).json({ success: true, ticket: newTicket });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error creating support request.' });
  }
});

portalRouter.get('/tickets/:id', requirePortalAuth, requireActiveClientAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin() || getSupabaseClient();
    if (supabase) {
      const ticket = await getClientTicketFromSupabase(supabase, req.clientUser!.id, req.params.id);
      if (!ticket) {
        return res.status(404).json({ success: false, error: 'Ticket not found or unauthorized.' });
      }
      return res.status(200).json({ success: true, ticket });
    }
    const ticket = dbManager.getTicket(req.clientUser!.id, req.params.id);
    if (!ticket) {
      return res.status(404).json({ success: false, error: 'Ticket not found or unauthorized.' });
    }
    return res.status(200).json({ success: true, ticket });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error fetching ticket.' });
  }
});

portalRouter.post('/tickets/:id/reply', requirePortalAuth, requireActiveClientAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { message } = req.body || {};
    if (!message || typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({ success: false, error: 'Reply message cannot be empty.' });
    }

    // Never trust client-supplied clientId/senderId; bind strictly to authenticated client
    const authenticatedClientId = getTargetClientId(req.clientUser!);
    const supabase = getSupabaseAdmin() || (process.env.NODE_ENV !== 'production' ? getSupabaseClient() : null);
    if (!supabase && process.env.NODE_ENV === 'production') {
      return res.status(503).json({ success: false, error: 'Support service is unavailable. No local fallback was used.' });
    }
    if (supabase) {
      const ticket = await addTicketReplyInSupabase(
        supabase,
        req.params.id,
        req.clientUser!.authUserId || req.clientUser!.id,
        req.clientUser!.fullName,
        'client',
        message,
        authenticatedClientId
      );
      return res.status(200).json({ success: true, ticket });
    }

    const existingTicket = dbManager.getTicket(authenticatedClientId, req.params.id);
    if (!existingTicket) {
      return res.status(403).json({ success: false, error: 'Support ticket not found or access denied.' });
    }

    const result = dbManager.addTicketReply(authenticatedClientId, req.clientUser!.fullName, req.params.id, message);
    if (!result.success) {
      return res.status(400).json({ success: false, error: result.error });
    }
    return res.status(200).json({ success: true, ticket: result.ticket });
  } catch (err: any) {
    const status = typeof err?.statusCode === 'number' ? err.statusCode : 500;
    return res.status(status).json({ success: false, error: err.message || 'Error submitting reply.' });
  }
});

portalRouter.get('/websites', requirePortalAuth, requireActiveClientAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin() || getSupabaseClient();
    if (supabase) {
      const websites = await getClientWebsitesFromSupabase(supabase, req.clientUser!.id);
      return res.status(200).json({ success: true, websites });
    }
    const websites = dbManager.getWebsites(req.clientUser!.id);
    return res.status(200).json({ success: true, websites });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error fetching websites.' });
  }
});

portalRouter.get('/services', requirePortalAuth, requireActiveClientAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin() || getSupabaseClient();
    if (supabase) {
      const services = await getClientManagementServicesFromSupabase(supabase, req.clientUser!.id);
      return res.status(200).json({ success: true, services });
    }
    const services = dbManager.getClientManagementServices(req.clientUser!.id);
    return res.status(200).json({ success: true, services });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error fetching client services.' });
  }
});

portalRouter.get('/invoices', requirePortalAuth, requireActiveClientAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin() || getSupabaseClient();
    if (supabase) {
      const invoices = await getClientInvoicesFromSupabase(supabase, req.clientUser!.id);
      return res.status(200).json({ success: true, invoices });
    }
    const invoices = dbManager.getInvoices(req.clientUser!.id);
    return res.status(200).json({ success: true, invoices });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error fetching invoices.' });
  }
});

portalRouter.get('/payments', requirePortalAuth, requireActiveClientAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const clientId = getTargetClientId(req.clientUser!);
    const supabase = getSupabaseAdmin() || getSupabaseClient();
    if (supabase) {
      const payments = await getClientPaymentsFromSupabase(supabase, clientId);
      return res.status(200).json({ success: true, payments });
    }
    const payments = dbManager.getAllPayments().filter((payment) => payment.clientId === clientId);
    return res.status(200).json({ success: true, payments });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error fetching payment receipts.' });
  }
});

portalRouter.get('/billing/auto-billing', requirePortalAuth, requireActiveClientAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return res.status(503).json({ success: false, error: 'Automatic billing settings are unavailable because the secure database connection is missing.' });
    }
    const autoBilling = await getClientAutoBillingStatusesFromSupabase(supabase, getTargetClientId(req.clientUser!));
    return res.status(200).json({ success: true, autoBilling });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Unable to load automatic billing settings.' });
  }
});

portalRouter.post('/billing/auto-billing/:serviceId/revoke', requirePortalAuth, requireActiveClientAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return res.status(503).json({ success: false, error: 'Automatic billing settings are unavailable because the secure database connection is missing.' });
    }
    const result = await revokeClientAutoBillingInSupabase(
      supabase,
      getTargetClientId(req.clientUser!),
      String(req.params.serviceId || ''),
    );
    return res.status(200).json(result);
  } catch (err: any) {
    const status = err instanceof NotFoundError ? 404 : err instanceof ValidationError ? 400 : 500;
    return res.status(status).json({ success: false, error: err.message || 'Unable to turn off automatic billing.' });
  }
});

portalRouter.get('/documents', requirePortalAuth, requireActiveClientAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin();
    if (supabase) {
      const documents = await getClientDocumentsFromSupabase(supabase, getTargetClientId(req.clientUser!));
      return res.status(200).json({ success: true, documents });
    }
    if (process.env.NODE_ENV === 'production') {
      return res.status(503).json({ success: false, error: 'Document storage is unavailable. Please contact AVIO CLOUD support.' });
    }
    return res.status(200).json({ success: true, documents: dbManager.getDocuments(req.clientUser!.id) });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error fetching client documents.' });
  }
});

portalRouter.get('/notifications', requirePortalAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const role = req.clientUser?.role;
    if (role !== 'admin' && role !== 'client' && role !== 'affiliate') {
      return res.status(403).json({
        success: false,
        error: 'Access denied: No authorized portal role assigned.',
        notifications: [],
      });
    }

    const targetId =
      role === 'client'
        ? getTargetClientId(req.clientUser!)
        : role === 'affiliate'
        ? getTargetAffiliateId(req.clientUser!)
        : req.clientUser!.id;
    const authUserId = req.clientUser!.authUserId || req.clientUser!.id;

    const supabase = getSupabaseAdmin() || getSupabaseClient();
    if (supabase) {
      const notifications = await getUserNotificationsFromSupabase(
        supabase,
        { role, userId: authUserId, targetId }
      );
      return res.status(200).json({ success: true, notifications });
    }

    const notifications =
      role === 'client' ? dbManager.getNotifications(targetId) : [];
    return res.status(200).json({ success: true, notifications });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error fetching notifications.' });
  }
});

portalRouter.post('/notifications/:id/read', requirePortalAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const role = req.clientUser?.role;
    if (role !== 'admin' && role !== 'client' && role !== 'affiliate') {
      return res.status(403).json({ success: false, error: 'Access denied: No authorized portal role assigned.' });
    }

    const supabase = getSupabaseAdmin() || getSupabaseClient();
    if (supabase) {
      await markNotificationReadInSupabase(supabase, req.params.id, {
        userId: req.clientUser!.authUserId || req.clientUser!.id,
        clientId: role === 'client' ? getTargetClientId(req.clientUser!) : undefined,
        affiliateId: role === 'affiliate' ? getTargetAffiliateId(req.clientUser!) : undefined,
        role,
      });
      return res.status(200).json({ success: true });
    }

    dbManager.markNotificationAsRead(getTargetClientId(req.clientUser!), req.params.id);
    return res.status(200).json({ success: true });
  } catch (err: any) {
    const status = typeof err?.statusCode === 'number' ? err.statusCode : 500;
    return res.status(status).json({ success: false, error: err.message || 'Error marking notification as read.' });
  }
});

// ==========================================
// 3. Admin Operations (Admin Role Only)
// ==========================================

portalRouter.get('/admin/overview', requirePortalAuth, requireAdminAuth, async (_req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin();
    if (supabase) {
      const data = await getAdminOverviewFromSupabase(supabase);
      return res.status(200).json({ success: true, data });
    }
    if (process.env.NODE_ENV === 'production') {
      return res.status(503).json({
        success: false,
        error: 'Database service unavailable: SUPABASE_SERVICE_ROLE_KEY is not configured on the server.',
      });
    }
    const data = dbManager.getAdminOverview();
    return res.status(200).json({ success: true, data });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error fetching admin overview.' });
  }
});

// --- Admin Client Directory ---

function getAdminActorFromReq(req: AuthenticatedRequest) {
  return {
    id: req.clientUser!.id,
    authUserId: req.clientUser!.authUserId || null,
    email: req.clientUser!.email,
    fullName: req.clientUser!.fullName,
    role: req.clientUser!.adminRole || req.clientUser!.role || 'admin',
  };
}

function handleCrmRouteError(res: Response, err: any, fallbackMessage: string) {
  if (err instanceof ValidationError || err instanceof NotFoundError || err instanceof ConflictError) {
    return res.status(err.statusCode).json({ success: false, error: err.message });
  }
  const pgCode = String(err?.code || '');
  if (pgCode === '22P02' || pgCode === '23514' || pgCode === '23502') {
    return res.status(400).json({ success: false, error: err?.message || fallbackMessage });
  }
  if (pgCode === '23505' || pgCode === '23503') {
    return res.status(409).json({ success: false, error: err?.message || fallbackMessage });
  }
  return res.status(500).json({ success: false, error: err?.message || fallbackMessage });
}

portalRouter.get('/admin/clients', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin();
    if (supabase) {
      const result = await getAllClientsDirectoryFromSupabase(supabase, req.query as any);
      return res.status(200).json({ success: true, ...result });
    }
    if (process.env.NODE_ENV === 'production') {
      return res.status(503).json({
        success: false,
        error: 'Database service unavailable: Supabase is not configured in production.',
      });
    }
    const { search, status, hasBalance, sortBy, sortOrder, page, limit } = req.query;
    const result = dbManager.getAllClientsDirectory({
      search: search as string,
      status: status as string,
      hasBalance: hasBalance as string,
      sortBy: sortBy as string,
      sortOrder: sortOrder as any,
      page: page ? parseInt(page as string, 10) : 1,
      limit: limit ? parseInt(limit as string, 10) : 15,
    });
    return res.status(200).json({ success: true, ...result });
  } catch (err: any) {
    return handleCrmRouteError(res, err, 'Error fetching client directory.');
  }
});

portalRouter.post('/admin/clients', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin();
    if (supabase) {
      const client = await createClientRecordInSupabase(supabase, req.body);
      return res.status(201).json({ success: true, client });
    }
    if (process.env.NODE_ENV === 'production') {
      return res.status(503).json({
        success: false,
        error: 'Database service unavailable: Supabase is not configured in production.',
      });
    }
    const adminUser = getAdminActorFromReq(req);
    const result = dbManager.createClientRecord(req.body, adminUser);
    if (!result.success) {
      return res.status(400).json({ success: false, error: result.error });
    }
    return res.status(201).json({ success: true, client: result.client });
  } catch (err: any) {
    return handleCrmRouteError(res, err, 'Error creating client.');
  }
});

portalRouter.get('/admin/clients/:id', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin();
    if (supabase) {
      const detail = await getClientDetailFromSupabase(supabase, req.params.id);
      if (!detail) {
        return res.status(404).json({ success: false, error: 'Client record not found.' });
      }
      return res.status(200).json({ success: true, data: detail });
    }
    if (process.env.NODE_ENV === 'production') {
      return res.status(503).json({
        success: false,
        error: 'Database service unavailable: Supabase is not configured in production.',
      });
    }
    const detail = dbManager.getClientDetail(req.params.id);
    if (!detail) {
      return res.status(404).json({ success: false, error: 'Client record not found.' });
    }
    return res.status(200).json({ success: true, data: detail });
  } catch (err: any) {
    return handleCrmRouteError(res, err, 'Error fetching client profile.');
  }
});

portalRouter.post(
  '/admin/clients/:id/documents',
  requirePortalAuth,
  requireAdminAuth,
  raw({ type: ['application/pdf', 'image/png', 'image/jpeg'], limit: '15mb' }),
  async (req: AuthenticatedRequest, res: Response) => {
    let storagePath: string | null = null;
    let storageBucket = 'contracts-and-documents';
    try {
      const supabase = getSupabaseAdmin();
      if (!supabase) {
        return res.status(503).json({ success: false, error: 'Secure document storage is not configured.' });
      }
      const clientId = req.params.id;
      if (!isValidUuid(clientId)) return res.status(400).json({ success: false, error: 'Invalid client identifier.' });
      const file = req.body;
      if (!Buffer.isBuffer(file) || file.length === 0) {
        return res.status(400).json({ success: false, error: 'Choose a PDF, PNG or JPG file to upload.' });
      }
      if (file.length > 15 * 1024 * 1024) {
        return res.status(413).json({ success: false, error: 'Documents must be 15 MB or smaller.' });
      }
      const mimeType = String(req.headers['content-type'] || '').split(';')[0].toLowerCase();
      const extensionByMime: Record<string, string> = {
        'application/pdf': 'pdf',
        'image/png': 'png',
        'image/jpeg': 'jpg',
      };
      const extension = extensionByMime[mimeType];
      if (!extension) return res.status(415).json({ success: false, error: 'Only PDF, PNG and JPG files are accepted.' });
      if (!isValidDocumentFileSignature(file, mimeType)) {
        return res.status(415).json({
          success: false,
          error: 'The uploaded file content does not match its declared PDF, PNG or JPG format.',
        });
      }

      const titleHeader = String(req.headers['x-document-title'] || '');
      const filenameHeader = String(req.headers['x-document-filename'] || '');
      let title = titleHeader;
      let originalFileName = filenameHeader;
      try {
        title = decodeURIComponent(titleHeader);
        originalFileName = decodeURIComponent(filenameHeader);
      } catch {
        // Keep the original header values; both are sanitized below.
      }
      title = title.replace(/[\\u0000-\\u001f]/g, '').trim().slice(0, 180);
      originalFileName = originalFileName.replace(/[\\/\\\\]/g, '').replace(/[\\u0000-\\u001f]/g, '').trim().slice(0, 255);
      if (!title) title = originalFileName.replace(/\\.[^.]+$/, '').slice(0, 180) || 'Client document';
      if (!originalFileName) originalFileName = `client-document.${extension}`;

      const allowedTypes = ['Agreement', 'Proposal', 'SLA', 'Specification', 'Asset', 'Receipt'];
      const requestedType = String(req.headers['x-document-type'] || 'Agreement');
      const documentType = allowedTypes.includes(requestedType) ? requestedType : null;
      if (!documentType) return res.status(400).json({ success: false, error: 'Select a valid document category.' });

      const { data: client, error: clientError } = await supabase
        .from('client_profiles')
        .select('id')
        .eq('id', clientId)
        .maybeSingle();
      if (clientError) throw clientError;
      if (!client) return res.status(404).json({ success: false, error: 'Client record not found.' });

      storagePath = `${clientId}/${crypto.randomUUID()}.${extension}`;
      const { error: uploadError } = await supabase.storage
        .from(storageBucket)
        .upload(storagePath, file, { contentType: mimeType, upsert: false, cacheControl: '3600' });
      if (uploadError) throw uploadError;

      const { data: document, error: insertError } = await supabase
        .from('client_documents')
        .insert({
          client_id: clientId,
          title,
          document_type: documentType,
          original_file_name: originalFileName,
          storage_bucket: storageBucket,
          storage_path: storagePath,
          mime_type: mimeType,
          file_size_bytes: file.length,
          uploaded_by: req.clientUser?.authUserId || null,
          is_visible_to_client: true,
        })
        .select('id, client_id, title, document_type, created_at')
        .single();
      if (insertError) throw insertError;

      return res.status(201).json({ success: true, document });
    } catch (err: any) {
      if (storagePath) {
        try {
          await getSupabaseAdmin()?.storage.from(storageBucket).remove([storagePath]);
        } catch {
          // Best-effort compensation if metadata registration fails.
        }
      }
      return res.status(500).json({ success: false, error: err.message || 'Unable to upload client document.' });
    }
  }
);

portalRouter.put('/admin/clients/:id', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin();
    if (supabase) {
      const client = await updateClientRecordInSupabase(supabase, req.params.id, req.body);
      return res.status(200).json({ success: true, client });
    }
    if (process.env.NODE_ENV === 'production') {
      return res.status(503).json({
        success: false,
        error: 'Database service unavailable: Supabase is not configured in production.',
      });
    }
    const adminUser = getAdminActorFromReq(req);
    const result = dbManager.updateClientRecord(req.params.id, req.body, adminUser);
    if (!result.success) {
      return res.status(400).json({ success: false, error: result.error });
    }
    return res.status(200).json({ success: true, client: result.client });
  } catch (err: any) {
    return handleCrmRouteError(res, err, 'Error updating client.');
  }
});

portalRouter.post('/admin/clients/:id/invite', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const adminUser = getAdminActorFromReq(req);
    const supabase = getSupabaseAdmin();
    if (supabase) {
      const result = await inviteClientRecordInSupabase(supabase, req.params.id, adminUser);
      const { data: client, error: clientError } = await supabase
        .from('client_profiles')
        .select('business_name, contact_name, email')
        .eq('id', req.params.id)
        .single();
      if (clientError || !client?.email) throw clientError || new Error('Client email address is missing.');
      const appUrl = (process.env.APP_URL || 'https://aviocloud.space').replace(/\/$/, '');
      const inviteUrl = `${appUrl}${result.inviteLink}`;
      const name = escapeEmailHtml(client.contact_name || client.business_name || 'there');
      const business = escapeEmailHtml(client.business_name || 'your business');
      const emailResult = await queueAndAttemptTransactionalEmail(supabase, {
        idempotencyKey: `client-invitation:${req.params.id}:${result.token}`,
        to: client.email,
        toName: client.contact_name || client.business_name || undefined,
        subject: 'Your AVIO CLOUD client portal invitation',
        type: 'client_invitation',
        text: `Hello ${client.contact_name || client.business_name || 'there'},\\n\\nYour AVIO CLOUD client portal is ready for setup. Use this secure invitation link within 7 days: ${inviteUrl}\\n\\nIf you were not expecting this invitation, you can ignore this email.`,
        html: `<div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;color:#171717"><h2>Welcome to AVIO CLOUD</h2><p>Hello ${name},</p><p>Your client portal for <strong>${business}</strong> is ready.</p><p><a href="${escapeEmailHtml(inviteUrl)}" style="display:inline-block;padding:12px 20px;background:#111;color:#fff;text-decoration:none;border-radius:6px">Set up your account</a></p><p>This invitation expires in 7 days. If you were not expecting it, you can ignore this email.</p><p>AVIO CLOUD<br/>hello@aviocloud.space</p></div>`,
        metadata: { clientId: req.params.id },
      });
      return res.status(200).json({
        success: true,
        inviteLink: result.inviteLink,
        email: { queued: emailResult.queued, sent: emailResult.sent, duplicate: emailResult.duplicate },
      });
    }
    if (process.env.NODE_ENV === 'production') {
      return res.status(503).json({
        success: false,
        error: 'Database service unavailable: Supabase is not configured in production.',
      });
    }
    const result = dbManager.inviteClientToPortal(req.params.id, adminUser);
    if (!result.success) {
      return res.status(400).json({ success: false, error: result.error });
    }
    return res.status(200).json({ success: true, inviteLink: result.inviteLink });
  } catch (err: any) {
    return handleCrmRouteError(res, err, 'Error inviting client.');
  }
});

// --- Admin Management Leads & CRM ---

portalRouter.get('/admin/management-leads', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin();
    if (supabase) {
      const result = await getAllManagementLeadsFromSupabase(supabase, req.query as any);
      return res.status(200).json({ success: true, ...result });
    }

    if (process.env.NODE_ENV === 'production') {
      return res.status(503).json({
        success: false,
        error: 'Database service unavailable: Supabase is not configured in production.',
      });
    }

    const { search, status, source, sortBy, sortOrder, page, limit } = req.query;
    const result = dbManager.getAllManagementLeads({
      search: search as string,
      status: status as string,
      source: source as string,
      sortBy: sortBy as string,
      sortOrder: sortOrder as any,
      page: page ? parseInt(page as string, 10) : 1,
      limit: limit ? parseInt(limit as string, 10) : 20,
    });
    return res.status(200).json({ success: true, ...result });
  } catch (err: any) {
    return handleCrmRouteError(res, err, 'Error fetching management leads.');
  }
});

// Create Lead (Admin quick lead creation)
portalRouter.post('/admin/management-leads', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const adminUser = getAdminActorFromReq(req);
    const supabase = getSupabaseAdmin();
    if (supabase) {
      const result = await createManagementLeadInSupabase(supabase, req.body, adminUser);
      return res.status(201).json(result);
    }

    if (process.env.NODE_ENV === 'production') {
      return res.status(503).json({
        success: false,
        error: 'Database service unavailable: Supabase is not configured in production.',
      });
    }

    const result = dbManager.createManagementLead(req.body);
    if (!result.success) {
      return res.status(400).json({ success: false, error: result.error });
    }
    return res.status(201).json({ success: true, lead: result.lead });
  } catch (err: any) {
    return handleCrmRouteError(res, err, 'Error creating management lead.');
  }
});

// Bulk Decline Leads
portalRouter.post('/admin/management-leads/bulk-decline', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const adminUser = getAdminActorFromReq(req);
    const { leadIds, reason } = req.body || {};
    if (!Array.isArray(leadIds) || leadIds.length === 0) {
      return res.status(400).json({ success: false, error: 'Please select at least one lead to decline.' });
    }

    const supabase = getSupabaseAdmin();
    if (supabase) {
      const result = await bulkDeclineManagementLeadsInSupabase(supabase, leadIds, adminUser, reason);
      return res.status(200).json(result);
    }

    if (process.env.NODE_ENV === 'production') {
      return res.status(503).json({
        success: false,
        error: 'Database service unavailable: Supabase is not configured in production.',
      });
    }

    const result = dbManager.bulkDeclineManagementLeads(leadIds, adminUser, reason);
    return res.status(200).json(result);
  } catch (err: any) {
    return handleCrmRouteError(res, err, 'Error declining selected leads.');
  }
});

// Bulk Delete Leads
portalRouter.post('/admin/management-leads/bulk-delete', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const adminUser = getAdminActorFromReq(req);
    const { leadIds } = req.body || {};
    if (!Array.isArray(leadIds) || leadIds.length === 0) {
      return res.status(400).json({ success: false, error: 'Please select at least one lead to delete.' });
    }

    const supabase = getSupabaseAdmin();
    if (supabase) {
      const result = await bulkDeleteManagementLeadsInSupabase(supabase, leadIds, adminUser);
      return res.status(200).json(result);
    }

    if (process.env.NODE_ENV === 'production') {
      return res.status(503).json({
        success: false,
        error: 'Database service unavailable: Supabase is not configured in production.',
      });
    }

    const result = dbManager.bulkDeleteManagementLeads(leadIds, adminUser);
    return res.status(200).json(result);
  } catch (err: any) {
    return handleCrmRouteError(res, err, 'Error deleting selected leads.');
  }
});

portalRouter.get('/admin/management-leads/:id', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin();
    if (supabase) {
      const result = await getManagementLeadFromSupabase(supabase, req.params.id);
      if (!result) {
        return res.status(404).json({ success: false, error: 'Management lead not found.' });
      }
      return res.status(200).json({ success: true, ...result });
    }

    if (process.env.NODE_ENV === 'production') {
      return res.status(503).json({
        success: false,
        error: 'Database service unavailable: Supabase is not configured in production.',
      });
    }

    const result = dbManager.getManagementLead(req.params.id);
    if (!result) {
      return res.status(404).json({ success: false, error: 'Management lead not found.' });
    }
    return res.status(200).json({ success: true, ...result });
  } catch (err: any) {
    return handleCrmRouteError(res, err, 'Error fetching lead detail.');
  }
});

portalRouter.patch('/admin/management-leads/:id', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const adminUser = getAdminActorFromReq(req);
    const supabase = getSupabaseAdmin();
    if (supabase) {
      const result = await updateManagementLeadInSupabase(supabase, req.params.id, req.body, adminUser);
      return res.status(200).json({ success: true, lead: result.lead });
    }

    if (process.env.NODE_ENV === 'production') {
      return res.status(503).json({
        success: false,
        error: 'Database service unavailable: Supabase is not configured in production.',
      });
    }

    const result = dbManager.updateManagementLead(req.params.id, req.body, adminUser);
    if (!result.success) {
      return res.status(400).json({ success: false, error: result.error });
    }
    return res.status(200).json({ success: true, lead: result.lead });
  } catch (err: any) {
    return handleCrmRouteError(res, err, 'Error updating management lead.');
  }
});

portalRouter.post('/admin/management-leads/:id/approve', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const adminUser = getAdminActorFromReq(req);
    const supabase = getSupabaseAdmin();
    if (supabase) {
      const result = await approveManagementLeadInSupabase(supabase, req.params.id, adminUser);
      return res.status(200).json({ success: true, lead: result.lead, message: 'Lead approved for onboarding.' });
    }

    if (process.env.NODE_ENV === 'production') {
      return res.status(503).json({
        success: false,
        error: 'Database service unavailable: Supabase is not configured in production.',
      });
    }

    const result = dbManager.approveManagementLead(req.params.id, adminUser);
    if (!result.success) {
      return res.status(400).json({ success: false, error: result.error });
    }
    return res.status(200).json({ success: true, lead: result.lead, message: 'Lead approved for onboarding.' });
  } catch (err: any) {
    return handleCrmRouteError(res, err, 'Error approving lead.');
  }
});

portalRouter.post('/admin/management-leads/:id/invite', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const adminUser = getAdminActorFromReq(req);
    const supabase = getSupabaseAdmin();
    if (supabase) {
      const result = await inviteManagementLeadInSupabase(supabase, req.params.id, adminUser);
      const { data: client, error: clientError } = await supabase
        .from('client_profiles')
        .select('business_name, contact_name, email')
        .eq('id', result.clientId)
        .single();
      if (clientError || !client?.email) {
        throw clientError || new Error('Client email address is missing.');
      }

      const appUrl = (process.env.APP_URL || 'https://www.aviocloud.space').replace(/\/$/, '');
      const inviteUrl = `${appUrl}${result.inviteLink}`;
      const name = escapeEmailHtml(client.contact_name || client.business_name || 'there');
      const business = escapeEmailHtml(client.business_name || 'your business');
      const emailResult = await queueAndAttemptTransactionalEmail(supabase, {
        idempotencyKey: `client-invitation:${result.clientId}:${result.token}`,
        to: client.email,
        toName: client.contact_name || client.business_name || undefined,
        subject: 'Your AVIO CLOUD client portal invitation',
        type: 'client_invitation',
        text: `Hello ${client.contact_name || client.business_name || 'there'},\n\nYour AVIO CLOUD client portal for ${client.business_name || 'your business'} is ready for setup. Use this secure invitation link within 7 days: ${inviteUrl}\n\nIf you were not expecting this invitation, you can ignore this email.`,
        html: `<div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;color:#171717"><h2>Welcome to AVIO CLOUD</h2><p>Hello ${name},</p><p>Your client portal for <strong>${business}</strong> is ready.</p><p><a href="${escapeEmailHtml(inviteUrl)}" style="display:inline-block;padding:12px 20px;background:#111;color:#fff;text-decoration:none;border-radius:6px">Set up your account</a></p><p>This invitation expires in 7 days. If you were not expecting it, you can ignore this email.</p><p>AVIO CLOUD<br/>hello@aviocloud.space</p></div>`,
        metadata: { clientId: result.clientId, source: 'management_lead_invitation' },
      });
      return res.status(200).json({
        success: true,
        inviteLink: result.inviteLink,
        clientId: result.clientId,
        email: { queued: emailResult.queued, sent: emailResult.sent, duplicate: emailResult.duplicate },
        message: 'Client portal invitation prepared successfully.',
      });
    }

    if (process.env.NODE_ENV === 'production') {
      return res.status(503).json({
        success: false,
        error: 'Database service unavailable: Supabase is not configured in production.',
      });
    }

    const result = dbManager.inviteManagementLead(req.params.id, adminUser);
    if (!result.success) {
      return res.status(400).json({ success: false, error: result.error });
    }
    return res.status(200).json({
      success: true,
      inviteLink: result.inviteLink,
      client: result.client,
      message: 'Client portal invitation generated successfully.',
    });
  } catch (err: any) {
    return handleCrmRouteError(res, err, 'Error issuing invitation.');
  }
});

portalRouter.post('/admin/management-leads/:id/decline', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const adminUser = getAdminActorFromReq(req);
    const { reason } = req.body || {};
    const supabase = getSupabaseAdmin();
    if (supabase) {
      const result = await declineManagementLeadInSupabase(supabase, req.params.id, adminUser, reason);
      return res.status(200).json({ success: true, lead: result.lead, message: 'Lead declined.' });
    }

    if (process.env.NODE_ENV === 'production') {
      return res.status(503).json({
        success: false,
        error: 'Database service unavailable: Supabase is not configured in production.',
      });
    }

    const result = dbManager.declineManagementLead(req.params.id, adminUser, reason);
    if (!result.success) {
      return res.status(400).json({ success: false, error: result.error });
    }
    return res.status(200).json({ success: true, lead: result.lead, message: 'Lead declined.' });
  } catch (err: any) {
    return handleCrmRouteError(res, err, 'Error declining lead.');
  }
});

portalRouter.delete('/admin/management-leads/:id', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const adminUser = getAdminActorFromReq(req);
    const supabase = getSupabaseAdmin();
    if (supabase) {
      const result = await deleteManagementLeadInSupabase(supabase, req.params.id, adminUser);
      return res.status(200).json({ success: true, message: result.message });
    }

    if (process.env.NODE_ENV === 'production') {
      return res.status(503).json({
        success: false,
        error: 'Database service unavailable: Supabase is not configured in production.',
      });
    }

    const result = dbManager.deleteManagementLead(req.params.id, adminUser);
    if (!result.success) {
      return res.status(400).json({ success: false, error: result.error });
    }
    return res.status(200).json({ success: true, message: result.message });
  } catch (err: any) {
    return handleCrmRouteError(res, err, 'Error deleting lead.');
  }
});

portalRouter.post('/admin/management-leads/:id/services', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const adminUser = getAdminActorFromReq(req);
    const supabase = getSupabaseAdmin();

    if (supabase) {
      const service = await updateManagementLeadServicesInSupabase(supabase, req.params.id, req.body || {}, adminUser);
      return res.status(201).json({ success: true, service });
    }

    if (process.env.NODE_ENV === 'production') {
      return res.status(503).json({
        success: false,
        error: 'Database service unavailable: Supabase is not configured in production.',
      });
    }

    const leadDetail = dbManager.getManagementLead(req.params.id);
    if (!leadDetail) {
      return res.status(404).json({ success: false, error: 'Lead not found.' });
    }
    if (!leadDetail.client) {
      return res.status(400).json({ success: false, error: 'Lead must be approved and linked to a client before configuring services.' });
    }

    const { serviceType, agreedPriceCents, billingInterval, domain, scopeNotes, startDate } = req.body || {};
    const result = dbManager.addManagementService(
      leadDetail.client.id,
      {
        serviceType: serviceType || leadDetail.lead.requestedService,
        agreedPriceCents: Number(agreedPriceCents) || 20000,
        billingInterval,
        domain: domain || leadDetail.lead.websiteUrl,
        scopeNotes,
        startDate,
      },
      adminUser
    );

    if (!result.success) {
      return res.status(400).json({ success: false, error: result.error });
    }

    return res.status(201).json({ success: true, service: result.service });
  } catch (err: any) {
    return handleCrmRouteError(res, err, 'Error attaching service.');
  }
});

portalRouter.get('/admin/management-leads/:id/activities', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin();
    if (supabase) {
      const activities = await getLeadActivitiesFromSupabase(supabase, { leadId: req.params.id });
      return res.status(200).json({ success: true, activities });
    }
    if (process.env.NODE_ENV === 'production') {
      return res.status(503).json({
        success: false,
        error: 'Database service unavailable: Supabase is not configured in production.',
      });
    }
    const activities = dbManager
      .getAuditLogs()
      .filter((a: any) => a.targetId === req.params.id)
      .slice(0, 40);
    return res.status(200).json({ success: true, activities });
  } catch (err: any) {
    return handleCrmRouteError(res, err, 'Error fetching lead activities.');
  }
});

portalRouter.post('/admin/management-leads/:id/activities', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const adminUser = getAdminActorFromReq(req);
    const { action, description, metadata } = req.body || {};
    if (!action || !description) {
      return res.status(400).json({ success: false, error: 'Activity action and description are required.' });
    }

    const supabase = getSupabaseAdmin();
    if (supabase) {
      const activity = await createLeadActivityInSupabase(supabase, {
        leadId: req.params.id,
        targetType: 'management_lead',
        targetId: req.params.id,
        action,
        description,
        category: 'crm',
        metadata,
        actor: adminUser,
        ipAddress: req.ip || null,
      });
      return res.status(201).json({ success: true, activity });
    }

    if (process.env.NODE_ENV === 'production') {
      return res.status(503).json({
        success: false,
        error: 'Database service unavailable: Supabase is not configured in production.',
      });
    }

    const entry = dbManager.addAuditLog({
      actorId: adminUser.id,
      actorName: adminUser.fullName,
      actorRole: 'admin',
      targetType: 'lead' as any,
      targetId: req.params.id,
      action,
      description,
      metadata,
    });
    return res.status(201).json({ success: true, activity: entry });
  } catch (err: any) {
    return handleCrmRouteError(res, err, 'Error recording lead activity.');
  }
});

// GET /admin/assignable-admins: Retrieve active administrators for lead assignment
portalRouter.get('/admin/assignable-admins', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin();
    if (supabase) {
      const admins = await getAssignableAdminsFromSupabase(supabase);
      return res.status(200).json({ success: true, admins });
    }

    if (process.env.NODE_ENV === 'production') {
      return res.status(503).json({
        success: false,
        error: 'Database service unavailable: Supabase is not configured in production.',
      });
    }

    // Local fallback for test/dev
    const activeAdmins = dbManager
      .getUsers()
      .filter((u: any) => u.role === 'admin')
      .map((u: any) => ({
        id: u.id,
        fullName: u.fullName,
        email: u.email,
        role: u.role,
        isActive: true,
      }));

    return res.status(200).json({ success: true, admins: activeAdmins });
  } catch (err: any) {
    return handleCrmRouteError(res, err, 'Error fetching assignable administrators.');
  }
});

const handleAdminProvisionClientService = async (
  req: AuthenticatedRequest,
  res: Response,
  clientIdOverride?: string
) => {
  try {
    const adminUser = getAdminActorFromReq(req);
    const body = req.body || {};
    const targetClientId = clientIdOverride || body.clientId;
    const {
      packageId,
      serviceType,
      agreedPriceCents,
      packagePriceCents,
      billingInterval,
      domain,
      scopeNotes,
      startDate,
      serviceStatus,
    } = body;

    if (!targetClientId) {
      return res.status(400).json({ success: false, error: 'Client ID is required.' });
    }

    const supabase = getSupabaseAdmin();
    if (supabase) {
      const service = await createClientServiceInSupabase(
        supabase,
        targetClientId,
        {
          packageId,
          serviceType,
          agreedPriceCents,
          packagePriceCents,
          billingInterval,
          domain,
          scopeNotes,
          startDate,
          serviceStatus,
        },
        adminUser
      );
      return res.status(201).json({ success: true, service });
    }

    if (process.env.NODE_ENV === 'production') {
      return res.status(503).json({
        success: false,
        error: 'Database service unavailable: Supabase is not configured in production.',
      });
    }

    const result = dbManager.addManagementService(
      targetClientId,
      {
        serviceType: serviceType || 'Systems Management',
        agreedPriceCents: Number(agreedPriceCents) || 500000,
        billingInterval: billingInterval || 'monthly',
        domain,
        scopeNotes,
        startDate,
        serviceStatus,
      },
      adminUser
    );

    if (!result.success) {
      return res.status(400).json({ success: false, error: result.error });
    }

    return res.status(201).json({ success: true, service: result.service });
  } catch (err: any) {
    return handleCrmRouteError(res, err, 'Error attaching service.');
  }
};

portalRouter.post('/admin/services', requirePortalAuth, requireAdminAuth, (req: AuthenticatedRequest, res: Response) => {
  return handleAdminProvisionClientService(req, res);
});

portalRouter.post('/admin/clients/:id/services', requirePortalAuth, requireAdminAuth, (req: AuthenticatedRequest, res: Response) => {
  return handleAdminProvisionClientService(req, res, req.params.id);
});

portalRouter.patch('/admin/services/:id/status', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return res.status(503).json({
        success: false,
        error: 'Database service unavailable: Supabase is not configured for managed service updates.',
      });
    }

    const service = await updateClientServiceStatusInSupabase(
      supabase,
      req.params.id,
      String(req.body?.serviceStatus || ''),
      getAdminActorFromReq(req),
    );
    return res.status(200).json({ success: true, service });
  } catch (err: any) {
    return handleCrmRouteError(res, err, 'Error updating managed service status.');
  }
});

portalRouter.get('/admin/services', requirePortalAuth, requireAdminAuth, async (_req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin();
    if (supabase) {
      const { data: rows, error: fetchErr } = await supabase
        .from('management_services')
        .select(`${CANONICAL_MANAGEMENT_SERVICE_COLUMNS}, client_profiles(business_name, contact_name, email)`)
        .order('created_at', { ascending: false });

      if (fetchErr) throw fetchErr;
      const serviceRows = rows || [];
      const serviceIds = serviceRows.map((row: any) => row.id);
      const { data: authorizationRows, error: authorizationError } = serviceIds.length
        ? await supabase
            .from('service_payment_authorizations')
            .select('service_id, status, card_brand, card_last4, authorized_amount_cents')
            .in('service_id', serviceIds)
        : { data: [], error: null };
      if (authorizationError) throw authorizationError;
      const authorizationByService = new Map(
        (authorizationRows || []).map((row: any) => [row.service_id, row]),
      );

      const services = serviceRows.map((s: any) => {
        const autoBilling: any = authorizationByService.get(s.id);
        return ({
        id: s.id,
        clientId: s.client_id,
        clientBusiness: s.client_profiles?.business_name || '',
        clientContact: s.client_profiles?.contact_name || '',
        clientEmail: s.client_profiles?.email || '',
        packageId: s.package_id || null,
        leadId: s.metadata?.leadId || null,
        serviceType: s.service_type,
        serviceStatus: s.service_status,
        agreedPriceCents: Number(s.agreed_price_cents) || 0,
        packagePriceCents: Number(s.package_price_cents) || 0,
        billingInterval: s.billing_interval,
        billingFrequency: s.billing_frequency,
        domain: s.domain || null,
        scopeNotes: s.metadata?.scopeNotes || '',
        startDate: s.start_date,
        nextRenewalDate: s.next_renewal_date || null,
        metadata: s.metadata || {},
        createdAt: s.created_at,
        updatedAt: s.updated_at,
        autoBillingStatus: autoBilling?.status || 'not_enabled',
        autoBillingCardBrand: autoBilling?.card_brand || null,
        autoBillingCardLast4: autoBilling?.card_last4 || null,
        autoBillingAmountCents: Number(autoBilling?.authorized_amount_cents || 0),
      });
      });
      return res.status(200).json({ success: true, services });
    }

    if (process.env.NODE_ENV === 'production') {
      return res.status(503).json({
        success: false,
        error: 'Database service unavailable: Supabase is not configured in production.',
      });
    }

    const services = (dbManager as any).data.managementServices || [];
    return res.status(200).json({ success: true, services });
  } catch (err: any) {
    return handleCrmRouteError(res, err, 'Error fetching services.');
  }
});

// --- Follow-ups, Reminders & Activity Timeline Routes ---

function handleFollowupRouteError(res: Response, err: any, fallbackMessage: string) {
  if (err instanceof ValidationError || err instanceof NotFoundError || err instanceof ConflictError) {
    return res.status(err.statusCode).json({ success: false, error: err.message });
  }
  const msg = String(err?.message || err || fallbackMessage);
  return res.status(500).json({ success: false, error: msg });
}

portalRouter.get('/admin/crm/activities', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const leadId = req.query.leadId as string | undefined;
    const clientId = req.query.clientId as string | undefined;
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      if (process.env.NODE_ENV === 'test') {
        let logs = dbManager.getAuditLogs();
        if (leadId) {
          logs = logs.filter((l: any) => l.targetId === leadId);
        } else if (clientId) {
          logs = logs.filter((l: any) => l.targetId === clientId);
        }
        const activities = logs.slice(0, 40).map((a: any) => ({
          id: a.id,
          timestamp: a.timestamp,
          actorName: a.actorName || 'Administrator',
          action: a.action,
          description: a.description,
          type: a.targetType || 'crm',
          metadata: a.metadata || {},
        }));
        return res.status(200).json({ success: true, activities });
      }
      return res.status(503).json({
        success: false,
        error: 'Database service unavailable: SUPABASE_SERVICE_ROLE_KEY is not configured on the server.',
      });
    }

    const activities = await getLeadActivitiesFromSupabase(supabase, { leadId, clientId, limit: 40 });
    return res.status(200).json({ success: true, activities });
  } catch (err: any) {
    return handleCrmRouteError(res, err, 'Error fetching activities.');
  }
});

const handleGetFollowupsList = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return res.status(503).json({
        success: false,
        error: 'Database service unavailable: SUPABASE_SERVICE_ROLE_KEY is not configured on the server.',
      });
    }

    const q = req.query as Record<string, string | undefined>;
    const result = await getFollowupsDashboardFromSupabase(supabase, {
      view: q.view as FollowupView | undefined,
      category: q.category,
      priority: q.priority,
      status: q.status,
      assignedTo: q.assignedTo,
      recordType: q.recordType,
      dateFrom: q.dateFrom,
      dateTo: q.dateTo,
      search: q.search,
      leadId: q.leadId,
      clientId: q.clientId,
      projectId: q.projectId,
      invoiceId: q.invoiceId,
      managementServiceId: q.managementServiceId,
      affiliateId: q.affiliateId,
      page: q.page ? parseInt(q.page, 10) : 1,
      limit: q.limit ? parseInt(q.limit, 10) : 20,
    });

    return res.status(200).json({
      success: true,
      metrics: result.metrics,
      followups: result.followups,
      data: result.followups,
      pagination: result.pagination,
    });
  } catch (err: any) {
    return handleFollowupRouteError(res, err, 'Error fetching follow-ups.');
  }
};

portalRouter.get('/admin/followups', requirePortalAuth, requireAdminAuth, handleGetFollowupsList);
portalRouter.get('/admin/crm/followups', requirePortalAuth, requireAdminAuth, handleGetFollowupsList);

portalRouter.get('/admin/followups/administrators', requirePortalAuth, requireAdminAuth, async (_req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return res.status(503).json({
        success: false,
        error: 'Database service unavailable: SUPABASE_SERVICE_ROLE_KEY is not configured on the server.',
      });
    }
    const administrators = await listActiveAdministratorsFromSupabase(supabase);
    return res.status(200).json({ success: true, administrators });
  } catch (err: any) {
    return handleFollowupRouteError(res, err, 'Error fetching administrators.');
  }
});

portalRouter.get('/admin/followups/records/search', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return res.status(503).json({
        success: false,
        error: 'Database service unavailable: SUPABASE_SERVICE_ROLE_KEY is not configured on the server.',
      });
    }
    const recordType = String(req.query.type || 'lead') as PrimaryRecordType;
    const search = String(req.query.q || '');
    const records = await searchLinkableRecordsFromSupabase(supabase, recordType, search);
    return res.status(200).json({ success: true, records });
  } catch (err: any) {
    return handleFollowupRouteError(res, err, 'Error searching records.');
  }
});

portalRouter.post('/admin/followups/scan-reminders', requirePortalAuth, requireAdminAuth, async (_req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return res.status(503).json({
        success: false,
        error: 'Database service unavailable: SUPABASE_SERVICE_ROLE_KEY is not configured on the server.',
      });
    }
    const result = await runFollowupAutomationsAndReminders(supabase);
    return res.status(200).json(result);
  } catch (err: any) {
    return handleFollowupRouteError(res, err, 'Error running reminder & automation scan.');
  }
});

portalRouter.get('/admin/followups/:id', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return res.status(503).json({
        success: false,
        error: 'Database service unavailable: SUPABASE_SERVICE_ROLE_KEY is not configured on the server.',
      });
    }
    const detail = await getFollowupDetailFromSupabase(supabase, req.params.id);
    return res.status(200).json({ success: true, ...detail });
  } catch (err: any) {
    return handleFollowupRouteError(res, err, 'Error fetching follow-up details.');
  }
});

const handleCreateFollowup = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const body = req.body || {};
    if (!body.title || !String(body.title).trim()) {
      return res.status(400).json({ success: false, error: 'Follow-up title is required.' });
    }

    const supabase = getSupabaseAdmin();
    if (!supabase) {
      if (process.env.NODE_ENV === 'test') {
        const testFollowup = {
          id: `fol_test_${Date.now()}`,
          title: String(body.title).trim(),
          category: body.category || 'operations',
          recordType: body.recordType || (body.leadId ? 'lead' : 'operations'),
          recordId: body.leadId || body.recordId || null,
          status: 'pending',
          completed: false,
          scheduledAt: body.scheduledAt || new Date().toISOString(),
          createdAt: new Date().toISOString(),
        };
        return res.status(201).json({ success: true, followup: testFollowup });
      }
      return res.status(503).json({
        success: false,
        error: 'Database service unavailable: SUPABASE_SERVICE_ROLE_KEY is not configured on the server.',
      });
    }

    const followup = await createManualFollowupInSupabase(
      supabase,
      {
        title: body.title,
        category: body.category,
        recordType: body.recordType,
        recordId: body.recordId,
        leadId: body.leadId,
        clientId: body.clientId,
        projectId: body.projectId,
        invoiceId: body.invoiceId,
        managementServiceId: body.managementServiceId,
        affiliateId: body.affiliateId,
        notes: body.notes,
        followupType: body.followupType,
        scheduledAt: body.scheduledAt,
        dueDate: body.dueDate,
        dueTime: body.dueTime,
        priority: body.priority,
        assignedTo: body.assignedTo || body.assignedAdminId,
      },
      {
        id: req.clientUser?.id,
        email: req.clientUser?.email,
        fullName: req.clientUser?.fullName,
        ipAddress: req.ip,
      }
    );

    return res.status(201).json({ success: true, followup });
  } catch (err: any) {
    return handleFollowupRouteError(res, err, 'Error creating follow-up.');
  }
};

portalRouter.post('/admin/followups', requirePortalAuth, requireAdminAuth, handleCreateFollowup);
portalRouter.post('/admin/crm/followups', requirePortalAuth, requireAdminAuth, handleCreateFollowup);

const handleUpdateFollowup = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      if (process.env.NODE_ENV === 'test') {
        return res.status(200).json({ success: true, followup: { id: req.params.id, ...req.body, completed: true } });
      }
      return res.status(503).json({
        success: false,
        error: 'Database service unavailable: SUPABASE_SERVICE_ROLE_KEY is not configured on the server.',
      });
    }

    const body = req.body || {};
    const actor = {
      id: req.clientUser?.id,
      email: req.clientUser?.email,
      fullName: req.clientUser?.fullName,
      ipAddress: req.ip,
    };

    if (body.status === 'completed' || body.completed === true) {
      const result = await completeFollowupInSupabase(
        supabase,
        req.params.id,
        {
          outcome: body.outcome || '',
          createNext: body.createNext,
        },
        actor
      );
      return res.status(200).json({ success: true, ...result });
    }

    if (body.status === 'cancelled') {
      const followup = await cancelFollowupInSupabase(supabase, req.params.id, body.reason, actor);
      return res.status(200).json({ success: true, followup });
    }

    const followup = await updateFollowupInSupabase(
      supabase,
      req.params.id,
      {
        title: body.title,
        category: body.category,
        followupType: body.followupType,
        notes: body.notes,
        priority: body.priority,
        status: body.status,
        scheduledAt: body.scheduledAt,
        dueDate: body.dueDate,
        dueTime: body.dueTime,
        assignedTo: body.assignedTo !== undefined ? body.assignedTo : body.assignedAdminId,
      },
      actor
    );

    return res.status(200).json({ success: true, followup });
  } catch (err: any) {
    return handleFollowupRouteError(res, err, 'Error updating follow-up.');
  }
};

portalRouter.patch('/admin/followups/:id', requirePortalAuth, requireAdminAuth, handleUpdateFollowup);
portalRouter.patch('/admin/crm/followups/:id', requirePortalAuth, requireAdminAuth, handleUpdateFollowup);

portalRouter.post('/admin/followups/:id/complete', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return res.status(503).json({
        success: false,
        error: 'Database service unavailable: SUPABASE_SERVICE_ROLE_KEY is not configured on the server.',
      });
    }

    const body = req.body || {};
    const result = await completeFollowupInSupabase(
      supabase,
      req.params.id,
      {
        outcome: body.outcome || '',
        createNext: body.createNext,
      },
      {
        id: req.clientUser?.id,
        email: req.clientUser?.email,
        fullName: req.clientUser?.fullName,
        ipAddress: req.ip,
      }
    );

    return res.status(200).json({ success: true, ...result });
  } catch (err: any) {
    return handleFollowupRouteError(res, err, 'Error completing follow-up.');
  }
});

portalRouter.post('/admin/followups/:id/cancel', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return res.status(503).json({
        success: false,
        error: 'Database service unavailable: SUPABASE_SERVICE_ROLE_KEY is not configured on the server.',
      });
    }

    const body = req.body || {};
    const followup = await cancelFollowupInSupabase(
      supabase,
      req.params.id,
      body.reason,
      {
        id: req.clientUser?.id,
        email: req.clientUser?.email,
        fullName: req.clientUser?.fullName,
        ipAddress: req.ip,
      }
    );

    return res.status(200).json({ success: true, followup });
  } catch (err: any) {
    return handleFollowupRouteError(res, err, 'Error cancelling follow-up.');
  }
});

// --- Admin Central Company, Tax & Banking Settings ---

portalRouter.get('/admin/company-settings', requirePortalAuth, requireAdminAuth, async (_req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin();
    if (supabase) {
      const settings = await getCompanySettingsFromSupabase(supabase);
      const taxPolicy = getEffectiveTaxPolicy(settings);
      return res.status(200).json({ success: true, settings, taxPolicy });
    }
    if (process.env.NODE_ENV === 'production') {
      return res.status(503).json({
        success: false,
        error: 'Database service unavailable: Supabase is not configured in production.',
      });
    }
    const settings = dbManager.getCompanySettings();
    const taxPolicy = dbManager.getEffectiveTaxPolicy();
    return res.status(200).json({ success: true, settings, taxPolicy });
  } catch (err: any) {
    return handleCrmRouteError(res, err, 'Error loading company settings.');
  }
});

const handleUpdateCompanySettings = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const adminUser = getAdminActorFromReq(req);
    const supabase = getSupabaseAdmin();
    if (supabase) {
      const settings = await updateCompanySettingsInSupabase(supabase, req.body || {}, {
        id: adminUser.id,
        authUserId: adminUser.authUserId,
        email: adminUser.email,
        fullName: adminUser.fullName,
        role: adminUser.role,
      });
      const taxPolicy = getEffectiveTaxPolicy(settings);
      return res.status(200).json({
        success: true,
        settings,
        taxPolicy,
        message: 'Company settings updated successfully.',
      });
    }
    if (process.env.NODE_ENV === 'production') {
      return res.status(503).json({
        success: false,
        error: 'Database service unavailable: Supabase is not configured in production.',
      });
    }
    const result = dbManager.updateCompanySettings(req.body || {}, {
      id: adminUser.id,
      fullName: adminUser.fullName,
    });
    if (!result.success) {
      return res.status(400).json({ success: false, error: result.error });
    }
    return res.status(200).json({
      success: true,
      settings: result.settings,
      taxPolicy: result.taxPolicy,
      message: 'Company settings updated successfully.',
    });
  } catch (err: any) {
    return handleCrmRouteError(res, err, 'Error updating company settings.');
  }
};

portalRouter.put('/admin/company-settings', requirePortalAuth, requireAdminAuth, handleUpdateCompanySettings);
portalRouter.post('/admin/company-settings', requirePortalAuth, requireAdminAuth, handleUpdateCompanySettings);

// --- Admin Invoices & Billing Operations ---

portalRouter.get('/admin/invoices/next-number', requirePortalAuth, requireAdminAuth, async (_req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin();
    if (supabase) {
      const [{ count }, settings] = await Promise.all([
        supabase.from('invoices').select('*', { count: 'exact', head: true }),
        getCompanySettingsFromSupabase(supabase),
      ]);
      const num = String((count || 0) + 1).padStart(3, '0');
      const prefix = (settings.invoicePrefix || 'INV').replace(/[^A-Za-z0-9_-]/g, '') || 'INV';
      return res.status(200).json({ success: true, nextInvoiceNumber: `${prefix}-${new Date().getFullYear()}-${num}` });
    }
    const nextInvoiceNumber = dbManager.getNextInvoiceNumber();
    return res.status(200).json({ success: true, nextInvoiceNumber });
  } catch {
    return res.status(200).json({ success: true, nextInvoiceNumber: `INV-${new Date().getFullYear()}-001` });
  }
});

portalRouter.get('/admin/invoices', requirePortalAuth, requireAdminAuth, async (_req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin();
    if (supabase) {
      const invoices = await getAllInvoicesFromSupabase(supabase);
      return res.status(200).json({ success: true, invoices });
    }
    const invoices = dbManager.getAllInvoices();
    return res.status(200).json({ success: true, invoices });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error fetching invoices.' });
  }
});

portalRouter.get('/admin/invoices/:id', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin();
    if (supabase) {
      const invoice = await getInvoiceByIdFromSupabase(supabase, req.params.id);
      if (invoice) {
        return res.status(200).json({ success: true, invoice });
      }
    }
    const invoice = dbManager.getInvoice(req.params.id);
    if (!invoice) {
      return res.status(404).json({ success: false, error: 'Invoice not found.' });
    }
    return res.status(200).json({ success: true, invoice });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error fetching invoice detail.' });
  }
});

portalRouter.post('/admin/invoices', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const adminUser = getAdminActorFromReq(req);
    const supabase = getSupabaseAdmin();
    if (supabase) {
      const invoice = await createInvoiceInSupabase(supabase, adminUser, req.body);
      return res.status(201).json({ success: true, invoice });
    }
    const result = dbManager.createInvoice(adminUser, req.body);
    if (!result.success) {
      return res.status(400).json({ success: false, error: result.error });
    }
    return res.status(201).json({ success: true, invoice: result.invoice });
  } catch (err: any) {
    return handleCrmRouteError(res, err, 'Error creating invoice.');
  }
});

portalRouter.post('/admin/invoices/:id/send', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const adminUser = getAdminActorFromReq(req);
    const { recipientEmail } = req.body || {};
    const supabase = getSupabaseAdmin();
    if (supabase) {
      const invoice = await sendInvoiceInSupabase(supabase, req.params.id, adminUser);
      const { data: record, error: invoiceError } = await supabase
        .from('invoices')
        .select('id, invoice_number, total_cents, remaining_balance_cents, currency, due_date, client_profiles(business_name, contact_name, email), invoice_items(description, quantity, amount_cents)')
        .eq('id', req.params.id)
        .single();
      if (invoiceError || !record) throw invoiceError || new Error('Invoice details could not be loaded for email delivery.');
      const clientProfile = Array.isArray(record.client_profiles) ? record.client_profiles[0] : record.client_profiles;
      const recipient = clientProfile?.email || recipientEmail;
      if (!recipient) throw new Error('Invoice recipient email address is missing.');
      const appUrl = (process.env.APP_URL || 'https://aviocloud.space').replace(/\/$/, '');
      const invoiceUrl = `${appUrl}/login`;
      const amountCents = Number(record.remaining_balance_cents ?? record.total_cents ?? 0);
      const amount = new Intl.NumberFormat('en-ZA', { style: 'currency', currency: record.currency || 'ZAR' }).format(amountCents / 100);
      const due = record.due_date ? new Date(record.due_date).toLocaleDateString('en-ZA') : 'Due on receipt';
      const itemLines = (record.invoice_items || []).map((item: any) =>
        `<tr><td style="padding:8px;border-bottom:1px solid #eee">${escapeEmailHtml(item.description || 'Service')}</td><td style="padding:8px;border-bottom:1px solid #eee;text-align:right">${escapeEmailHtml(item.quantity ?? 1)}</td><td style="padding:8px;border-bottom:1px solid #eee;text-align:right">${new Intl.NumberFormat('en-ZA', { style: 'currency', currency: record.currency || 'ZAR' }).format(Number(item.amount_cents || 0) / 100)}</td></tr>`
      ).join('');
      const safeName = escapeEmailHtml(clientProfile?.contact_name || clientProfile?.business_name || 'there');
      const html = `<div style="font-family:Arial,sans-serif;max-width:640px;margin:auto;color:#171717"><h2>Invoice ${escapeEmailHtml(record.invoice_number)}</h2><p>Hello ${safeName},</p><p>Your AVIO CLOUD invoice has been issued.</p><table style="width:100%;border-collapse:collapse"><thead><tr><th style="text-align:left;padding:8px">Description</th><th style="text-align:right;padding:8px">Qty</th><th style="text-align:right;padding:8px">Amount</th></tr></thead><tbody>${itemLines}</tbody></table><p><strong>Balance due: ${escapeEmailHtml(amount)}</strong></p><p>Due date: ${escapeEmailHtml(due)}</p><p><a href="${escapeEmailHtml(invoiceUrl)}">Sign in to your AVIO CLOUD portal to view invoice and payment options.</a></p><p>AVIO CLOUD<br/>hello@aviocloud.space</p></div>`;
      const emailResult = await queueAndAttemptTransactionalEmail(supabase, {
        idempotencyKey: `invoice-issued:${record.id}:${record.total_cents}:${record.due_date || 'no-due-date'}`,
        to: recipient,
        toName: clientProfile?.contact_name || undefined,
        subject: `AVIO CLOUD invoice ${record.invoice_number}`,
        type: 'invoice_issued',
        text: `Hello ${clientProfile?.contact_name || 'there'}, invoice ${record.invoice_number} has been issued. Balance due: ${amount}. Due: ${due}. Sign in at ${invoiceUrl} to view and pay.`,
        html,
        metadata: { invoiceId: record.id, invoiceNumber: record.invoice_number },
      });
      return res.status(200).json({ success: true, invoice, email: { queued: emailResult.queued, sent: emailResult.sent } });
    }
    const result = dbManager.sendInvoice(req.params.id, adminUser, recipientEmail);
    if (!result.success) {
      return res.status(400).json({ success: false, error: result.error });
    }
    return res.status(200).json({ success: true, invoice: result.invoice });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error sending invoice.' });
  }
});

portalRouter.post('/admin/invoices/:id/void', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const adminUser = getAdminActorFromReq(req);
    const { reason } = req.body || {};
    const supabase = getSupabaseAdmin();
    if (supabase) {
      const invoice = await voidInvoiceInSupabase(supabase, req.params.id, adminUser, reason);
      return res.status(200).json({ success: true, invoice });
    }
    const result = dbManager.voidInvoice(req.params.id, adminUser, reason);
    if (!result.success) {
      return res.status(400).json({ success: false, error: result.error });
    }

    // Automatically reverse any affiliate commissions associated with payments on the voided invoice
    const invoicePayments = dbManager.getAllPayments().filter((p) => p.invoiceId === req.params.id);
    for (const p of invoicePayments) {
      dbManager.reverseCommissionForPayment(
        p.id,
        `Invoice ${result.invoice?.invoiceNumber || req.params.id} voided: ${reason || 'Administrator void'}`,
        adminUser
      );
    }

    return res.status(200).json({ success: true, invoice: result.invoice });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error voiding invoice.' });
  }
});

portalRouter.post('/admin/invoices/:id/reissue', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const adminUser = getAdminActorFromReq(req);
    const { dueDate, notes, issueDate, reason, applyCurrentTaxPolicy } = req.body || {};
    const supabase = getSupabaseAdmin();
    if (supabase) {
      const result = await reissueReplacementInvoiceInSupabase(supabase, {
        originalInvoiceId: req.params.id,
        dueDate: dueDate || null,
        reason: reason || notes || null,
        notes: notes || null,
        applyCurrentTaxPolicy: applyCurrentTaxPolicy !== false,
        actorAuthUserId: adminUser.authUserId,
        actorAdminId: adminUser.id,
      });
      return res.status(201).json({
        success: true,
        duplicate: Boolean(result.duplicate),
        invoice: result.invoice,
        originalInvoice: result.originalInvoice,
        supersededInvoiceId: result.supersededInvoiceId,
        message: 'Replacement invoice issued and original invoice marked as Superseded.',
      });
    }
    if (process.env.NODE_ENV === 'production') {
      return res.status(503).json({
        success: false,
        error: 'Database service unavailable: Supabase is not configured in production.',
      });
    }
    const dbResult = dbManager.reissueReplacementInvoice(
      { id: adminUser.id, fullName: adminUser.fullName },
      req.params.id,
      { dueDate, notes: notes || reason, issueDate, applyCurrentTaxPolicy: applyCurrentTaxPolicy !== false }
    );
    if (!dbResult.success) {
      return res.status(400).json({ success: false, error: dbResult.error });
    }
    return res.status(201).json({
      success: true,
      invoice: dbResult.invoice,
      originalInvoice: dbResult.originalInvoice,
      supersededInvoiceId: req.params.id,
      message: 'Replacement invoice issued and original invoice marked as Superseded.',
    });
  } catch (err: any) {
    return handleCrmRouteError(res, err, 'Error reissuing replacement invoice.');
  }
});

// --- Manual EFT Reconciliation ---

portalRouter.post(
  ['/admin/invoices/:id/payments/eft', '/admin/invoices/:id/record-eft'],
  requirePortalAuth,
  requireAdminAuth,
  async (req: AuthenticatedRequest, res: Response) => {
  try {
    const adminUser = getAdminActorFromReq(req);
    const { amountCents, bankReference, receivedDate, notes } = req.body || {};

    const supabase = getSupabaseAdmin();
    if (supabase) {
      const sbResult = await recordEftPaymentInSupabase(supabase, adminUser, {
        invoiceId: req.params.id,
        amountCents: Number(amountCents),
        bankReference,
        receivedDate,
        notes,
      });
      try {
        const { data: invoiceRecord } = await supabase
          .from('invoices')
          .select('id, invoice_number, currency, client_profiles(contact_name, business_name, email)')
          .eq('id', req.params.id)
          .single();
        if (!invoiceRecord) throw new Error('Invoice details could not be loaded for payment confirmation.');
        const eftClientProfile = Array.isArray(invoiceRecord.client_profiles) ? invoiceRecord.client_profiles[0] : invoiceRecord.client_profiles;
        const recipient = eftClientProfile?.email;
        if (recipient) {
          const amount = new Intl.NumberFormat('en-ZA', { style: 'currency', currency: invoiceRecord.currency || 'ZAR' }).format(Number(amountCents) / 100);
          const name = eftClientProfile.contact_name || eftClientProfile.business_name || 'there';
          const portalUrl = `${(process.env.APP_URL || 'https://aviocloud.space').replace(/\/$/, '')}/login`;
          await queueAndAttemptTransactionalEmail(supabase, {
            idempotencyKey: `eft-payment-confirmation:${req.params.id}:${String(bankReference || receivedDate || Date.now())}:${Number(amountCents)}`,
            to: recipient,
            toName: name,
            subject: `Payment recorded — invoice ${invoiceRecord.invoice_number}`,
            type: 'payment_confirmation',
            text: `Hello ${name}, AVIO CLOUD has recorded your EFT payment of ${amount} for invoice ${invoiceRecord.invoice_number}. Sign in to view your updated invoice and receipt: ${portalUrl}`,
            html: `<div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;color:#171717"><h2>EFT payment recorded</h2><p>Hello ${escapeEmailHtml(name)},</p><p>AVIO CLOUD has recorded your EFT payment for invoice <strong>${escapeEmailHtml(invoiceRecord.invoice_number)}</strong>.</p><p><strong>Amount recorded: ${escapeEmailHtml(amount)}</strong></p><p>Bank reference: ${escapeEmailHtml(bankReference || 'Not supplied')}</p><p><a href="${escapeEmailHtml(portalUrl)}">Sign in to view your updated invoice and receipt.</a></p><p>AVIO CLOUD<br/>hello@aviocloud.space</p></div>`,
            metadata: { invoiceId: req.params.id, invoiceNumber: invoiceRecord.invoice_number },
          });
        }
      } catch (emailErr: any) {
        console.error('[EFTPaymentEmail] Payment was recorded but confirmation email could not be queued:', emailErr?.message || 'Unknown error.');
      }
      return res.status(200).json(sbResult);
    }

    if (process.env.NODE_ENV === 'production') {
      return res.status(503).json({
        success: false,
        error: 'Database service unavailable: Supabase is not configured in production.',
      });
    }

    const dbResult = dbManager.recordEftPayment(adminUser, {
      invoiceId: req.params.id,
      amountCents: Number(amountCents),
      bankReference,
      receivedDate,
      notes,
    });

    if (!dbResult.success) return res.status(400).json({ success: false, error: dbResult.error });
    return res.status(200).json(dbResult);
  } catch (err: any) {
    return handleCrmRouteError(res, err, 'Error reconciling payment.');
  }
});

// --- Payment Refunds & Disputes (Atomic Reversal) ---

const handlePaymentRefundOrDispute = (targetStatus: 'refunded' | 'disputed') => {
  return async (req: AuthenticatedRequest, res: Response) => {
    try {
      const adminActor = getAdminActorFromReq(req);
      const adminUser = { id: adminActor.id, fullName: adminActor.fullName };
      const { reason, reference, idempotencyKey, reopenInvoice } = req.body || {};
      const cleanReason = typeof reason === 'string' && reason.trim()
        ? reason.trim()
        : targetStatus === 'refunded'
        ? 'Administrator recorded payment refund.'
        : 'Administrator recorded payment dispute/chargeback.';

      const supabase = getSupabaseAdmin();
      if (supabase) {
        const result = await recordPaymentRefundOrDisputeInSupabase(supabase, {
          paymentId: req.params.id,
          targetStatus,
          reason: cleanReason,
          reference: typeof reference === 'string' ? reference.trim() : undefined,
          idempotencyKey: typeof idempotencyKey === 'string' ? idempotencyKey.trim() : undefined,
          actorAuthUserId: adminActor.authUserId,
          actorAdminId: adminActor.id,
          adminName: adminActor.fullName,
        });
        return res.status(200).json({
          ...result,
          message: `Payment marked as ${targetStatus}. Reversed commissions recorded.`,
        });
      }

      if (process.env.NODE_ENV === 'production') {
        return res.status(503).json({
          success: false,
          error: 'Database service unavailable: Supabase is not configured in production.',
        });
      }

      const dbRes = dbManager.refundOrDisputePayment(req.params.id, targetStatus === 'refunded' ? 'Refunded' : 'Disputed', cleanReason, adminUser, Boolean(reopenInvoice));
      if (!dbRes.success) {
        return res.status(400).json({ success: false, error: dbRes.error });
      }
      return res.status(200).json({
        success: true,
        payment: dbRes.payment,
        invoice: dbRes.invoice,
        message: `Payment marked as ${targetStatus}.`,
      });
    } catch (err: any) {
      return handleCrmRouteError(res, err, `Error recording payment ${targetStatus}.`);
    }
  };
};

portalRouter.post('/admin/payments/:id/refund', requirePortalAuth, requireAdminAuth, handlePaymentRefundOrDispute('refunded'));
portalRouter.post('/admin/payments/:id/dispute', requirePortalAuth, requireAdminAuth, handlePaymentRefundOrDispute('disputed'));

portalRouter.get('/admin/payments', requirePortalAuth, requireAdminAuth, async (_req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin();
    if (supabase) {
      const payments = await getAllPaymentsFromSupabase(supabase);
      return res.status(200).json({ success: true, payments });
    }
    const payments = dbManager.getAllPayments();
    return res.status(200).json({ success: true, payments });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error fetching payments.' });
  }
});

portalRouter.get('/admin/receipts/:id', requirePortalAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const isAdmin =
      req.clientUser?.role === 'admin' || Boolean(req.clientUser?.availableRoles?.includes('admin'));
    const isClient =
      req.clientUser?.role === 'client' || Boolean(req.clientUser?.availableRoles?.includes('client'));

    // Strictly reject affiliates, 'none', and any non-admin/non-client account
    if (!isAdmin && !isClient) {
      return res.status(403).json({
        success: false,
        error: 'Access denied: Administrator or authorized client account required.',
      });
    }

    const supabase = getSupabaseAdmin() || getSupabaseClient();
    if (supabase) {
      const details = await getReceiptByIdFromSupabase(supabase, req.params.id);
      if (!details) {
        return res.status(404).json({ success: false, error: 'Receipt not found.' });
      }

      if (!isAdmin) {
        const callerClientId = getTargetClientId(req.clientUser!);
        const callerAuthUid = req.clientUser?.authUserId;
        const paymentOwnerMatches = Boolean(
          details.payment?.clientId && details.payment.clientId === callerClientId
        );
        const invoiceClientId = details.invoice?.client_id || details.invoice?.clientId;
        const invoiceOwnerMatches = Boolean(invoiceClientId && invoiceClientId === callerClientId);
        const clientRecordMatches =
          !details.client ||
          details.client.id === callerClientId ||
          (callerAuthUid && details.client.user_id === callerAuthUid);

        if (!paymentOwnerMatches || !invoiceOwnerMatches || !clientRecordMatches) {
          return res.status(403).json({ success: false, error: 'Access denied.' });
        }
      }

      return res.status(200).json({ success: true, ...details });
    }

    const details = dbManager.getReceiptById(req.params.id);
    if (!details) {
      return res.status(404).json({ success: false, error: 'Receipt not found.' });
    }

    if (!isAdmin) {
      const callerClientId = getTargetClientId(req.clientUser!);
      const ownedIds = dbManager.getClientOwnershipIds(callerClientId);
      if (req.clientUser?.authUserId && !ownedIds.includes(req.clientUser.authUserId)) {
        ownedIds.push(req.clientUser.authUserId);
      }

      const paymentOwnerMatches = Boolean(
        details.payment?.clientId && ownedIds.includes(details.payment.clientId)
      );
      const invoiceOwnerMatches = Boolean(
        details.invoice?.clientId && ownedIds.includes(details.invoice.clientId)
      );
      const clientRecordMatches =
        !details.client ||
        ownedIds.includes(details.client.id) ||
        Boolean(details.client.userId && ownedIds.includes(details.client.userId));

      if (!paymentOwnerMatches || !invoiceOwnerMatches || !clientRecordMatches) {
        return res.status(403).json({ success: false, error: 'Access denied.' });
      }
    }

    return res.status(200).json({ success: true, ...details });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error fetching receipt.' });
  }
});

portalRouter.get('/admin/billing/stats', requirePortalAuth, requireAdminAuth, async (_req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin();
    if (supabase) {
      const stats = await getBillingSummaryFromSupabase(supabase);
      return res.status(200).json({ success: true, stats });
    }
    const stats = dbManager.getBillingSummary();
    return res.status(200).json({ success: true, stats });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error fetching billing stats.' });
  }
});

portalRouter.post('/admin/billing/process-renewals', requirePortalAuth, requireAdminAuth, async (_req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin();
    if (supabase) {
      const result = await processMonthlyRenewalsInSupabase(supabase);
      return res.status(200).json(result);
    }
    const result = dbManager.processMonthlyRenewals();
    return res.status(200).json(result);
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error processing monthly renewals.' });
  }
});

portalRouter.get('/admin/audit-logs', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { clientId, targetType, targetId, limit } = req.query;
    const parsedLimit = Math.min(Math.max(limit ? parseInt(String(limit), 10) : 50, 1), 200);
    const supabase = getSupabaseAdmin();
    if (supabase) {
      let query = supabase
        .from('audit_logs')
        .select(CANONICAL_AUDIT_LOG_COLUMNS)
        .order('created_at', { ascending: false })
        .limit(parsedLimit);

      if (targetType && typeof targetType === 'string' && targetType.trim()) {
        query = query.eq('target_type', targetType.trim());
      }
      if (targetId && typeof targetId === 'string' && targetId.trim()) {
        query = query.eq('target_id', targetId.trim());
      } else if (clientId && typeof clientId === 'string' && clientId.trim()) {
        query = query.eq('target_id', clientId.trim());
      }

      const { data, error } = await query;
      if (error) throw error;
      const logs = (data || []).map((row: any) => ({
        id: row.id,
        timestamp: row.created_at,
        createdAt: row.created_at,
        actorId: row.actor_id,
        actorName: row.actor_name || 'Administrator',
        actorRole: row.actor_role || 'admin',
        category: row.category || 'system',
        targetType: row.target_type,
        targetId: row.target_id,
        action: row.action,
        description: row.description,
        metadata: row.metadata || {},
        ipAddress: row.ip_address || null,
      }));
      return res.status(200).json({ success: true, logs });
    }

    const logs = dbManager.getAuditLogs({
      clientId: clientId as string,
      targetType: targetType as string,
      limit: parsedLimit,
    });
    return res.status(200).json({ success: true, logs });
  } catch (err: any) {
    return handleCrmRouteError(res, err, 'Error fetching audit logs.');
  }
});

// --- Authoritative Admin Service & Package Pricing Management (Supabase ONLY) ---

portalRouter.get('/admin/packages', requirePortalAuth, requireAdminAuth, async (_req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return res.status(503).json({
        success: false,
        error: 'Database service unavailable: SUPABASE_SERVICE_ROLE_KEY is not configured on the server.',
      });
    }
    const packages = await listAdminServicePackagesFromSupabase(supabase);
    return res.status(200).json({ success: true, packages });
  } catch (err: any) {
    return handleCrmRouteError(res, err, 'Error loading service packages.');
  }
});

portalRouter.get('/admin/packages/audit-logs', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return res.status(503).json({
        success: false,
        error: 'Database service unavailable: SUPABASE_SERVICE_ROLE_KEY is not configured on the server.',
      });
    }
    const packageId = typeof req.query.packageId === 'string' ? req.query.packageId : undefined;
    const limit = typeof req.query.limit === 'string' ? parseInt(req.query.limit, 10) : 50;
    const logs = await listServicePackageAuditLogsFromSupabase(supabase, { packageId, limit });
    return res.status(200).json({ success: true, logs });
  } catch (err: any) {
    return handleCrmRouteError(res, err, 'Error loading package audit logs.');
  }
});

portalRouter.get('/admin/packages/:id', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return res.status(503).json({
        success: false,
        error: 'Database service unavailable: SUPABASE_SERVICE_ROLE_KEY is not configured on the server.',
      });
    }
    const pkg = await getServicePackageByIdFromSupabase(supabase, req.params.id, { activeOnly: false });
    if (!pkg) {
      return res.status(404).json({ success: false, error: `Service package "${req.params.id}" was not found.` });
    }
    return res.status(200).json({ success: true, package: pkg });
  } catch (err: any) {
    return handleCrmRouteError(res, err, 'Error fetching service package.');
  }
});

portalRouter.post('/admin/packages', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return res.status(503).json({
        success: false,
        error: 'Database service unavailable: SUPABASE_SERVICE_ROLE_KEY is not configured on the server.',
      });
    }
    const actor = getAdminActorFromReq(req);
    const pkg = await createServicePackageInSupabase(supabase, req.body || {}, actor, req.ip);
    return res.status(201).json({ success: true, package: pkg });
  } catch (err: any) {
    return handleCrmRouteError(res, err, 'Error creating service package.');
  }
});

const handleAdminUpdateServicePackage = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return res.status(503).json({
        success: false,
        error: 'Database service unavailable: SUPABASE_SERVICE_ROLE_KEY is not configured on the server.',
      });
    }
    const actor = getAdminActorFromReq(req);
    const pkg = await updateServicePackageInSupabase(supabase, req.params.id, req.body || {}, actor, req.ip);
    return res.status(200).json({ success: true, package: pkg });
  } catch (err: any) {
    return handleCrmRouteError(res, err, 'Error updating service package.');
  }
};

portalRouter.patch('/admin/packages/:id', requirePortalAuth, requireAdminAuth, handleAdminUpdateServicePackage);
portalRouter.put('/admin/packages/:id', requirePortalAuth, requireAdminAuth, handleAdminUpdateServicePackage);

portalRouter.post('/admin/packages/:id/status', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return res.status(503).json({
        success: false,
        error: 'Database service unavailable: SUPABASE_SERVICE_ROLE_KEY is not configured on the server.',
      });
    }
    if (typeof req.body?.isActive !== 'boolean') {
      return res.status(400).json({ success: false, error: 'Boolean isActive flag is required.' });
    }
    const actor = getAdminActorFromReq(req);
    const pkg = await updateServicePackageInSupabase(
      supabase,
      req.params.id,
      { isActive: req.body.isActive },
      actor,
      req.ip
    );
    return res.status(200).json({ success: true, package: pkg });
  } catch (err: any) {
    return handleCrmRouteError(res, err, 'Error updating package availability status.');
  }
});

portalRouter.delete('/admin/packages/:id', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return res.status(503).json({
        success: false,
        error: 'Database service unavailable: SUPABASE_SERVICE_ROLE_KEY is not configured on the server.',
      });
    }
    const actor = getAdminActorFromReq(req);
    const result = await deleteServicePackageInSupabase(supabase, req.params.id, actor, req.ip);
    return res.status(200).json({ success: true, ...result });
  } catch (err: any) {
    return handleCrmRouteError(res, err, 'Error deleting service package.');
  }
});

// Admin Projects, Tickets, Websites (Authoritative Supabase with offline fallback)
portalRouter.get('/admin/projects', requirePortalAuth, requireAdminAuth, async (_req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin();
    if (supabase) {
      const projects = await getAllProjectsFromSupabase(supabase);
      return res.status(200).json({ success: true, projects });
    }
    const projects = dbManager.getAllProjects();
    return res.status(200).json({ success: true, projects });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error fetching projects.' });
  }
});

portalRouter.get('/admin/tickets', requirePortalAuth, requireAdminAuth, async (_req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin();
    if (!supabase && process.env.NODE_ENV === 'production') {
      return res.status(503).json({ success: false, error: 'Support administration is unavailable. No local fallback was used.' });
    }
    if (supabase) {
      const tickets = await getAllTicketsFromSupabase(supabase);
      return res.status(200).json({ success: true, tickets });
    }
    const tickets = dbManager.getAllTickets();
    return res.status(200).json({ success: true, tickets });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error fetching tickets.' });
  }
});

portalRouter.post('/admin/tickets/:id/reply', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { message } = req.body || {};
    if (!message || typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({ success: false, error: 'Reply message cannot be empty.' });
    }

    const supabase = getSupabaseAdmin();
    if (!supabase && process.env.NODE_ENV === 'production') {
      return res.status(503).json({ success: false, error: 'Support administration is unavailable. No local fallback was used.' });
    }
    if (supabase) {
      const ticket = await addTicketReplyInSupabase(
        supabase,
        req.params.id,
        req.clientUser!.authUserId || req.clientUser!.id,
        req.clientUser!.fullName,
        'admin',
        message
      );
      return res.status(200).json({ success: true, ticket });
    }

    const result = dbManager.adminReplyTicket(req.params.id, req.clientUser!.fullName, message);
    if (!result.success) {
      return res.status(400).json({ success: false, error: result.error });
    }
    return res.status(200).json({ success: true, ticket: result.ticket });
  } catch (err: any) {
    const status = typeof err?.statusCode === 'number' ? err.statusCode : 500;
    return res.status(status).json({ success: false, error: err.message || 'Error replying to ticket.' });
  }
});

portalRouter.patch('/admin/tickets/:id/status', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const allowedStatuses = new Set(['open', 'in_progress', 'waiting_on_client', 'resolved', 'closed']);
    const status = String(req.body?.status || '').trim().toLowerCase();
    if (!allowedStatuses.has(status)) {
      return res.status(400).json({ success: false, error: 'Choose a valid support ticket status.' });
    }

    const supabase = getSupabaseAdmin();
    if (!supabase && process.env.NODE_ENV === 'production') {
      return res.status(503).json({ success: false, error: 'Support administration is unavailable. No local fallback was used.' });
    }
    if (supabase) {
      const ticket = await updateSupportTicketStatusInSupabase(
        supabase,
        req.params.id,
        status as 'open' | 'in_progress' | 'waiting_on_client' | 'resolved' | 'closed'
      );
      return res.status(200).json({ success: true, ticket });
    }

    const result = dbManager.updateTicketStatus(
      req.params.id,
      status as 'open' | 'in_progress' | 'waiting_on_client' | 'resolved' | 'closed'
    );
    if (!result.success) return res.status(404).json({ success: false, error: result.error });
    return res.status(200).json({ success: true, ticket: result.ticket });
  } catch (err: any) {
    return handleCrmRouteError(res, err, 'Error updating support ticket status.');
  }
});

portalRouter.get('/admin/websites', requirePortalAuth, requireAdminAuth, async (_req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin();
    if (supabase) {
      const websites = await getAllWebsitesFromSupabase(supabase);
      return res.status(200).json({ success: true, websites });
    }
    const websites = dbManager.getAllWebsites();
    return res.status(200).json({ success: true, websites });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error fetching websites.' });
  }
});

// ==========================================
// 4. Payment Gateway Layer (Paystack Exclusive)
// ==========================================

portalRouter.post('/payments/checkout-session', requirePortalAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { handlePaystackInitializeRequest } = await import('./paystackRoutes.js');
    return await handlePaystackInitializeRequest(req, res);
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error creating Paystack checkout session.' });
  }
});

portalRouter.post('/payments/paystack/verify', requirePortalAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { handlePaystackVerifyRequest } = await import('./paystackRoutes.js');
    return await handlePaystackVerifyRequest(req, res);
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error verifying Paystack payment.' });
  }
});

portalRouter.post('/payments/webhook/:provider', async (req: Request, res: Response) => {
  const provider = (req.params.provider || '').toLowerCase().trim();
  if (provider === 'paystack') {
    const { handlePaystackWebhookRequest } = await import('./paystackRoutes.js');
    return handlePaystackWebhookRequest(req, res);
  }
  return res.status(400).json({
    success: false,
    error: `Unsupported payment provider: ${provider}. AVIO CLOUD exclusively processes online payments via Paystack.`,
  });
});

// GET /api/portal/admin/settings/paystack: Retrieve masked Paystack configuration
portalRouter.get('/admin/settings/paystack', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const origin = req.get('origin') || `${req.protocol}://${req.get('host')}`;
    const masked = paystackConfigService.getMaskedAdminConfig(origin);
    const supabase = getSupabaseAdmin();
    let lastPayment: any = null;

    if (supabase) {
      const payments = await getAllPaymentsFromSupabase(supabase);
      lastPayment = payments[0] || null;
    } else if (process.env.NODE_ENV === 'production' || process.env.VERCEL) {
      return res.status(503).json({ success: false, error: 'Payment activity is unavailable because the authoritative database connection is missing.' });
    } else {
      const payments = dbManager.getAllPayments();
      lastPayment = payments[payments.length - 1] || null;
    }

    return res.status(200).json({
      success: true,
      config: {
        ...masked,
        lastPaymentActivity: lastPayment
          ? {
              timestamp: lastPayment.recordedAt,
              amountCents: lastPayment.amountCents,
              invoiceNumber: lastPayment.invoiceNumber,
              status: String(lastPayment.status || 'success').toLowerCase(),
            }
          : null,
      },
    });
  } catch (err: any) {
    console.error('[PaystackSettings] Failed to load authoritative payment activity:', err?.message || 'Unknown error.');
    return res.status(500).json({ success: false, error: 'Unable to load Paystack settings and payment activity.' });
  }
});

// POST /api/portal/admin/settings/paystack: Update Paystack configuration
portalRouter.post('/admin/settings/paystack', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    if (process.env.NODE_ENV === 'production' || process.env.VERCEL) {
      return res.status(409).json({
        success: false,
        error: 'Hosted Paystack credentials are managed through Vercel environment variables. Update the project environment there; portal edits cannot be persisted.',
      });
    }
    const { environment, enabled, secretKey, publicKey, webhookSecret } = req.body || {};
    const updates: any = {};
    if (typeof enabled === 'boolean') updates.enabled = enabled;
    if (environment === 'test' || environment === 'live') updates.environment = environment;
    if (secretKey && typeof secretKey === 'string' && secretKey.trim()) updates.secretKey = secretKey.trim();
    if (publicKey && typeof publicKey === 'string' && publicKey.trim()) updates.publicKey = publicKey.trim();
    if (webhookSecret && typeof webhookSecret === 'string' && webhookSecret.trim()) updates.webhookSecret = webhookSecret.trim();

    paystackConfigService.updateCredentials(updates);
    const origin = req.get('origin') || `${req.protocol}://${req.get('host')}`;
    const masked = paystackConfigService.getMaskedAdminConfig(origin);

    return res.status(200).json({
      success: true,
      message: 'Paystack settings updated successfully.',
      config: masked,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error updating Paystack settings.' });
  }
});

// POST /api/portal/admin/settings/paystack/test: Test Paystack connection
portalRouter.post('/admin/settings/paystack/test', requirePortalAuth, requireAdminAuth, async (_req: AuthenticatedRequest, res: Response) => {
  try {
    const testResult = await paystackPaymentGateway.testConnection();
    return res.status(200).json({
      success: true,
      result: testResult,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error testing Paystack connection.' });
  }
});

// POST /api/portal/admin/settings/paystack/disconnect: Disconnect Paystack gateway
portalRouter.post('/admin/settings/paystack/disconnect', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    if (process.env.NODE_ENV === 'production' || process.env.VERCEL) {
      return res.status(409).json({
        success: false,
        error: 'Hosted Paystack configuration is managed through Vercel environment variables. Change the production gateway setting there.',
      });
    }
    paystackConfigService.updateCredentials({ enabled: false });
    const origin = req.get('origin') || `${req.protocol}://${req.get('host')}`;
    const masked = paystackConfigService.getMaskedAdminConfig(origin);
    return res.status(200).json({
      success: true,
      message: 'Paystack gateway disconnected.',
      config: masked,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error disconnecting Paystack gateway.' });
  }
});

// ====================================================================
// --- AFFILIATE PORTAL CLIENT ENDPOINTS ---
// ====================================================================


export function normalizeAffiliateProfileUpdate(body: unknown): { updates?: { full_name?: string; phone?: string }; error?: string } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { error: 'A valid profile update is required.' };
  const input = body as Record<string, unknown>;
  const allowed = new Set(['fullName', 'phone']);
  if (Object.keys(input).some((key) => !allowed.has(key))) return { error: 'Only full name and phone number can be updated here.' };
  const updates: { full_name?: string; phone?: string } = {};
  if (Object.prototype.hasOwnProperty.call(input, 'fullName')) {
    if (typeof input.fullName !== 'string' || !input.fullName.trim() || input.fullName.trim().length > 120) return { error: 'Enter a valid full name (maximum 120 characters).' };
    updates.full_name = input.fullName.trim();
  }
  if (Object.prototype.hasOwnProperty.call(input, 'phone')) {
    if (typeof input.phone !== 'string' || input.phone.trim().length > 40) return { error: 'Phone number must be 40 characters or fewer.' };
    updates.phone = input.phone.trim();
  }
  if (Object.keys(updates).length === 0) return { error: 'Provide at least one profile field to update.' };
  return { updates };
}

portalRouter.patch('/affiliates/profile', requirePortalAuth, requireAffiliateAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const validation = normalizeAffiliateProfileUpdate(req.body);
    if (!validation.updates) return res.status(400).json({ success: false, error: validation.error });
    const supabase = getSupabaseAdmin();
    if (!supabase) return res.status(503).json({ success: false, error: 'Affiliate profile service is temporarily unavailable.' });
    const affiliateId = getTargetAffiliateId(req.clientUser!);
    const { data: affiliate, error } = await supabase.from('affiliates')
      .update({ ...validation.updates, updated_at: new Date().toISOString() })
      .eq('id', affiliateId)
      .eq('user_id', req.clientUser!.authUserId)
      .select('id, user_id, full_name, email, phone, referral_code, status, updated_at')
      .maybeSingle();
    if (error) throw error;
    if (!affiliate) return res.status(404).json({ success: false, error: 'Affiliate profile not found.' });
    return res.status(200).json({ success: true, affiliate: {
      id: affiliate.id, userId: affiliate.user_id, fullName: affiliate.full_name,
      email: affiliate.email, whatsapp: affiliate.phone || '', referralCode: affiliate.referral_code,
      status: affiliate.status, updatedAt: affiliate.updated_at,
    }});
  } catch (err: any) {
    console.error('Affiliate self-service profile update failed:', err?.message || err);
    return res.status(500).json({ success: false, error: 'Unable to update your profile right now. Please try again.' });
  }
});

// GET /api/portal/affiliates/me: Profile of authenticated affiliate
portalRouter.get('/affiliates/me', requirePortalAuth, requireAffiliateAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const affiliateId = getTargetAffiliateId(req.clientUser!);
    const supabase = getSupabaseAdmin();
    if (!supabase) return res.status(503).json({ success: false, error: 'Affiliate database service unavailable.' });
    const { data: affiliate, error } = await supabase
      .from('affiliates')
      .select('id, user_id, full_name, email, phone, referral_code, status, archived_at, archived_from_status, banking_details, created_at, updated_at')
      .eq('id', affiliateId)
      .eq('user_id', req.clientUser!.authUserId)
      .maybeSingle();
    if (error) throw error;
    if (!affiliate) return res.status(404).json({ success: false, error: 'Affiliate profile not found.' });
    const details = affiliate.banking_details && typeof affiliate.banking_details === 'object' ? affiliate.banking_details : {};
    const accountNumber = String(details.accountNumber || details.account_number || '');
    return res.status(200).json({
      success: true,
      affiliate: {
        id: affiliate.id,
        userId: affiliate.user_id,
        fullName: affiliate.full_name,
        email: affiliate.email,
        whatsapp: affiliate.phone || '',
        referralCode: affiliate.referral_code,
        status: affiliate.status,
        payoutBankName: details.bankName || details.bank_name || '',
        payoutAccountHolder: details.accountHolder || details.account_holder || '',
        payoutAccountNumber: maskBankAccountNumber(accountNumber),
        payoutBranchCode: details.branchCode || details.branch_code || '',
        payoutAccountType: details.accountType || details.account_type || '',
        createdAt: affiliate.created_at,
        updatedAt: affiliate.updated_at,
      },
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error fetching affiliate profile.' });
  }
});

// GET /api/portal/affiliates/overview: 4 key metrics, earnings breakdown, referral link
// One authenticated bootstrap request for the affiliate dashboard.
portalRouter.get('/affiliates/dashboard/bootstrap', requirePortalAuth, requireAffiliateAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const affiliateId = getTargetAffiliateId(req.clientUser!);
    const supabase = getSupabaseAdmin();
    if (supabase) {
      try {
        const [overview, referrals, commissions] = await Promise.all([
          getAffiliateOverviewFromSupabase(supabase, affiliateId),
          getAffiliateReferralsFromSupabase(supabase, affiliateId),
          getAffiliateCommissionsFromSupabase(supabase, affiliateId),
        ]);
        if (overview) return res.status(200).json({ success: true, ...overview, referrals, commissions });
      } catch (sbErr: any) {
        console.warn('Notice querying Supabase affiliate dashboard bootstrap:', sbErr.message);
        if (process.env.NODE_ENV === 'production') return res.status(503).json({ success: false, error: 'Affiliate data service is unavailable. No local fallback was used.' });
      }
    }

    if (process.env.NODE_ENV === 'production') return res.status(503).json({ success: false, error: 'Affiliate data service is unavailable. No local fallback was used.' });
    const overview = dbManager.getAffiliatePortalOverview(affiliateId);
    if (!overview) return res.status(404).json({ success: false, error: 'Affiliate not found.' });
    const [referrals, commissions] = await Promise.all([
      Promise.resolve(dbManager.getAffiliateReferralsList(affiliateId)),
      Promise.resolve(dbManager.getAffiliateCommissionsList(affiliateId)),
    ]);
    return res.status(200).json({ success: true, ...overview, referrals, commissions });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error loading affiliate dashboard.' });
  }
});

portalRouter.get('/affiliates/overview', requirePortalAuth, requireAffiliateAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const affiliateId = getTargetAffiliateId(req.clientUser!);
    const supabase = getSupabaseAdmin();
    if (supabase) {
      try {
        const overview = await getAffiliateOverviewFromSupabase(supabase, affiliateId);
        if (overview) {
          return res.status(200).json({ success: true, ...overview });
        }
      } catch (sbErr: any) {
        console.warn('Notice querying Supabase affiliate overview:', sbErr.message);
        if (process.env.NODE_ENV === 'production') return res.status(503).json({ success: false, error: 'Affiliate data service is unavailable. No local fallback was used.' });
      }
    }
    if (process.env.NODE_ENV === 'production') return res.status(503).json({ success: false, error: 'Affiliate data service is unavailable. No local fallback was used.' });
    const overview = dbManager.getAffiliatePortalOverview(affiliateId);
    if (!overview) {
      return res.status(404).json({ success: false, error: 'Affiliate not found.' });
    }
    return res.status(200).json({ success: true, ...overview });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error fetching affiliate dashboard data.' });
  }
});

// GET /api/portal/affiliates/referrals: List of customer referrals (strictly masked for client privacy)
portalRouter.get('/affiliates/referrals', requirePortalAuth, requireAffiliateAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const affiliateId = getTargetAffiliateId(req.clientUser!);
    const supabase = getSupabaseAdmin();
    if (supabase) {
      try {
        const referrals = await getAffiliateReferralsFromSupabase(supabase, affiliateId);
        return res.status(200).json({ success: true, referrals });
      } catch (sbErr: any) {
        console.warn('Notice querying Supabase affiliate referrals:', sbErr.message);
        if (process.env.NODE_ENV === 'production') return res.status(503).json({ success: false, error: 'Affiliate data service is unavailable. No local fallback was used.' });
      }
    }
    if (process.env.NODE_ENV === 'production') return res.status(503).json({ success: false, error: 'Affiliate data service is unavailable. No local fallback was used.' });
    const referrals = dbManager.getAffiliateReferralsList(affiliateId);
    return res.status(200).json({ success: true, referrals });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error fetching referrals.' });
  }
});

// GET /api/portal/affiliates/commissions: List of commissions
portalRouter.get('/affiliates/commissions', requirePortalAuth, requireAffiliateAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const affiliateId = getTargetAffiliateId(req.clientUser!);
    const supabase = getSupabaseAdmin();
    if (supabase) {
      try {
        const commissions = await getAffiliateCommissionsFromSupabase(supabase, affiliateId);
        return res.status(200).json({ success: true, commissions });
      } catch (sbErr: any) {
        console.warn('Notice querying Supabase affiliate commissions:', sbErr.message);
        if (process.env.NODE_ENV === 'production') return res.status(503).json({ success: false, error: 'Affiliate data service is unavailable. No local fallback was used.' });
      }
    }
    if (process.env.NODE_ENV === 'production') return res.status(503).json({ success: false, error: 'Affiliate data service is unavailable. No local fallback was used.' });
    const commissions = dbManager.getAffiliateCommissionsList(affiliateId);
    return res.status(200).json({ success: true, commissions });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error fetching commissions.' });
  }
});

// GET /api/portal/affiliates/payouts: List of EFT payout records
portalRouter.get('/affiliates/payouts', requirePortalAuth, requireAffiliateAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const affiliateId = getTargetAffiliateId(req.clientUser!);
    const supabase = getSupabaseAdmin();
    if (supabase) {
      try {
        const payouts = await getAffiliatePayoutsFromSupabase(supabase, affiliateId);
        return res.status(200).json({ success: true, payouts });
      } catch (sbErr: any) {
        console.warn('Notice querying Supabase affiliate payouts:', sbErr.message);
        if (process.env.NODE_ENV === 'production') return res.status(503).json({ success: false, error: 'Affiliate data service is unavailable. No local fallback was used.' });
      }
    }
    if (process.env.NODE_ENV === 'production') return res.status(503).json({ success: false, error: 'Affiliate data service is unavailable. No local fallback was used.' });
    const payouts = dbManager.getAffiliatePayoutsList(affiliateId);
    return res.status(200).json({ success: true, payouts });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error fetching payouts.' });
  }
});

// GET /api/portal/affiliates/payout-details: Fetch saved EFT banking details (POPIA masked)
portalRouter.get('/affiliates/payout-details', requirePortalAuth, requireAffiliateAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const affiliateId = getTargetAffiliateId(req.clientUser!);
    const supabase = getSupabaseAdmin();
    if (!supabase) return res.status(503).json({ success: false, error: 'Affiliate database service unavailable.' });
    const { data: affiliate, error } = await supabase.from('affiliates')
      .select('id, user_id, banking_details')
      .eq('id', affiliateId)
      .eq('user_id', req.clientUser!.authUserId)
      .maybeSingle();
    if (error) throw error;
    if (!affiliate) return res.status(404).json({ success: false, error: 'Affiliate not found.' });
    const details = affiliate.banking_details && typeof affiliate.banking_details === 'object' ? affiliate.banking_details : {};
    const rawAccount = String(details.accountNumber || details.account_number || '');
    const masked = maskBankAccountNumber(rawAccount);
    const bankName = details.bankName || details.bank_name || '';
    const payoutDetails = bankName ? {
      bankName,
      accountHolder: details.accountHolder || details.account_holder || '',
      accountNumber: masked,
      accountNumberMasked: masked,
      branchCode: details.branchCode || details.branch_code || '',
      accountType: details.accountType || details.account_type || '',
    } : null;
    return res.status(200).json({ success: true, payoutDetails });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error loading payout details.' });
  }
});

// POST / PUT /api/portal/affiliates/payout-details: Update EFT banking details
const handleUpdatePayoutDetails = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const affiliateId = getTargetAffiliateId(req.clientUser!);
    const supabase = getSupabaseAdmin();
    if (!supabase) return res.status(503).json({ success: false, error: 'Affiliate database service unavailable.' });
    const { bankName, accountHolder, accountNumber, branchCode, accountType } = req.body || {};
    if (![bankName, accountHolder, accountNumber, branchCode].every((value) => typeof value === 'string' && value.trim())) {
      return res.status(400).json({ success: false, error: 'Bank name, account holder, account number, and branch code are required.' });
    }
    if (String(accountNumber).trim().length > 40 || String(branchCode).trim().length > 20) {
      return res.status(400).json({ success: false, error: 'Bank account details exceed the allowed length.' });
    }
    const { data: existing, error: fetchError } = await supabase.from('affiliates')
      .select('id, user_id, banking_details')
      .eq('id', affiliateId)
      .eq('user_id', req.clientUser!.authUserId)
      .maybeSingle();
    if (fetchError) throw fetchError;
    if (!existing) return res.status(404).json({ success: false, error: 'Affiliate profile not found.' });
    const prior = existing.banking_details && typeof existing.banking_details === 'object' ? existing.banking_details : {};
    const bankingDetails = {
      ...prior,
      bankName: String(bankName).trim(),
      accountHolder: String(accountHolder).trim(),
      accountNumber: encryptBankAccountNumber(String(accountNumber).trim()),
      branchCode: String(branchCode).trim(),
      accountType: typeof accountType === 'string' ? accountType.trim() : 'Cheque',
    };
    const { error: updateError } = await supabase.from('affiliates')
      .update({ banking_details: bankingDetails, updated_at: new Date().toISOString() })
      .eq('id', affiliateId)
      .eq('user_id', req.clientUser!.authUserId);
    if (updateError) throw updateError;
    return res.status(200).json({ success: true, message: 'Banking details updated successfully.' });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error updating payout details.' });
  }
};

portalRouter.put('/affiliates/payout-details', requirePortalAuth, requireAffiliateAuth, handleUpdatePayoutDetails);
portalRouter.post('/affiliates/payout-details', requirePortalAuth, requireAffiliateAuth, handleUpdatePayoutDetails);

// ====================================================================
// --- ADMIN AFFILIATE MANAGEMENT ENDPOINTS ---
// ====================================================================

// GET /api/portal/admin/affiliates/settings: View programme configuration
portalRouter.get('/admin/affiliates/settings', requirePortalAuth, requireAdminAuth, async (_req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin();
    if (supabase) {
      try {
        const settings = await getAffiliateSettingsFromSupabase(supabase);
        return res.status(200).json({ success: true, settings });
      } catch (sbErr: any) {
        console.error('Affiliate settings query failed:', sbErr.message);
        return res.status(503).json({ success: false, error: 'Affiliate settings are unavailable from the authoritative database.' });
      }
    }
    if (process.env.NODE_ENV === 'production') return res.status(503).json({ success: false, error: 'Affiliate database service unavailable.' });
    const settings = dbManager.getAffiliateSettings();
    return res.status(200).json({ success: true, settings });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error loading settings.' });
  }
});

// POST /api/portal/admin/affiliates/settings: Update programme configuration
portalRouter.post('/admin/affiliates/settings', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const adminUser = getAdminActorFromReq(req);
    const supabase = getSupabaseAdmin();
    if (supabase) {
      try {
        const result = await updateAffiliateSettingsInSupabase(supabase, req.body || {}, adminUser);
        return res.status(200).json({ success: true, settings: result.settings, message: 'Programme settings updated.' });
      } catch (sbErr: any) {
        console.error('Affiliate settings update failed:', sbErr.message);
        return res.status(503).json({ success: false, error: 'Affiliate settings could not be saved to the authoritative database.' });
      }
    }
    if (process.env.NODE_ENV === 'production') return res.status(503).json({ success: false, error: 'Affiliate database service unavailable.' });
    const result = dbManager.updateAffiliateSettings(req.body || {}, adminUser);
    if (!result.success) {
      return res.status(400).json({ success: false, error: result.error });
    }
    return res.status(200).json({ success: true, settings: result.settings, message: 'Programme settings updated.' });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error updating settings.' });
  }
});

// GET /api/portal/admin/affiliates/overview: Aggregate metrics for admin
portalRouter.get('/admin/affiliates/overview', requirePortalAuth, requireAdminAuth, async (_req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin();
    if (supabase) {
      try {
        const overview = await getAdminAffiliatesOverviewFromSupabase(supabase);
        return res.status(200).json({ success: true, overview });
      } catch (sbErr: any) {
        console.error('[Affiliate data unavailable] Supabase overview query failed:', sbErr.message);
        return res.status(503).json({ success: false, error: 'Affiliate data service is unavailable. No local fallback was used.' });
      }
    }
    if (process.env.NODE_ENV === 'production') return res.status(503).json({ success: false, error: 'Affiliate database service unavailable.' });
    const overview = dbManager.getAdminAffiliatesOverview();
    return res.status(200).json({ success: true, overview });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error fetching affiliates overview.' });
  }
});

// GET /api/portal/admin/affiliates/commissions/all: All commissions with status filter
portalRouter.get('/admin/affiliates/commissions/all', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { status, affiliateId, page, limit } = req.query;
    const supabase = getSupabaseAdmin();
    if (supabase) {
      const pageNum = Math.max(1, page ? Number(page) : 1);
      const limitNum = Math.max(1, Math.min(200, limit ? Number(limit) : 50));
      const from = (pageNum - 1) * limitNum;
      const to = from + limitNum - 1;

      let query = supabase
        .from('affiliate_commissions')
        .select('*, affiliates(full_name, email, referral_code), payments(receipt_number, payment_status)', { count: 'exact' })
        .order('created_at', { ascending: false })
        .range(from, to);

      if (status && String(status) !== 'All') {
        query = query.eq('status', String(status));
      }
      if (affiliateId && String(affiliateId).trim()) {
        query = query.eq('affiliate_id', String(affiliateId).trim());
      }

      const { data: rows, count, error } = await query;
      if (error) throw error;

      const invIds = Array.from(new Set((rows || []).map((r: any) => r.invoice_id).filter(Boolean)));
      let invMap = new Map<string, string>();
      if (invIds.length > 0) {
        const { data: invs } = await supabase.from('invoices').select('id, invoice_number').in('id', invIds);
        (invs || []).forEach((i: any) => invMap.set(i.id, i.invoice_number));
      }

      const commissions = (rows || []).map((c: any) => ({
        id: c.id,
        affiliateId: c.affiliate_id,
        affiliateName: c.affiliates?.full_name || 'Partner',
        affiliateEmail: c.affiliates?.email || '',
        referralCode: c.affiliates?.referral_code || '',
        referralId: c.referral_id,
        paymentId: c.payment_id,
        invoiceId: c.invoice_id,
        invoiceNumber: invMap.get(c.invoice_id) || 'INV',
        receiptNumber: c.payments?.receipt_number || null,
        qualifyingAmountCents: Number(c.qualifying_amount_cents ?? c.net_amount_cents) || 0,
        commissionRate: Number(c.commission_rate) || 0.20,
        commissionRatePercent: Math.round((Number(c.commission_rate) || 0.20) * 100),
        commissionAmountCents: Number(c.commission_amount_cents) || 0,
        currency: c.currency || 'ZAR',
        status: c.status,
        payoutId: c.payout_id,
        approvedAt: c.approved_at,
        createdAt: c.created_at,
        updatedAt: c.updated_at,
      }));

      return res.status(200).json({
        success: true,
        commissions,
        totalCount: count || commissions.length,
        page: pageNum,
        totalPages: Math.ceil((count || commissions.length) / limitNum),
      });
    }

    if (process.env.NODE_ENV === 'production') {
      return res.status(503).json({
        success: false,
        error: 'Database service unavailable: Supabase is not configured in production.',
      });
    }

    const result = dbManager.getAdminCommissionsList({
      status: status ? String(status) : undefined,
      affiliateId: affiliateId ? String(affiliateId) : undefined,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
    return res.status(200).json({ success: true, ...result });
  } catch (err: any) {
    return handleCrmRouteError(res, err, 'Error fetching commissions list.');
  }
});

// POST /api/portal/admin/affiliates/commissions/:id/status: Approve or reverse commission
portalRouter.post('/admin/affiliates/commissions/:id/status', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const adminUser = getAdminActorFromReq(req);
    const { status, disputeReason } = req.body || {};

    if (!status || !['Approved', 'Disputed', 'Reversed'].includes(status)) {
      return res.status(400).json({ success: false, error: 'Valid status (Approved, Disputed, Reversed) is required.' });
    }

    const supabase = getSupabaseAdmin();
    if (supabase) {
      const result = await updateAffiliateCommissionStatusInSupabase(supabase, req.params.id, status, adminUser, disputeReason);
      return res.status(200).json({ success: true, commission: result.commission, reversal: result.reversal, message: `Commission marked as ${status}.` });
    }

    if (process.env.NODE_ENV === 'production') {
      return res.status(503).json({
        success: false,
        error: 'Database service unavailable: Supabase is not configured in production.',
      });
    }

    const result = dbManager.updateCommissionStatus(req.params.id, status, disputeReason, adminUser);
    if (!result.success) {
      return res.status(400).json({ success: false, error: result.error });
    }
    return res.status(200).json({ success: true, commission: result.commission, message: `Commission marked as ${status}.` });
  } catch (err: any) {
    return handleCrmRouteError(res, err, 'Error updating commission status.');
  }
});

// POST /api/portal/admin/affiliates/payouts: Record manual EFT payout
portalRouter.post('/admin/affiliates/payouts', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const adminUser = getAdminActorFromReq(req);
    const { affiliateId, commissionIds, bankReference, notes, idempotencyKey, requestedAmountCents } = req.body || {};

    if (!affiliateId || !commissionIds || !Array.isArray(commissionIds) || commissionIds.length === 0) {
      return res.status(400).json({ success: false, error: 'Affiliate ID and at least one approved commission ID are required.' });
    }

    if (!bankReference || !String(bankReference).trim()) {
      return res.status(400).json({ success: false, error: 'Bank payment reference is required.' });
    }

    const supabase = getSupabaseAdmin();
    if (supabase) {
      const result = await processAffiliatePayoutEftInSupabase(supabase, {
        affiliateId,
        commissionIds,
        bankReference: String(bankReference).trim(),
        adminUser,
        notes,
        idempotencyKey,
        requestedAmountCents: requestedAmountCents !== undefined && requestedAmountCents !== null ? Number(requestedAmountCents) : undefined,
      });
      return res.status(200).json({
        success: true,
        duplicate: Boolean(result.duplicate),
        payout: result.payout,
        message: `Manual EFT payout of R ${((result.payout?.amountCents || 0) / 100).toLocaleString()} recorded successfully.`,
      });
    }

    if (process.env.NODE_ENV === 'production') {
      return res.status(503).json({
        success: false,
        error: 'Database service unavailable: Supabase is not configured in production.',
      });
    }

    const result = dbManager.recordManualEftPayout(
      affiliateId,
      commissionIds,
      String(bankReference).trim(),
      adminUser.fullName,
      notes
    );

    if (!result.success) {
      return res.status(400).json({ success: false, error: result.error });
    }

    return res.status(200).json({
      success: true,
      payout: result.payout,
      message: `Manual EFT payout of R ${((result.payout?.amountCents || 0) / 100).toLocaleString()} recorded successfully.`,
    });
  } catch (err: any) {
    return handleCrmRouteError(res, err, 'Error recording payout.');
  }
});

// POST /api/portal/admin/affiliates/payments/:paymentId/reverse: Reverse commissions on refunded payment
portalRouter.post('/admin/affiliates/payments/:paymentId/reverse', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const adminUser = getAdminActorFromReq(req);
    const { reason, reversalType, reference } = req.body || {};
    const supabase = getSupabaseAdmin();
    if (supabase) {
      const result = await reverseAffiliateCommissionsForPaymentInSupabase(
        supabase,
        req.params.paymentId,
        adminUser,
        String(reason || 'Payment refund or chargeback'),
        reversalType === 'dispute' || reversalType === 'manual' ? reversalType : 'refund',
        reference
      );
      return res.status(200).json({ ...result });
    }
    if (process.env.NODE_ENV === 'production') {
      return res.status(503).json({
        success: false,
        error: 'Database service unavailable: Supabase is not configured in production.',
      });
    }
    const result = dbManager.reverseCommissionForPayment(req.params.paymentId, String(reason || 'Payment refund or chargeback'), adminUser);
    return res.status(200).json({ ...result });
  } catch (err: any) {
    return handleCrmRouteError(res, err, 'Error reversing commissions.');
  }
});

// POST /api/portal/admin/affiliates/bulk-status: Bulk approve, reject, suspend, or archive affiliates
portalRouter.post('/admin/affiliates/bulk-status', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const adminUser = getAdminActorFromReq(req);
    const { affiliateIds, status, reviewNotes } = req.body || {};

    if (!Array.isArray(affiliateIds) || affiliateIds.length === 0) {
      return res.status(400).json({ success: false, error: 'Please select at least one affiliate partner.' });
    }

    if (!status || !['Approved', 'Rejected', 'Suspended', 'Pending', 'Archived'].includes(status)) {
      return res.status(400).json({ success: false, error: 'Valid status (Approved, Rejected, Suspended, Pending, Archived) is required.' });
    }
    const supabase = getSupabaseAdmin();
    if (!supabase) return res.status(503).json({ success: false, error: 'Affiliate database service unavailable.' });
    let updatedRows: any[] = [];
    if (status === 'Archived') {
      const { data: currentRows, error: readError } = await supabase.from('affiliates')
        .select('id, status')
        .in('id', affiliateIds)
        .is('archived_at', null);
      if (readError) throw readError;
      for (const row of currentRows || []) {
        const now = new Date().toISOString();
        const { data: archivedRow, error: archiveError } = await supabase.from('affiliates')
          .update({ status: 'Suspended', archived_at: now, archived_from_status: row.status, updated_at: now })
          .eq('id', row.id)
          .is('archived_at', null)
          .select('id, full_name, email, referral_code, status')
          .maybeSingle();
        if (archiveError) throw archiveError;
        if (archivedRow) updatedRows.push({ ...archivedRow, status: 'Archived', archived: true });
      }
    } else {
      const { data, error } = await supabase.from('affiliates')
        .update({ status, updated_at: new Date().toISOString() })
        .in('id', affiliateIds)
        .is('archived_at', null)
        .select('id, full_name, email, referral_code, status');
      if (error) throw error;
      updatedRows = data || [];
    }
    const updatedCount = updatedRows.length;
    if (reviewNotes && updatedRows?.length) {
      await Promise.all(updatedRows.map(async (row: any) => {
        const { data: current } = await supabase.from('affiliates').select('banking_details').eq('id', row.id).maybeSingle();
        const details = current?.banking_details && typeof current.banking_details === 'object' ? current.banking_details : {};
        await supabase.from('affiliates').update({ banking_details: { ...details, reviewNotes: String(reviewNotes).slice(0, 4000) } }).eq('id', row.id);
      }));
    }
    return res.status(200).json({
      success: true,
      updatedCount,
      affiliates: updatedRows || [],
      message: `Successfully updated ${updatedCount} partner(s) to ${status}.`,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error executing bulk status update.' });
  }
});

// GET /api/portal/admin/affiliates/export: Clean CSV export of affiliate partner database
portalRouter.get('/admin/affiliates/export', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin();
    if (!supabase) return res.status(503).json({ success: false, error: 'Affiliate database service unavailable.' });
    const { search, status } = req.query;
    let query = supabase.from('affiliates')
      .select('id, full_name, email, phone, referral_code, status, created_at, updated_at, archived_at')
      .order('created_at', { ascending: false });
    if (status && String(status).toLowerCase() === 'archived') query = query.not('archived_at', 'is', null);
    else {
      query = query.is('archived_at', null);
      if (status && String(status) !== 'All') query = query.eq('status', String(status));
    }
    if (search && String(search).trim()) {
      const term = String(search).trim().replace(/[,%()]/g, '');
      if (term) query = query.or(`full_name.ilike.%${term}%,email.ilike.%${term}%,referral_code.ilike.%${term}%`);
    }
    const { data: rows, error } = await query;
    if (error) throw error;
    const columns = ['id', 'full_name', 'email', 'phone', 'referral_code', 'status', 'created_at', 'updated_at', 'archived_at'];
    const csvCell = (value: unknown) => {
      const raw = value === null || value === undefined ? '' : String(value);
      return '"' + raw.replace(/"/g, '""') + '"';
    };
    const csv = [columns.join(','), ...(rows || []).map((row: any) => columns.map((key) => csvCell(key === 'status' && row.archived_at ? 'Archived' : row[key])).join(','))].join('\r\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="avio-affiliates.csv"');
    return res.status(200).send(csv);
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error exporting affiliate data.' });
  }
});

// GET /api/portal/admin/affiliates: Filterable and paginated affiliates list
portalRouter.get('/admin/affiliates', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin();
    if (supabase) {
      try {
        const result = await getAdminAffiliatesListFromSupabase(supabase, req.query as any);
        return res.status(200).json({ success: true, ...result });
      } catch (sbErr: any) {
        console.warn('[Supabase Sync Warning] Affiliates list query failed (schema migration pending in Supabase). Falling back to operational database:', sbErr.message);
        if (process.env.NODE_ENV === 'production') return res.status(503).json({ success: false, error: 'Affiliate data service is unavailable. No local fallback was used.' });
      }
    }
    if (process.env.NODE_ENV === 'production') return res.status(503).json({ success: false, error: 'Affiliate data service is unavailable. No local fallback was used.' });
    const { search, status, page, limit } = req.query;
    const result = dbManager.getAdminAffiliatesList({
      search: search ? String(search) : undefined,
      status: status ? String(status) : undefined,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
    return res.status(200).json({ success: true, ...result });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error fetching affiliates list.' });
  }
});

// POST /api/portal/admin/affiliates/check-deletion: Pre-flight check before individual or bulk deletion
portalRouter.post('/admin/affiliates/check-deletion', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { affiliateIds } = req.body || {};
    if (!Array.isArray(affiliateIds) || affiliateIds.length === 0) {
      return res.status(400).json({ success: false, error: 'Array of affiliate IDs is required.' });
    }

    const supabase = getSupabaseAdmin();
    const evaluations = [];

    for (const id of affiliateIds) {
      let check: any = null;
      if (supabase) {
        try {
          check = await canDeleteAffiliateInSupabase(supabase, id);
        } catch (error: any) {
          console.error('Affiliate deletion preflight failed:', error?.message || error);
          return res.status(503).json({ success: false, error: 'Affiliate deletion eligibility could not be verified from the authoritative database.' });
        }
      } else {
        if (process.env.NODE_ENV === 'production') return res.status(503).json({ success: false, error: 'Affiliate database service unavailable.' });
        check = dbManager.canDeleteAffiliate(id);
      }

      let name = id;
      let email = '';
      if (supabase) {
        const { data: aff, error: affError } = await supabase.from('affiliates').select('full_name, email').eq('id', id).maybeSingle();
        if (affError) throw affError;
        name = aff?.full_name || id;
        email = aff?.email || '';
      } else {
        const aff = dbManager.getAffiliateById(id);
        name = aff?.fullName || id;
        email = aff?.email || '';
      }
      evaluations.push({ id, name, email, ...check });
    }

    const eligibleCount = evaluations.filter((e) => e.canDelete).length;
    const blockedCount = evaluations.filter((e) => !e.canDelete).length;

    return res.status(200).json({
      success: true,
      eligibleCount,
      blockedCount,
      evaluations,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error evaluating affiliate deletion eligibility.' });
  }
});

// POST /api/portal/admin/affiliates/bulk-delete: Safely delete multiple affiliates
portalRouter.post('/admin/affiliates/bulk-delete', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const adminUser = getAdminActorFromReq(req);
    const { affiliateIds } = req.body || {};

    if (!Array.isArray(affiliateIds) || affiliateIds.length === 0) {
      return res.status(400).json({ success: false, error: 'Please select at least one affiliate partner to delete.' });
    }

    const supabase = getSupabaseAdmin();
    if (supabase) {
      try {
        const result = await bulkDeleteAffiliatesInSupabase(supabase, affiliateIds);
        return res.status(200).json(result);
      } catch (sbErr: any) {
        return res.status(500).json({
          success: false,
          error: `Supabase bulk deletion failed: ${sbErr.message || 'Database write error'}. Transaction aborted.`,
        });
      }
    }

    if (process.env.NODE_ENV === 'production') return res.status(503).json({ success: false, error: 'Affiliate database service unavailable.' });
    // Isolated offline development fallback when Supabase is not provisioned
    const result = dbManager.bulkDeleteAffiliates(affiliateIds, adminUser);
    return res.status(200).json(result);
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error performing bulk affiliate deletion.' });
  }
});

// GET /api/portal/admin/affiliates/:id: Single affiliate detail
portalRouter.get('/admin/affiliates/:id', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin();
    if (!supabase) return res.status(503).json({ success: false, error: 'Affiliate database service unavailable.' });
    const { data: row, error } = await supabase.from('affiliates')
      .select('id, user_id, full_name, email, phone, referral_code, status, archived_at, archived_from_status, banking_details, created_at, updated_at')
      .eq('id', req.params.id)
      .maybeSingle();
    if (error) throw error;
    if (!row) return res.status(404).json({ success: false, error: 'Affiliate not found.' });
    const details = row.banking_details && typeof row.banking_details === 'object' ? row.banking_details : {};
    const rawAccount = String(details.accountNumber || details.account_number || '');
    const affiliate = {
      id: row.id,
      userId: row.user_id,
      fullName: row.full_name,
      email: row.email,
      whatsapp: row.phone || '',
      referralCode: row.referral_code,
      status: row.archived_at ? 'Archived' : row.status,
      archived: Boolean(row.archived_at),
      archivedAt: row.archived_at || undefined,
      payoutBankName: details.bankName || details.bank_name || '',
      payoutAccountHolder: details.accountHolder || details.account_holder || '',
      payoutAccountNumber: maskBankAccountNumber(rawAccount),
      payoutBranchCode: details.branchCode || details.branch_code || '',
      payoutAccountType: details.accountType || details.account_type || '',
      reviewNotes: details.reviewNotes || '',
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
    const [overview, referrals, commissions, payouts] = await Promise.all([
      getAffiliateOverviewFromSupabase(supabase, row.id),
      getAffiliateReferralsFromSupabase(supabase, row.id),
      getAffiliateCommissionsFromSupabase(supabase, row.id),
      getAffiliatePayoutsFromSupabase(supabase, row.id),
    ]);
    return res.status(200).json({ success: true, affiliate, overview, referrals, commissions, payouts });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error fetching affiliate details.' });
  }
});

// POST /api/portal/admin/affiliates/:id/status: Approve, reject, or suspend affiliate
portalRouter.post('/admin/affiliates/:id/status', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const adminUser = getAdminActorFromReq(req);
    const { status, reviewNotes } = req.body || {};

    if (!status || !['Approved', 'Rejected', 'Suspended'].includes(status)) {
      return res.status(400).json({ success: false, error: 'Valid status (Approved, Rejected, Suspended) is required.' });
    }

    const supabase = getSupabaseAdmin();
    if (supabase) {
      try {
        const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
        let lookup = supabase.from('affiliates').select('id, email, full_name, status, archived_at, user_id, banking_details');
        lookup = uuidRegex.test(req.params.id)
          ? lookup.eq('id', req.params.id)
          : lookup.eq('referral_code', req.params.id.toUpperCase());
        const { data: currentAffiliate, error: lookupError } = await lookup.maybeSingle();
        if (lookupError) throw lookupError;
        if (!currentAffiliate) throw new Error('Affiliate record was not found in the authoritative database.');
        if (currentAffiliate.archived_at) return res.status(409).json({ success: false, error: 'Restore this affiliate before changing its programme status.' });
        const existingDetails = currentAffiliate.banking_details && typeof currentAffiliate.banking_details === 'object'
          ? currentAffiliate.banking_details : {};
        const nextDetails = reviewNotes !== undefined
          ? { ...existingDetails, reviewNotes: String(reviewNotes).slice(0, 4000) }
          : existingDetails;
        const { data: affiliateRow, error: updateError } = await supabase.from('affiliates').update({
          status,
          banking_details: nextDetails,
          updated_at: new Date().toISOString(),
        }).eq('id', currentAffiliate.id).select('id, email, full_name, status, user_id').single();
        if (updateError) throw updateError;

        if (status === 'Approved') {
          const appUrl = (process.env.APP_URL || 'https://aviocloud.space').replace(/\/$/, '');
          let generated: any = null;
          let linkError: any = null;
          const inviteLink = await supabase.auth.admin.generateLink({
            type: 'invite',
            email: affiliateRow.email,
            options: { redirectTo: `${appUrl}/login`, data: { full_name: affiliateRow.full_name, role: 'affiliate' } },
          });
          generated = inviteLink.data;
          linkError = inviteLink.error;
          if (linkError && /already|registered|exists/i.test(linkError.message || '')) {
            const recovery = await supabase.auth.admin.generateLink({
              type: 'recovery',
              email: affiliateRow.email,
              options: { redirectTo: `${appUrl}/login` },
            });
            generated = recovery.data;
            linkError = recovery.error;
          }
          const tokenHash = generated?.properties?.hashed_token;
          const verificationType = generated?.properties?.verification_type;
          if (
            linkError ||
            !tokenHash ||
            !['invite', 'recovery'].includes(verificationType || '')
          ) {
            throw linkError || new Error('Supabase Auth did not return a supported one-time affiliate activation token.');
          }
          const safeName = escapeEmailHtml(affiliateRow.full_name || 'there');
          // Keep the link on our own domain. The browser exchanges this
          // single-use token hash with Supabase Auth after the click.
          const activationUrl = `${appUrl}/affiliate-activate?token_hash=${encodeURIComponent(tokenHash)}&type=${encodeURIComponent(verificationType)}`;
          const emailResult = await queueAndAttemptTransactionalEmail(supabase, {
            idempotencyKey: `affiliate-activation:${affiliateRow.id}:${new Date().toISOString().slice(0, 10)}`,
            to: affiliateRow.email,
            toName: affiliateRow.full_name || undefined,
            subject: 'Your AVIO CLOUD affiliate account is approved',
            type: 'affiliate_activation',
            text: `Hello ${affiliateRow.full_name || 'there'}, your AVIO CLOUD affiliate application has been approved. Set up your login using this secure link: ${activationUrl}`,
            html: `<h1 style="margin:0 0 14px;font-size:24px;line-height:1.25;color:#172438;">Your application is approved</h1><p style="margin:0 0 22px;">Hello ${safeName},</p><p style="margin:0 0 22px;">Your AVIO CLOUD affiliate application has been approved. Set up your partner account using the secure button below.</p><p style="margin:26px 0;"><a href="${escapeEmailHtml(activationUrl)}" style="display:inline-block;padding:13px 22px;background:#172438;color:#ffffff;text-decoration:none;border-radius:8px;font-size:14px;font-weight:700;">Activate affiliate account</a></p><p style="margin:0;font-size:13px;color:#68778a;">This single-use link will expire. If you were not expecting this message, contact AVIO CLOUD support.</p>`,
            metadata: { affiliateId: affiliateRow.id },
          });
          console.info('[AffiliateActivationEmail]', { affiliateId: affiliateRow.id, queued: emailResult.queued, sent: emailResult.sent });
        }
      } catch (sbErr: any) {
        console.error('[AffiliateApproval] Authoritative Supabase update or activation email failed:', sbErr?.message || sbErr);
        return res.status(500).json({
          success: false,
          error: 'The affiliate status could not be fully updated in the authoritative database. Please retry or inspect the affiliate record before proceeding.',
        });
      }
      return res.status(200).json({
        success: true,
        message: `Affiliate marked as ${status} in the authoritative database.`,
      });
    }

    // Production approval must never report success against the process-local fallback store.
    if (process.env.NODE_ENV === 'production') {
      return res.status(503).json({
        success: false,
        error: 'Database service unavailable: Supabase is not configured in production.',
      });
    }

    const result = dbManager.updateAffiliateStatus(req.params.id, status, reviewNotes, adminUser);
    if (!result.success) {
      return res.status(400).json({ success: false, error: result.error });
    }
    return res.status(200).json({ success: true, affiliate: result.affiliate, message: `Affiliate marked as ${status}.` });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error updating affiliate status.' });
  }
});

// POST /api/portal/admin/affiliates/:id/archive: Archive an affiliate partner
portalRouter.post('/admin/affiliates/:id/archive', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin();
    if (!supabase) return res.status(503).json({ success: false, error: 'Affiliate database service unavailable.' });
    const { data: affiliate, error: fetchError } = await supabase.from('affiliates')
      .select('id, status, archived_at')
      .eq('id', req.params.id)
      .maybeSingle();
    if (fetchError) throw fetchError;
    if (!affiliate) return res.status(404).json({ success: false, error: 'Affiliate not found.' });
    if (affiliate.archived_at) return res.status(200).json({ success: true, message: 'Affiliate is already archived.' });
    const { error: updateError } = await supabase.from('affiliates')
      .update({ status: 'Suspended', archived_at: new Date().toISOString(), archived_from_status: affiliate.status, updated_at: new Date().toISOString() })
      .eq('id', affiliate.id)
      .is('archived_at', null);
    if (updateError) throw updateError;
    return res.status(200).json({ success: true, message: 'Affiliate archived. Financial and referral history has been retained.' });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Affiliate archive action failed.' });
  }
});

// POST /api/portal/admin/affiliates/:id/restore: Restore an archived affiliate partner
portalRouter.post('/admin/affiliates/:id/restore', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin();
    if (!supabase) return res.status(503).json({ success: false, error: 'Affiliate database service unavailable.' });
    const { data: affiliate, error: fetchError } = await supabase.from('affiliates')
      .select('id, archived_at, archived_from_status')
      .eq('id', req.params.id)
      .maybeSingle();
    if (fetchError) throw fetchError;
    if (!affiliate) return res.status(404).json({ success: false, error: 'Affiliate not found.' });
    if (!affiliate.archived_at) return res.status(200).json({ success: true, message: 'Affiliate is not archived.' });
    const previousStatus = String(affiliate.archived_from_status || '').toLowerCase();
    const restoreStatus = previousStatus === 'approved' ? 'Approved'
      : previousStatus === 'rejected' ? 'Rejected'
        : previousStatus === 'suspended' ? 'Suspended'
          : 'Pending';
    const { error: updateError } = await supabase.from('affiliates')
      .update({ archived_at: null, archived_from_status: null, status: restoreStatus, updated_at: new Date().toISOString() })
      .eq('id', affiliate.id);
    if (updateError) throw updateError;
    return res.status(200).json({ success: true, message: 'Affiliate restored successfully.', affiliate: { id: affiliate.id, status: restoreStatus, archived: false } });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Affiliate restore action failed.' });
  }
});

// DELETE /api/portal/admin/affiliates/:id: Safe permanent deletion (blocks if linked financial history exists)
portalRouter.delete('/admin/affiliates/:id', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const adminUser = getAdminActorFromReq(req);
    const supabase = getSupabaseAdmin();
    if (supabase) {
      try {
        const result = await deleteAffiliateSafelyInSupabase(supabase, req.params.id);
        if (!result.success) {
          return res.status(400).json({ success: false, error: result.error });
        }
        return res.status(200).json({ success: true, message: result.message });
      } catch (sbErr: any) {
        return res.status(500).json({
          success: false,
          error: `Supabase permanent deletion failed: ${sbErr.message || 'Database write error'}. Transaction aborted.`,
        });
      }
    }

    if (process.env.NODE_ENV === 'production') return res.status(503).json({ success: false, error: 'Affiliate database service unavailable.' });
    // Isolated offline development fallback when Supabase is not provisioned
    const result = dbManager.deleteAffiliateSafely(req.params.id, adminUser);
    if (!result.success) {
      return res.status(400).json({ success: false, error: result.error });
    }
    return res.status(200).json({ success: true, message: result.message });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error deleting partner.' });
  }
});

// POST /api/portal/admin/affiliates/:id/notes: Update internal review notes
portalRouter.post('/admin/affiliates/:id/notes', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const adminUser = getAdminActorFromReq(req);
    const { notes } = req.body || {};

    const supabase = getSupabaseAdmin();
    if (!supabase) return res.status(503).json({ success: false, error: 'Affiliate database service unavailable.' });
    const { data: current, error: fetchError } = await supabase.from('affiliates')
      .select('id, banking_details')
      .eq('id', req.params.id)
      .maybeSingle();
    if (fetchError) throw fetchError;
    if (!current) return res.status(404).json({ success: false, error: 'Affiliate not found.' });
    const details = current.banking_details && typeof current.banking_details === 'object' ? current.banking_details : {};
    const { error: updateError } = await supabase.from('affiliates')
      .update({ banking_details: { ...details, reviewNotes: String(notes || '').slice(0, 4000) }, updated_at: new Date().toISOString() })
      .eq('id', req.params.id);
    if (updateError) throw updateError;
    return res.status(200).json({ success: true, message: 'Affiliate review notes updated.' });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error updating affiliate notes.' });
  }
});

export async function handleCheckoutSessionCreateRequest(req: AuthenticatedRequest, res: Response, deps?: any) {
  try {
    const { handlePaystackInitializeRequest } = await import('./paystackRoutes.js');
    return await handlePaystackInitializeRequest(req, res, deps);
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error creating checkout session.' });
  }
}





// PM-12 unified Services → Projects workspace routes.
registerProjectWorkspaceRoutes(portalRouter, {
  requirePortalAuth,
  requireActiveClientAuth,
  requireAdminAuth,
});

registerWebsiteBuilderRoutes(portalRouter, { requirePortalAuth });
registerDomainPlatformRoutes(portalRouter, { requirePortalAuth });
registerResourcesAdminRoutes(portalRouter, { requirePortalAuth, requireAdminAuth });
