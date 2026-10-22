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

class PaymentGatewayService {
  private activeSessions: Map<string, CheckoutSession> = new Map();
  private defaultWebhookSecret: string;

  constructor() {
    this.defaultWebhookSecret = process.env.GATEWAY_WEBHOOK_SECRET || 'whsec_aviocloud_sandbox_key_2026';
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
   * Verify HMAC-SHA256 signature for incoming webhooks
   */
  public verifyWebhookSignature(
    rawBody: Buffer | string,
    signatureHeader: string | undefined,
    secret?: string
  ): boolean {
    const secretKey = secret || this.defaultWebhookSecret;
    if (!signatureHeader) return false;

    try {
      const hmac = crypto.createHmac('sha256', secretKey);
      const computed = hmac.update(rawBody).digest('hex');
      const cleanHeader = signatureHeader.replace(/^sha256=/, '').trim();

      if (computed.length !== cleanHeader.length) return false;
      return crypto.timingSafeEqual(Buffer.from(computed), Buffer.from(cleanHeader));
    } catch {
      return false;
    }
  }

  /**
   * Generate signature for simulated sandbox webhooks
   */
  public generateSandboxSignature(payloadString: string): string {
    return crypto.createHmac('sha256', this.defaultWebhookSecret).update(payloadString).digest('hex');
  }
}

export const paymentGatewayService = new PaymentGatewayService();
