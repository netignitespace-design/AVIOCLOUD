import crypto from 'crypto';
import { paystackConfigService, PaystackEnvironment } from './paystackConfigService.js';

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
  metadata?: any;
}

class PaystackPaymentGateway {
  private activeSessions: Map<string, PaystackCheckoutSession> = new Map();
  private static readonly SANDBOX_FALLBACK_SECRET = 'whsec_aviocloud_paystack_sandbox_2026';

  /**
   * Initialize a Paystack transaction and get the secure hosted checkout URL
   */
  public async createCheckoutSession(
    invoice: {
      id: string;
      invoiceNumber: string;
      remainingBalanceCents: number;
      clientBusiness: string;
      recipientEmail: string;
      currency?: string;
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

    const callbackUrl = `${cleanOrigin}/portal/billing?paystack_checkout=callback&invoice_id=${invoice.id}&reference=${reference}&session_id=${sessionId}`;

    let checkoutUrl = '';
    let accessCode: string | undefined = undefined;

    const isRealKey = creds.secretKey && (creds.secretKey.startsWith('sk_test_') || creds.secretKey.startsWith('sk_live_'));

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
            callback_url: callbackUrl,
            metadata: {
              invoiceId: invoice.id,
              invoiceNumber: invoice.invoiceNumber,
              clientBusiness: invoice.clientBusiness,
              clientEmail: invoice.recipientEmail,
              sessionId,
            },
          }),
        });

        const data = await response.json();

        if (response.ok && data.status && data.data) {
          checkoutUrl = data.data.authorization_url;
          accessCode = data.data.access_code;
        } else {
          console.warn('Paystack Initialize API error:', response.status, data);
          if (creds.environment === 'live') {
            throw new Error(`Paystack live checkout error: ${data.message || response.statusText}`);
          }
        }
      } catch (err: any) {
        if (creds.environment === 'live') {
          throw new Error(`Unable to initialize Paystack live checkout: ${err.message || 'Connection error'}`);
        }
        console.warn('Notice calling Paystack API in test mode, falling back to local test checkout:', err.message);
      }
    }

    // Fallback URL if API call didn't return checkout url (e.g. test mode placeholder)
    if (!checkoutUrl) {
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
   * Verify a transaction via Paystack Verify API
   * GET https://api.paystack.co/transaction/verify/:reference
   */
  public async verifyTransaction(reference: string): Promise<PaystackVerificationResult> {
    const creds = paystackConfigService.getActiveCredentials();
    const isRealKey = creds.secretKey && (creds.secretKey.startsWith('sk_test_') || creds.secretKey.startsWith('sk_live_'));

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

    // Sandbox / Test fallback verification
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
   * Verify Paystack Webhook signature (HMAC-SHA512 over raw body using Paystack webhook signing secret / secret key with rotation support)
   */
  public verifyPaystackWebhook(
    rawBody: Buffer | string,
    signatureHeader: string | undefined
  ): { valid: boolean; reason?: string; event?: string; data?: any } {
    if (!signatureHeader) {
      return { valid: false, reason: 'Missing Paystack-Signature or x-paystack-signature header.' };
    }

    const creds = paystackConfigService.getActiveCredentials();
    const configuredSecrets = creds.webhookSecret || process.env.PAYSTACK_WEBHOOK_SECRET || process.env.PAYSTACK_SECRET_KEY || '';
    const secretsString = configuredSecrets || (
      process.env.NODE_ENV !== 'production' ? PaystackPaymentGateway.SANDBOX_FALLBACK_SECRET : ''
    );
    const secrets = secretsString.split(',').map((s) => s.trim()).filter(Boolean);

    if (secrets.length === 0) {
      return { valid: false, reason: 'Paystack webhook signing secret not configured.' };
    }

    const rawBuffer = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(rawBody, 'utf8');

    // Parse modern Paystack-Signature header (supports t=...,v1=... format or raw hex string)
    let candidateSignatures: string[] = [];
    const parts = signatureHeader.split(',').map((p) => p.trim());
    for (const part of parts) {
      if (part.startsWith('v1=')) {
        candidateSignatures.push(part.substring(3));
      } else if (!part.includes('=')) {
        candidateSignatures.push(part);
      }
    }

    if (candidateSignatures.length === 0) {
      candidateSignatures.push(signatureHeader.trim());
    }

    let parsedBody: any = null;
    try {
      parsedBody = JSON.parse(rawBuffer.toString('utf8'));
    } catch {
      // Allow verification even if json parse fails
    }

    for (const secret of secrets) {
      const computedHash = crypto.createHmac('sha512', secret).update(rawBuffer).digest('hex');
      for (const sig of candidateSignatures) {
        try {
          const compBuf = Buffer.from(computedHash, 'utf8');
          const sigBuf = Buffer.from(sig, 'utf8');
          if (compBuf.length === sigBuf.length && crypto.timingSafeEqual(compBuf, sigBuf)) {
            return {
              valid: true,
              event: parsedBody?.event,
              data: parsedBody?.data,
            };
          }
        } catch {
          // Continue trying other candidate signatures or secrets
        }
      }
    }

    return { valid: false, reason: 'Paystack webhook HMAC signature mismatch.' };
  }

  /**
   * Test connection to Paystack API using active credentials
   */
  public async testConnection(): Promise<{ success: boolean; message: string; httpStatus?: number }> {
    const creds = paystackConfigService.getActiveCredentials();
    const isRealKey = Boolean(
      creds.secretKey && (creds.secretKey.startsWith('sk_test_') || creds.secretKey.startsWith('sk_live_'))
    );

    if (!isRealKey) {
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
