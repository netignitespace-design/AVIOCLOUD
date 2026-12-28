import { Response } from 'express';
import { paystackPaymentGateway } from './paystackPaymentGateway.js';
import { isUsablePaystackSecretKey, paystackConfigService } from './paystackConfigService.js';
import { getSupabaseAdmin } from './supabase.js';
import {
  settlePaymentAtomicallyInSupabase,
  fulfillDirectOrderOnPaymentInSupabase,
  withPaymentSettlementLock,
  getInvoiceByIdFromSupabase,
  findActiveCheckoutSessionInSupabase,
  getCheckoutSessionByReferenceInSupabase,
  recordCheckoutSessionInSupabase,
  findExistingPaymentByReferenceInSupabase,
  formatSupabasePaymentRecord,
  saveServicePaymentAuthorizationInSupabase,
  getRecurringPaymentAttemptByReferenceInSupabase,
  updateRecurringPaymentAttemptInSupabase,
  settleVerifiedRecurringPaymentAttemptInSupabase,
  createNotificationInSupabase,
} from './supabasePortalService.js';
import { dbManager } from './db.js';
import { requirePortalAuth, getTargetClientId, AuthenticatedRequest } from './portalRoutes.js';
import { isValidUuid } from './followupsService.js';
import { AUTO_BILLING_CONSENT_VERSION } from '../shared/recurringBilling.js';
import { queueAndAttemptTransactionalEmail, escapeEmailHtml } from './emailService.js';


async function queuePaymentConfirmationEmail(supabaseAdmin: any, params: { invoiceId: string; paymentId?: string; reference: string; amountCents: number; currency: string; channel?: string }) {
  if (!supabaseAdmin) return;
  try {
    const { data: invoice, error } = await supabaseAdmin
      .from('invoices')
      .select('id, invoice_number, client_profiles(contact_name, business_name, email)')
      .eq('id', params.invoiceId)
      .single();
    const clientProfile = Array.isArray(invoice?.client_profiles) ? invoice.client_profiles[0] : invoice?.client_profiles;
    if (error || !clientProfile?.email) {
      console.warn('[PaymentEmail] Could not resolve invoice recipient; settlement remains successful.', error?.message || 'Recipient email missing.');
      return;
    }
    const amount = new Intl.NumberFormat('en-ZA', { style: 'currency', currency: params.currency || 'ZAR' }).format(params.amountCents / 100);
    const name = clientProfile.contact_name || clientProfile.business_name || 'there';
    const appUrl = (process.env.APP_URL || 'https://aviocloud.space').replace(/\/$/, '');
    const portalUrl = `${appUrl}/login`;
    await queueAndAttemptTransactionalEmail(supabaseAdmin, {
      idempotencyKey: `payment-confirmation:${params.paymentId || params.reference}`,
      to: clientProfile.email,
      toName: name,
      subject: `Payment received — invoice ${invoice.invoice_number}`,
      type: 'payment_confirmation',
      text: `Hello ${name}, we have received your payment of ${amount} for invoice ${invoice.invoice_number}. Reference: ${params.reference}. Sign in to your AVIO CLOUD portal to view your updated invoice and receipt: ${portalUrl}`,
      html: `<div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;color:#171717"><h2>Payment received</h2><p>Hello ${escapeEmailHtml(name)},</p><p>We have successfully received your payment for invoice <strong>${escapeEmailHtml(invoice.invoice_number)}</strong>.</p><p><strong>Amount received: ${escapeEmailHtml(amount)}</strong></p><p>Reference: ${escapeEmailHtml(params.reference)}</p><p><a href="${escapeEmailHtml(portalUrl)}">Sign in to view your updated invoice and receipt.</a></p><p>AVIO CLOUD<br/>hello@aviocloud.space</p></div>`,
      metadata: { invoiceId: invoice.id, invoiceNumber: invoice.invoice_number, paymentId: params.paymentId || null, reference: params.reference },
    });
  } catch (err: any) {
    // Email is a side effect: it must never reverse or fail an already-confirmed settlement.
    console.error('[PaymentEmail] Confirmation could not be queued:', err?.message || 'Unknown email error.');
  }
}

async function maybePersistAutoBillingAuthorization(
  supabaseAdmin: any,
  checkoutSession: any,
  invoice: any,
  verification: any,
) {
  if (!supabaseAdmin || checkoutSession?.metadata?.autoBillingConsent !== true) {
    return { enabled: false, reason: 'consent_not_requested' };
  }
  const serviceId = invoice?.serviceId || invoice?.service_id;
  const clientId = invoice?.clientId || invoice?.client_id;
  const interval = String(invoice?.serviceBillingInterval || '').toLowerCase();
  const invoiceTotalCents = Math.round(Number(invoice?.totalAmountCents ?? invoice?.total_cents ?? 0));
  const verifiedAmountCents = Math.round(Number(verification?.amountCents ?? 0));
  const verificationCurrency = String(verification?.currency || invoice?.currency || 'ZAR').toUpperCase();

  if (!serviceId || !clientId || !['monthly', 'quarterly', 'annual'].includes(interval) ||
      !Number.isSafeInteger(invoiceTotalCents) || invoiceTotalCents <= 0 ||
      verifiedAmountCents !== invoiceTotalCents ||
      verificationCurrency !== String(invoice?.currency || 'ZAR').toUpperCase()) {
    await createNotificationInSupabase(supabaseAdmin, {
      clientId,
      role: 'client',
      type: 'action_required',
      title: 'Automatic Billing Was Not Enabled',
      message: 'Your invoice payment was received, but it did not match the full recurring service amount. Future invoices will remain payable manually.',
      link: '/portal/billing',
      idempotencyKey: `auto-billing-not-enabled:${invoice?.id || 'unknown'}:${verifiedAmountCents}`,
    });
    return { enabled: false, reason: 'invoice_not_eligible_for_full_recurring_authorization' };
  }

  if (verification?.valid !== true || String(verification?.status || '').toLowerCase() !== 'success') {
    return { enabled: false, reason: 'provider_verification_not_successful' };
  }
  const auth = verification?.authorization;
  if (!auth?.authorizationCode || auth.reusable !== true || String(auth.channel || '').toLowerCase() !== 'card') {
    await createNotificationInSupabase(supabaseAdmin, {
      clientId,
      role: 'client',
      type: 'action_required',
      title: 'Automatic Billing Was Not Enabled',
      message: 'Paystack did not return a reusable card authorisation for this payment. Your invoice is paid, but future service invoices will need to be paid manually unless you opt in again with an eligible card.',
      link: '/portal/billing',
      idempotencyKey: `auto-billing-card-not-reusable:${invoice.id}:${verifiedAmountCents}`,
    });
    return { enabled: false, reason: 'card_authorization_not_reusable' };
  }

  const result = await saveServicePaymentAuthorizationInSupabase(supabaseAdmin, {
    serviceId,
    clientId,
    authorizationCode: auth.authorizationCode,
    reusable: auth.reusable,
    channel: auth.channel,
    customerCode: verification.customerCode,
    customerEmail: verification.customerEmail || invoice.recipientEmail,
    signature: auth.signature,
    cardBrand: auth.brand,
    cardType: auth.cardType,
    last4: auth.last4,
    expMonth: auth.expMonth,
    expYear: auth.expYear,
    authorizedAmountCents: invoiceTotalCents,
    currency: verificationCurrency,
    consentedAt: checkoutSession.metadata.autoBillingConsentAt || new Date().toISOString(),
    consentVersion: checkoutSession.metadata.autoBillingConsentVersion || AUTO_BILLING_CONSENT_VERSION,
  });
  return { enabled: Boolean(result.success), reason: result.reason || null };
}

export interface PaystackHandlerDeps {
  supabaseAdmin?: any;
  createCheckoutSession?: any;
  gateway?: {
    createCheckoutSession?: typeof paystackPaymentGateway.createCheckoutSession;
    verifyTransaction?: typeof paystackPaymentGateway.verifyTransaction;
    getSession?: typeof paystackPaymentGateway.getSession;
    verifyPaystackWebhook?: typeof paystackPaymentGateway.verifyPaystackWebhook;
  };
}

async function resolveClientOwnedIds(
  clientUser: NonNullable<AuthenticatedRequest['clientUser']>,
  supabaseAdmin: any
): Promise<string[]> {
  // Local JSON ownership mappings are permitted only outside production
  // (development/tests). Hosted production always relies on Supabase identity.
  const allowLocalFallback = process.env.NODE_ENV !== 'production';
  const ownedIds = allowLocalFallback
    ? dbManager.getClientOwnershipIds(getTargetClientId(clientUser))
    : [];
  if (allowLocalFallback && clientUser.authUserId && !ownedIds.includes(clientUser.authUserId)) {
    ownedIds.push(clientUser.authUserId);
  }

  if (!supabaseAdmin) return ownedIds;

  const authUserId = clientUser.authUserId;
  if (!authUserId || !isValidUuid(authUserId)) return ownedIds;

  const { data: profile, error } = await supabaseAdmin
    .from('client_profiles')
    .select('id, status')
    .eq('user_id', authUserId)
    .maybeSingle();
  if (error) {
    if (allowLocalFallback) return ownedIds;
    throw error;
  }
  if (profile?.id && String(profile.status || '').toLowerCase() === 'active' && !ownedIds.includes(profile.id)) {
    ownedIds.push(profile.id);
  }
  return ownedIds;
}

function getCallerRoles(clientUser?: AuthenticatedRequest['clientUser']) {
  const isAdmin =
    clientUser?.role === 'admin' || Boolean(clientUser?.availableRoles?.includes('admin'));
  const isClient =
    clientUser?.role === 'client' || Boolean(clientUser?.availableRoles?.includes('client'));
  return { isAdmin, isClient };
}

export async function handlePaystackInitializeRequest(
  req: AuthenticatedRequest,
  res: Response,
  deps?: PaystackHandlerDeps
) {
  try {
    if (!req.clientUser) {
      return res.status(401).json({ success: false, error: 'Unauthorized: Authentication required.' });
    }

    const { isAdmin, isClient } = getCallerRoles(req.clientUser);
    if (!isAdmin && !isClient) {
      return res.status(403).json({
        success: false,
        error: 'Access denied: Only authorized clients or administrators can initialize Paystack checkouts.',
      });
    }

    // Outside isolated test mode, ensure we have a verified Supabase Auth UUID
    const callerAuthUid = req.clientUser.authUserId || (isValidUuid(req.clientUser.id) ? req.clientUser.id : undefined);
    if (process.env.NODE_ENV !== 'test' && !callerAuthUid) {
      return res.status(401).json({
        success: false,
        error: 'Unauthorized: Verified Supabase authentication identity is required.',
      });
    }

    // Never trust client-supplied amount, total, clientId, currency, or status
    const rawInvoiceId = req.body?.invoiceId ?? req.body?.invoiceNumber;
    if (!rawInvoiceId || typeof rawInvoiceId !== 'string' || !rawInvoiceId.trim()) {
      return res.status(400).json({ success: false, error: 'Invoice ID is required.' });
    }
    const cleanInvoiceId = rawInvoiceId.trim();
    const autoBillingConsent = req.body?.autoBillingConsent === true;

    const supabaseAdmin = deps && 'supabaseAdmin' in deps ? deps.supabaseAdmin : getSupabaseAdmin();
    // Financial operations must fail closed in hosted environments. Local JSON
    // remains available only to isolated tests and local development.
    if (!supabaseAdmin && process.env.NODE_ENV === 'production') {
      return res.status(503).json({
        success: false,
        error: 'Payment services are temporarily unavailable. Please try again later.',
      });
    }
    let invoice: any = null;

    if (supabaseAdmin) {
      invoice = await getInvoiceByIdFromSupabase(supabaseAdmin, cleanInvoiceId);
    }
    if (!invoice && (!supabaseAdmin || process.env.NODE_ENV === 'test')) {
      const memInv = dbManager.getInvoice(cleanInvoiceId);
      if (memInv) {
        invoice = {
          id: memInv.id,
          invoiceNumber: memInv.invoiceNumber,
          clientId: memInv.clientId,
          remainingBalanceCents: memInv.remainingBalanceCents,
          clientBusiness: memInv.clientBusiness || 'AVIO CLOUD Client',
          recipientEmail: memInv.recipientEmail || 'client@aviocloud.space',
          currency: memInv.currency || 'ZAR',
          status: memInv.status,
          supersededByInvoiceId: (memInv as any).supersededByInvoiceId || null,
        };
      }
    }

    if (!invoice) {
      return res.status(404).json({ success: false, error: 'Invoice not found.' });
    }

    // Ownership enforcement for non-admin clients (strictly resolved from DB)
    if (!isAdmin) {
      const invoiceOwnerId = invoice.clientId || invoice.client_id;
      const ownedIds = await resolveClientOwnedIds(req.clientUser, supabaseAdmin);
      if (!invoiceOwnerId || !ownedIds.includes(invoiceOwnerId)) {
        return res.status(403).json({ success: false, error: 'Access denied.' });
      }
    }

    const invStatusLower = String(invoice.status || '').toLowerCase();
    if (
      invoice.supersededByInvoiceId ||
      invoice.superseded_by_invoice_id ||
      ['void', 'cancelled', 'refunded', 'superseded'].includes(invStatusLower)
    ) {
      return res.status(400).json({
        success: false,
        error: 'Cannot initialize Paystack checkout for a void, cancelled, refunded, or superseded invoice.',
      });
    }

    const authoritativeAmountCents = Number(invoice.remainingBalanceCents ?? 0);
    if (autoBillingConsent) {
      const interval = String(invoice.serviceBillingInterval || '').toLowerCase();
      const totalCents = Math.round(Number(invoice.totalAmountCents ?? 0));
      const paidCents = Math.round(Number(invoice.amountPaidCents ?? 0));
      if (!invoice.serviceId || !['monthly', 'quarterly', 'annual'].includes(interval) ||
          paidCents > 0 || totalCents <= 0 || authoritativeAmountCents !== totalCents) {
        return res.status(400).json({
          success: false,
          error: 'Automatic billing can only be enabled on a full, unpaid invoice for a recurring managed service.',
        });
      }
    }
    if (invStatusLower === 'paid' || authoritativeAmountCents <= 0) {
      return res.status(400).json({
        success: false,
        error: 'Invoice is already settled in full.',
      });
    }

    if (supabaseAdmin) {
      const { data: processingAttempt, error: processingAttemptError } = await supabaseAdmin
        .from('recurring_payment_attempts')
        .select('id, attempted_at')
        .eq('invoice_id', invoice.id)
        .eq('status', 'processing')
        .limit(1)
        .maybeSingle();
      if (processingAttemptError) {
        return res.status(503).json({
          success: false,
          error: 'Payment status is being checked. Please try again shortly.',
        });
      }
      if (processingAttempt) {
        return res.status(409).json({
          success: false,
          error: 'An automatic card payment for this invoice is still being verified. Please wait for confirmation before starting another payment.',
        });
      }
    }

    const authoritativeInvoice = {
      id: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      remainingBalanceCents: authoritativeAmountCents,
      clientBusiness: invoice.clientBusiness || 'AVIO CLOUD Client',
      recipientEmail: invoice.recipientEmail || req.clientUser.email || 'client@aviocloud.space',
      currency: invoice.currency || 'ZAR',
      serviceId: invoice.serviceId || null,
      serviceBillingInterval: invoice.serviceBillingInterval || null,
      autoBillingConsent,
    };

    // Idempotent reuse of an existing active initialized checkout session for the same invoice & amount
    if (supabaseAdmin) {
      const existingActive = await findActiveCheckoutSessionInSupabase(supabaseAdmin, {
        invoiceId: authoritativeInvoice.id,
        amountCents: authoritativeInvoice.remainingBalanceCents,
        currency: authoritativeInvoice.currency,
        provider: deps?.createCheckoutSession ? undefined : 'paystack',
      });

      if (existingActive?.metadata?.accessCode && Boolean(existingActive.metadata?.autoBillingConsent) === autoBillingConsent) {
        const reusedSession = {
          sessionId: existingActive.metadata?.sessionId || existingActive.session_reference,
          invoiceId: existingActive.invoice_id,
          invoiceNumber: existingActive.metadata?.invoiceNumber || authoritativeInvoice.invoiceNumber,
          amountCents: Number(existingActive.amount_cents),
          currency: existingActive.currency || authoritativeInvoice.currency,
          clientEmail: existingActive.metadata?.clientEmail || authoritativeInvoice.recipientEmail,
          clientBusiness: existingActive.metadata?.clientBusiness || authoritativeInvoice.clientBusiness,
          accessCode: existingActive.metadata.accessCode,
          reference: existingActive.session_reference,
          expiresAt: existingActive.expires_at,
          status: 'open' as const,
          provider: (existingActive.metadata?.provider || 'paystack') as any,
          environment: existingActive.metadata?.environment || 'test',
        };
        return res.status(200).json({
          success: true,
          reused: true,
          session: reusedSession,
          accessCode: reusedSession.accessCode,
          reference: reusedSession.reference,
        });
      }
    }

    const clientOrigin =
      req.headers?.origin || `${req.protocol || 'https'}://${req.get?.('host') || 'aviocloud.space'}`;
    const createCheckoutSessionFn =
      deps?.createCheckoutSession ||
      deps?.gateway?.createCheckoutSession ||
      paystackPaymentGateway.createCheckoutSession.bind(paystackPaymentGateway);
    const session = await createCheckoutSessionFn(authoritativeInvoice, clientOrigin);
    const cleanReference = session.reference || session.sessionId;

    if (supabaseAdmin) {
      const persistResult = await recordCheckoutSessionInSupabase(supabaseAdmin, {
        sessionReference: cleanReference,
        clientId: invoice.clientId || invoice.client_id,
        invoiceId: authoritativeInvoice.id,
        amountCents: authoritativeInvoice.remainingBalanceCents,
        currency: authoritativeInvoice.currency,
        authorizationUrl: session.checkoutUrl,
        expiresAt: session.expiresAt,
        metadata: {
          sessionId: session.sessionId || cleanReference,
          reference: cleanReference,
          invoiceNumber: authoritativeInvoice.invoiceNumber,
          clientEmail: authoritativeInvoice.recipientEmail,
          clientBusiness: authoritativeInvoice.clientBusiness,
          provider: session.provider || 'paystack',
          environment: session.environment || 'test',
          autoBillingConsent,
          ...(autoBillingConsent ? {
            autoBillingConsentAt: new Date().toISOString(),
            autoBillingConsentVersion: AUTO_BILLING_CONSENT_VERSION,
            serviceId: invoice.serviceId,
            serviceBillingInterval: invoice.serviceBillingInterval,
          } : {}),
          ...(session.accessCode ? { accessCode: session.accessCode } : {}),
        },
      });

      if (!persistResult.success) {
        console.error('[PaystackInitialize] Failed to persist checkout_sessions record:', {
          invoiceId: authoritativeInvoice.id,
          reference: session.reference,
          error: persistResult.error,
        });
        return res.status(500).json({
          success: false,
          error: 'Unable to record checkout session in database. Please try again.',
        });
      }
    }

    return res.status(200).json({
      success: true,
      session: {
        sessionId: session.sessionId,
        invoiceId: session.invoiceId,
        invoiceNumber: session.invoiceNumber,
        amountCents: session.amountCents,
        currency: session.currency,
        accessCode: session.accessCode,
        reference: cleanReference,
        expiresAt: session.expiresAt,
        status: session.status,
        provider: session.provider,
        environment: session.environment,
      },
      accessCode: session.accessCode,
      reference: cleanReference,
      testPending: Boolean(session.checkoutUrl?.includes('paystack_checkout=test_pending')),
    });
  } catch (err: any) {
    console.error('Error initializing Paystack checkout:', err);
    return res.status(500).json({ success: false, error: err.message || 'Error initializing Paystack checkout.' });
  }
}

export async function handlePaystackVerifyRequest(
  req: AuthenticatedRequest,
  res: Response,
  deps?: PaystackHandlerDeps
) {
  try {
    if (!req.clientUser) {
      return res.status(401).json({ success: false, error: 'Unauthorized: Authentication required.' });
    }

    const { isAdmin, isClient } = getCallerRoles(req.clientUser);
    if (!isAdmin && !isClient) {
      return res.status(403).json({
        success: false,
        error: 'Access denied: Only authorized clients or administrators can verify Paystack payments.',
      });
    }

    const callerAuthUid = req.clientUser.authUserId || (isValidUuid(req.clientUser.id) ? req.clientUser.id : undefined);
    if (process.env.NODE_ENV !== 'test' && !callerAuthUid) {
      return res.status(401).json({
        success: false,
        error: 'Unauthorized: Verified Supabase authentication identity is required.',
      });
    }

    const { reference, invoiceId: rawBodyInvoiceId } = req.body || {};
    if (!reference || typeof reference !== 'string' || !reference.trim()) {
      return res.status(400).json({ success: false, error: 'Transaction reference is required.' });
    }
    const cleanReference = reference.trim();
    const cleanBodyInvoiceId =
      typeof rawBodyInvoiceId === 'string' && rawBodyInvoiceId.trim() ? rawBodyInvoiceId.trim() : undefined;

    const supabaseAdmin = deps && 'supabaseAdmin' in deps ? deps.supabaseAdmin : getSupabaseAdmin();
    if (!supabaseAdmin && process.env.NODE_ENV === 'production') {
      return res.status(503).json({
        success: false,
        error: 'Authoritative database payment settlement service is unavailable.',
      });
    }

    const verifyTransactionFn =
      deps?.gateway?.verifyTransaction ||
      paystackPaymentGateway.verifyTransaction.bind(paystackPaymentGateway);
    const getSessionFn =
      deps?.gateway?.getSession ||
      paystackPaymentGateway.getSession.bind(paystackPaymentGateway);

    // Serialize verification & settlement for this transaction reference inside Node
    return await withPaymentSettlementLock(cleanReference, async () => {
      // 1. Lookup stored checkout session and any already-recorded payment for this reference
      const checkoutSession = supabaseAdmin
        ? await getCheckoutSessionByReferenceInSupabase(supabaseAdmin, cleanReference)
        : null;
      const gatewaySession = getSessionFn(cleanReference);

      const recordedPayment = supabaseAdmin
        ? await findExistingPaymentByReferenceInSupabase(supabaseAdmin, cleanReference)
        : dbManager.getAllPayments().find((p) => p.gatewayTransactionId === cleanReference) || null;

      // Reject expired or abandoned sessions before settling (unless already recorded as valid settlement)
      if (!recordedPayment && checkoutSession) {
        if (checkoutSession.status === 'expired' || checkoutSession.status === 'abandoned') {
          return res.status(400).json({
            success: false,
            error: `Checkout session cannot be verified because its status is ${checkoutSession.status}.`,
          });
        }
        if (
          checkoutSession.status === 'initialized' &&
          checkoutSession.expires_at &&
          new Date(checkoutSession.expires_at).getTime() <= Date.now()
        ) {
          return res.status(400).json({
            success: false,
            error: 'Checkout session has expired.',
          });
        }
      }

      // 2. Verify transaction authoritatively with Paystack
      const verification = await verifyTransactionFn(cleanReference);
      if (!verification || !verification.valid) {
        return res.status(400).json({ success: false, error: verification?.reason || 'Payment verification failed.' });
      }

      // 3. Enforce strict binding between Paystack reference, checkout session, and invoice
      const sessionInvoiceId = checkoutSession?.invoice_id || gatewaySession?.invoiceId;
      const metaInvoiceId = verification.metadata?.invoiceId;

      if (sessionInvoiceId && metaInvoiceId && sessionInvoiceId !== metaInvoiceId) {
        return res.status(409).json({
          success: false,
          error: 'Checkout session invoice does not match Paystack transaction metadata.',
        });
      }

      const authoritativeInvoiceId = sessionInvoiceId || metaInvoiceId;
      if (!authoritativeInvoiceId) {
        return res.status(400).json({
          success: false,
          error: 'Transaction reference is not bound to an authorized invoice or checkout session.',
        });
      }

      let invoice: any = null;
      if (supabaseAdmin) {
        invoice = await getInvoiceByIdFromSupabase(supabaseAdmin, authoritativeInvoiceId);
      }
      if (!invoice && (!supabaseAdmin || process.env.NODE_ENV === 'test')) {
        const memInv = dbManager.getInvoice(authoritativeInvoiceId);
        if (memInv) {
          invoice = {
            id: memInv.id,
            invoiceNumber: memInv.invoiceNumber,
            clientId: memInv.clientId,
            remainingBalanceCents: memInv.remainingBalanceCents,
            currency: memInv.currency || 'ZAR',
            status: memInv.status,
            supersededByInvoiceId: (memInv as any).supersededByInvoiceId || null,
          };
        }
      }

      if (!invoice) {
        return res.status(404).json({ success: false, error: 'Invoice not found for verified Paystack reference.' });
      }

      // Reject if caller passed an invoiceId belonging to a different invoice than the verified reference
      if (
        cleanBodyInvoiceId &&
        cleanBodyInvoiceId !== invoice.id &&
        cleanBodyInvoiceId !== invoice.invoiceNumber
      ) {
        return res.status(403).json({
          success: false,
          error: 'Access denied: Transaction reference does not belong to the specified invoice.',
        });
      }

      // 4. Verify client ownership BEFORE allowing replay checks or reconciliation
      if (!isAdmin) {
        const invoiceOwnerId = invoice.clientId || invoice.client_id;
        const ownedIds = await resolveClientOwnedIds(req.clientUser!, supabaseAdmin);
        const ownsInvoice = Boolean(invoiceOwnerId && ownedIds.includes(invoiceOwnerId));
        const ownsSession =
          !checkoutSession?.client_id || ownedIds.includes(checkoutSession.client_id);

        if (!ownsInvoice || !ownsSession) {
          return res.status(403).json({
            success: false,
            error: 'Access denied: You do not own this invoice or payment reference.',
          });
        }
      }

      // 5. Validate authoritative amount and currency
      const verifiedAmountCents = Math.round(Number(verification.amountCents ?? 0));
      if (!Number.isFinite(verifiedAmountCents) || verifiedAmountCents <= 0) {
        return res.status(400).json({ success: false, error: 'Verified Paystack amount must be greater than zero.' });
      }

      const verifiedCurrency = String(verification.currency || invoice.currency || 'ZAR').toUpperCase();
      if (
        verification.currency &&
        invoice.currency &&
        verifiedCurrency !== String(invoice.currency).toUpperCase()
      ) {
        return res.status(400).json({
          success: false,
          error: 'Verified Paystack currency does not match invoice currency.',
        });
      }

      if (checkoutSession && Number(checkoutSession.amount_cents) !== verifiedAmountCents) {
        return res.status(400).json({
          success: false,
          error: 'Verified Paystack amount does not match checkout session amount.',
        });
      }

      // 6. Idempotent Retry vs Conflict Check for existing recorded payment
      if (recordedPayment) {
        const recordedInvId = recordedPayment.invoice_id || recordedPayment.invoiceId;
        const recordedAmtCents = Math.round(Number(recordedPayment.amount_cents ?? recordedPayment.amountCents ?? 0));
        const recordedCurrency = String(recordedPayment.currency || 'ZAR').toUpperCase();

        if (
          recordedInvId !== invoice.id ||
          recordedAmtCents !== verifiedAmountCents ||
          recordedCurrency !== verifiedCurrency
        ) {
          return res.status(409).json({
            success: false,
            conflict: true,
            error: 'Payment reference conflicts with an existing settlement (different invoice, amount, or currency).',
          });
        }

        let fulfillment: any = null;
        let fulfillmentPending = false;
        if (supabaseAdmin) {
          try {
            fulfillment = await fulfillDirectOrderOnPaymentInSupabase(supabaseAdmin, invoice.id, recordedPayment);
          } catch (error) {
            fulfillmentPending = true;
            console.error('[PaystackVerify] Duplicate payment fulfillment remains pending:', error);
          }
        }

        const formattedExisting = supabaseAdmin
          ? formatSupabasePaymentRecord(recordedPayment, invoice)
          : recordedPayment;
        const autoBilling = supabaseAdmin
          ? await maybePersistAutoBillingAuthorization(supabaseAdmin, checkoutSession, invoice, verification)
          : { enabled: false };

        return res.status(200).json({
          success: true,
          verified: true,
          duplicate: true,
          payment: formattedExisting,
          autoBillingEnabled: Boolean(autoBilling.enabled),
          ...(fulfillment?.invitationToken ? { invitationToken: fulfillment.invitationToken } : {}),
          fulfillmentPending,
          awaitingFullPayment: Boolean(fulfillment?.awaitingFullPayment),
          message: fulfillmentPending
            ? 'Payment is already recorded. Service provisioning is being retried automatically.'
            : 'Paystack payment has already been verified and reconciled.',
        });
      }

      // 7. New settlement eligibility checks (cannot settle already-consumed session, voided/paid invoice, or overpayment)
      if (checkoutSession?.status === 'verified') {
        return res.status(409).json({
          success: false,
          conflict: true,
          error: 'Checkout session has already been verified and settled under another reference.',
        });
      }

      const invStatusLower = String(invoice.status || '').toLowerCase();
      if (
        invoice.supersededByInvoiceId ||
        invoice.superseded_by_invoice_id ||
        ['void', 'cancelled', 'refunded', 'superseded'].includes(invStatusLower)
      ) {
        return res.status(400).json({
          success: false,
          error: 'Cannot settle payment against a cancelled, refunded, superseded, or voided invoice.',
        });
      }

      if (invStatusLower === 'paid' || Number(invoice.remainingBalanceCents ?? 0) <= 0) {
        return res.status(409).json({
          success: false,
          error: 'Invoice is already settled in full.',
        });
      }

      if (verifiedAmountCents > Number(invoice.remainingBalanceCents)) {
        return res.status(400).json({
          success: false,
          error: 'Verified payment amount exceeds invoice remaining balance.',
        });
      }

      // 8. Single authoritative atomic settlement (Supabase OR isolated non-production dev/test dbManager)
      const eventId = `evt_paystack_${cleanReference}`;

      if (supabaseAdmin) {
        const sbResult = await settlePaymentAtomicallyInSupabase(supabaseAdmin, {
          eventId,
          invoiceId: invoice.id,
          amountCents: verifiedAmountCents,
          transactionId: cleanReference,
          gateway: 'paystack',
          currency: verifiedCurrency,
          sessionReference: checkoutSession?.session_reference || cleanReference,
          rawPayload: {
            source: 'browser_verify',
            reference: cleanReference,
            status: verification.status,
            metadata: verification.metadata,
          },
        });

        if (sbResult.conflict) {
          return res.status(409).json({
            success: false,
            conflict: true,
            error: sbResult.error || 'Payment reference conflicts with an existing settlement.',
          });
        }

        if (sbResult.duplicate) {
          const autoBilling = await maybePersistAutoBillingAuthorization(supabaseAdmin, checkoutSession, invoice, verification);
          return res.status(200).json({
            success: true,
            verified: true,
            duplicate: true,
            payment: sbResult.payment,
            autoBillingEnabled: Boolean(autoBilling.enabled),
            ...(sbResult.invitationToken ? { invitationToken: sbResult.invitationToken } : {}),
            fulfillmentPending: Boolean(sbResult.fulfillmentPending),
            awaitingFullPayment: Boolean(sbResult.awaitingFullPayment),
            message: sbResult.fulfillmentPending
              ? 'Payment is already recorded. Service provisioning is being retried automatically.'
              : 'Paystack payment has already been verified and reconciled.',
          });
        }

        if (!sbResult.success) {
          if (sbResult.rpcUnavailable || sbResult.rpcFailed) {
            return res.status(sbResult.rpcUnavailable ? 503 : 500).json({
              success: false,
              error: sbResult.error || 'Atomic payment settlement failed.',
            });
          }
          return res.status(400).json({
            success: false,
            error: sbResult.error || 'Failed to reconcile verified Paystack payment.',
          });
        }

        await queuePaymentConfirmationEmail(supabaseAdmin, {
          invoiceId: invoice.id,
          paymentId: sbResult.payment?.id,
          reference: cleanReference,
          amountCents: verifiedAmountCents,
          currency: verifiedCurrency,
        });
        const autoBilling = await maybePersistAutoBillingAuthorization(supabaseAdmin, checkoutSession, invoice, verification);
        return res.status(200).json({
          success: true,
          verified: true,
          payment: sbResult.payment,
          autoBillingEnabled: Boolean(autoBilling.enabled),
          message: 'Paystack payment verified and reconciled successfully.',
        });
      }

      // Isolated non-production in-memory store (only when Supabase is not configured)
      const dbResult = dbManager.processGatewayPayment({
        provider: 'paystack',
        eventId,
        invoiceId: invoice.id,
        amountCents: verifiedAmountCents,
        transactionId: cleanReference,
        currency: verifiedCurrency,
      });

      if (dbResult.conflict) {
        return res.status(409).json({
          success: false,
          conflict: true,
          error: dbResult.error || 'Payment reference conflicts with an existing settlement.',
        });
      }

      if (dbResult.duplicate) {
        return res.status(200).json({
          success: true,
          verified: true,
          duplicate: true,
          payment: dbResult.payment,
          message: 'Paystack payment has already been verified and reconciled.',
        });
      }

      if (!dbResult.success) {
        return res.status(400).json({
          success: false,
          error: dbResult.error || 'Payment verification reconciliation failed.',
        });
      }

      return res.status(200).json({
        success: true,
        verified: true,
        payment: dbResult.payment,
        message: 'Paystack payment verified and reconciled successfully.',
      });
    });
  } catch (err: any) {
    console.error('Error verifying Paystack payment:', err);
    return res.status(500).json({ success: false, error: 'Error verifying payment.' });
  }
}

async function upsertWebhookEventStatus(
  supabaseAdmin: any,
  params: {
    idempotencyKey: string;
    eventType: string;
    eventId: string;
    status: 'processing' | 'processed' | 'failed' | 'ignored';
    payload: any;
    errorMessage?: string;
  }
) {
  if (!supabaseAdmin) return;
  try {
    await supabaseAdmin
      .from('webhook_events')
      .upsert(
        {
          gateway: 'paystack',
          event_type: params.eventType,
          event_id: params.eventId,
          idempotency_key: params.idempotencyKey,
          status: params.status,
          payload: params.payload,
          error_message: params.errorMessage || null,
          processed_at: params.status === 'processed' || params.status === 'ignored' ? new Date().toISOString() : null,
        },
        { onConflict: 'idempotency_key' }
      );
  } catch {
    // Non-blocking audit log update
  }
}

export async function handlePaystackWebhookRequest(
  req: any,
  res: any,
  deps?: PaystackHandlerDeps
) {
  try {
    const supabaseAdmin = deps && 'supabaseAdmin' in deps ? deps.supabaseAdmin : getSupabaseAdmin();
    if (!supabaseAdmin && process.env.NODE_ENV === 'production') {
      return res.status(503).json({
        success: false,
        error: 'Authoritative database payment settlement service is unavailable.',
      });
    }

    const signature = (req.headers?.['paystack-signature'] ??
      req.headers?.['Paystack-Signature']) as string | undefined;
    const legacySignature = req.headers?.['x-paystack-signature'] as string | undefined;
    // The application-level JSON parser captures the exact incoming bytes in
    // req.rawBody. Never reconstruct the body with JSON.stringify for HMAC
    // verification: even harmless whitespace/escaping changes invalidate it.
    if (!Buffer.isBuffer(req.rawBody)) {
      return res.status(400).json({
        success: false,
        error: 'Raw Paystack webhook request body is unavailable.',
      });
    }
    const rawBody = req.rawBody as Buffer;

    const verifyWebhookFn =
      deps?.gateway?.verifyPaystackWebhook ||
      paystackPaymentGateway.verifyPaystackWebhook.bind(paystackPaymentGateway);
    const verification = verifyWebhookFn(rawBody, signature, legacySignature);

    if (!verification.valid) {
      console.warn('[PaystackWebhook] Rejected invalid webhook signature:', {
        reason: verification.reason,
      });
      return res.status(401).json({
        success: false,
        error: verification.reason || 'Invalid Paystack webhook signature.',
      });
    }

    const event = String(verification.event || req.body?.event || '').trim();
    const data = verification.data || req.body?.data || {};

    // Non-success events (e.g. charge.failed, transfer.failed, subscription events):
    // acknowledge safely without settling invoices or provisioning services.
    if (event !== 'charge.success' || String(data?.status || '').toLowerCase() !== 'success') {
      const ignoredRef = String(data?.reference || data?.id || 'none').trim();
      const ignoredKey = `paystack:ignored:${event || 'unknown'}:${ignoredRef}`;
      await upsertWebhookEventStatus(supabaseAdmin, {
        idempotencyKey: ignoredKey,
        eventType: event || 'unknown',
        eventId: String(data?.id || ignoredRef),
        status: 'ignored',
        payload: { event, reference: ignoredRef, status: data?.status || null },
      });
      return res.status(200).json({
        received: true,
        processed: false,
        event: event || 'unknown',
      });
    }

    const cleanReference = String(data?.reference || '').trim();
    if (!cleanReference) {
      return res.status(400).json({
        success: false,
        error: 'Paystack webhook payload missing transaction reference.',
      });
    }

    const idempotencyKey = `paystack:${data?.id || cleanReference}`;
    const eventId = `evt_ps_wh_${data?.id || cleanReference}`;

    return await withPaymentSettlementLock(cleanReference, async () => {
      const checkoutSession = supabaseAdmin
        ? await getCheckoutSessionByReferenceInSupabase(supabaseAdmin, cleanReference)
        : null;
      const recurringAttempt = supabaseAdmin
        ? await getRecurringPaymentAttemptByReferenceInSupabase(supabaseAdmin, cleanReference)
        : null;
      const verifyFn =
        deps?.gateway?.verifyTransaction ||
        paystackPaymentGateway.verifyTransaction.bind(paystackPaymentGateway);

      // 1. Check webhook idempotency registry
      if (supabaseAdmin) {
        try {
          const { data: existingEvt } = await supabaseAdmin
            .from('webhook_events')
            .select('status')
            .eq('idempotency_key', idempotencyKey)
            .maybeSingle();

          if (existingEvt?.status === 'processed') {
            const existingPayment = await findExistingPaymentByReferenceInSupabase(supabaseAdmin, cleanReference);
            let fulfillmentPending = false;
            let autoBillingEnabled = false;
            if (recurringAttempt) {
              await updateRecurringPaymentAttemptInSupabase(supabaseAdmin, recurringAttempt.id, {
                status: 'succeeded',
                completed_at: new Date().toISOString(),
                next_retry_at: null,
              });
            }
            if (checkoutSession?.metadata?.autoBillingConsent === true && existingPayment?.invoice_id) {
              const paidInvoice = await getInvoiceByIdFromSupabase(supabaseAdmin, existingPayment.invoice_id);
              const tx = await verifyFn(cleanReference);
              const autoBilling = await maybePersistAutoBillingAuthorization(supabaseAdmin, checkoutSession, paidInvoice, tx);
              autoBillingEnabled = Boolean(autoBilling.enabled);
            }
            if (existingPayment?.invoice_id) {
              try {
                await fulfillDirectOrderOnPaymentInSupabase(supabaseAdmin, existingPayment.invoice_id, existingPayment);
              } catch (error) {
                fulfillmentPending = true;
                console.error('[PaystackWebhook] Processed-event fulfillment repair remains pending:', error);
              }
            }
            return res.status(200).json({
              received: true,
              duplicate: true,
              processed: false,
              fulfillmentPending,
              autoBillingEnabled,
              message: fulfillmentPending
                ? 'Webhook event was already processed. Service provisioning will be retried.'
                : 'Webhook event already processed.',
            });
          }
        } catch {
          // Proceed to atomic settlement reference check
        }
      }

      // 2. Lookup checkout_sessions / gateway session & validate against metadata
      const getSessionFn =
        deps?.gateway?.getSession ||
        paystackPaymentGateway.getSession.bind(paystackPaymentGateway);
      const gatewaySession = getSessionFn(cleanReference);
      const metaInvoiceId = data?.metadata?.invoiceId ? String(data.metadata.invoiceId).trim() : undefined;

      if (checkoutSession?.invoice_id && metaInvoiceId && checkoutSession.invoice_id !== metaInvoiceId) {
        await upsertWebhookEventStatus(supabaseAdmin, {
          idempotencyKey,
          eventType: event,
          eventId: String(data?.id || cleanReference),
          status: 'ignored',
          payload: { reference: cleanReference, sessionInvoiceId: checkoutSession.invoice_id, metaInvoiceId },
          errorMessage: 'Checkout session invoice does not match webhook metadata.',
        });
        return res.status(409).json({
          success: false,
          error: 'Checkout session invoice does not match webhook metadata.',
        });
      }

      // Reject expired or abandoned sessions cleanly
      if (checkoutSession) {
        if (checkoutSession.status === 'expired' || checkoutSession.status === 'abandoned') {
          await upsertWebhookEventStatus(supabaseAdmin, {
            idempotencyKey,
            eventType: event,
            eventId: String(data?.id || cleanReference),
            status: 'ignored',
            payload: { reference: cleanReference, sessionStatus: checkoutSession.status },
            errorMessage: `Checkout session status is ${checkoutSession.status}.`,
          });
          return res.status(400).json({
            success: false,
            processed: false,
            error: `Cannot settle webhook for ${checkoutSession.status} checkout session.`,
          });
        }

        if (
          checkoutSession.status === 'initialized' &&
          checkoutSession.expires_at &&
          new Date(checkoutSession.expires_at).getTime() <= Date.now()
        ) {
          await upsertWebhookEventStatus(supabaseAdmin, {
            idempotencyKey,
            eventType: event,
            eventId: String(data?.id || cleanReference),
            status: 'ignored',
            payload: { reference: cleanReference, expiresAt: checkoutSession.expires_at },
            errorMessage: 'Checkout session has expired.',
          });
          return res.status(400).json({
            success: false,
            processed: false,
            error: 'Cannot settle webhook for an expired checkout session.',
          });
        }
      }

      if (recurringAttempt?.invoice_id && metaInvoiceId && recurringAttempt.invoice_id !== metaInvoiceId) {
        return res.status(409).json({ success: false, error: 'Recurring payment attempt invoice does not match Paystack metadata.' });
      }
      const authoritativeInvoiceId = checkoutSession?.invoice_id || recurringAttempt?.invoice_id || gatewaySession?.invoiceId || metaInvoiceId;
      if (!authoritativeInvoiceId) {
        await upsertWebhookEventStatus(supabaseAdmin, {
          idempotencyKey,
          eventType: event,
          eventId: String(data?.id || cleanReference),
          status: 'failed',
          payload: { reference: cleanReference },
          errorMessage: 'Unbound Paystack reference.',
        });
        return res.status(400).json({
          success: false,
          error: 'Webhook reference does not correspond to a valid checkout session or invoice.',
        });
      }

      // When DB mode is active and no checkout_sessions row matches reference, refuse arbitrary settlement
      // unless the caller already settled this exact reference idempotently.
      const rec = supabaseAdmin
        ? await findExistingPaymentByReferenceInSupabase(supabaseAdmin, cleanReference)
        : dbManager.getAllPayments().find((p) => p.gatewayTransactionId === cleanReference) || null;

      if (rec) {
        const recInvId = rec.invoice_id || rec.invoiceId;
        if (recurringAttempt) {
          await updateRecurringPaymentAttemptInSupabase(supabaseAdmin, recurringAttempt.id, {
            status: 'succeeded',
            completed_at: new Date().toISOString(),
            next_retry_at: null,
          });
        }
        if (checkoutSession?.metadata?.autoBillingConsent === true && supabaseAdmin) {
          const paidInvoice = await getInvoiceByIdFromSupabase(supabaseAdmin, authoritativeInvoiceId);
          const tx = await verifyFn(cleanReference);
          await maybePersistAutoBillingAuthorization(supabaseAdmin, checkoutSession, paidInvoice, tx);
        }
        const recAmt = Number(rec.amount_cents ?? rec.amountCents);
        const recCurrency = String(rec.currency || 'ZAR').toUpperCase();
        const webhookAmt = Math.round(Number(data?.amount ?? 0));
        const webhookCurr = String(data?.currency || recCurrency || 'ZAR').toUpperCase();
        if (
          recInvId !== authoritativeInvoiceId ||
          (webhookAmt > 0 && recAmt !== webhookAmt) ||
          recCurrency !== webhookCurr
        ) {
          return res.status(409).json({
            success: false,
            conflict: true,
            error: 'Idempotency conflict: webhook reference matches existing payment with different invoice, amount, or currency.',
          });
        }
        let fulfillment: any = null;
        let fulfillmentPending = false;
        if (supabaseAdmin && authoritativeInvoiceId) {
          try {
            fulfillment = await fulfillDirectOrderOnPaymentInSupabase(supabaseAdmin, authoritativeInvoiceId, rec);
          } catch (error) {
            fulfillmentPending = true;
            console.error('[PaystackWebhook] Previously recorded payment fulfillment remains pending:', error);
          }
        }

        return res.status(200).json({
          received: true,
          duplicate: true,
          processed: false,
          payment: supabaseAdmin ? formatSupabasePaymentRecord(rec) : rec,
          fulfillmentPending,
          awaitingFullPayment: Boolean(fulfillment?.awaitingFullPayment),
        });
      }

      if (supabaseAdmin && !checkoutSession && !gatewaySession && !recurringAttempt) {
        return res.status(400).json({
          success: false,
          error: 'Webhook reference does not match any active checkout session.',
        });
      }

      // Production settlement always requires the real Paystack API secret and a fresh
      // provider-side verification. A valid webhook HMAC alone is not sufficient.
      const creds = paystackConfigService.getActiveCredentials();
      const hasRealKey = isUsablePaystackSecretKey(creds.secretKey);
      if (process.env.NODE_ENV === 'production' && !hasRealKey) {
        await upsertWebhookEventStatus(supabaseAdmin, {
          idempotencyKey,
          eventType: event,
          eventId: String(data?.id || cleanReference),
          status: 'failed',
          payload: { reference: cleanReference },
          errorMessage: 'Production Paystack API secret is not configured.',
        });
        return res.status(503).json({
          success: false,
          error: 'Paystack provider verification is unavailable. Payment was not settled.',
        });
      }

      let verifiedTransaction: any = null;
      if (hasRealKey || (process.env.NODE_ENV !== 'production' && deps?.gateway?.verifyTransaction)) {
        const txCheck = await verifyFn(cleanReference);
        verifiedTransaction = txCheck;
        const verifiedReference = String(txCheck?.reference || '').trim();
        const verifiedCurrency = String(txCheck?.currency || '').toUpperCase();
        const webhookCurrencyForCheck = String(data?.currency || '').toUpperCase();
        const verifiedStatus = String(txCheck?.status || '').toLowerCase();
        const amountMatches =
          txCheck?.amountCents !== undefined &&
          Math.round(Number(data?.amount ?? 0)) === Math.round(Number(txCheck.amountCents));
        const referenceMatches = Boolean(verifiedReference) && verifiedReference === cleanReference;
        const currencyMatches = Boolean(verifiedCurrency) &&
          Boolean(webhookCurrencyForCheck) &&
          verifiedCurrency === webhookCurrencyForCheck;

        if (!txCheck || !txCheck.valid || !referenceMatches || !currencyMatches ||
            verifiedStatus !== 'success' || !amountMatches) {
          const reason = !txCheck?.valid
            ? (txCheck?.reason || 'Paystack transaction verification failed.')
            : !referenceMatches
              ? 'Provider-verified transaction reference does not match the webhook reference.'
              : !currencyMatches
                ? 'Provider-verified transaction currency does not match the webhook currency.'
                : verifiedStatus !== 'success'
                  ? 'Provider-verified transaction status is not successful.'
                  : 'Webhook amount does not match verified Paystack transaction amount.';
          await upsertWebhookEventStatus(supabaseAdmin, {
            idempotencyKey,
            eventType: event,
            eventId: String(data?.id || cleanReference),
            status: 'failed',
            payload: {
              reference: cleanReference,
              verifiedReference: verifiedReference || null,
              verifiedCurrency: verifiedCurrency || null,
              verifiedStatus: verifiedStatus || null,
            },
            errorMessage: reason,
          });
          return res.status(400).json({ success: false, error: reason });
        }
      }

      // 3. Resolve authoritative invoice & validate amount and currency
      let invoice: any = null;
      if (supabaseAdmin) {
        invoice = await getInvoiceByIdFromSupabase(supabaseAdmin, authoritativeInvoiceId);
      }
      if (!invoice && (!supabaseAdmin || process.env.NODE_ENV === 'test')) {
        const memInv = dbManager.getInvoice(authoritativeInvoiceId);
        if (memInv) {
          invoice = {
            id: memInv.id,
            invoiceNumber: memInv.invoiceNumber,
            clientId: memInv.clientId,
            remainingBalanceCents: memInv.remainingBalanceCents,
            currency: memInv.currency || 'ZAR',
            status: memInv.status,
            supersededByInvoiceId: (memInv as any).supersededByInvoiceId || null,
          };
        }
      }

      if (!invoice) {
        return res.status(404).json({
          success: false,
          error: 'Invoice associated with webhook reference was not found.',
        });
      }

      const webhookInvStatus = String(invoice.status || '').toLowerCase();
      if (
        invoice.supersededByInvoiceId ||
        invoice.superseded_by_invoice_id ||
        ['void', 'cancelled', 'refunded', 'superseded'].includes(webhookInvStatus)
      ) {
        await upsertWebhookEventStatus(supabaseAdmin, {
          idempotencyKey,
          eventType: event,
          eventId: String(data?.id || cleanReference),
          status: 'ignored',
          payload: { reference: cleanReference, invoiceId: invoice.id, status: invoice.status },
          errorMessage: 'Invoice is void, cancelled, refunded, or superseded.',
        });
        return res.status(400).json({
          success: false,
          error: 'Cannot settle payment against a cancelled, refunded, superseded, or voided invoice.',
        });
      }

      const webhookAmountCents = Math.round(Number(data?.amount ?? 0));
      const webhookCurrency = String(data?.currency || invoice.currency || 'ZAR').toUpperCase();

      if (!Number.isFinite(webhookAmountCents) || webhookAmountCents <= 0) {
        return res.status(400).json({ success: false, error: 'Webhook payment amount must be positive.' });
      }

      if (checkoutSession && Number(checkoutSession.amount_cents) !== webhookAmountCents) {
        return res.status(400).json({
          success: false,
          error: 'Webhook payment amount does not match checkout session amount.',
        });
      }

      if (!recurringAttempt && invoice.currency && String(invoice.currency).toUpperCase() !== webhookCurrency) {
        return res.status(400).json({
          success: false,
          error: 'Webhook payment currency does not match invoice currency.',
        });
      }

      if (!recurringAttempt && webhookAmountCents > Number(invoice.remainingBalanceCents ?? 0)) {
        return res.status(400).json({
          success: false,
          error: 'Webhook payment amount exceeds invoice remaining balance.',
        });
      }

      // 4. Automatic renewal attempts are bound to the private attempt ledger,
      // not a browser checkout session. Reconcile their exact provider amount.
      if (supabaseAdmin && recurringAttempt) {
        const recurringResult = await settleVerifiedRecurringPaymentAttemptInSupabase(supabaseAdmin, {
          attempt: recurringAttempt,
          authorization: { id: recurringAttempt.authorization_id, client_id: invoice.clientId },
          invoice: {
            id: invoice.id,
            invoice_number: invoice.invoiceNumber,
            currency: invoice.currency || 'ZAR',
            remaining_balance_cents: invoice.remainingBalanceCents,
          },
          service: { id: recurringAttempt.service_id },
          client: {
            id: invoice.clientId,
            email: invoice.recipientEmail,
            business_name: invoice.clientBusiness,
            contact_name: invoice.clientContact,
          },
          reference: cleanReference,
          amountCents: webhookAmountCents,
          currency: webhookCurrency,
          source: 'paystack_webhook',
          eventId,
          idempotencyKey,
        });
        if (!recurringResult.success) {
          await upsertWebhookEventStatus(supabaseAdmin, {
            idempotencyKey,
            eventType: event,
            eventId: String(data?.id || cleanReference),
            status: 'ignored',
            payload: { reference: cleanReference, invoiceId: invoice.id, amountCents: webhookAmountCents, currency: webhookCurrency },
            errorMessage: 'Automatic payment requires manual reconciliation.',
          });
          return res.status(200).json({
            received: true,
            processed: false,
            requiresManualReconciliation: true,
            message: 'Payment was not automatically reconciled and requires administrator review.',
          });
        }
        await upsertWebhookEventStatus(supabaseAdmin, {
          idempotencyKey,
          eventType: event,
          eventId: String(data?.id || cleanReference),
          status: 'processed',
          payload: { reference: cleanReference, invoiceId: invoice.id, amountCents: webhookAmountCents, currency: webhookCurrency },
        });
        await queuePaymentConfirmationEmail(supabaseAdmin, {
          invoiceId: invoice.id,
          paymentId: recurringResult.payment?.id,
          reference: cleanReference,
          amountCents: webhookAmountCents,
          currency: webhookCurrency,
          channel: data?.channel,
        });
        return res.status(200).json({
          received: true,
          processed: true,
          recurringPayment: true,
          partial: Boolean(recurringResult.partial),
          payment: recurringResult.payment,
        });
      }

      // 5. Standard browser checkout settlement (Supabase OR isolated non-production dev/test dbManager)
      if (supabaseAdmin) {
        const sbResult = await settlePaymentAtomicallyInSupabase(supabaseAdmin, {
          eventId,
          invoiceId: invoice.id,
          amountCents: webhookAmountCents,
          transactionId: cleanReference,
          gateway: 'paystack',
          currency: webhookCurrency,
          gatewayChannel: data?.channel,
          sessionReference: checkoutSession?.session_reference || cleanReference,
          idempotencyKey,
          eventType: event,
          rawPayload: {
            source: 'webhook',
            event,
            eventId: data?.id || null,
            reference: cleanReference,
            channel: data?.channel || null,
          },
        });

        if (sbResult.conflict) {
          return res.status(409).json({
            success: false,
            conflict: true,
            error: sbResult.error || 'Webhook transaction conflict.',
          });
        }

        if (sbResult.duplicate) {
          if (recurringAttempt) {
            await updateRecurringPaymentAttemptInSupabase(supabaseAdmin, recurringAttempt.id, {
              status: 'succeeded',
              completed_at: new Date().toISOString(),
              next_retry_at: null,
            });
          }
          const autoBilling = await maybePersistAutoBillingAuthorization(supabaseAdmin, checkoutSession, invoice, verifiedTransaction);
          return res.status(200).json({
            received: true,
            duplicate: true,
            processed: false,
            payment: sbResult.payment,
            autoBillingEnabled: Boolean(autoBilling.enabled),
            fulfillmentPending: Boolean(sbResult.fulfillmentPending),
            awaitingFullPayment: Boolean(sbResult.awaitingFullPayment),
            message: sbResult.fulfillmentPending
              ? 'Payment is recorded. Service provisioning will be retried automatically.'
              : 'Payment already settled (idempotent webhook delivery).',
          });
        }

        if (!sbResult.success) {
          await upsertWebhookEventStatus(supabaseAdmin, {
            idempotencyKey,
            eventType: event,
            eventId: String(data?.id || cleanReference),
            status: 'failed',
            payload: { reference: cleanReference },
            errorMessage: sbResult.error,
          });
          if (sbResult.rpcUnavailable || sbResult.rpcFailed) {
            return res.status(sbResult.rpcUnavailable ? 503 : 500).json({
              success: false,
              error: sbResult.error || 'Atomic payment settlement failed.',
            });
          }
          return res.status(400).json({
            success: false,
            error: sbResult.error || 'Failed to settle Paystack webhook payment.',
          });
        }

        await queuePaymentConfirmationEmail(supabaseAdmin, {
          invoiceId: invoice.id,
          paymentId: sbResult.payment?.id,
          reference: cleanReference,
          amountCents: webhookAmountCents,
          currency: webhookCurrency,
          channel: data?.channel,
        });
        if (recurringAttempt) {
          await updateRecurringPaymentAttemptInSupabase(supabaseAdmin, recurringAttempt.id, {
            status: 'succeeded',
            completed_at: new Date().toISOString(),
            next_retry_at: null,
            failure_code: null,
            failure_message: null,
            provider_response: { source: 'paystack_webhook', verified: true, providerId: data?.id || null },
          });
        }
        const autoBilling = await maybePersistAutoBillingAuthorization(supabaseAdmin, checkoutSession, invoice, verifiedTransaction);
        return res.status(200).json({
          received: true,
          processed: true,
          payment: sbResult.payment,
          autoBillingEnabled: Boolean(autoBilling.enabled),
        });
      }

      // Isolated non-production in-memory store (only when Supabase is not configured)
      const dbResult = dbManager.processGatewayPayment({
        provider: 'paystack',
        eventId,
        invoiceId: invoice.id,
        amountCents: webhookAmountCents,
        transactionId: cleanReference,
        currency: webhookCurrency,
        customerEmail: data?.customer?.email,
      });

      if (dbResult.conflict) {
        return res.status(409).json({
          success: false,
          conflict: true,
          error: dbResult.error || 'Webhook transaction conflict.',
        });
      }

      if (dbResult.duplicate) {
        return res.status(200).json({
          received: true,
          duplicate: true,
          processed: false,
          payment: dbResult.payment,
          message: 'Payment already settled (idempotent webhook delivery).',
        });
      }

      if (!dbResult.success) {
        return res.status(400).json({
          success: false,
          error: dbResult.error || 'Webhook payment reconciliation failed.',
        });
      }

      return res.status(200).json({
        received: true,
        processed: true,
        payment: dbResult.payment,
      });
    });
  } catch (err: any) {
    console.error('[PaystackWebhook] Unhandled webhook error:', err?.message || 'Unknown error');
    return res.status(500).json({ success: false, error: 'Internal error processing Paystack webhook.' });
  }
}

export function registerPaystackRoutes(app: any, portalRouter: any) {
  // 1. Public endpoint: returns public key for Paystack checkout
  app.get('/api/payments/paystack/public-key', (_req: any, res: any) => {
    try {
      const creds = paystackConfigService.getActiveCredentials();
      const fallbackPublicKey = process.env.NODE_ENV === 'production' ? '' : 'pk_test_aviocloud_placeholder';
      return res.status(200).json({
        success: true,
        publicKey: creds.publicKey || fallbackPublicKey,
        environment: creds.environment,
        enabled: creds.enabled,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message || 'Unable to retrieve Paystack configuration.' });
    }
  });

  // 2. Initialize Paystack checkout session for an invoice (Authenticated Client Owner or Admin)
  portalRouter.post('/payments/paystack/initialize', requirePortalAuth, (req: AuthenticatedRequest, res: Response) => {
    return handlePaystackInitializeRequest(req, res);
  });

  // 3. Verify Paystack transaction (Authenticated Client Owner or Admin, replay-protected)
  portalRouter.post('/payments/paystack/verify', requirePortalAuth, (req: AuthenticatedRequest, res: Response) => {
    return handlePaystackVerifyRequest(req, res);
  });

  // 4. Paystack Webhook endpoint (HMAC-SHA512 signature verified; shares atomic settlement mechanism)
  app.post('/api/payments/webhook/paystack', (req: any, res: any) => {
    return handlePaystackWebhookRequest(req, res);
  });
}
