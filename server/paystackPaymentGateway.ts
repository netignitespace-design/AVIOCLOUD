import crypto from 'crypto';
import {
  isUsablePaystackSecretKey,
  paystackConfigService,
  PaystackEnvironment,
} from './paystackConfigService.js';

export interface PaystackCheckoutSession {
  sessionId: string;
  invoiceId: string;
  invoiceNumber: string;
  amountCents: number;
  currency: string;
  clientEmail: string;
  clientBusiness: string;
  checkoutUrl: string;
  accessCode?: string;
  reference: string;
  expiresAt: string;
  status: 'open' | 'success' | 'abandoned' | 'failed';
  provider: 'paystack';
  environment: PaystackEnvironment;
}

export interface PaystackWebhookPayload {
  event: string;
  data: {
    id: number;
    domain: string;
    status: string;
    reference: string;
    amount: number;
    message: string | null;
    gateway_response: string;
    paid_at: string;
    created_at: string;
    channel: string;
    currency: string;
    ip_address: string;
    metadata?: {
      invoiceId?: string;
      invoiceNumber?: string;
      clientBusiness?: string;
      clientEmail?: string;
      sessionId?: string;
      [key: string]: any;
    };
    customer: {
      id: number;
      first_name: string | null;
      last_name: string | null;
      email: string;
      customer_code: string;
      phone: string | null;
    };
    authorization?: {
      authorization_code: string;
      bin: string;
      last4: string;
      exp_month: string;
      exp_year: string;
      channel: string;
      card_type: string;
      bank: string;
      country_code: string;
      brand: string;
      reusable: boolean;
      signature: string;
    };
    [key: string]: any;
  };
}

export interface PaystackVerificationResult {
  valid: boolean;
  reason?: string;
  provider: string;
  reference?: string;
  amountCents?: number;
  currency?: string;
  status?: string;
  customerEmail?: string;
  customerCode?: string;
  authorization?: {
    authorizationCode?: string;
    reusable: boolean;
    channel?: string;
    signature?: string;
    last4?: string;
    brand?: string;
    cardType?: string;
    expMonth?: string;
    expYear?: string;
  };
  metadata?: any;
}

export interface PaystackAuthorizationChargeResult {
  reference: string;
  status: 'success' | 'processing' | 'failed' | 'unknown';
  amountCents?: number;
  currency?: string;
  message?: string;
  gatewayResponse?: string;
  providerId?: number;
}

class PaystackPaymentGateway {
  private activeSessions: Map<string, PaystackCheckoutSession> = new Map();

  /**
   * Initialize a Paystack transaction and return the access code for embedded checkout
   */
  public async createCheckoutSession(
    invoice: {
      id: string;
      invoiceNumber: string;
      remainingBalanceCents: number;
      clientBusiness: string;
      recipientEmail: string;
      currency?: string;
      serviceId?: string | null;
      serviceBillingInterval?: string | null;
      autoBillingConsent?: boolean;
    },
    clientOrigin: string
  ): Promise<PaystackCheckoutSession> {
    const creds = paystackConfigService.getActiveCredentials(clientOrigin);

    if (!creds.enabled) {
      throw new Error('Online payments via Paystack are currently disabled by the administrator. Please pay via manual EFT.');
    }

    const sessionId = `ps_sess_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;
    const reference = `INV_${invoice.invoiceNumber.replace(/[^a-zA-Z0-9]/g, '_')}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    const cleanOrigin = clientOrigin.replace(/\/$/, '');

    let checkoutUrl = '';
    let accessCode: string | undefined = undefined;

    const isRealKey = isUsablePaystackSecretKey(creds.secretKey);
    const isProd = process.env.NODE_ENV === 'production';

    if (isProd && !isRealKey) {
      throw new Error('Paystack secret key is not configured for production.');
    }

    if (isRealKey) {
      try {
        const response = await fetch('https://api.paystack.co/transaction/initialize', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${creds.secretKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            email: invoice.recipientEmail,
            amount: invoice.remainingBalanceCents, // Paystack expects amount in minor units (cents)
            currency: invoice.currency || 'ZAR',
            reference,
            metadata: {
              invoiceId: invoice.id,
              invoiceNumber: invoice.invoiceNumber,
              clientBusiness: invoice.clientBusiness,
              clientEmail: invoice.recipientEmail,
              sessionId,
              ...(invoice.autoBillingConsent ? {
                autoBillingConsent: true,
                serviceId: invoice.serviceId || null,
                serviceBillingInterval: invoice.serviceBillingInterval || null,
              } : {}),
            },
            ...(invoice.autoBillingConsent ? { channels: ['card'] } : {}),
          }),
        });

        const data = await response.json();

        if (response.ok && data.status && data.data) {
          checkoutUrl = data.data.authorization_url;
          accessCode = data.data.access_code;
        } else {
          console.warn('Paystack Initialize API error:', response.status, data);
          if (isProd || creds.environment === 'live') {
            throw new Error(`Paystack checkout error: ${data.message || response.statusText}`);
          }
        }
      } catch (err: any) {
        if (isProd || creds.environment === 'live') {
          throw new Error(`Unable to initialize Paystack checkout: ${err.message || 'Connection error'}`);
        }
        console.warn('Notice calling Paystack API in test mode, falling back to local test checkout:', err.message);
      }
    }

    // Fallback URL ONLY outside production and ONLY when not in live mode
    if (!checkoutUrl) {
      if (isProd || creds.environment === 'live') {
        throw new Error('Paystack did not return a hosted checkout authorization URL.');
      }
      checkoutUrl = `${cleanOrigin}/portal/billing?paystack_checkout=test_pending&invoice_id=${invoice.id}&reference=${reference}&session_id=${sessionId}&amount=${invoice.remainingBalanceCents}`;
    }

    const session: PaystackCheckoutSession = {
      sessionId,
      invoiceId: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      amountCents: invoice.remainingBalanceCents,
      currency: invoice.currency || 'ZAR',
      clientEmail: invoice.recipientEmail,
      clientBusiness: invoice.clientBusiness,
      checkoutUrl,
      accessCode,
      reference,
      expiresAt,
      status: 'open',
      provider: 'paystack',
      environment: creds.environment,
    };

    this.activeSessions.set(sessionId, session);
    this.activeSessions.set(reference, session); // Index by reference too
    return session;
  }

  public getSession(identifier: string): PaystackCheckoutSession | null {
    return this.activeSessions.get(identifier) || null;
  }

  /**
   * Deactivate a reusable Paystack authorization when a customer opts out,
   * a service is cancelled, or an authorization must be paused for safety.
   */
  public async deactivateAuthorization(authorizationCode: string): Promise<{ success: boolean; message: string }> {
    const creds = paystackConfigService.getActiveCredentials();
    if (!isUsablePaystackSecretKey(creds.secretKey)) {
      throw new Error('Paystack secret key is unavailable; the authorization cannot be deactivated with the provider.');
    }
    if (!/^AUTH_[A-Za-z0-9_-]{6,128}$/.test(String(authorizationCode || '').trim())) {
      throw new Error('A valid Paystack authorization code is required for deactivation.');
    }

    const response = await fetch('https://api.paystack.co/customer/authorization/deactivate', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${creds.secretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ authorization_code: authorizationCode }),
      signal: AbortSignal.timeout(10000),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || payload?.status !== true) {
      throw new Error(String(payload?.message || `Paystack authorization deactivation failed (HTTP ${response.status}).`));
    }
    return { success: true, message: String(payload.message || 'Authorization deactivated successfully.') };
  }

  /**
   * Verify a transaction via Paystack Verify API
   * GET https://api.paystack.co/transaction/verify/:reference
   */
  public async verifyTransaction(reference: string): Promise<PaystackVerificationResult> {
    const creds = paystackConfigService.getActiveCredentials();
    const isRealKey = isUsablePaystackSecretKey(creds.secretKey);
    const isProd = process.env.NODE_ENV === 'production';

    if (isProd && !isRealKey) {
      return {
        valid: false,
        provider: 'paystack',
        reason: 'Paystack verification secret key is not configured in production.',
      };
    }

    if (isRealKey) {
      try {
        const response = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${creds.secretKey}`,
            'Content-Type': 'application/json',
          },
        });

        const data = await response.json();

        if (response.ok && data.status && data.data) {
          const tx = data.data;
          const isSuccess = tx.status === 'success';
          return {
            valid: isSuccess,
            provider: 'paystack',
            reference: tx.reference,
            amountCents: tx.amount,
            currency: tx.currency,
            status: tx.status,
            customerEmail: tx.customer?.email,
            customerCode: tx.customer?.customer_code,
            authorization: tx.authorization ? {
              authorizationCode: tx.authorization.authorization_code,
              reusable: tx.authorization.reusable === true,
              channel: tx.authorization.channel || undefined,
              signature: tx.authorization.signature || undefined,
              last4: tx.authorization.last4 || undefined,
              brand: tx.authorization.brand || undefined,
              cardType: tx.authorization.card_type || undefined,
              expMonth: tx.authorization.exp_month || undefined,
              expYear: tx.authorization.exp_year || undefined,
            } : undefined,
            metadata: tx.metadata,
            reason: isSuccess ? undefined : `Paystack transaction status: ${tx.status}`,
          };
        } else {
          return {
            valid: false,
            provider: 'paystack',
            reason: data.message || 'Paystack verification failed.',
          };
        }
      } catch (err: any) {
        return {
          valid: false,
          provider: 'paystack',
          reason: `Network error verifying Paystack transaction: ${err.message}`,
        };
      }
    }

    // Sandbox / Test fallback verification (strictly non-production)
    const session = this.activeSessions.get(reference);
    if (session) {
      return {
        valid: true,
        provider: 'paystack',
        reference: session.reference,
        amountCents: session.amountCents,
        currency: session.currency,
        status: 'success',
        customerEmail: session.clientEmail,
        metadata: { invoiceId: session.invoiceId },
      };
    }

    return {
      valid: false,
      provider: 'paystack',
      reason: 'Transaction reference not found in active session memory (test mode).',
    };
  }

  /**
   * Charge a previously authorised reusable payment method.
   * The caller must persist a unique reference before invoking this method.
   */
  public async chargeAuthorization(input: {
    authorizationCode: string;
    email: string;
    amountCents: number;
    currency?: string;
    reference: string;
    metadata: Record<string, any>;
  }): Promise<PaystackAuthorizationChargeResult> {
    const creds = paystackConfigService.getActiveCredentials();
    if (!creds.enabled || !isUsablePaystackSecretKey(creds.secretKey)) {
      throw new Error('Paystack automatic billing is unavailable: gateway credentials are not enabled.');
    }
    if (!input.authorizationCode || !input.email || !input.reference) {
      throw new Error('Automatic payment requires an authorization, customer email and unique reference.');
    }
    if (!Number.isSafeInteger(input.amountCents) || input.amountCents <= 0) {
      throw new Error('Automatic payment amount must be a positive integer in cents.');
    }

    const response = await fetch('https://api.paystack.co/transaction/charge_authorization', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${creds.secretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        authorization_code: input.authorizationCode,
        email: input.email,
        amount: input.amountCents,
        currency: input.currency || 'ZAR',
        reference: input.reference,
        metadata: input.metadata,
      }),
      signal: AbortSignal.timeout(10000),
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok || !payload?.status || !payload?.data) {
      throw new Error(payload?.message || `Paystack automatic charge request failed (HTTP ${response.status}).`);
    }

    const status = String(payload.data.status || '').toLowerCase();
    return {
      reference: String(payload.data.reference || input.reference),
      status: status === 'success' || status === 'processing' || status === 'failed' ? status : 'unknown',
      amountCents: Number(payload.data.amount) || input.amountCents,
      currency: String(payload.data.currency || input.currency || 'ZAR').toUpperCase(),
      message: payload.message || undefined,
      gatewayResponse: payload.data.gateway_response || undefined,
      providerId: Number(payload.data.id) || undefined,
    };
  }

  /**
   * Verify Paystack webhooks using the current timestamp-bound signing secret.
   * The deprecated X-Paystack-Signature is accepted only when the modern
   * Paystack-Signature header is absent.
   */
  public verifyPaystackWebhook(
    rawBody: Buffer | string,
    signatureHeader: string | undefined,
    legacySignatureHeader?: string,
    nowSeconds: number = Math.floor(Date.now() / 1000)
  ): { valid: boolean; reason?: string; event?: string; data?: any } {
    const creds = paystackConfigService.getActiveCredentials();
    const rawBuffer = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(rawBody, 'utf8');

    // Modern Paystack-Signature: t=<unix-seconds>,v1=<key-id>:<hex-hmac>.
    // Do not fall back to the deprecated header when a modern header is present
    // but invalid; doing so would let a malformed modern signature bypass its
    // timestamp and signing-secret requirements.
    if (typeof signatureHeader === 'string') {
      if (!signatureHeader.trim()) {
        return { valid: false, reason: 'Malformed Paystack-Signature header.' };
      }
      const signingSecrets = String(creds.webhookSecret || process.env.PAYSTACK_WEBHOOK_SECRET || '')
        .split(',')
        .map((secret) => secret.trim())
        .filter(Boolean);
      if (signingSecrets.length === 0) {
        return { valid: false, reason: 'Paystack webhook signing secret not configured.' };
      }

      let timestamp: number | null = null;
      const signatures: Array<{ keyId: string; hex: string }> = [];
      for (const part of signatureHeader.split(',')) {
        const separator = part.indexOf('=');
        if (separator < 0) continue;
        const key = part.slice(0, separator).trim();
        const value = part.slice(separator + 1).trim();

        if (key === 't') {
          if (timestamp !== null || !/^[0-9]+$/.test(value)) {
            return { valid: false, reason: 'Malformed Paystack-Signature timestamp.' };
          }
          timestamp = Number(value);
        } else if (key === 'v1') {
          const colon = value.indexOf(':');
          if (colon < 0) continue;
          signatures.push({
            keyId: value.slice(0, colon),
            hex: value.slice(colon + 1),
          });
        }
      }

      if (timestamp === null || !Number.isSafeInteger(timestamp) || signatures.length === 0) {
        return { valid: false, reason: 'Malformed Paystack-Signature header.' };
      }
      if (!Number.isFinite(nowSeconds) || Math.abs(nowSeconds - timestamp) > 300) {
        return { valid: false, reason: 'Paystack-Signature timestamp is outside the 300-second tolerance.' };
      }

      let parsedBody: any = null;
      try {
        parsedBody = JSON.parse(rawBuffer.toString('utf8'));
      } catch {
        // A valid signature is still checked against the exact bytes; JSON
        // parsing is only used to extract the event after verification.
      }

      for (const secret of signingSecrets) {
        const expected = crypto
          .createHmac('sha512', secret)
          .update(`${timestamp}.`)
          .update(rawBuffer)
          .digest();
        for (const candidate of signatures) {
          if (!/^whk_[A-Za-z0-9_-]+$/.test(candidate.keyId) || !/^[0-9a-f]{128}$/.test(candidate.hex)) {
            continue;
          }
          const received = Buffer.from(candidate.hex, 'hex');
          if (expected.length === received.length && crypto.timingSafeEqual(expected, received)) {
            return {
              valid: true,
              event: parsedBody?.event,
              data: parsedBody?.data,
            };
          }
        }
      }

      return { valid: false, reason: 'Paystack webhook HMAC signature mismatch.' };
    }

    // Deprecated X-Paystack-Signature: raw-body HMAC keyed with the Paystack
    // secret API key. Keep this path only while the account still emits it.
    const receivedLegacy = String(legacySignatureHeader || '').trim();
    const legacySecret = String(creds.secretKey || process.env.PAYSTACK_SECRET_KEY || '').trim();
    if (!receivedLegacy || !legacySecret || !/^[0-9a-f]{128}$/.test(receivedLegacy)) {
      return { valid: false, reason: 'Missing or malformed Paystack webhook signature.' };
    }

    const expectedLegacy = crypto.createHmac('sha512', legacySecret).update(rawBuffer).digest();
    const receivedLegacyBuffer = Buffer.from(receivedLegacy, 'hex');
    if (expectedLegacy.length !== receivedLegacyBuffer.length ||
        !crypto.timingSafeEqual(expectedLegacy, receivedLegacyBuffer)) {
      return { valid: false, reason: 'Paystack webhook HMAC signature mismatch.' };
    }

    let parsedBody: any = null;
    try {
      parsedBody = JSON.parse(rawBuffer.toString('utf8'));
    } catch {
      // Signature verification does not depend on successful JSON parsing.
    }
    return {
      valid: true,
      event: parsedBody?.event,
      data: parsedBody?.data,
    };
  }

  /**
   * Test connection to Paystack API using active credentials
   */
  public async testConnection(): Promise<{ success: boolean; message: string; httpStatus?: number }> {
    const creds = paystackConfigService.getActiveCredentials();
    const isRealKey = isUsablePaystackSecretKey(creds.secretKey);

    if (!isRealKey) {
      if (process.env.NODE_ENV === 'production') {
        return {
          success: false,
          message: 'Paystack live/test secret key is not configured in production environment variables.',
          httpStatus: 503,
        };
      }
      return {
        success: true,
        message: 'Sandbox / Test Mode Active (Placeholder test keys are functional in developer environment).',
        httpStatus: 200,
      };
    }

    try {
      const response = await fetch('https://api.paystack.co/transaction/totals', {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${creds.secretKey}`,
          'Content-Type': 'application/json',
        },
      });

      const data = await response.json();
      if (response.ok && data.status) {
        return {
          success: true,
          message: `Paystack API Connected Successfully (${creds.environment.toUpperCase()} mode).`,
          httpStatus: response.status,
        };
      } else {
        return {
          success: false,
          message: data.message || `Paystack API responded with HTTP ${response.status}`,
          httpStatus: response.status,
        };
      }
    } catch (err: any) {
      return {
        success: false,
        message: `Network error connecting to Paystack API: ${err.message}`,
      };
    }
  }
}

export const paystackPaymentGateway = new PaystackPaymentGateway();
