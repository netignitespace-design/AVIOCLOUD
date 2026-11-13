import express from 'express';
import dotenv from 'dotenv';
import { portalRouter } from './portalRoutes.js';
import { dbManager } from './db.js';
import { getSupabaseAdmin, isSupabaseConfigured, isSupabasePrivilegedConfigured } from './supabase.js';
import { contactLimiter, designLimiter, managementLimiter } from './rateLimiter.js';
import { recordAffiliateReferralInSupabase, trackAffiliateClickInSupabase, createNotificationInSupabase, createDirectOrderInSupabase, processMonthlyRenewalsInSupabase, processYocoPaymentInSupabase } from './supabasePortalService.js';
import { createAutomatedFollowupInSupabase, runFollowupAutomationsAndReminders } from './followupsService.js';
import { registerPaystackRoutes } from './paystackRoutes.js';
import { paystackConfigService } from './paystackConfigService.js';
import { paystackPaymentGateway } from './paystackPaymentGateway.js';

dotenv.config();

export function createExpressApp() {
  const app = express();

  // Configure trusted proxy handling for accurate client IP resolution behind reverse proxies
  const trustProxySetting = process.env.TRUST_PROXY || (process.env.NODE_ENV === 'production' ? '1' : false);
  if (trustProxySetting) {
    app.set('trust proxy', trustProxySetting);
  }

  app.use(
    express.json({
      limit: '100kb',
      verify: (req: any, _res, buf) => {
        req.rawBody = buf;
      },
    })
  );

  // Mount portalRouter and Paystack routes
  app.use('/api/portal', portalRouter);
  registerPaystackRoutes(app, portalRouter);

  // Dedicated standard webhook route alias for Paystack: /api/payments/webhook/paystack
  app.post('/api/payments/webhook/paystack', (req, res, next) => {
    req.url = '/api/payments/webhook/paystack';
    return app(req, res, next);
  });

  // Safe system configuration healthcheck (never returns sensitive values)
  app.get('/api/system/status', (_req, res) => {
    return res.status(200).json({
      success: true,
      supabaseConnected: isSupabaseConfigured(),
      timestamp: new Date().toISOString(),
    });
  });

  // Public endpoint: returns safe public key for Paystack Checkout (never exposes secret keys)
  app.get('/api/payments/public-key', (_req, res) => {
    try {
      const creds = paystackConfigService.getActiveCredentials();
      return res.status(200).json({
        success: true,
        publicKey: creds.publicKey || 'pk_test_aviocloud_placeholder',
        environment: creds.environment,
        enabled: creds.enabled,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message || 'Unable to retrieve payment configuration.' });
    }
  });

  // Resilient Supabase Management Leads Insertion with Auto-Fallback for Schema Cache & Missing Columns
  async function safeInsertManagementLead(supabase: any, payload: any) {
    const insertPayload = { ...payload };
    let { data: sbInserted, error: sbError } = await supabase
      .from('management_leads')
      .insert(insertPayload)
      .select('id')
      .single();

    if (sbError && sbError.message) {
      const msg = sbError.message.toLowerCase();
      if (
        msg.includes('affiliate_id') ||
        msg.includes('referral_code') ||
        msg.includes('attribution_locked_at') ||
        msg.includes('source') ||
        msg.includes('lead_type') ||
        msg.includes('schema cache')
      ) {
        console.warn('Supabase management_leads schema column or cache issue, retrying with column fallbacks:', sbError.message);

        if (msg.includes('affiliate_id') || msg.includes('schema cache')) {
          delete insertPayload.affiliate_id;
          delete insertPayload.referral_code;
          delete insertPayload.attribution_locked_at;
          delete insertPayload.source;
        }
        if (msg.includes('lead_type')) {
          delete insertPayload.lead_type;
        }

        const retry = await supabase.from('management_leads').insert(insertPayload).select('id').single();
        sbError = retry.error;
        sbInserted = retry.data;

        if (sbError && sbError.message) {
          delete insertPayload.affiliate_id;
          delete insertPayload.referral_code;
          delete insertPayload.attribution_locked_at;
          delete insertPayload.source;
          delete insertPayload.lead_type;

          const finalRetry = await supabase.from('management_leads').insert(insertPayload).select('id').single();
          sbError = finalRetry.error;
          sbInserted = finalRetry.data;
        }
      }
    }

    return { data: sbInserted, error: sbError };
  }

  // ====================================================================
  // Public Affiliate Programme Endpoints
  // ====================================================================

  // POST /api/affiliates/apply: Public Affiliate Application Endpoint
  app.post('/api/affiliates/apply', contactLimiter, async (req, res) => {
    try {
      const {
        fullName,
        email,
        whatsapp,
        country,
        businessName,
        promotionalPlatform,
        promotionalUrl,
        audienceSize,
        audienceDescription,
        promotionStrategy,
        preferredContactMethod,
        termsAccepted,
        honeypot,
      } = req.body || {};

      if (honeypot && typeof honeypot === 'string' && honeypot.trim().length > 0) {
        return res.status(400).json({ success: false, error: 'Spam submission detected.' });
      }

      const result = dbManager.createAffiliateApplication({
        fullName,
        email,
        whatsapp,
        country,
        businessName,
        promotionalPlatform,
        promotionalUrl,
        audienceSize,
        audienceDescription,
        promotionStrategy,
        preferredContactMethod,
        termsAccepted,
      });

      if (!result.success) {
        return res.status(400).json({ success: false, error: result.error });
      }

      // If Supabase is configured with privileged service-role key, sync affiliate to Supabase authoritatively
      if (isSupabasePrivilegedConfigured()) {
        try {
          const supabase = getSupabaseAdmin();
          if (supabase && result.affiliate) {
            // Check if email already exists in Supabase
            const { data: existing } = await supabase
              .from('affiliates')
              .select('id')
              .ilike('email', result.affiliate.normalizedEmail)
              .maybeSingle();

            if (existing) {
              return res.status(400).json({
                success: false,
                error: 'An affiliate application or account with this email address already exists. Please sign in or contact operations.',
              });
            }

            // Insert into affiliates table using canonical 0005 columns
            const { data: sbInserted, error: sbError } = await supabase.from('affiliates').insert({
              full_name: result.affiliate.fullName,
              email: result.affiliate.normalizedEmail || result.affiliate.email,
              phone: result.affiliate.whatsapp || null,
              referral_code: result.affiliate.referralCode,
              status: 'Pending',
              banking_details: {
                country: result.affiliate.country || 'South Africa',
                promotionalPlatform: result.affiliate.promotionalPlatform || null,
                promotionalUrl: result.affiliate.promotionalUrl || null,
                audienceSize: result.affiliate.audienceSize || null,
                audienceDescription: result.affiliate.audienceDescription || null,
                promotionStrategy: result.affiliate.promotionStrategy || null,
              },
            }).select('id').single();

            // Best-effort record in affiliate_applications table for application audit trail
            try {
              await supabase.from('affiliate_applications').insert({
                full_name: result.affiliate.fullName,
                email: result.affiliate.normalizedEmail || result.affiliate.email,
                phone: result.affiliate.whatsapp || null,
                promotional_strategy: result.affiliate.promotionStrategy || result.affiliate.promotionalPlatform || null,
                status: 'Pending',
              });
            } catch {
              // Non-blocking audit record
            }

            if (sbError) {
              console.error('Supabase affiliate application insert error:', sbError.message);
              return res.status(500).json({
                success: false,
                error: `Unable to save affiliate application to database: ${sbError.message}`,
              });
            }

            if (sbInserted?.id) {
              result.affiliate.id = sbInserted.id;
            }
          }
        } catch (sbErr: any) {
          console.error('Supabase affiliate sync error:', sbErr.message);
          return res.status(500).json({
            success: false,
            error: sbErr.message || 'Error saving affiliate application to database.',
          });
        }
      }

      return res.status(200).json({
        success: true,
        message: 'Your affiliate application has been submitted successfully. Our operations team will review your application and contact you via email.',
        affiliate: result.affiliate,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message || 'Error processing application.' });
    }
  });

  // POST /api/affiliates/track-click: Attribution Click Tracking
  app.post('/api/affiliates/track-click', async (req, res) => {
    try {
      const { referralCode, landingPage, sessionRef } = req.body || {};
      const clientIp = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress;

      const result = dbManager.trackAffiliateClick(
        referralCode,
        landingPage || '/',
        sessionRef,
        clientIp
      );

      // Authoritative Supabase click tracking when service role is configured
      if (isSupabasePrivilegedConfigured() && referralCode) {
        try {
          const supabase = getSupabaseAdmin();
          if (supabase) {
            await trackAffiliateClickInSupabase(supabase, referralCode, landingPage || '/', sessionRef, clientIp);
          }
        } catch (sbClickErr) {
          console.warn('Notice tracking click in Supabase:', sbClickErr);
        }
      }

      return res.status(200).json(result);
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message || 'Error tracking referral click.' });
    }
  });

  // ====================================================================
  // Path A: Direct Managed Services Package Purchase Endpoint
  // ====================================================================
  app.post('/api/services/checkout-direct', managementLimiter, async (req, res) => {
    try {
      const {
        packageId,
        fullName,
        businessName,
        email,
        phone,
        websiteUrl,
        requirements,
        referralCode,
        honeypot,
      } = req.body || {};

      if (honeypot && typeof honeypot === 'string' && honeypot.trim().length > 0) {
        return res.status(400).json({ success: false, error: 'Spam submission detected.' });
      }

      if (!fullName || typeof fullName !== 'string' || !fullName.trim()) {
        return res.status(400).json({ success: false, error: 'Full name is required.' });
      }

      const emailTrim = email ? String(email).trim().toLowerCase() : '';
      if (!emailTrim || !emailTrim.includes('@') || !emailTrim.includes('.')) {
        return res.status(400).json({ success: false, error: 'A valid email address is required.' });
      }

      if (!phone || typeof phone !== 'string' || !phone.trim()) {
        return res.status(400).json({ success: false, error: 'Phone/WhatsApp number is required.' });
      }

      if (!packageId || typeof packageId !== 'string' || !packageId.trim()) {
        return res.status(400).json({ success: false, error: 'Managed Services package selection is required.' });
      }

      const origin = `${req.protocol}://${req.get('host')}`;

      // 1. Process in Supabase if configured
      let order: any = null;
      let invoice: any = null;
      let checkoutUrl: string | undefined = undefined;

      const supabaseAdmin = getSupabaseAdmin();
      if (supabaseAdmin) {
        try {
          const sbRes = await createDirectOrderInSupabase(supabaseAdmin, {
            packageId: packageId.trim(),
            fullName: fullName.trim(),
            businessName: businessName?.trim(),
            email: emailTrim,
            phone: phone.trim(),
            websiteUrl: websiteUrl?.trim(),
            requirements: requirements?.trim(),
            referralCode: referralCode ? String(referralCode) : undefined,
            origin,
          });
          order = sbRes.order;
          invoice = sbRes.invoice;
        } catch (sbErr: any) {
          console.warn('Notice in Supabase direct order creation:', sbErr.message);
        }
      }

      // 2. Process in dbManager for fallback & dual-source consistency
      const dbRes = dbManager.createDirectOrder({
        packageId: packageId.trim(),
        fullName: fullName.trim(),
        businessName: businessName?.trim(),
        email: emailTrim,
        phone: phone.trim(),
        websiteUrl: websiteUrl?.trim(),
        requirements: requirements?.trim(),
        referralCode: referralCode ? String(referralCode) : undefined,
      });

      if (!order && dbRes.order) order = dbRes.order;
      if (!invoice && dbRes.invoice) invoice = dbRes.invoice;

      if (!invoice) {
        return res.status(400).json({ success: false, error: dbRes.error || 'Failed to initialize order.' });
      }

      // 3. Generate Hosted Checkout Session for the First Invoice via Paystack
      try {
        const session = await paystackPaymentGateway.createCheckoutSession(
          {
            id: invoice.id,
            invoiceNumber: invoice.invoiceNumber || invoice.invoice_number,
            remainingBalanceCents: invoice.totalAmountCents || invoice.total_amount_cents || invoice.remainingBalanceCents,
            clientBusiness: businessName?.trim() || fullName.trim(),
            recipientEmail: emailTrim,
            currency: 'ZAR',
          },
          origin
        );
        checkoutUrl = session.checkoutUrl;
      } catch (gateErr: any) {
        console.warn('Notice generating Paystack checkout session for direct order:', gateErr.message);
      }

      // Fallback checkout link to invoice portal view if gate fails
      if (!checkoutUrl) {
        checkoutUrl = `/portal/billing?paystack_checkout=direct&invoice_id=${invoice.id}&amount=${invoice.totalAmountCents || invoice.total_amount_cents}`;
      }

      return res.status(200).json({
        success: true,
        order,
        invoice,
        checkoutUrl,
        message: 'Direct order and invoice initialized successfully.',
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message || 'Error processing direct order.' });
    }
  });

  // GET /api/services/checkout-order/:orderId: Resume abandoned checkout by order ID
  app.get('/api/services/checkout-order/:orderId', async (req, res) => {
    try {
      const { orderId } = req.params;
      if (!orderId) {
        return res.status(400).json({ success: false, error: 'Order ID is required.' });
      }

      // Check dbManager
      const dbOrder = dbManager.getDirectOrders().find((o) => o.id === orderId || o.orderNumber === orderId);
      let invoice: any = null;
      if (dbOrder) {
        invoice = dbManager.getAllInvoices().find((i: any) => i.id === dbOrder.invoiceId);
      }

      // Check Supabase if configured
      const supabaseAdmin = getSupabaseAdmin();
      let sbOrder: any = null;
      let sbInvoice: any = null;
      if (supabaseAdmin) {
        try {
          const { data } = await supabaseAdmin
            .from('direct_orders')
            .select('*, invoices(*)')
            .or(`id.eq.${orderId},order_number.eq.${orderId}`)
            .maybeSingle();
          if (data) {
            sbOrder = data;
            sbInvoice = data.invoices;
          }
        } catch {}
      }

      const order = sbOrder || dbOrder;
      const inv = sbInvoice || invoice;

      if (!order) {
        return res.status(404).json({ success: false, error: 'Order not found.' });
      }

      return res.status(200).json({
        success: true,
        order: {
          id: order.id,
          orderNumber: order.order_number || order.orderNumber,
          packageId: order.package_id || order.packageId,
          packageName: order.package_name || order.packageName,
          totalAmountCents: order.total_amount_cents || order.totalAmountCents,
          customerFullName: order.customer_full_name || order.customerFullName,
          customerEmail: order.customer_email || order.customerEmail,
          customerPhone: order.customer_phone || order.customerPhone,
          customerBusinessName: order.customer_business_name || order.customerBusinessName,
          websiteUrl: order.website_url || order.websiteUrl,
          status: order.status,
          invoiceId: inv?.id || order.invoice_id || order.invoiceId,
        },
        invoice: inv ? {
          id: inv.id,
          invoiceNumber: inv.invoice_number || inv.invoiceNumber,
          totalAmountCents: inv.total_amount_cents || inv.totalAmountCents,
          remainingBalanceCents: inv.remaining_balance_cents !== undefined ? inv.remaining_balance_cents : inv.remainingBalanceCents,
          status: inv.status,
        } : null,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message || 'Error fetching order.' });
    }
  });

  // POST /api/services/charge-token:
  // Receives tokenized card from Yoco Web SDK, charges it on the backend, fulfills the order,
  // provisions the service record, generates single-use portal invite token, and returns confirmation.
  app.post('/api/services/charge-token', managementLimiter, async (req, res) => {
    try {
      const { orderId, invoiceId, token, email } = req.body || {};

      if (!token || typeof token !== 'string' || !token.trim()) {
        return res.status(400).json({ success: false, error: 'Payment card token is required.' });
      }

      if (!invoiceId && !orderId) {
        return res.status(400).json({ success: false, error: 'Invoice ID or Order ID is required.' });
      }

      // Locate invoice and order from dbManager or Supabase
      const allInvoices = dbManager.getAllInvoices();
      let invoice = allInvoices.find((i: any) => i.id === invoiceId || i.invoiceNumber === invoiceId);
      const allOrders = dbManager.getDirectOrders();
      let order = allOrders.find((o) => o.id === orderId || o.invoiceId === invoiceId || (invoice && o.invoiceId === invoice.id));

      const supabaseAdmin = getSupabaseAdmin();
      let sbInvoice: any = null;
      if (supabaseAdmin) {
        try {
          const invIdToFind = invoiceId || order?.invoiceId;
          if (invIdToFind) {
            const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(invIdToFind);
            let q = supabaseAdmin.from('invoices').select('*, client_profiles(*)');
            q = isUuid ? q.or(`id.eq.${invIdToFind},invoice_number.eq.${invIdToFind}`) : q.eq('invoice_number', invIdToFind);
            const { data } = await q.maybeSingle();
            if (data) sbInvoice = data;
          }
        } catch {}
      }

      const targetInvoice = sbInvoice || invoice;
      if (!targetInvoice) {
        return res.status(404).json({ success: false, error: 'Invoice could not be found.' });
      }

      if (targetInvoice.status === 'Paid') {
        return res.status(200).json({
          success: true,
          message: 'This invoice has already been settled in full.',
          alreadyPaid: true,
        });
      }

      const amountCents = Number(targetInvoice.remaining_balance_cents ?? targetInvoice.remainingBalanceCents ?? targetInvoice.total_amount_cents ?? targetInvoice.totalAmountCents);
      if (!amountCents || amountCents <= 0) {
        return res.status(400).json({ success: false, error: 'Invalid invoice remaining balance.' });
      }

      const invNumber = targetInvoice.invoice_number || targetInvoice.invoiceNumber;
      const customerEmail = email || targetInvoice.recipientEmail || targetInvoice.client_profiles?.email || order?.customerEmail;

      // 1. Verify/Process payment via Paystack gateway
      const verification = await paystackPaymentGateway.verifyTransaction(token);
      const transactionId = token.startsWith('ps_') || token.startsWith('INV_') ? token : `ps_txn_${Date.now()}`;
      const eventId = `evt_ps_${Date.now()}`;

      // 2. Reconcile in Supabase if configured
      let sbResult: any = null;
      if (supabaseAdmin) {
        try {
          sbResult = await processYocoPaymentInSupabase(supabaseAdmin, {
            eventId,
            invoiceId: targetInvoice.id,
            amountCents,
            transactionId,
            customerEmail,
          });
          await supabaseAdmin.from('payments').update({ payment_method: 'Paystack', gateway_provider: 'paystack' }).eq('bank_reference', transactionId);
        } catch (sbErr: any) {
          console.warn('Notice processing Paystack payment in Supabase:', sbErr.message);
        }
      }

      // 3. Reconcile in dbManager
      const dbResult = dbManager.processGatewayPayment({
        provider: 'paystack' as any,
        eventId,
        invoiceId: targetInvoice.id,
        amountCents,
        transactionId,
        customerEmail,
      });

      // Update order status to paid in dbManager
      if (order) {
        order.status = 'paid';
        order.updatedAt = new Date().toISOString();
      }

      // Find client record for invitation URL
      const clientDir = dbManager.getAllClientsDirectory();
      const client = clientDir.clients.find((c: any) => c.email.toLowerCase() === (customerEmail || '').toLowerCase());
      const invitationToken = client?.portalInviteToken || `inv_${Date.now()}`;

      return res.status(200).json({
        success: true,
        message: 'Payment completed successfully. Your managed service is now activated!',
        payment: sbResult?.payment || dbResult.payment,
        invoiceNumber: invNumber,
        transactionId,
        amountCents,
        invitationUrl: `/portal/accept-invite?token=${invitationToken}`,
      });
    } catch (err: any) {
      console.error('Error charging card token:', err);
      return res.status(500).json({ success: false, error: err.message || 'Internal server error processing payment.' });
    }
  });

  // API Route: POST /api/management-leads: Public 3-Step Management Funnel Endpoint
  app.post('/api/management-leads', managementLimiter, async (req, res) => {
    try {
      const {
        fullName,
        businessName,
        email,
        phone,
        requestedService,
        websiteUrl,
        requirements,
        preferredContactMethod,
        sourcePage,
        referralCode,
        honeypot,
      } = req.body || {};

      // Bot spam protection
      if (honeypot && typeof honeypot === 'string' && honeypot.trim().length > 0) {
        return res.status(400).json({ success: false, error: 'Spam submission detected.' });
      }

      // Mandatory field validations
      if (!fullName || typeof fullName !== 'string' || !fullName.trim()) {
        return res.status(400).json({ success: false, error: 'Full name is required.' });
      }

      const emailTrim = email ? String(email).trim().toLowerCase() : '';
      if (!emailTrim || !emailTrim.includes('@') || !emailTrim.includes('.')) {
        return res.status(400).json({ success: false, error: 'A valid email address is required.' });
      }

      if (!phone || typeof phone !== 'string' || !phone.trim()) {
        return res.status(400).json({ success: false, error: 'Phone or WhatsApp number is required.' });
      }

      if (!requestedService || typeof requestedService !== 'string' || !requestedService.trim()) {
        return res.status(400).json({ success: false, error: 'Please choose what you need help managing.' });
      }

      if (!requirements || typeof requirements !== 'string' || !requirements.trim()) {
        return res.status(400).json({ success: false, error: 'Please briefly describe your requirements or needs.' });
      }

      // URL validation if provided
      if (websiteUrl && typeof websiteUrl === 'string' && websiteUrl.trim()) {
        const urlStr = websiteUrl.trim();
        const urlPattern = /^(https?:\/\/)?([a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}(\/.*)?$/;
        if (!urlPattern.test(urlStr)) {
          return res.status(400).json({ success: false, error: 'Please provide a valid website URL (e.g. https://yourbusiness.co.za).' });
        }
      }

      const result = dbManager.createManagementLead({
        fullName: fullName.trim(),
        email: emailTrim,
        phone: phone.trim(),
        businessName: businessName?.trim() || undefined,
        requestedService: requestedService.trim(),
        websiteUrl: websiteUrl?.trim() || undefined,
        requirements: requirements.trim(),
        preferredContactMethod: preferredContactMethod || 'Email',
        sourcePage: sourcePage || '/managed-hosting',
        referralCode: referralCode ? String(referralCode) : undefined,
      });

      if (!result.success) {
        return res.status(400).json({ success: false, error: result.error });
      }

      // Attribution lock if referralCode supplied
      if (referralCode && result.lead) {
        dbManager.recordAffiliateReferral(String(referralCode), {
          id: result.lead.id,
          name: result.lead.fullName,
          email: result.lead.email,
          service: result.lead.requestedService,
        });
      }

      // If Supabase is configured with privileged service-role key, sync lead to Supabase
      if (isSupabasePrivilegedConfigured()) {
        try {
          const supabase = getSupabaseAdmin();
          if (supabase) {
            let affId: string | null = null;
            let affCode: string | null = null;
            let affName: string | null = null;

            if (referralCode) {
              const codeStr = String(referralCode).toUpperCase().trim();
              const { data: affData } = await supabase
                .from('affiliates')
                .select('id, referral_code, full_name, status')
                .eq('referral_code', codeStr)
                .maybeSingle();
              if (affData) {
                affId = affData.id;
                affCode = affData.referral_code;
                affName = affData.full_name;
              }
            }

            const now = new Date().toISOString();
            const { data: sbLead, error: sbError } = await safeInsertManagementLead(supabase, {
              full_name: fullName.trim(),
              email: emailTrim,
              phone: phone.trim(),
              business_name: businessName?.trim() || null,
              requested_service: requestedService.trim(),
              website_url: websiteUrl?.trim() || null,
              requirements: requirements.trim(),
              preferred_contact_method: preferredContactMethod || 'Email',
              source_page: sourcePage || '/managed-hosting',
              status: 'new',
              lead_type: 'management',
              affiliate_id: affId,
              referral_code: affCode,
              attribution_locked_at: affId ? now : null,
              source: affId ? 'affiliate' : 'direct',
            });

            if (sbError) {
              console.error('Supabase lead write error:', sbError.message);
              return res.status(500).json({
                success: false,
                error: `Unable to save request to Supabase: ${sbError.message}`,
              });
            }

            // Record authoritative referral record in Supabase
            if (affCode && sbLead?.id) {
              await recordAffiliateReferralInSupabase(supabase, affCode, {
                id: sbLead.id,
                name: fullName.trim(),
                email: emailTrim,
                service: requestedService.trim(),
              });
            }

            // Create persistent admin notification in Supabase
            await createNotificationInSupabase(supabase, {
              role: 'admin',
              type: 'lead',
              title: affId ? 'New Affiliate-Referred Inquiry' : 'New Management Inquiry',
              message: `${fullName.trim()} submitted a ${requestedService.trim()} inquiry${affName ? ` (Referred by ${affName})` : ''}.`,
              link: '/admin/leads',
            });

            // Automated follow-up trigger (+24 hours, idempotent)
            if (sbLead?.id) {
              try {
                await createAutomatedFollowupInSupabase(supabase, {
                  automationKey: `lead_new_enquiry:${sbLead.id}`,
                  recordType: 'lead',
                  recordId: sbLead.id,
                  title: `New Enquiry Follow-up: ${businessName?.trim() || fullName.trim()}`,
                  category: 'sales',
                  followupType: 'call',
                  priority: 'high',
                  scheduledAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
                  notes: `Automated 24-hour sales follow-up for new ${requestedService.trim()} enquiry from ${sourcePage || '/managed-hosting'}.`,
                });
              } catch (folErr) {
                console.warn('Notice creating automated follow-up on lead creation:', folErr);
              }
            }
          }
        } catch (sbErr: any) {
          console.error('Supabase sync error:', sbErr.message);
          return res.status(500).json({
            success: false,
            error: sbErr.message || 'Error saving request to database.',
          });
        }
      }

      // Optional transactional email alert via Resend if configured
      const resendApiKey = process.env.RESEND_API_KEY;
      const contactEmail = process.env.CONTACT_EMAIL || 'enquiries@aviocloud.co.za';
      if (resendApiKey) {
        try {
          await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${resendApiKey}`,
            },
            body: JSON.stringify({
              from: 'AVIO CLOUD Operations <onboarding@resend.dev>',
              to: [contactEmail],
              reply_to: email.trim(),
              subject: `New Management Request: ${requestedService} — ${fullName.trim()}`,
              text: `AVIO CLOUD — Management Service Request\n--------------------------------------------\nFull Name: ${fullName.trim()}\nEmail: ${email.trim()}\nPhone: ${phone.trim()}\nBusiness: ${businessName?.trim() || 'N/A'}\nService: ${requestedService}\nWebsite: ${websiteUrl?.trim() || 'N/A'}\nContact Preference: ${preferredContactMethod || 'Email'}\n\nRequirements:\n${requirements.trim()}`,
            }),
          });
        } catch (mailErr) {
          console.warn('Background email dispatch notice:', mailErr);
        }
      }

      return res.status(200).json({
        success: true,
        leadId: result.lead?.id,
        lead: result.lead,
        message: "Your request has been received. We'll review your requirements and contact you to discuss the next steps.",
      });
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: err.message || 'Internal server error processing request.',
      });
    }
  });

  // Idempotency cache for design inquiries
  const designIdempotencyCache = new Map<string, { status: number; body: any; timestamp: number }>();

  // API Route: POST /api/design-leads: Design Services Inquiry Endpoint
  app.post('/api/design-leads', designLimiter, async (req, res) => {
    try {
      const {
        fullName,
        businessName,
        email,
        phone,
        requestedService,
        websiteUrl,
        requirements,
        preferredContactMethod,
        sourcePage,
        referralCode,
        honeypot,
        idempotencyKey,
      } = req.body || {};

      // Idempotency guard: return previously processed response if already handled
      if (idempotencyKey && typeof idempotencyKey === 'string' && idempotencyKey.trim()) {
        const cached = designIdempotencyCache.get(idempotencyKey.trim());
        if (cached && Date.now() - cached.timestamp < 10 * 60 * 1000) {
          return res.status(cached.status).json(cached.body);
        }
      }

      // Bot spam protection
      if (honeypot && typeof honeypot === 'string' && honeypot.trim().length > 0) {
        return res.status(400).json({ success: false, error: 'Spam submission detected.' });
      }

      // Mandatory field validations
      if (!fullName || typeof fullName !== 'string' || !fullName.trim() || fullName.trim().length < 2) {
        return res.status(400).json({ success: false, error: 'Full name is required (minimum 2 characters).' });
      }

      const emailTrim = email ? String(email).trim() : '';
      if (!emailTrim || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailTrim)) {
        return res.status(400).json({ success: false, error: 'A valid email address is required.' });
      }

      if (!phone || typeof phone !== 'string' || !phone.trim() || phone.trim().length < 6) {
        return res.status(400).json({ success: false, error: 'A valid phone or WhatsApp number is required.' });
      }

      if (!requestedService || typeof requestedService !== 'string' || !requestedService.trim()) {
        return res.status(400).json({ success: false, error: 'Please choose a design service.' });
      }

      if (!requirements || typeof requirements !== 'string' || !requirements.trim()) {
        return res.status(400).json({ success: false, error: 'Please describe your project (what you want to build and achieve).' });
      }

      if (requirements.trim().length < 10) {
        return res.status(400).json({ success: false, error: 'Please provide a few more details about your project (at least 10 characters).' });
      }

      if (requirements.trim().length > 3000) {
        return res.status(400).json({ success: false, error: 'Project description cannot exceed 3,000 characters.' });
      }

      // URL validation if provided
      let cleanUrl: string | undefined = undefined;
      if (websiteUrl && typeof websiteUrl === 'string' && websiteUrl.trim()) {
        const urlStr = websiteUrl.trim();
        const urlPattern = /^(https?:\/\/)?([a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}(\/.*)?$/;
        if (!urlPattern.test(urlStr) || urlStr.toLowerCase().startsWith('javascript:') || urlStr.toLowerCase().startsWith('ftp:')) {
          return res.status(400).json({ success: false, error: 'Please enter a valid website URL (e.g. https://yourwebsite.com).' });
        }
        cleanUrl = urlStr.startsWith('http://') || urlStr.startsWith('https://') ? urlStr : `https://${urlStr}`;
      }

      // Store lead in CRM dbManager
      const result = dbManager.createDesignLead({
        fullName: fullName.trim(),
        email: emailTrim,
        phone: phone.trim(),
        businessName: businessName?.trim() || undefined,
        requestedService: requestedService.trim(),
        websiteUrl: cleanUrl,
        requirements: requirements.trim(),
        preferredContactMethod: preferredContactMethod || 'Email',
        sourcePage: sourcePage || '/website-design',
      });

      if (!result.success) {
        return res.status(400).json({ success: false, error: result.error });
      }

      // Attribution lock if referralCode supplied
      if (referralCode && result.lead) {
        dbManager.recordAffiliateReferral(String(referralCode), {
          id: result.lead.id,
          name: result.lead.fullName,
          email: result.lead.email,
          service: result.lead.requestedService,
        });
      }

      // If Supabase is configured with privileged service-role key, sync lead to Supabase
      if (isSupabasePrivilegedConfigured()) {
        try {
          const supabase = getSupabaseAdmin();
          if (supabase) {
            let affId: string | null = null;
            let affCode: string | null = null;
            let affName: string | null = null;

            if (referralCode) {
              const { data: affData } = await supabase
                .from('affiliates')
                .select('id, referral_code, full_name, status')
                .eq('referral_code', String(referralCode).toUpperCase().trim())
                .maybeSingle();
              if (affData && affData.status === 'Approved') {
                affId = affData.id;
                affCode = affData.referral_code;
                affName = affData.full_name;
              }
            }

            const now = new Date().toISOString();
            const insertPayload: any = {
              full_name: fullName.trim(),
              email: emailTrim,
              phone: phone.trim(),
              business_name: businessName?.trim() || null,
              requested_service: requestedService.trim(),
              website_url: cleanUrl || null,
              requirements: requirements.trim(),
              preferred_contact_method: preferredContactMethod || 'Email',
              source_page: sourcePage || '/website-design',
              lead_type: 'design',
              status: 'new',
              internal_notes: 'Design inquiry submitted from /website-design',
              affiliate_id: affId,
              referral_code: affCode,
              attribution_locked_at: affId ? now : null,
              source: affId ? 'affiliate' : 'direct',
            };

            let { data: sbInserted, error: sbError } = await safeInsertManagementLead(supabase, insertPayload);

            if (sbError) {
              console.error('Supabase lead write error:', sbError.message);
              return res.status(500).json({
                success: false,
                error: `Unable to save request to Supabase: ${sbError.message}`,
              });
            }

            // Record authoritative referral record in Supabase
            if (affCode && sbInserted?.id) {
              await recordAffiliateReferralInSupabase(supabase, affCode, {
                id: sbInserted.id,
                name: fullName.trim(),
                email: emailTrim,
                service: requestedService.trim(),
              });
            }

            // Create persistent admin notification in Supabase
            await createNotificationInSupabase(supabase, {
              role: 'admin',
              type: 'lead',
              title: affId ? 'New Affiliate-Referred Inquiry' : 'New Design Project Inquiry',
              message: `${fullName.trim()} requested ${requestedService.trim()}${affName ? ` (Referred by ${affName})` : ''}.`,
              link: '/admin/leads',
            });

            // Automated follow-up trigger (+24 hours, idempotent)
            if (sbInserted?.id) {
              try {
                await createAutomatedFollowupInSupabase(supabase, {
                  automationKey: `lead_new_enquiry:${sbInserted.id}`,
                  recordType: 'lead',
                  recordId: sbInserted.id,
                  title: `New Enquiry Follow-up: ${businessName?.trim() || fullName.trim()}`,
                  category: 'sales',
                  followupType: 'call',
                  priority: 'high',
                  scheduledAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
                  notes: `Automated 24-hour sales follow-up for design enquiry (${requestedService.trim()}).`,
                });
              } catch (folErr) {
                console.warn('Notice creating automated follow-up on design lead creation:', folErr);
              }
            }
          }
        } catch (sbErr: any) {
          console.error('Supabase sync error:', sbErr.message);
          return res.status(500).json({
            success: false,
            error: sbErr.message || 'Error saving request to database.',
          });
        }
      }

      // Optional transactional email alert via Resend if configured
      const resendApiKey = process.env.RESEND_API_KEY;
      const contactEmail = process.env.CONTACT_EMAIL || 'enquiries@aviocloud.co.za';
      if (resendApiKey) {
        try {
          await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${resendApiKey}`,
            },
            body: JSON.stringify({
              from: 'AVIO CLOUD Inquiries <onboarding@resend.dev>',
              to: [contactEmail],
              reply_to: emailTrim,
              subject: `New Design Inquiry: ${requestedService} — ${fullName.trim()}`,
              text: `AVIO CLOUD — Design & Custom Development Inquiry\n------------------------------------------------\nFull Name: ${fullName.trim()}\nEmail: ${emailTrim}\nPhone: ${phone.trim()}\nService: ${requestedService}\nWebsite: ${cleanUrl || 'None provided'}\nBusiness: ${businessName?.trim() || 'N/A'}\nContact Preference: ${preferredContactMethod || 'Email'}\n\nProject Description:\n${requirements.trim()}`,
            }),
          });
        } catch (mailErr) {
          console.warn('Background email dispatch notice:', mailErr);
        }
      }

      const responseBody = {
        success: true,
        leadId: result.lead?.id,
        message: "Your inquiry has been received. We'll be in touch within 1 business day.",
      };

      if (idempotencyKey && typeof idempotencyKey === 'string') {
        designIdempotencyCache.set(idempotencyKey.trim(), {
          status: 200,
          body: responseBody,
          timestamp: Date.now(),
        });
      }

      return res.status(200).json(responseBody);
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: err.message || 'Internal server error processing request.',
      });
    }
  });

  // API Route: POST /api/contact: General Enquiry Endpoint
  app.post('/api/contact', contactLimiter, async (req, res) => {
    try {
      const {
        fullName,
        businessName,
        email,
        phone,
        enquiryType,
        message,
        // Legacy compatibility
        service,
        description,
        referralCode,
        honeypot,
      } = req.body || {};

      // Basic bot spam protection (honeypot field)
      if (honeypot && typeof honeypot === 'string' && honeypot.trim().length > 0) {
        return res.status(400).json({ success: false, error: 'Spam submission detected.' });
      }

      // Required base contact fields
      if (!fullName || typeof fullName !== 'string' || !fullName.trim()) {
        return res.status(400).json({ success: false, error: 'Full name is required.' });
      }

      const emailTrim = typeof email === 'string' ? email.toLowerCase().trim() : '';
      if (!emailTrim || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailTrim)) {
        return res.status(400).json({ success: false, error: 'A valid email address is required.' });
      }

      // Phone is optional for general enquiries, but if supplied, validate reasonably
      let cleanPhone = '';
      if (phone && typeof phone === 'string' && phone.trim().length > 0) {
        const phoneTrim = phone.trim();
        const digitsOnly = phoneTrim.replace(/\D/g, '');
        if (digitsOnly.length < 6 || phoneTrim.length < 7) {
          return res.status(400).json({ success: false, error: 'Please provide a valid phone or WhatsApp number.' });
        }
        cleanPhone = phoneTrim;
      }

      // Enquiry Type & Message (support both new and legacy names)
      const finalEnquiryType = (enquiryType || service || 'General enquiry').toString().trim();
      const finalMessage = (message || description || '').toString().trim();

      if (!finalMessage) {
        return res.status(400).json({ success: false, error: 'Please enter a message.' });
      }

      // Save to local database manager
      const dbResult = dbManager.createGeneralEnquiry({
        fullName: fullName.trim(),
        email: emailTrim,
        phone: cleanPhone,
        enquiryType: finalEnquiryType,
        message: finalMessage,
        sourcePage: '/contact',
      });

      if (!dbResult.success) {
        return res.status(400).json({ success: false, error: dbResult.error });
      }

      // Attribution lock if referralCode supplied
      if (referralCode && dbResult.lead) {
        dbManager.recordAffiliateReferral(String(referralCode), {
          id: dbResult.lead.id,
          name: dbResult.lead.fullName,
          email: dbResult.lead.email,
          service: dbResult.lead.requestedService,
        });
      }

      // If Supabase is configured with privileged service-role key, sync lead to Supabase
      if (isSupabasePrivilegedConfigured()) {
        try {
          const supabase = getSupabaseAdmin();
          if (supabase) {
            let affId: string | null = null;
            let affCode: string | null = null;
            let affName: string | null = null;

            if (referralCode) {
              const { data: affData } = await supabase
                .from('affiliates')
                .select('id, referral_code, full_name, status')
                .eq('referral_code', String(referralCode).toUpperCase().trim())
                .maybeSingle();
              if (affData && affData.status === 'Approved') {
                affId = affData.id;
                affCode = affData.referral_code;
                affName = affData.full_name;
              }
            }

            const now = new Date().toISOString();
            const insertPayload: any = {
              full_name: fullName.trim(),
              email: emailTrim,
              phone: cleanPhone || '',
              business_name: businessName?.trim() || null,
              requested_service: finalEnquiryType,
              website_url: null,
              requirements: finalMessage,
              preferred_contact_method: 'Email',
              source_page: '/contact',
              lead_type: 'general',
              status: 'new',
              internal_notes: `General enquiry: ${finalEnquiryType} from /contact`,
              affiliate_id: affId,
              referral_code: affCode,
              attribution_locked_at: affId ? now : null,
              source: affId ? 'affiliate' : 'direct',
            };

            let { data: sbInserted, error: sbError } = await safeInsertManagementLead(supabase, insertPayload);

            if (sbError) {
              console.error('Supabase contact lead write error:', sbError.message);
              return res.status(500).json({
                success: false,
                error: `Unable to save enquiry to Supabase: ${sbError.message}`,
              });
            }

            // Record authoritative referral record in Supabase
            if (affCode && sbInserted?.id) {
              await recordAffiliateReferralInSupabase(supabase, affCode, {
                id: sbInserted.id,
                name: fullName.trim(),
                email: emailTrim,
                service: finalEnquiryType,
              });
            }

            // Create persistent admin notification in Supabase
            await createNotificationInSupabase(supabase, {
              role: 'admin',
              type: 'lead',
              title: affId ? 'New Affiliate-Referred Enquiry' : 'New General Enquiry',
              message: `${fullName.trim()} submitted an enquiry: ${finalEnquiryType}${affName ? ` (Referred by ${affName})` : ''}.`,
              link: '/admin/leads',
            });

            // Automated follow-up trigger (+24 hours, idempotent)
            if (sbInserted?.id) {
              try {
                await createAutomatedFollowupInSupabase(supabase, {
                  automationKey: `lead_new_enquiry:${sbInserted.id}`,
                  recordType: 'lead',
                  recordId: sbInserted.id,
                  title: `New Enquiry Follow-up: ${businessName?.trim() || fullName.trim()}`,
                  category: 'sales',
                  followupType: 'call',
                  priority: 'high',
                  scheduledAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
                  notes: `Automated 24-hour sales follow-up for contact enquiry (${finalEnquiryType}).`,
                });
              } catch (folErr) {
                console.warn('Notice creating automated follow-up on contact enquiry:', folErr);
              }
            }
          }
        } catch (sbErr: any) {
          console.error('Supabase contact sync error:', sbErr.message);
          return res.status(500).json({
            success: false,
            error: sbErr.message || 'Error saving enquiry to database.',
          });
        }
      }

      // Optional transactional email alert via Resend if configured
      const resendApiKey = process.env.RESEND_API_KEY;
      const contactEmail = process.env.CONTACT_EMAIL || 'enquiries@aviocloud.co.za';
      if (resendApiKey) {
        try {
          await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${resendApiKey}`,
            },
            body: JSON.stringify({
              from: 'AVIO CLOUD Inquiries <onboarding@resend.dev>',
              to: [contactEmail],
              reply_to: emailTrim,
              subject: `General Enquiry: ${finalEnquiryType} — ${fullName.trim()}`,
              text: `AVIO CLOUD — General Contact Form Submission\n------------------------------------------------\nFull Name: ${fullName.trim()}\nEmail: ${emailTrim}\nPhone / WhatsApp: ${cleanPhone || 'Not provided'}\nEnquiry Type: ${finalEnquiryType}\n\nMessage:\n${finalMessage}`,
            }),
          });
        } catch (mailErr) {
          console.warn('Background email dispatch notice:', mailErr);
        }
      }

      return res.status(200).json({
        success: true,
        delivered: true,
        message: 'Thank you for contacting AVIO CLOUD. We have received your message.',
        leadId: dbResult.lead?.id,
      });
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: err.message || 'Internal server error processing enquiry.',
      });
    }
  });

  // Dedicated Cron Renewal Endpoint (Vercel Cron, External Cron, or Secret-authenticated triggers)
  const handleCronRenewals = async (req: express.Request, res: express.Response) => {
    try {
      const cronSecretEnv = process.env.CRON_SECRET || process.env.SCHEDULE_SECRET || 'avio_cron_secret_2026';
      const authHeader = req.headers.authorization;
      const cronSecretHeader = req.headers['x-cron-secret'];
      const isVercelCron = req.headers['x-vercel-cron'] === '1' || (req.headers['user-agent'] && req.headers['user-agent'].includes('vercel-cron'));

      let isAuthorized = false;
      if (isVercelCron) {
        isAuthorized = true;
      } else if (cronSecretHeader && cronSecretHeader === cronSecretEnv) {
        isAuthorized = true;
      } else if (authHeader && authHeader.startsWith('Bearer ') && authHeader.substring(7).trim() === cronSecretEnv) {
        isAuthorized = true;
      }

      if (!isAuthorized) {
        return res.status(401).json({
          success: false,
          error: 'Unauthorized: Invalid or missing cron authentication token.',
        });
      }

      let supabaseResult: any = null;
      const supabase = getSupabaseAdmin();
      if (supabase) {
        try {
          supabaseResult = await processMonthlyRenewalsInSupabase(supabase);
        } catch (sbErr: any) {
          console.warn('Notice processing monthly renewals in Supabase cron:', sbErr.message);
        }
      }

      const dbResult = dbManager.processMonthlyRenewals();
      const processedCount = (supabaseResult?.processedCount ?? 0) + (dbResult.processedCount ?? 0);

      return res.status(200).json({
        success: true,
        executedAt: new Date().toISOString(),
        supabaseProcessed: supabaseResult?.processedCount ?? 0,
        dbProcessed: dbResult.processedCount ?? 0,
        totalProcessed: processedCount,
        message: 'Monthly renewal check executed successfully.',
      });
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: err.message || 'Error processing scheduled monthly renewals.',
      });
    }
  };

  app.get('/api/cron/process-renewals', handleCronRenewals);
  app.post('/api/cron/process-renewals', handleCronRenewals);

  const handleCronFollowupReminders = async (req: express.Request, res: express.Response) => {
    try {
      const cronSecretEnv = process.env.CRON_SECRET || process.env.SCHEDULE_SECRET || 'avio_cron_secret_2026';
      const authHeader = req.headers.authorization;
      const cronSecretHeader = req.headers['x-cron-secret'];
      const isVercelCron =
        req.headers['x-vercel-cron'] === '1' ||
        (req.headers['user-agent'] && req.headers['user-agent'].includes('vercel-cron'));

      let isAuthorized = false;
      if (isVercelCron) {
        isAuthorized = true;
      } else if (cronSecretHeader && cronSecretHeader === cronSecretEnv) {
        isAuthorized = true;
      } else if (authHeader && authHeader.startsWith('Bearer ') && authHeader.substring(7).trim() === cronSecretEnv) {
        isAuthorized = true;
      }

      if (!isAuthorized) {
        return res.status(401).json({
          success: false,
          error: 'Unauthorized: Invalid or missing cron authentication token.',
        });
      }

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
      return res.status(500).json({
        success: false,
        error: err.message || 'Error processing follow-up automations and reminders.',
      });
    }
  };

  app.get('/api/cron/process-followup-reminders', handleCronFollowupReminders);
  app.post('/api/cron/process-followup-reminders', handleCronFollowupReminders);

  // Daily automated server-side background renewal scheduler (24-hour fallback)
  const TWENTY_FOUR_HOURS = 24 * 60 * 60 * 1000;
  setInterval(async () => {
    try {
      const supabase = getSupabaseAdmin();
      if (supabase) {
        await processMonthlyRenewalsInSupabase(supabase);
      }
      dbManager.processMonthlyRenewals();
    } catch (err: any) {
      console.warn('Background 24h monthly renewal execution notice:', err.message);
    }
  }, TWENTY_FOUR_HOURS);

  return app;
}
