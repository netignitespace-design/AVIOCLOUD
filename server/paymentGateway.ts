import crypto from 'crypto';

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
}

export interface WebhookPayload {
  eventId: string;
  provider: 'paystack' | 'stripe' | 'yoco' | 'standard';
  eventType: 'payment.success' | 'payment.failed' | 'charge.completed';
  transactionId: string;
  invoiceId: string;
  amountCents: number;
  currency: string;
  customerEmail: string;
  timestamp: string;
  metadata?: Record<string, any>;
}

export interface WebhookVerificationResult {
  valid: boolean;
  reason?: string;
  provider?: string;
}

class PaymentGatewayService {
  private activeSessions: Map<string, CheckoutSession> = new Map();
  // Sandbox secret strictly restricted to explicit local testing
  private static readonly SANDBOX_FALLBACK_SECRET = 'whsec_aviocloud_sandbox_key_2026';

  /**
   * Resolve secret for a specific payment provider.
   * Checks provider-specific environment variables first, then general GATEWAY_WEBHOOK_SECRET.
   * In production, returns null if no valid secret is configured (fails closed).
   */
  public resolveWebhookSecret(provider: string): { secret: string | null; isSandboxFallback: boolean } {
    const cleanProvider = (provider || '').toLowerCase().trim();
    let configuredSecret: string | undefined;

    if (cleanProvider === 'paystack') {
      configuredSecret = process.env.PAYSTACK_WEBHOOK_SECRET || process.env.GATEWAY_WEBHOOK_SECRET;
    } else if (cleanProvider === 'stripe') {
      configuredSecret = process.env.STRIPE_WEBHOOK_SECRET || process.env.GATEWAY_WEBHOOK_SECRET;
    } else if (cleanProvider === 'yoco') {
      configuredSecret = process.env.YOCO_WEBHOOK_SECRET || process.env.GATEWAY_WEBHOOK_SECRET;
    } else {
      configuredSecret = process.env.GATEWAY_WEBHOOK_SECRET;
    }

    if (configuredSecret && configuredSecret.trim()) {
      return { secret: configuredSecret.trim(), isSandboxFallback: false };
    }

    // In production, never fallback to a hardcoded sandbox secret
    if (process.env.NODE_ENV === 'production') {
      return { secret: null, isSandboxFallback: false };
    }

    // In non-production/test environments, allow the sandbox fallback
    return { secret: PaymentGatewayService.SANDBOX_FALLBACK_SECRET, isSandboxFallback: true };
  }

  /**
   * Create a hosted checkout session for an invoice
   */
  public createCheckoutSession(
    invoice: {
      id: string;
      invoiceNumber: string;
      remainingBalanceCents: number;
      clientBusiness: string;
      recipientEmail: string;
      currency?: string;
    },
    clientOrigin: string
  ): CheckoutSession {
    const sessionId = `cs_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

    const session: CheckoutSession = {
      sessionId,
      invoiceId: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      amountCents: invoice.remainingBalanceCents,
      currency: invoice.currency || 'ZAR',
      clientEmail: invoice.recipientEmail,
      clientBusiness: invoice.clientBusiness,
      checkoutUrl: `${clientOrigin}/portal/billing?checkout_session=${sessionId}&invoice_id=${invoice.id}`,
      expiresAt,
      status: 'open',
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
   * Verify HMAC-SHA256 signature for incoming webhooks with fail-closed production security
   */
  public verifyWebhookSignatureForProvider(
    provider: string,
    rawBody: Buffer | string,
    signatureHeader: string | undefined
  ): WebhookVerificationResult {
    const supportedProviders = ['paystack', 'stripe', 'yoco', 'standard'];
    const cleanProvider = (provider || '').toLowerCase().trim();

    if (!supportedProviders.includes(cleanProvider)) {
      return { valid: false, reason: `Unsupported payment gateway provider: ${cleanProvider}` };
    }

    if (!signatureHeader || typeof signatureHeader !== 'string' || !signatureHeader.trim()) {
      return { valid: false, reason: 'Missing webhook signature header.' };
    }

    if (!rawBody || (typeof rawBody !== 'string' && !Buffer.isBuffer(rawBody))) {
      return { valid: false, reason: 'Missing or unreadable raw request body.' };
    }

    const { secret, isSandboxFallback } = this.resolveWebhookSecret(cleanProvider);

    if (!secret) {
      return {
        valid: false,
        reason: `Webhook verification failed: secret not configured for provider '${cleanProvider}'. Processing fails closed.`,
      };
    }

    // In production, reject sandbox secret even if explicitly passed
    if (process.env.NODE_ENV === 'production' && (isSandboxFallback || secret === PaymentGatewayService.SANDBOX_FALLBACK_SECRET)) {
      return {
        valid: false,
        reason: 'Hardcoded sandbox secret is rejected in production environment.',
      };
    }

    try {
      const rawBodyBuffer = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(rawBody, 'utf8');
      const cleanHeader = signatureHeader.replace(/^sha256=/, '').replace(/^sha512=/, '').trim();

      // Official Provider Algorithm Support:
      // 1. Paystack: HMAC-SHA512
      if (cleanProvider === 'paystack') {
        // If signature is 128 hex chars (SHA512) or standard paystack webhook
        const algorithm = cleanHeader.length === 64 ? 'sha256' : 'sha512';
        const computed = crypto.createHmac(algorithm, secret).update(rawBodyBuffer).digest('hex');
        if (computed.length !== cleanHeader.length) {
          return { valid: false, reason: 'Webhook signature length mismatch.' };
        }
        const isValid = crypto.timingSafeEqual(Buffer.from(computed, 'hex'), Buffer.from(cleanHeader, 'hex'));
        return {
          valid: isValid,
          reason: isValid ? undefined : 'Paystack webhook signature verification failed.',
          provider: cleanProvider,
        };
      }

      // 2. Stripe: t=timestamp,v1=signature
      if (cleanProvider === 'stripe' && signatureHeader.includes('t=')) {
        const parts = signatureHeader.split(',').reduce<Record<string, string>>((acc, part) => {
          const [k, v] = part.split('=');
          if (k && v) acc[k.trim()] = v.trim();
          return acc;
        }, {});

        const timestamp = parts['t'];
        const signature = parts['v1'];

        if (!timestamp || !signature) {
          return { valid: false, reason: 'Malformed Stripe signature header (missing t or v1).' };
        }

        // Timestamp tolerance check (5 minutes = 300 seconds)
        const timestampAgeSec = Math.abs(Date.now() / 1000 - Number(timestamp));
        if (isNaN(timestampAgeSec) || timestampAgeSec > 300) {
          return { valid: false, reason: 'Stripe webhook signature timestamp outside tolerance window.' };
        }

        const signedPayload = `${timestamp}.${rawBodyBuffer.toString('utf8')}`;
        const computed = crypto.createHmac('sha256', secret).update(signedPayload).digest('hex');
        if (computed.length !== signature.length) {
          return { valid: false, reason: 'Stripe webhook signature length mismatch.' };
        }
        const isValid = crypto.timingSafeEqual(Buffer.from(computed, 'hex'), Buffer.from(signature, 'hex'));
        return {
          valid: isValid,
          reason: isValid ? undefined : 'Stripe webhook signature verification failed.',
          provider: cleanProvider,
        };
      }

      // 3. Yoco / Standard Gateway / Sandbox: HMAC-SHA256
      const hmac = crypto.createHmac('sha256', secret);
      const computed = hmac.update(rawBodyBuffer).digest('hex');

      if (computed.length !== cleanHeader.length) {
        return { valid: false, reason: 'Webhook signature length mismatch.' };
      }

      const isValid = crypto.timingSafeEqual(Buffer.from(computed, 'hex'), Buffer.from(cleanHeader, 'hex'));
      return {
        valid: isValid,
        reason: isValid ? undefined : 'Webhook signature verification failed.',
        provider: cleanProvider,
      };
    } catch {
      return { valid: false, reason: 'Error computing HMAC signature verification.' };
    }
  }

  /**
   * Preserved for backward compatibility
   */
  public verifyWebhookSignature(
    rawBody: Buffer | string,
    signatureHeader: string | undefined,
    secret?: string
  ): boolean {
    if (secret) {
      if (!signatureHeader) return false;
      try {
        const hmac = crypto.createHmac('sha256', secret);
        const computed = hmac.update(rawBody).digest('hex');
        const cleanHeader = signatureHeader.replace(/^sha256=/, '').trim();
        if (computed.length !== cleanHeader.length) return false;
        return crypto.timingSafeEqual(Buffer.from(computed, 'hex'), Buffer.from(cleanHeader, 'hex'));
      } catch {
        return false;
      }
    }
    const result = this.verifyWebhookSignatureForProvider('standard', rawBody, signatureHeader);
    return result.valid;
  }

  /**
   * Generate signature for simulated sandbox webhooks
   */
  public generateSandboxSignature(payloadString: string, secretOverride?: string): string {
    const { secret } = secretOverride ? { secret: secretOverride } : this.resolveWebhookSecret('standard');
    const keyToUse = secret || PaymentGatewayService.SANDBOX_FALLBACK_SECRET;
    return crypto.createHmac('sha256', keyToUse).update(payloadString).digest('hex');
  }
}

export const paymentGatewayService = new PaymentGatewayService();

