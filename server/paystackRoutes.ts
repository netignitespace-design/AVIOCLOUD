import { paystackPaymentGateway } from './paystackPaymentGateway.js';
import { paystackConfigService } from './paystackConfigService.js';
import { getSupabaseAdmin } from './supabase.js';
import { processYocoPaymentInSupabase } from './supabasePortalService.js';
import { dbManager } from './db.js';

export function registerPaystackRoutes(app: any, portalRouter: any) {
  // 1. Public endpoint: returns public key for Paystack checkout
  app.get('/api/payments/paystack/public-key', (_req: any, res: any) => {
    try {
      const creds = paystackConfigService.getActiveCredentials();
      return res.status(200).json({
        success: true,
        publicKey: creds.publicKey || 'pk_test_aviocloud_placeholder',
        environment: creds.environment,
        enabled: creds.enabled,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message || 'Unable to retrieve Paystack configuration.' });
    }
  });

  // 2. Initialize Paystack checkout session for an invoice
  portalRouter.post('/payments/paystack/initialize', async (req: any, res: any) => {
    try {
      const { invoiceId } = req.body || {};
      if (!invoiceId) {
        return res.status(400).json({ success: false, error: 'Invoice ID is required.' });
      }

      // Resolve invoice from Supabase or memory db
      let invoice: any = null;
      const supabaseAdmin = getSupabaseAdmin();
      if (supabaseAdmin) {
        const { data: invData } = await supabaseAdmin.from('invoices').select('*, client_profiles(business_name, email)').eq('id', invoiceId).single();
        if (invData) {
          invoice = {
            id: invData.id,
            invoiceNumber: invData.invoice_number,
            remainingBalanceCents: invData.remaining_balance_cents,
            clientBusiness: invData.client_profiles?.business_name || 'AVIO CLOUD Client',
            recipientEmail: invData.client_profiles?.email || invData.recipient_email || 'client@aviocloud.space',
            currency: invData.currency || 'ZAR',
          };
        }
      }

      if (!invoice) {
        const memInv = dbManager.getInvoice(invoiceId);
        if (memInv) {
          invoice = {
            id: memInv.id,
            invoiceNumber: memInv.invoiceNumber,
            remainingBalanceCents: memInv.remainingBalanceCents,
            clientBusiness: memInv.clientBusiness || 'AVIO CLOUD Client',
            recipientEmail: memInv.recipientEmail || 'client@aviocloud.space',
            currency: memInv.currency || 'ZAR',
          };
        }
      }

      if (!invoice) {
        return res.status(404).json({ success: false, error: 'Invoice not found.' });
      }

      const clientOrigin = `${req.protocol}://${req.get('host') || 'aviocloud.space'}`;
      const session = await paystackPaymentGateway.createCheckoutSession(invoice, clientOrigin);

      return res.status(200).json({
        success: true,
        session,
        checkoutUrl: session.checkoutUrl,
        reference: session.reference,
      });
    } catch (err: any) {
      console.error('Error initializing Paystack checkout:', err);
      return res.status(500).json({ success: false, error: err.message || 'Error initializing Paystack checkout.' });
    }
  });

  // 3. Verify Paystack transaction
  portalRouter.post('/payments/paystack/verify', async (req: any, res: any) => {
    try {
      const { reference, invoiceId } = req.body || {};
      if (!reference) {
        return res.status(400).json({ success: false, error: 'Transaction reference is required.' });
      }

      const verification = await paystackPaymentGateway.verifyTransaction(reference);
      if (!verification.valid) {
        return res.status(400).json({ success: false, error: verification.reason || 'Payment verification failed.' });
      }

      const targetInvoiceId = invoiceId || verification.metadata?.invoiceId;
      const amountCents = verification.amountCents || 0;
      const customerEmail = verification.customerEmail || 'client@aviocloud.space';

      if (!targetInvoiceId) {
        return res.status(400).json({ success: false, error: 'Invoice identifier missing from verification metadata.' });
      }

      // Reconcile payment in database (Supabase & memory DB)
      const eventId = `evt_paystack_${verification.reference}`;
      const transactionId = verification.reference || `ps_txn_${Date.now()}`;

      const supabaseAdmin = getSupabaseAdmin();
      let paymentRecord: any = null;

      if (supabaseAdmin) {
        try {
          const sbResult = await processYocoPaymentInSupabase(supabaseAdmin, {
            eventId,
            invoiceId: targetInvoiceId,
            amountCents,
            transactionId,
          });
          if (sbResult.success || sbResult.duplicate) {
            paymentRecord = sbResult.payment;
            // Update gateway provider label to Paystack in DB if possible
            await supabaseAdmin.from('payments').update({ payment_method: 'Paystack', gateway_provider: 'paystack' }).eq('bank_reference', transactionId);
          }
        } catch (sbErr: any) {
          console.warn('Notice processing Paystack payment in Supabase:', sbErr.message);
        }
      }

      const dbResult = dbManager.processGatewayPayment({
        provider: 'paystack' as any,
        eventId,
        invoiceId: targetInvoiceId,
        amountCents,
        transactionId,
      });

      if (!paymentRecord) paymentRecord = dbResult.payment;

      return res.status(200).json({
        success: true,
        verified: true,
        payment: paymentRecord,
        message: 'Paystack payment verified and reconciled successfully.',
      });
    } catch (err: any) {
      console.error('Error verifying Paystack payment:', err);
      return res.status(500).json({ success: false, error: err.message || 'Error verifying payment.' });
    }
  });

  // 4. Paystack Webhook endpoint
  app.post('/api/payments/webhook/paystack', async (req: any, res: any) => {
    try {
      const signature = (req.headers['paystack-signature'] || req.headers['Paystack-Signature'] || req.headers['x-paystack-signature']) as string;
      const rawBody = req.rawBody || JSON.stringify(req.body);

      const verification = paystackPaymentGateway.verifyPaystackWebhook(rawBody, signature);
      if (!verification.valid) {
        console.warn('Invalid Paystack webhook signature:', verification.reason);
        return res.status(400).json({ success: false, error: verification.reason });
      }

      const event = verification.event;
      const data = verification.data;

      if (event === 'charge.success') {
        const reference = data.reference;
        const amountCents = data.amount;
        const invoiceId = data.metadata?.invoiceId;

        if (invoiceId && amountCents) {
          const eventId = `evt_ps_wh_${data.id || reference}`;
          const transactionId = reference;
          const supabaseAdmin = getSupabaseAdmin();

          if (supabaseAdmin) {
            try {
              await processYocoPaymentInSupabase(supabaseAdmin, {
                eventId,
                invoiceId,
                amountCents,
                transactionId,
              });
              await supabaseAdmin.from('payments').update({ payment_method: 'Paystack', gateway_provider: 'paystack' }).eq('bank_reference', transactionId);
            } catch (err) {
              console.warn('Notice reconciling Paystack webhook in Supabase:', err);
            }
          }

          dbManager.processGatewayPayment({
            provider: 'paystack' as any,
            eventId,
            invoiceId,
            amountCents,
            transactionId,
          });
        }
      }

      return res.status(200).json({ received: true });
    } catch (err: any) {
      console.error('Error processing Paystack webhook:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // Alias route
  app.post('/api/payments/webhook/standard', (req: any, res: any, next: any) => {
    req.url = '/api/payments/webhook/paystack';
    return app(req, res, next);
  });
}
