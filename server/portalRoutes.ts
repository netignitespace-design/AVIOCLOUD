import { Router, Request, Response, NextFunction } from 'express';
import crypto from 'node:crypto';
import { dbManager, UserProfile } from './db.js';
import { paymentGatewayService } from './paymentGateway.js';
import { getSupabaseAdmin, getSupabaseClient, isSupabasePrivilegedConfigured } from './supabase.js';
import { authLoginLimiter, passwordResetLimiter } from './rateLimiter.js';
import {
  getAdminOverviewFromSupabase,
  getAllManagementLeadsFromSupabase,
  getManagementLeadFromSupabase,
  updateManagementLeadInSupabase,
  approveManagementLeadInSupabase,
  inviteManagementLeadInSupabase,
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
  getClientWebsitesFromSupabase,
  getClientInvoicesFromSupabase,
  declineManagementLeadInSupabase,
  deleteManagementLeadInSupabase,
  bulkDeclineManagementLeadsInSupabase,
  bulkDeleteManagementLeadsInSupabase,
} from './supabasePortalService.js';

export const portalRouter = Router();

// Middleware to authenticate client request via Bearer token
export interface AuthenticatedRequest extends Request {
  clientUser?: Omit<UserProfile, 'passwordHash' | 'passwordSalt'>;
  token?: string;
  rawBody?: Buffer;
}

export async function requirePortalAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, error: 'Unauthorized: Missing or invalid token.' });
  }

  const token = authHeader.split(' ')[1];

  // 1. Verify token with Supabase Auth
  const supabase = getSupabaseAdmin() || getSupabaseClient();
  if (supabase) {
    try {
      const { data: { user: sbUser }, error: sbError } = await supabase.auth.getUser(token);
      if (!sbError && sbUser && sbUser.email) {
        const cleanEmail = sbUser.email.toLowerCase().trim();

        // Verify administrator authorization strictly via trusted JWT app_metadata or authoritative admin_users table
        let isAdmin = sbUser.app_metadata?.role === 'admin';

        if (!isAdmin) {
          try {
            const { data: adminRecord } = await supabase
              .from('admin_users')
              .select('id, email')
              .or(`user_id.eq.${sbUser.id},email.eq.${cleanEmail}`)
              .maybeSingle();
            if (adminRecord) {
              isAdmin = true;
            }
          } catch {
            // Ignore if admin_users query fails
          }
        }

        if (isAdmin) {
          req.clientUser = {
            id: sbUser.id,
            email: sbUser.email,
            fullName: (sbUser.user_metadata?.full_name as string) || 'AVIO Operations Admin',
            businessName: 'AVIO CLOUD Engineering',
            phone: '+27 (0) 11 000 0000',
            role: 'admin',
            avatarInitials: 'AC',
            notificationsEnabled: {
              projectMilestones: true,
              supportReplies: true,
              invoices: true,
              maintenanceNotices: true,
            },
            createdAt: sbUser.created_at || new Date().toISOString(),
          };
          req.token = token;
          return next();
        }

        // Check if user is an active management client
        const client = dbManager.getClientByEmail(cleanEmail) || dbManager.getClientByUserId(sbUser.id);
        if (client) {
          if (!client.userId) {
            dbManager.linkClientToUser(client.id, sbUser.id);
          }

          const isActive = client.status === 'Active' && client.portalStatus === 'Active';
          req.clientUser = {
            id: client.id,
            email: client.email,
            fullName: client.contactName,
            businessName: client.businessName,
            phone: client.phone || '',
            role: isActive ? 'client' : 'pending',
            avatarInitials: client.contactName.slice(0, 2).toUpperCase(),
            notificationsEnabled: {
              projectMilestones: true,
              supportReplies: true,
              invoices: true,
              maintenanceNotices: true,
            },
            createdAt: client.createdAt,
          };
          req.token = token;
          return next();
        }

        // If not in local dbManager, check database client_profiles
        try {
          const { data: dbProfile } = await supabase
            .from('client_profiles')
            .select('*')
            .or(`user_id.eq.${sbUser.id},normalized_email.eq.${cleanEmail}`)
            .maybeSingle();

          if (dbProfile) {
            const isActive = dbProfile.status === 'Active' && dbProfile.portal_status === 'Active';
            req.clientUser = {
              id: dbProfile.id,
              email: dbProfile.email,
              fullName: dbProfile.contact_name,
              businessName: dbProfile.business_name,
              phone: dbProfile.phone || '',
              role: isActive ? 'client' : 'pending',
              avatarInitials: (dbProfile.contact_name || 'CL').slice(0, 2).toUpperCase(),
              notificationsEnabled: {
                projectMilestones: true,
                supportReplies: true,
                invoices: true,
                maintenanceNotices: true,
              },
              createdAt: dbProfile.created_at,
            };
            req.token = token;
            return next();
          }
        } catch {
          // Ignore table lookup error
        }

        // Authenticated user awaiting onboarding / role assignment
        req.clientUser = {
          id: sbUser.id,
          email: sbUser.email,
          fullName: (sbUser.user_metadata?.full_name as string) || cleanEmail.split('@')[0],
          businessName: 'Unassigned Client',
          phone: '',
          role: 'pending',
          avatarInitials: cleanEmail.slice(0, 2).toUpperCase(),
          notificationsEnabled: {
            projectMilestones: true,
            supportReplies: true,
            invoices: true,
            maintenanceNotices: true,
          },
          createdAt: sbUser.created_at || new Date().toISOString(),
        };
        req.token = token;
        return next();
      }
    } catch (sbErr) {
      console.warn('Supabase token verification notice:', sbErr);
    }
  }

  // 2. Fallback to local session token if applicable
  const user = dbManager.getUserByToken(token);
  if (user) {
    req.clientUser = user;
    req.token = token;
    return next();
  }

  return res.status(401).json({ success: false, error: 'Session expired or invalid. Please sign in again.' });
}

export function requireAdminAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (!req.clientUser || req.clientUser.role !== 'admin') {
    return res.status(403).json({ success: false, error: 'Forbidden: Administrative privileges required.' });
  }
  next();
}

export function requireActiveClientAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (!req.clientUser) {
    return res.status(401).json({ success: false, error: 'Unauthorized: Authentication required.' });
  }
  if (req.clientUser.role !== 'client' && req.clientUser.role !== 'admin') {
    return res.status(403).json({
      success: false,
      error: 'Access restricted: Account is awaiting management activation.',
      role: req.clientUser.role,
    });
  }
  next();
}

// ==========================================
// 1. Authentication Endpoints
// ==========================================

portalRouter.post('/auth/login', authLoginLimiter, async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ success: false, error: 'Email and password are required.' });
    }

    const cleanEmail = String(email).trim().toLowerCase();

    // 1. Real Supabase Authentication
    const supabase = getSupabaseAdmin() || getSupabaseClient();
    if (supabase) {
      const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password: String(password),
      });

      if (!authError && authData?.session && authData.user) {
        // Verify administrator authorization strictly via trusted JWT app_metadata or authoritative admin_users table
        let isAdmin = authData.user.app_metadata?.role === 'admin';

        if (!isAdmin) {
          try {
            const { data: adminRecord } = await supabase
              .from('admin_users')
              .select('id, email')
              .or(`user_id.eq.${authData.user.id},email.eq.${cleanEmail}`)
              .maybeSingle();
            if (adminRecord) {
              isAdmin = true;
            }
          } catch {
            // Ignore if admin_users query fails
          }
        }

        let userPayload: Omit<UserProfile, 'passwordHash' | 'passwordSalt'>;

        if (isAdmin) {
          userPayload = {
            id: authData.user.id,
            email: authData.user.email || cleanEmail,
            fullName: (authData.user.user_metadata?.full_name as string) || 'AVIO Operations Admin',
            businessName: 'AVIO CLOUD Engineering',
            phone: '+27 (0) 11 000 0000',
            role: 'admin',
            avatarInitials: 'AC',
            notificationsEnabled: {
              projectMilestones: true,
              supportReplies: true,
              invoices: true,
              maintenanceNotices: true,
            },
            createdAt: authData.user.created_at,
          };
        } else {
          const client = dbManager.getClientByEmail(cleanEmail) || dbManager.getClientByUserId(authData.user.id);
          const isActive = client?.status === 'Active' && client?.portalStatus === 'Active';
          userPayload = {
            id: client?.id || authData.user.id,
            email: authData.user.email || cleanEmail,
            fullName: client?.contactName || (authData.user.user_metadata?.full_name as string) || cleanEmail.split('@')[0],
            businessName: client?.businessName || 'Management Client',
            phone: client?.phone || '',
            role: isActive ? 'client' : 'pending',
            avatarInitials: (client?.contactName || cleanEmail).slice(0, 2).toUpperCase(),
            notificationsEnabled: {
              projectMilestones: true,
              supportReplies: true,
              invoices: true,
              maintenanceNotices: true,
            },
            createdAt: client?.createdAt || authData.user.created_at,
          };
        }

        return res.status(200).json({
          success: true,
          user: userPayload,
          token: authData.session.access_token,
        });
      }

      // If Supabase returned authentication error, display clear error to the user
      if (authError) {
        const rawMsg = authError.message || '';
        let userMsg = 'Invalid email address or password.';
        if (rawMsg.includes('Invalid login credentials')) {
          userMsg = 'Invalid email address or password. Please verify your credentials and try again.';
        } else if (rawMsg.includes('Email not confirmed')) {
          userMsg = 'Your email address has not been confirmed yet. Please verify your email or contact support.';
        } else if (rawMsg.includes('Too many requests') || rawMsg.includes('rate limit')) {
          userMsg = 'Too many failed login attempts. Please wait a few moments before trying again.';
        } else if (rawMsg.includes('Network') || rawMsg.includes('fetch')) {
          userMsg = 'Unable to connect to authentication server. Please check your network and try again.';
        } else {
          userMsg = rawMsg;
        }
        return res.status(401).json({ success: false, error: userMsg });
      }
    }

    // 2. Development preview fallback when Supabase credentials are not configured
    const localAuth = dbManager.authenticate(cleanEmail, String(password));
    if (localAuth) {
      return res.status(200).json({
        success: true,
        user: localAuth.user,
        token: localAuth.token,
      });
    }

    if (!supabase) {
      return res.status(401).json({
        success: false,
        error:
          'Invalid credentials. Note: This app is currently in local preview mode (your live Supabase project URL is not yet connected in .env). To sign in to the admin console now, use password: Admin2026!Secure',
      });
    }

    return res.status(503).json({
      success: false,
      error: 'Authentication service is not configured. Please verify SUPABASE_URL and SUPABASE_ANON_KEY.',
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error authenticating user.' });
  }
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

portalRouter.post('/auth/change-password', requirePortalAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ success: false, error: 'Current and new password are required.' });
    }

    const result = dbManager.updatePassword(req.clientUser!.id, currentPassword, newPassword);
    if (!result.success) {
      return res.status(400).json({ success: false, error: result.error });
    }

    return res.status(200).json({ success: true, message: 'Password updated successfully.' });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error updating password.' });
  }
});

portalRouter.post('/auth/profile', requirePortalAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { fullName, businessName, phone, notificationsEnabled } = req.body || {};
    const updatedUser = dbManager.updateProfile(req.clientUser!.id, {
      fullName,
      businessName,
      phone,
      notificationsEnabled,
    });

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
    const supabase = getSupabaseAdmin() || getSupabaseClient();
    if (supabase) {
      const clientOrigin = req.headers.origin || `${req.protocol}://${req.get('host')}`;
      const redirectUrl = `${clientOrigin}/reset-password`;

      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: redirectUrl,
      });

      if (error) {
        if (error.message.includes('rate limit') || error.message.includes('Too many requests')) {
          return res.status(429).json({
            success: false,
            error: 'Too many recovery requests. Please wait a few moments before trying again.',
          });
        }
      }
    }

    // Always return safe neutral message to prevent email enumeration
    return res.status(200).json({
      success: true,
      message: 'If an account is associated with this email address, password recovery instructions have been sent.',
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error processing password recovery.' });
  }
});

// Verify invitation token
portalRouter.get('/auth/invitation/:token', (req: Request, res: Response) => {
  try {
    const token = req.params.token;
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
    return res.status(500).json({ success: false, error: err.message || 'Error validating invitation.' });
  }
});

// Accept invitation & activate client account
portalRouter.post('/auth/accept-invitation', async (req: Request, res: Response) => {
  try {
    const token = req.body?.token || req.body?.inviteToken;
    const password = req.body?.password;
    if (!token || !password) {
      return res.status(400).json({ success: false, error: 'Token and new password are required.' });
    }

    if (password.length < 8) {
      return res.status(400).json({ success: false, error: 'Password must be at least 8 characters long.' });
    }

    const result = dbManager.acceptInvitation(token, password);
    if (!result.success) {
      return res.status(400).json({ success: false, error: result.error });
    }

    // Provision or update Supabase Auth user
    const supabaseAdmin = getSupabaseAdmin();
    if (supabaseAdmin && result.user && result.user.email) {
      const userEmail = result.user.email.toLowerCase();
      try {
        const { error: sbErr } = await supabaseAdmin.auth.admin.createUser({
          email: userEmail,
          password: password,
          email_confirm: true,
          user_metadata: {
            full_name: result.user.fullName,
            business_name: result.user.businessName,
          },
        });
        if (sbErr && sbErr.message.includes('already registered')) {
          const { data: listData } = await supabaseAdmin.auth.admin.listUsers();
          const existing = listData?.users.find((u) => u.email?.toLowerCase() === userEmail);
          if (existing) {
            await supabaseAdmin.auth.admin.updateUserById(existing.id, { password });
          }
        }
      } catch (sbCreateErr: any) {
        console.warn('Notice syncing accepted invitation to Supabase Auth:', sbCreateErr.message);
      }
    }

    return res.status(200).json({
      success: true,
      user: result.user,
      token: result.sessionToken,
      message: 'Account activated successfully. Welcome to your AVIO CLOUD client portal.',
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error activating account.' });
  }
});

// ==========================================
// 2. Client Portal Endpoints (Client Role)
// ==========================================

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
    const openTickets = tickets.filter((t) => t.status !== 'Completed');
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
    const supabase = getSupabaseAdmin() || getSupabaseClient();
    if (supabase) {
      const result = await approveDeliverableInSupabase(supabase, req.clientUser!.id, req.params.id, req.params.delId);
      return res.status(200).json(result);
    }
    const result = dbManager.approveDeliverable(req.clientUser!.id, req.params.id, req.params.delId);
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
    if (!category || !priority || !subject || !description) {
      return res.status(400).json({ success: false, error: 'All fields are required.' });
    }

    const supabase = getSupabaseAdmin() || getSupabaseClient();
    if (supabase) {
      const ticket = await createTicketInSupabase(
        supabase,
        req.clientUser!.id,
        req.clientUser!.fullName,
        { category, priority, subject, description }
      );
      return res.status(201).json({ success: true, ticket });
    }

    const newTicket = dbManager.createTicket(req.clientUser!.id, req.clientUser!.fullName, {
      category,
      priority,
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

    const supabase = getSupabaseAdmin() || getSupabaseClient();
    if (supabase) {
      const ticket = await addTicketReplyInSupabase(
        supabase,
        req.params.id,
        req.clientUser!.id,
        req.clientUser!.fullName,
        'client',
        message
      );
      return res.status(200).json({ success: true, ticket });
    }

    const result = dbManager.addTicketReply(req.clientUser!.id, req.clientUser!.fullName, req.params.id, message);
    if (!result.success) {
      return res.status(400).json({ success: false, error: result.error });
    }
    return res.status(200).json({ success: true, ticket: result.ticket });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error submitting reply.' });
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

portalRouter.get('/services', requirePortalAuth, requireActiveClientAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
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

portalRouter.get('/documents', requirePortalAuth, requireActiveClientAuth, (req: AuthenticatedRequest, res: Response) => {
  const documents = dbManager.getDocuments(req.clientUser!.id);
  return res.status(200).json({ success: true, documents });
});

portalRouter.get('/notifications', requirePortalAuth, requireActiveClientAuth, (req: AuthenticatedRequest, res: Response) => {
  const notifications = dbManager.getNotifications(req.clientUser!.id);
  return res.status(200).json({ success: true, notifications });
});

portalRouter.post('/notifications/:id/read', requirePortalAuth, requireActiveClientAuth, (req: AuthenticatedRequest, res: Response) => {
  dbManager.markNotificationAsRead(req.clientUser!.id, req.params.id);
  return res.status(200).json({ success: true });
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
    const data = dbManager.getAdminOverview();
    return res.status(200).json({ success: true, data });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error fetching admin overview.' });
  }
});

// --- Admin Client Directory ---

portalRouter.get('/admin/clients', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin();
    if (supabase) {
      const result = await getAllClientsDirectoryFromSupabase(supabase, req.query as any);
      return res.status(200).json({ success: true, ...result });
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
    return res.status(500).json({ success: false, error: err.message || 'Error fetching client directory.' });
  }
});

portalRouter.post('/admin/clients', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin();
    if (supabase) {
      const client = await createClientRecordInSupabase(supabase, req.body);
      return res.status(201).json({ success: true, client });
    }
    const adminUser = { id: req.clientUser!.id, fullName: req.clientUser!.fullName };
    const result = dbManager.createClientRecord(req.body, adminUser);
    if (!result.success) {
      return res.status(400).json({ success: false, error: result.error });
    }
    return res.status(201).json({ success: true, client: result.client });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error creating client.' });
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
    const detail = dbManager.getClientDetail(req.params.id);
    if (!detail) {
      return res.status(404).json({ success: false, error: 'Client record not found.' });
    }
    return res.status(200).json({ success: true, data: detail });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error fetching client profile.' });
  }
});

portalRouter.put('/admin/clients/:id', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin();
    if (supabase) {
      const client = await updateClientRecordInSupabase(supabase, req.params.id, req.body);
      return res.status(200).json({ success: true, client });
    }
    const adminUser = { id: req.clientUser!.id, fullName: req.clientUser!.fullName };
    const result = dbManager.updateClientRecord(req.params.id, req.body, adminUser);
    if (!result.success) {
      return res.status(400).json({ success: false, error: result.error });
    }
    return res.status(200).json({ success: true, client: result.client });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error updating client.' });
  }
});

portalRouter.post('/admin/clients/:id/invite', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin();
    if (supabase) {
      const result = await inviteClientRecordInSupabase(supabase, req.params.id);
      return res.status(200).json({ success: true, inviteLink: result.inviteLink });
    }
    const adminUser = { id: req.clientUser!.id, fullName: req.clientUser!.fullName };
    const result = dbManager.inviteClientToPortal(req.params.id, adminUser);
    if (!result.success) {
      return res.status(400).json({ success: false, error: result.error });
    }
    return res.status(200).json({ success: true, inviteLink: result.inviteLink });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error inviting client.' });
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
    const { search, status, sortBy, sortOrder, page, limit } = req.query;
    const result = dbManager.getAllManagementLeads({
      search: search as string,
      status: status as string,
      sortBy: sortBy as string,
      sortOrder: sortOrder as any,
      page: page ? parseInt(page as string, 10) : 1,
      limit: limit ? parseInt(limit as string, 10) : 20,
    });
    return res.status(200).json({ success: true, ...result });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error fetching management leads.' });
  }
});

// Bulk Decline Leads
portalRouter.post('/admin/management-leads/bulk-decline', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const adminUser = { id: req.clientUser!.id, fullName: req.clientUser!.fullName };
    const { leadIds, reason } = req.body || {};
    if (!Array.isArray(leadIds) || leadIds.length === 0) {
      return res.status(400).json({ success: false, error: 'Please select at least one lead to decline.' });
    }

    const supabase = getSupabaseAdmin();
    if (supabase) {
      const result = await bulkDeclineManagementLeadsInSupabase(supabase, leadIds, adminUser, reason);
      return res.status(200).json(result);
    }

    const result = dbManager.bulkDeclineManagementLeads(leadIds, adminUser, reason);
    return res.status(200).json(result);
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error declining selected leads.' });
  }
});

// Bulk Delete Leads
portalRouter.post('/admin/management-leads/bulk-delete', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const adminUser = { id: req.clientUser!.id, fullName: req.clientUser!.fullName };
    const { leadIds } = req.body || {};
    if (!Array.isArray(leadIds) || leadIds.length === 0) {
      return res.status(400).json({ success: false, error: 'Please select at least one lead to delete.' });
    }

    const supabase = getSupabaseAdmin();
    if (supabase) {
      const result = await bulkDeleteManagementLeadsInSupabase(supabase, leadIds, adminUser);
      return res.status(200).json(result);
    }

    const result = dbManager.bulkDeleteManagementLeads(leadIds, adminUser);
    return res.status(200).json(result);
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error deleting selected leads.' });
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
    const result = dbManager.getManagementLead(req.params.id);
    if (!result) {
      return res.status(404).json({ success: false, error: 'Management lead not found.' });
    }
    return res.status(200).json({ success: true, ...result });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error fetching lead detail.' });
  }
});

portalRouter.patch('/admin/management-leads/:id', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin();
    if (supabase) {
      const result = await updateManagementLeadInSupabase(supabase, req.params.id, req.body);
      return res.status(200).json({ success: true, lead: result.lead });
    }
    const adminUser = { id: req.clientUser!.id, fullName: req.clientUser!.fullName };
    const result = dbManager.updateManagementLead(req.params.id, req.body, adminUser);
    if (!result.success) {
      return res.status(400).json({ success: false, error: result.error });
    }
    return res.status(200).json({ success: true, lead: result.lead });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error updating management lead.' });
  }
});

portalRouter.post('/admin/management-leads/:id/approve', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const adminUser = { id: req.clientUser!.id, fullName: req.clientUser!.fullName };
    const supabase = getSupabaseAdmin();
    if (supabase) {
      const result = await approveManagementLeadInSupabase(supabase, req.params.id, adminUser);
      return res.status(200).json({ success: true, lead: result.lead, message: 'Lead approved for onboarding.' });
    }
    const result = dbManager.approveManagementLead(req.params.id, adminUser);
    if (!result.success) {
      return res.status(400).json({ success: false, error: result.error });
    }
    return res.status(200).json({ success: true, lead: result.lead, message: 'Lead approved for onboarding.' });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error approving lead.' });
  }
});

portalRouter.post('/admin/management-leads/:id/invite', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const adminUser = { id: req.clientUser!.id, fullName: req.clientUser!.fullName };
    const supabase = getSupabaseAdmin();
    if (supabase) {
      const result = await inviteManagementLeadInSupabase(supabase, req.params.id);
      return res.status(200).json({
        success: true,
        inviteLink: result.inviteLink,
        token: result.token,
        clientId: result.clientId,
        message: 'Client portal invitation generated successfully.',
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
    return res.status(500).json({ success: false, error: err.message || 'Error issuing invitation.' });
  }
});

portalRouter.post('/admin/management-leads/:id/decline', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const adminUser = { id: req.clientUser!.id, fullName: req.clientUser!.fullName };
    const { reason } = req.body || {};
    const supabase = getSupabaseAdmin();
    if (supabase) {
      const result = await declineManagementLeadInSupabase(supabase, req.params.id, adminUser, reason);
      return res.status(200).json({ success: true, lead: result.lead, message: 'Lead declined.' });
    }

    const result = dbManager.declineManagementLead(req.params.id, adminUser, reason);
    if (!result.success) {
      return res.status(400).json({ success: false, error: result.error });
    }
    return res.status(200).json({ success: true, lead: result.lead, message: 'Lead declined.' });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error declining lead.' });
  }
});

portalRouter.delete('/admin/management-leads/:id', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const adminUser = { id: req.clientUser!.id, fullName: req.clientUser!.fullName };
    const supabase = getSupabaseAdmin();
    if (supabase) {
      const result = await deleteManagementLeadInSupabase(supabase, req.params.id, adminUser);
      return res.status(200).json({ success: true, message: result.message });
    }

    const result = dbManager.deleteManagementLead(req.params.id, adminUser);
    if (!result.success) {
      return res.status(400).json({ success: false, error: result.error });
    }
    return res.status(200).json({ success: true, message: result.message });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error deleting lead.' });
  }
});

portalRouter.post('/admin/management-leads/:id/services', requirePortalAuth, requireAdminAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    const adminUser = { id: req.clientUser!.id, fullName: req.clientUser!.fullName };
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
    return res.status(500).json({ success: false, error: err.message || 'Error attaching service.' });
  }
});

portalRouter.post('/admin/services', requirePortalAuth, requireAdminAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    const adminUser = { id: req.clientUser!.id, fullName: req.clientUser!.fullName };
    const { clientId, serviceType, agreedPriceCents, billingInterval, domain, scopeNotes, startDate, serviceStatus } = req.body || {};
    if (!clientId) {
      return res.status(400).json({ success: false, error: 'Client ID is required.' });
    }

    const result = dbManager.addManagementService(
      clientId,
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
    return res.status(500).json({ success: false, error: err.message || 'Error attaching service.' });
  }
});

portalRouter.get('/admin/services', requirePortalAuth, requireAdminAuth, (_req: AuthenticatedRequest, res: Response) => {
  try {
    const services = (dbManager as any).data.managementServices || [];
    return res.status(200).json({ success: true, services });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error fetching services.' });
  }
});

// --- Admin Invoices & Billing Operations ---

portalRouter.get('/admin/invoices/next-number', requirePortalAuth, requireAdminAuth, async (_req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin();
    if (supabase) {
      const { count } = await supabase.from('invoices').select('*', { count: 'exact', head: true });
      const num = String((count || 0) + 1).padStart(3, '0');
      return res.status(200).json({ success: true, nextInvoiceNumber: `INV-2026-${num}` });
    }
    const nextInvoiceNumber = dbManager.getNextInvoiceNumber();
    return res.status(200).json({ success: true, nextInvoiceNumber });
  } catch {
    return res.status(200).json({ success: true, nextInvoiceNumber: 'INV-2026-001' });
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

portalRouter.post('/admin/invoices', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const adminUser = { id: req.clientUser!.id, fullName: req.clientUser!.fullName };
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
    return res.status(500).json({ success: false, error: err.message || 'Error creating invoice.' });
  }
});

portalRouter.post('/admin/invoices/:id/send', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const adminUser = { id: req.clientUser!.id, fullName: req.clientUser!.fullName };
    const { recipientEmail } = req.body || {};
    const supabase = getSupabaseAdmin();
    if (supabase) {
      const invoice = await sendInvoiceInSupabase(supabase, req.params.id, adminUser);
      return res.status(200).json({ success: true, invoice });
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
    const adminUser = { id: req.clientUser!.id, fullName: req.clientUser!.fullName };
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
    return res.status(200).json({ success: true, invoice: result.invoice });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error voiding invoice.' });
  }
});

// --- Manual EFT Reconciliation ---

portalRouter.post('/admin/invoices/:id/payments/eft', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const adminUser = { id: req.clientUser!.id, fullName: req.clientUser!.fullName };
    const { amountCents, bankReference, receivedDate, notes } = req.body || {};

    const supabase = getSupabaseAdmin();
    if (supabase) {
      const result = await recordEftPaymentInSupabase(supabase, adminUser, {
        invoiceId: req.params.id,
        amountCents: Number(amountCents),
        bankReference,
        receivedDate,
        notes,
      });
      return res.status(200).json(result);
    }

    const result = dbManager.recordEftPayment(adminUser, {
      invoiceId: req.params.id,
      amountCents: Number(amountCents),
      bankReference,
      receivedDate,
      notes,
    });

    if (!result.success) {
      return res.status(400).json({ success: false, error: result.error });
    }

    return res.status(200).json({
      success: true,
      payment: result.payment,
      invoice: result.invoice,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error reconciling payment.' });
  }
});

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
    const supabase = getSupabaseAdmin() || getSupabaseClient();
    if (supabase) {
      const details = await getReceiptByIdFromSupabase(supabase, req.params.id);
      if (!details) {
        return res.status(404).json({ success: false, error: 'Receipt not found.' });
      }

      if (req.clientUser?.role === 'client') {
        const clientId = req.clientUser.id;
        if (details.payment?.clientId !== clientId && details.client?.user_id !== clientId && details.client?.id !== clientId) {
          return res.status(403).json({ success: false, error: 'Access denied.' });
        }
      }

      return res.status(200).json({ success: true, ...details });
    }

    const details = dbManager.getReceiptById(req.params.id);
    if (!details) {
      return res.status(404).json({ success: false, error: 'Receipt not found.' });
    }

    // Check RBAC: if client, ensure they own the payment
    if (req.clientUser?.role === 'client') {
      const clientId = req.clientUser.id;
      if (details.payment?.clientId !== clientId && details.client?.userId !== clientId && details.client?.id !== clientId) {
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

portalRouter.get('/admin/audit-logs', requirePortalAuth, requireAdminAuth, (req: AuthenticatedRequest, res: Response) => {
  const { clientId, targetType, limit } = req.query;
  const logs = dbManager.getAuditLogs({
    clientId: clientId as string,
    targetType: targetType as string,
    limit: limit ? parseInt(limit as string, 10) : 50,
  });
  return res.status(200).json({ success: true, logs });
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
    if (supabase) {
      const ticket = await addTicketReplyInSupabase(
        supabase,
        req.params.id,
        req.clientUser!.id,
        req.clientUser!.fullName,
        'support',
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
    return res.status(500).json({ success: false, error: err.message || 'Error replying to ticket.' });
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
// 4. Payment Gateway Layer & Webhooks
// ==========================================

// Create checkout session (Client or Admin)
portalRouter.post('/payments/checkout-session', requirePortalAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { invoiceId } = req.body || {};
    if (!invoiceId) {
      return res.status(400).json({ success: false, error: 'Invoice ID is required.' });
    }

    const allInvoices = dbManager.getAllInvoices();
    const invoice = allInvoices.find((i) => i.id === invoiceId);
    if (!invoice) {
      return res.status(404).json({ success: false, error: 'Invoice not found.' });
    }

    // RBAC: client can only checkout their own invoices
    if (req.clientUser?.role === 'client') {
      const clientId = req.clientUser.id;
      if (invoice.clientId !== clientId) {
        return res.status(403).json({ success: false, error: 'Access denied.' });
      }
    }

    if (invoice.remainingBalanceCents <= 0) {
      return res.status(400).json({ success: false, error: 'Invoice is already settled in full.' });
    }

    const origin = req.headers.origin || `${req.protocol}://${req.get('host')}`;
    const session = paymentGatewayService.createCheckoutSession(invoice, origin);

    // When Supabase is configured, record checkout session to database
    const supabaseAdmin = getSupabaseAdmin();
    if (supabaseAdmin) {
      try {
        await supabaseAdmin.from('checkout_sessions').insert({
          id: session.sessionId,
          client_id: invoice.clientId,
          invoice_id: invoice.id,
          amount_cents: invoice.remainingBalanceCents,
          currency: invoice.currency || 'ZAR',
          client_email: invoice.recipientEmail,
          client_business: invoice.clientBusiness,
          checkout_url: session.checkoutUrl,
          status: 'open',
          expires_at: session.expiresAt,
        });
      } catch (csErr) {
        // Log notice without blocking client checkout flow
        console.warn('Notice syncing checkout_session to Supabase:', csErr);
      }
    }

    return res.status(200).json({ success: true, session });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error creating checkout session.' });
  }
});

// Webhook endpoint with fail-closed HMAC signature verification & idempotent processing
portalRouter.post('/payments/webhook/:provider', async (req: Request, res: Response) => {
  try {
    const provider = (req.params.provider || '').toLowerCase().trim();
    const signature = (
      req.headers['x-webhook-signature'] ||
      req.headers['x-paystack-signature'] ||
      req.headers['stripe-signature'] ||
      req.headers['x-yoco-signature']
    ) as string | undefined;

    const rawBody = (req as any).rawBody || JSON.stringify(req.body);
    const verification = paymentGatewayService.verifyWebhookSignatureForProvider(provider, rawBody, signature);

    if (!verification.valid) {
      return res.status(401).json({
        success: false,
        error: verification.reason || 'Invalid webhook signature.',
      });
    }

    const payload = req.body || {};
    let eventId = payload.eventId || payload.id;
    let invoiceId = payload.invoiceId || payload.data?.metadata?.invoiceId || payload.data?.object?.metadata?.invoiceId || payload.metadata?.invoiceId;
    let amountCents = payload.amountCents;
    let transactionId = payload.transactionId;
    let customerEmail = payload.customerEmail;

    // Normalize live Paystack webhook payload structure
    if (provider === 'paystack' && payload.data) {
      eventId = eventId || `pst_${payload.data.id || Date.now()}`;
      transactionId = transactionId || payload.data.reference || String(payload.data.id);
      amountCents = amountCents ?? payload.data.amount;
      customerEmail = customerEmail || payload.data.customer?.email;
      invoiceId = invoiceId || payload.data.metadata?.invoiceId;
    }
    // Normalize live Stripe webhook payload structure
    else if (provider === 'stripe' && payload.data?.object) {
      const obj = payload.data.object;
      eventId = eventId || payload.id;
      transactionId = transactionId || obj.id;
      amountCents = amountCents ?? (obj.amount_total || obj.amount);
      customerEmail = customerEmail || obj.customer_details?.email || obj.customer_email;
      invoiceId = invoiceId || obj.metadata?.invoiceId;
    }
    // Normalize live Yoco webhook payload structure
    else if (provider === 'yoco' && payload.payload) {
      eventId = eventId || payload.id;
      transactionId = transactionId || payload.payload.id;
      amountCents = amountCents ?? payload.payload.amount;
      invoiceId = invoiceId || payload.payload.metadata?.invoiceId;
    }

    if (!eventId || !invoiceId || !amountCents) {
      return res.status(400).json({ success: false, error: 'Missing mandatory webhook event payload attributes.' });
    }

    const supabaseAdmin = getSupabaseAdmin();

    // Durable database-backed idempotency check in Supabase
    if (supabaseAdmin) {
      try {
        const idempotencyKey = `${provider}:${eventId}`;
        const { data: existingEvt } = await supabaseAdmin
          .from('webhook_events')
          .select('status')
          .eq('idempotency_key', idempotencyKey)
          .maybeSingle();

        if (existingEvt && existingEvt.status === 'processed') {
          return res.status(200).json({ success: true, message: 'Event already processed (idempotent duplicate).' });
        }

        if (!existingEvt) {
          await supabaseAdmin.from('webhook_events').insert({
            provider,
            event_id: String(eventId),
            idempotency_key: idempotencyKey,
            status: 'received',
            payload: {
              eventId,
              invoiceId,
              amountCents,
              transactionId,
              customerEmail: payload.customerEmail,
            },
          });
        }
      } catch (sbLogErr) {
        console.warn('Notice recording webhook_events to Supabase:', sbLogErr);
      }
    }

    const result = dbManager.processGatewayPayment({
      provider,
      eventId,
      invoiceId,
      amountCents: Number(amountCents),
      transactionId: transactionId || `txn_${Date.now()}`,
      customerEmail: payload.customerEmail,
    });

    if (result.duplicate) {
      return res.status(200).json({ success: true, message: 'Event already processed (idempotent duplicate).' });
    }

    if (!result.success) {
      if (supabaseAdmin) {
        try {
          await supabaseAdmin
            .from('webhook_events')
            .update({ status: 'failed', error_message: result.error })
            .eq('idempotency_key', `${provider}:${eventId}`);
        } catch {}
      }
      return res.status(400).json({ success: false, error: result.error });
    }

    if (supabaseAdmin) {
      try {
        await supabaseAdmin
          .from('webhook_events')
          .update({ status: 'processed', processed_at: new Date().toISOString() })
          .eq('idempotency_key', `${provider}:${eventId}`);
      } catch {}
    }

    return res.status(200).json({
      success: true,
      message: 'Payment reconciled successfully.',
      paymentId: result.payment?.id,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error processing payment webhook.' });
  }
});

// Interactive Gateway Simulation endpoint for test and developer environment
portalRouter.post('/payments/simulate-gateway-payment', requirePortalAuth, requireAdminAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { invoiceId, amountCents } = req.body || {};
    if (!invoiceId) {
      return res.status(400).json({ success: false, error: 'Invoice ID is required.' });
    }

    const eventId = `evt_sim_${Date.now()}`;
    const transactionId = `gw_txn_${crypto.randomBytes(6).toString('hex')}`;

    const result = dbManager.processGatewayPayment({
      provider: 'standard',
      eventId,
      invoiceId,
      amountCents: Number(amountCents),
      transactionId,
    });

    if (!result.success) {
      return res.status(400).json({ success: false, error: result.error });
    }

    return res.status(200).json({
      success: true,
      payment: result.payment,
      message: 'Simulated payment gateway webhook reconciled atomically.',
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error simulating gateway payment.' });
  }
});
