import crypto from 'crypto';
import { yocoConfigService, YocoEnvironment } from './yocoConfigService.js';

export interface CheckoutSession {
  sessionId: string;
  invoiceId: string;
  invoiceNumber: string;
  amountCents: number;
  currency: string;
  clientEmail: string;
  clientBusiness: string;
  checkoutUrl: string;
  expiresAt: string;
  status: 'open' | 'completed' | 'expired';
  provider: 'yoco';
  environment: YocoEnvironment;
  yocoCheckoutId?: string;
}

export interface YocoWebhookPayload {
  id: string;
  type: string;
  createdDate?: string;
  payload?: {
    id?: string;
    amount?: number;
    currency?: string;
    status?: string;
    metadata?: {
      invoiceId?: string;
      invoiceNumber?: string;
      clientBusiness?: string;
      clientEmail?: string;
      [key: string]: any;
    };
    paymentMethodDetails?: {
      type?: string;
      card?: {
        brand?: string;
        last4?: string;
        expiryMonth?: number;
        expiryYear?: number;
      };
    };
    [key: string]: any;
  };
  [key: string]: any;
}

export interface WebhookVerificationResult {
  valid: boolean;
  reason?: string;
  provider: string;
  eventId?: string;
  timestamp?: number;
}

class PaymentGatewayService {
  private activeSessions: Map<string, CheckoutSession> = new Map();
  // Sandbox secret strictly restricted to explicit local development
  private static readonly SANDBOX_FALLBACK_SECRET = 'whsec_aviocloud_yoco_sandbox_2026';

  /**
   * Create a Yoco hosted checkout session for an invoice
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
  ): Promise<CheckoutSession> {
    const creds = yocoConfigService.getActiveCredentials();

    if (!creds.enabled) {
      throw new Error('Online payments via Yoco are currently disabled by the administrator. Please pay via manual EFT.');
    }

    const sessionId = `cs_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    const cleanOrigin = clientOrigin.replace(/\/$/, '');

    const successUrl = `${cleanOrigin}/portal/billing?yoco_checkout=success&invoice_id=${invoice.id}&session_id=${sessionId}`;
    const cancelUrl = `${cleanOrigin}/portal/billing?yoco_checkout=cancel&invoice_id=${invoice.id}`;
    const failureUrl = `${cleanOrigin}/portal/billing?yoco_checkout=failure&invoice_id=${invoice.id}`;

    let checkoutUrl = '';
    let yocoCheckoutId: string | undefined = undefined;

    // If an authentic secret key is configured, call the official Yoco Checkouts API
    if (creds.secretKey && (creds.secretKey.startsWith('sk_test_') || creds.secretKey.startsWith('sk_live_'))) {
      try {
        const yocoResponse = await fetch('https://payments.yoco.com/api/checkouts', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${creds.secretKey}`,
            'Content-Type': 'application/json',
            'Idempotency-Key': sessionId,
          },
          body: JSON.stringify({
            amount: invoice.remainingBalanceCents,
            currency: invoice.currency || 'ZAR',
            successUrl,
            cancelUrl,
            failureUrl,
            metadata: {
              invoiceId: invoice.id,
              invoiceNumber: invoice.invoiceNumber,
              clientBusiness: invoice.clientBusiness,
              clientEmail: invoice.recipientEmail,
              sessionId,
            },
          }),
        });

        if (yocoResponse.ok) {
          const yocoData = await yocoResponse.json();
          if (yocoData && yocoData.redirectUrl) {
            checkoutUrl = yocoData.redirectUrl;
            yocoCheckoutId = yocoData.id;
          }
        } else {
          const errBody = await yocoResponse.text();
          console.warn('Yoco Checkouts API returned non-200:', yocoResponse.status, errBody);
          // If in live mode, fail closed
          if (creds.environment === 'live') {
            throw new Error(`Yoco live checkout error (${yocoResponse.status}). Please verify your Yoco API credentials.`);
          }
        }
      } catch (yocoErr: any) {
        if (creds.environment === 'live') {
          throw new Error(`Unable to initialize Yoco live checkout: ${yocoErr.message || 'Connection error'}`);
        }
        console.warn('Notice calling Yoco API in test mode, using local test checkout:', yocoErr.message);
      }
    }

    // If no external URL was returned (e.g., test mode with unconfigured test key or sandbox), route to portal test payment handler
    if (!checkoutUrl) {
      checkoutUrl = `${cleanOrigin}/portal/billing?yoco_checkout=test_pending&invoice_id=${invoice.id}&session_id=${sessionId}&amount=${invoice.remainingBalanceCents}`;
    }

    const session: CheckoutSession = {
      sessionId,
      invoiceId: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      amountCents: invoice.remainingBalanceCents,
      currency: invoice.currency || 'ZAR',
      clientEmail: invoice.recipientEmail,
      clientBusiness: invoice.clientBusiness,
      checkoutUrl,
      expiresAt,
      status: 'open',
      provider: 'yoco',
      environment: creds.environment,
      yocoCheckoutId,
    };

    this.activeSessions.set(sessionId, session);
    return session;
  }

  public getSession(sessionId: string): CheckoutSession | null {
    return this.activeSessions.get(sessionId) || null;
  }

  public completeSession(sessionId: string): void {
    const session = this.activeSessions.get(sessionId);
    if (session) {
      session.status = 'completed';
    }
  }

  /**
   * Process a server-side charge using a tokenized card from Yoco Web SDK.
   * Endpoint: POST https://online.yoco.com/v1/charges/
   * Auth: X-Auth-Secret-Key: sk_...
   */
  public async chargeToken(params: {
    token: string;
    amountCents: number;
    currency?: string;
    metadata?: Record<string, any>;
  }): Promise<{
    success: boolean;
    chargeId?: string;
    status?: string;
    error?: string;
    raw?: any;
  }> {
    const creds = yocoConfigService.getActiveCredentials();

    if (!creds.enabled) {
      return {
        success: false,
        error: 'Online payments via Yoco are currently disabled by the administrator. Please pay via manual EFT.',
      };
    }

    if (!params.token || typeof params.token !== 'string' || !params.token.trim()) {
      return { success: false, error: 'Payment token is required.' };
    }

    if (!params.amountCents || params.amountCents <= 0) {
      return { success: false, error: 'Invalid charge amount.' };
    }

    const isLive = creds.environment === 'live';
    const isRealKey = creds.secretKey && (creds.secretKey.startsWith('sk_test_') || creds.secretKey.startsWith('sk_live_'));

    // Attempt official Yoco Charges API
    if (isRealKey && !params.token.startsWith('tok_sandbox_sim_')) {
      try {
        const response = await fetch('https://online.yoco.com/v1/charges/', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Auth-Secret-Key': creds.secretKey,
          },
          body: JSON.stringify({
            token: params.token.trim(),
            amountInCents: params.amountCents,
            currency: params.currency || 'ZAR',
            metadata: params.metadata || {},
          }),
        });

        const data = await response.json();

        if (response.ok && (data.status === 'successful' || data.status === 'succeeded' || data.id)) {
          return {
            success: true,
            chargeId: data.id || `ch_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
            status: data.status || 'successful',
            raw: data,
          };
        }

        // If error response from Yoco
        if (isLive) {
          return {
            success: false,
            error: data.displayMessage || data.message || `Yoco charge error (${response.status})`,
            raw: data,
          };
        }

        // In test mode, if credentials are mock/placeholder test keys or card test token rejected by Yoco API
        console.warn('Notice calling Yoco Charges API in test mode, falling back to simulated sandbox response:', data);
      } catch (err: any) {
        if (isLive) {
          return {
            success: false,
            error: `Network error connecting to Yoco Charges API: ${err.message}`,
          };
        }
        console.warn('Notice connecting to Yoco Charges API in test mode:', err.message);
      }
    }

    // Test environment simulated charge fallback (for development & testing)
    if (!isLive) {
      const simulatedChargeId = `ch_test_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
      return {
        success: true,
        chargeId: simulatedChargeId,
        status: 'successful',
        raw: {
          id: simulatedChargeId,
          status: 'successful',
          amountInCents: params.amountCents,
          currency: params.currency || 'ZAR',
          simulated: true,
        },
      };
    }

    return {
      success: false,
      error: 'Yoco live secret key is not properly configured.',
    };
  }

  /**
   * Verify Yoco Standard Webhooks signature (HMAC-SHA256 over webhook-id + "." + webhook-timestamp + "." + rawBody)
   * Official Standard Webhooks specification followed by Yoco.
   */
  public verifyYocoWebhook(
    rawBody: Buffer | string,
    headers: Record<string, string | string[] | undefined>
  ): WebhookVerificationResult {
    const creds = yocoConfigService.getActiveCredentials();
    const webhookSecret = process.env.GATEWAY_WEBHOOK_SECRET || process.env.YOCO_WEBHOOK_SECRET || creds.webhookSecret || (
      process.env.NODE_ENV !== 'production' ? PaymentGatewayService.SANDBOX_FALLBACK_SECRET : ''
    );

    if (!webhookSecret) {
      return {
        valid: false,
        reason: 'Yoco webhook signing secret is not configured in Admin Settings or environment. Webhook verification fails closed.',
        provider: 'yoco',
      };
    }

    // Extract Standard Webhooks headers (case-insensitive)
    const getHeader = (name: string): string | undefined => {
      const target = name.toLowerCase();
      for (const [k, v] of Object.entries(headers)) {
        if (k.toLowerCase() === target) {
          return Array.isArray(v) ? v[0] : v;
        }
      }
      return undefined;
    };

    const webhookId = getHeader('webhook-id');
    const webhookTimestamp = getHeader('webhook-timestamp');
    const webhookSignature = getHeader('webhook-signature') || getHeader('x-yoco-signature') || getHeader('x-webhook-signature');

    if (!webhookSignature) {
      return {
        valid: false,
        reason: 'Missing webhook signature header (webhook-signature or x-yoco-signature).',
        provider: 'yoco',
      };
    }

    if (!rawBody || (typeof rawBody !== 'string' && !Buffer.isBuffer(rawBody))) {
      return {
        valid: false,
        reason: 'Missing or unreadable raw request body for webhook verification.',
        provider: 'yoco',
      };
    }

    const rawBodyBuffer = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(rawBody, 'utf8');

    // 1. Standard Webhooks verification if webhook-id and webhook-timestamp are present
    if (webhookId && webhookTimestamp) {
      // Replay attack prevention: verify timestamp within 5 minutes (300 seconds)
      const tsNumber = parseInt(webhookTimestamp, 10);
      if (isNaN(tsNumber)) {
        return { valid: false, reason: 'Invalid non-numeric webhook timestamp header.', provider: 'yoco' };
      }
      const ageSeconds = Math.abs(Math.floor(Date.now() / 1000) - tsNumber);
      if (ageSeconds > 300) {
        return {
          valid: false,
          reason: `Webhook timestamp expired (${ageSeconds}s old, exceeds 300s tolerance window).`,
          provider: 'yoco',
        };
      }

      // Secret parsing: strip 'whsec_' prefix if present, then base64 decode if base64 encoded
      let keyBytes: Buffer;
      const cleanSecret = webhookSecret.replace(/^whsec_/, '').trim();
      try {
        // Standard Webhooks secrets are base64 encoded
        keyBytes = Buffer.from(cleanSecret, 'base64');
        if (keyBytes.length === 0) {
          keyBytes = Buffer.from(webhookSecret, 'utf8');
        }
      } catch {
        keyBytes = Buffer.from(webhookSecret, 'utf8');
      }

      const signedContent = `${webhookId}.${webhookTimestamp}.${rawBodyBuffer.toString('utf8')}`;
      const computedBase64 = crypto.createHmac('sha256', keyBytes).update(signedContent).digest('base64');

      // The signature header can contain space-delimited signatures, each prefixed with version e.g. "v1,abc..."
      const signatures = webhookSignature.split(' ').map((s) => s.trim());
      let matched = false;

      for (const sig of signatures) {
        const parts = sig.split(',');
        const sigValue = parts.length > 1 ? parts[1] : parts[0];
        if (sigValue && sigValue.length === computedBase64.length) {
          if (crypto.timingSafeEqual(Buffer.from(computedBase64), Buffer.from(sigValue))) {
            matched = true;
            break;
          }
        }
      }

      if (matched) {
        return {
          valid: true,
          provider: 'yoco',
          eventId: webhookId,
          timestamp: tsNumber,
        };
      }
    }

    // 2. Direct HMAC-SHA256 Hex comparison (fallback for custom/test webhook dispatchers)
    try {
      const cleanSecret = webhookSecret.replace(/^whsec_/, '').trim();
      const hmacHexClean = crypto.createHmac('sha256', cleanSecret).update(rawBodyBuffer).digest('hex');
      const hmacHexRaw = crypto.createHmac('sha256', webhookSecret).update(rawBodyBuffer).digest('hex');
      const cleanSig = webhookSignature.replace(/^sha256=/, '').replace(/^v1,/, '').trim();

      const matchClean = cleanSig.length === hmacHexClean.length && crypto.timingSafeEqual(Buffer.from(hmacHexClean), Buffer.from(cleanSig));
      const matchRaw = cleanSig.length === hmacHexRaw.length && crypto.timingSafeEqual(Buffer.from(hmacHexRaw), Buffer.from(cleanSig));

      if (matchClean || matchRaw) {
        return {
          valid: true,
          provider: 'yoco',
          eventId: webhookId,
        };
      }
    } catch {
      // Ignore
    }

    return {
      valid: false,
      reason: 'Yoco webhook signature verification failed. HMAC mismatch.',
      provider: 'yoco',
    };
  }

  /**
   * Helper for tests and local simulation to generate a valid Standard Webhooks signature
   */
  public generateYocoWebhookHeaders(
    rawBodyString: string,
    secretOverride?: string
  ): {
    'webhook-id': string;
    'webhook-timestamp': string;
    'webhook-signature': string;
  } {
    const creds = yocoConfigService.getActiveCredentials();
    const secret = secretOverride || creds.webhookSecret || PaymentGatewayService.SANDBOX_FALLBACK_SECRET;
    const webhookId = `msg_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const webhookTimestamp = Math.floor(Date.now() / 1000).toString();

    let keyBytes: Buffer;
    const cleanSecret = secret.replace(/^whsec_/, '').trim();
    try {
      keyBytes = Buffer.from(cleanSecret, 'base64');
      if (keyBytes.length === 0) keyBytes = Buffer.from(secret, 'utf8');
    } catch {
      keyBytes = Buffer.from(secret, 'utf8');
    }

    const signedContent = `${webhookId}.${webhookTimestamp}.${rawBodyString}`;
    const signatureBase64 = crypto.createHmac('sha256', keyBytes).update(signedContent).digest('base64');

    return {
      'webhook-id': webhookId,
      'webhook-timestamp': webhookTimestamp,
      'webhook-signature': `v1,${signatureBase64}`,
    };
  }

  /**
   * Legacy wrapper preserved for test backward-compatibility
   */
  public verifyWebhookSignatureForProvider(
    provider: string,
    rawBody: Buffer | string,
    signatureHeader: string | undefined
  ): WebhookVerificationResult {
    const clean = (provider || '').toLowerCase().trim();
    if (!signatureHeader) {
      return {
        valid: false,
        reason: 'Missing webhook signature header (webhook-signature or x-yoco-signature).',
        provider: clean,
      };
    }
    if (clean === 'yoco' || clean === 'standard') {
      return this.verifyYocoWebhook(rawBody, { 'webhook-signature': signatureHeader });
    }
    return {
      valid: false,
      reason: `Unsupported payment provider: ${clean} (secret not configured). AVIO CLOUD exclusively uses Yoco for all online payments.`,
      provider: clean,
    };
  }

  /**
   * Helper to generate HMAC-SHA256 sandbox signature for automated test scripts
   */
  public generateSandboxSignature(payloadString: string, secretOverride?: string): string {
    const creds = yocoConfigService.getActiveCredentials();
    const rawKey = secretOverride || creds.webhookSecret || PaymentGatewayService.SANDBOX_FALLBACK_SECRET;
    const cleanKey = (rawKey || '').replace(/^whsec_/, '').trim();
    return crypto.createHmac('sha256', cleanKey).update(payloadString).digest('hex');
  }
}

export const paymentGatewayService = new PaymentGatewayService();
