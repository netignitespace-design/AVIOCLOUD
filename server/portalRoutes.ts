import { Router, Request, Response, NextFunction } from 'express';
import crypto from 'node:crypto';
import { dbManager, UserProfile } from './db.js';
import { paymentGatewayService } from './paymentGateway.js';

export const portalRouter = Router();

// Middleware to authenticate client request via Bearer token
export interface AuthenticatedRequest extends Request {
  clientUser?: Omit<UserProfile, 'passwordHash' | 'passwordSalt'>;
  token?: string;
  rawBody?: Buffer;
}

export function requirePortalAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, error: 'Unauthorized: Missing or invalid token.' });
  }

  const token = authHeader.split(' ')[1];
  const user = dbManager.getUserByToken(token);
  if (!user) {
    return res.status(401).json({ success: false, error: 'Session expired or invalid. Please sign in again.' });
  }

  req.clientUser = user;
  req.token = token;
  next();
}

export function requireAdminAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (!req.clientUser || req.clientUser.role !== 'admin') {
    return res.status(403).json({ success: false, error: 'Forbidden: Administrative privileges required.' });
  }
  next();
}

// ==========================================
// 1. Authentication Endpoints
// ==========================================

portalRouter.post('/auth/login', (req: Request, res: Response) => {
  try {
    const { email, password, isDevPreview, targetRole } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ success: false, error: 'Email and password are required.' });
    }

    // Development preview authentication bypass (strictly disallowed in production)
    const isDevelopment = process.env.NODE_ENV !== 'production';
    if (isDevPreview && isDevelopment) {
      const previewRole = targetRole === 'admin' ? 'admin' : 'client';
      const previewResult = dbManager.createDevPreviewSession(email, previewRole);
      if (previewResult) {
        return res.status(200).json({
          success: true,
          user: previewResult.user,
          token: previewResult.token,
          isDevPreview: true,
        });
      }
    }

    // Production-grade verified authentication
    const authResult = dbManager.authenticate(email, password);
    if (!authResult) {
      return res.status(401).json({ success: false, error: 'Invalid email address or password.' });
    }

    return res.status(200).json({
      success: true,
      user: authResult.user,
      token: authResult.token,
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

// ==========================================
// 2. Client Portal Endpoints (Client Role)
// ==========================================

portalRouter.get('/overview', requirePortalAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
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

portalRouter.get('/projects', requirePortalAuth, (req: AuthenticatedRequest, res: Response) => {
  const projects = dbManager.getProjects(req.clientUser!.id);
  return res.status(200).json({ success: true, projects });
});

portalRouter.get('/projects/:id', requirePortalAuth, (req: AuthenticatedRequest, res: Response) => {
  const project = dbManager.getProject(req.clientUser!.id, req.params.id);
  if (!project) {
    return res.status(404).json({ success: false, error: 'Project not found or unauthorized.' });
  }
  return res.status(200).json({ success: true, project });
});

portalRouter.post('/projects/:id/deliverables/:delId/approve', requirePortalAuth, (req: AuthenticatedRequest, res: Response) => {
  const result = dbManager.approveDeliverable(req.clientUser!.id, req.params.id, req.params.delId);
  if (!result.success) {
    return res.status(400).json({ success: false, error: result.error });
  }
  return res.status(200).json({ success: true, deliverable: result.deliverable });
});

portalRouter.post('/projects/:id/deliverables/:delId/feedback', requirePortalAuth, (req: AuthenticatedRequest, res: Response) => {
  const { feedback } = req.body || {};
  if (!feedback || typeof feedback !== 'string' || !feedback.trim()) {
    return res.status(400).json({ success: false, error: 'Feedback message is required.' });
  }

  const result = dbManager.submitDeliverableFeedback(req.clientUser!.id, req.params.id, req.params.delId, feedback);
  if (!result.success) {
    return res.status(400).json({ success: false, error: result.error });
  }
  return res.status(200).json({ success: true, deliverable: result.deliverable });
});

portalRouter.get('/tickets', requirePortalAuth, (req: AuthenticatedRequest, res: Response) => {
  const tickets = dbManager.getTickets(req.clientUser!.id);
  return res.status(200).json({ success: true, tickets });
});

portalRouter.post('/tickets', requirePortalAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { category, priority, subject, description } = req.body || {};
    if (!category || !priority || !subject || !description) {
      return res.status(400).json({ success: false, error: 'All fields are required.' });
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

portalRouter.get('/tickets/:id', requirePortalAuth, (req: AuthenticatedRequest, res: Response) => {
  const ticket = dbManager.getTicket(req.clientUser!.id, req.params.id);
  if (!ticket) {
    return res.status(404).json({ success: false, error: 'Ticket not found or unauthorized.' });
  }
  return res.status(200).json({ success: true, ticket });
});

portalRouter.post('/tickets/:id/reply', requirePortalAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { message } = req.body || {};
    if (!message || typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({ success: false, error: 'Reply message cannot be empty.' });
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

portalRouter.get('/websites', requirePortalAuth, (req: AuthenticatedRequest, res: Response) => {
  const websites = dbManager.getWebsites(req.clientUser!.id);
  return res.status(200).json({ success: true, websites });
});

portalRouter.get('/invoices', requirePortalAuth, (req: AuthenticatedRequest, res: Response) => {
  const invoices = dbManager.getInvoices(req.clientUser!.id);
  return res.status(200).json({ success: true, invoices });
});

portalRouter.get('/documents', requirePortalAuth, (req: AuthenticatedRequest, res: Response) => {
  const documents = dbManager.getDocuments(req.clientUser!.id);
  return res.status(200).json({ success: true, documents });
});

portalRouter.get('/notifications', requirePortalAuth, (req: AuthenticatedRequest, res: Response) => {
  const notifications = dbManager.getNotifications(req.clientUser!.id);
  return res.status(200).json({ success: true, notifications });
});

portalRouter.post('/notifications/:id/read', requirePortalAuth, (req: AuthenticatedRequest, res: Response) => {
  dbManager.markNotificationAsRead(req.clientUser!.id, req.params.id);
  return res.status(200).json({ success: true });
});

// ==========================================
// 3. Admin Operations (Admin Role Only)
// ==========================================

portalRouter.get('/admin/overview', requirePortalAuth, requireAdminAuth, (_req: AuthenticatedRequest, res: Response) => {
  try {
    const data = dbManager.getAdminOverview();
    return res.status(200).json({ success: true, data });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error fetching admin overview.' });
  }
});

// --- Admin Client Directory ---

portalRouter.get('/admin/clients', requirePortalAuth, requireAdminAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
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

portalRouter.post('/admin/clients', requirePortalAuth, requireAdminAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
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

portalRouter.get('/admin/clients/:id', requirePortalAuth, requireAdminAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    const detail = dbManager.getClientDetail(req.params.id);
    if (!detail) {
      return res.status(404).json({ success: false, error: 'Client record not found.' });
    }
    return res.status(200).json({ success: true, data: detail });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error fetching client profile.' });
  }
});

portalRouter.put('/admin/clients/:id', requirePortalAuth, requireAdminAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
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

portalRouter.post('/admin/clients/:id/invite', requirePortalAuth, requireAdminAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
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

// --- Admin Invoices & Billing Operations ---

portalRouter.get('/admin/invoices/next-number', requirePortalAuth, requireAdminAuth, (_req: AuthenticatedRequest, res: Response) => {
  const nextInvoiceNumber = dbManager.getNextInvoiceNumber();
  return res.status(200).json({ success: true, nextInvoiceNumber });
});

portalRouter.get('/admin/invoices', requirePortalAuth, requireAdminAuth, (_req: AuthenticatedRequest, res: Response) => {
  const invoices = dbManager.getAllInvoices();
  return res.status(200).json({ success: true, invoices });
});

portalRouter.post('/admin/invoices', requirePortalAuth, requireAdminAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    const adminUser = { id: req.clientUser!.id, fullName: req.clientUser!.fullName };
    const result = dbManager.createInvoice(adminUser, req.body);
    if (!result.success) {
      return res.status(400).json({ success: false, error: result.error });
    }
    return res.status(201).json({ success: true, invoice: result.invoice });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error creating invoice.' });
  }
});

portalRouter.post('/admin/invoices/:id/send', requirePortalAuth, requireAdminAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    const adminUser = { id: req.clientUser!.id, fullName: req.clientUser!.fullName };
    const { recipientEmail } = req.body || {};
    const result = dbManager.sendInvoice(req.params.id, adminUser, recipientEmail);
    if (!result.success) {
      return res.status(400).json({ success: false, error: result.error });
    }
    return res.status(200).json({ success: true, invoice: result.invoice });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error sending invoice.' });
  }
});

portalRouter.post('/admin/invoices/:id/void', requirePortalAuth, requireAdminAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    const adminUser = { id: req.clientUser!.id, fullName: req.clientUser!.fullName };
    const { reason } = req.body || {};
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

portalRouter.post('/admin/invoices/:id/payments/eft', requirePortalAuth, requireAdminAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    const adminUser = { id: req.clientUser!.id, fullName: req.clientUser!.fullName };
    const { amountCents, bankReference, receivedDate, notes } = req.body || {};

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

portalRouter.get('/admin/payments', requirePortalAuth, requireAdminAuth, (_req: AuthenticatedRequest, res: Response) => {
  const payments = dbManager.getAllPayments();
  return res.status(200).json({ success: true, payments });
});

portalRouter.get('/admin/receipts/:id', requirePortalAuth, (req: AuthenticatedRequest, res: Response) => {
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
});

portalRouter.get('/admin/billing/stats', requirePortalAuth, requireAdminAuth, (_req: AuthenticatedRequest, res: Response) => {
  const stats = dbManager.getBillingSummary();
  return res.status(200).json({ success: true, stats });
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

// Admin Projects, Tickets, Websites (original methods preserved)
portalRouter.get('/admin/projects', requirePortalAuth, requireAdminAuth, (_req: AuthenticatedRequest, res: Response) => {
  const projects = dbManager.getAllProjects();
  return res.status(200).json({ success: true, projects });
});

portalRouter.get('/admin/tickets', requirePortalAuth, requireAdminAuth, (_req: AuthenticatedRequest, res: Response) => {
  const tickets = dbManager.getAllTickets();
  return res.status(200).json({ success: true, tickets });
});

portalRouter.post('/admin/tickets/:id/reply', requirePortalAuth, requireAdminAuth, (req: AuthenticatedRequest, res: Response) => {
  const { message } = req.body || {};
  if (!message || typeof message !== 'string' || !message.trim()) {
    return res.status(400).json({ success: false, error: 'Reply message cannot be empty.' });
  }

  const result = dbManager.adminReplyTicket(req.params.id, req.clientUser!.fullName, message);
  if (!result.success) {
    return res.status(400).json({ success: false, error: result.error });
  }
  return res.status(200).json({ success: true, ticket: result.ticket });
});

portalRouter.get('/admin/websites', requirePortalAuth, requireAdminAuth, (_req: AuthenticatedRequest, res: Response) => {
  const websites = dbManager.getAllWebsites();
  return res.status(200).json({ success: true, websites });
});

// ==========================================
// 4. Payment Gateway Layer & Webhooks
// ==========================================

// Create checkout session (Client or Admin)
portalRouter.post('/payments/checkout-session', requirePortalAuth, (req: AuthenticatedRequest, res: Response) => {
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

    return res.status(200).json({ success: true, session });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Error creating checkout session.' });
  }
});

// Webhook endpoint with HMAC signature verification & idempotent processing
portalRouter.post('/payments/webhook/:provider', (req: Request, res: Response) => {
  try {
    const provider = req.params.provider.toLowerCase();
    const signature = (req.headers['x-webhook-signature'] || req.headers['x-paystack-signature'] || req.headers['stripe-signature']) as string;

    const rawBody = (req as any).rawBody || JSON.stringify(req.body);
    const isValid = paymentGatewayService.verifyWebhookSignature(rawBody, signature);

    if (!isValid && process.env.NODE_ENV === 'production') {
      return res.status(401).json({ success: false, error: 'Invalid webhook signature.' });
    }

    const payload = req.body;
    const { eventId, invoiceId, amountCents, transactionId } = payload || {};

    if (!eventId || !invoiceId || !amountCents) {
      return res.status(400).json({ success: false, error: 'Missing mandatory webhook event payload attributes.' });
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
      return res.status(400).json({ success: false, error: result.error });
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
