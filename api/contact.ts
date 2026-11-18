import { randomUUID } from 'node:crypto';
import { getSupabaseAdmin } from '../server/supabase.js';
import { queueAndAttemptTransactionalEmail, escapeEmailHtml } from '../server/emailService.js';
import { contactLimiter } from '../server/rateLimiter.js';

// Vercel Serverless Function: POST /api/contact
export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST']);
    return res.status(405).json({ success: false, error: `Method ${req.method} Not Allowed` });
  }

  let rateLimitPassed = false;
  await contactLimiter(req, res, () => { rateLimitPassed = true; });
  if (!rateLimitPassed) return;

  try {
    const {
      fullName, businessName, email, phone, enquiryType, message, referralCode, honeypot, idempotencyKey,
    } = req.body || {};

    if (typeof honeypot === 'string' && honeypot.trim()) {
      return res.status(400).json({ success: false, error: 'Spam submission detected.' });
    }
    if (typeof fullName !== 'string' || !fullName.trim()) {
      return res.status(400).json({ success: false, error: 'Full name is required.' });
    }
    const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({ success: false, error: 'A valid email address is required.' });
    }
    if (typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({ success: false, error: 'Please enter a message.' });
    }
    if (message.length > 10000 || fullName.length > 160 || cleanEmail.length > 320) {
      return res.status(400).json({ success: false, error: 'Your message or contact details exceed the allowed length.' });
    }

    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return res.status(503).json({ success: false, error: 'The enquiry service is temporarily unavailable. Please try again shortly.' });
    }

    const safeName = escapeEmailHtml(fullName.trim());
    const safeBusiness = escapeEmailHtml(typeof businessName === 'string' ? businessName.trim() : 'Not provided');
    const safePhone = escapeEmailHtml(typeof phone === 'string' ? phone.trim() : 'Not provided');
    const safeType = escapeEmailHtml(typeof enquiryType === 'string' ? enquiryType.trim() : 'General enquiry');
    const safeMessage = escapeEmailHtml(message.trim()).replace(/\n/g, '<br/>');
    const recipient = (process.env.CONTACT_EMAIL || 'hello@aviocloud.space').trim();

    const result = await queueAndAttemptTransactionalEmail(supabase, {
      idempotencyKey: typeof idempotencyKey === 'string' && idempotencyKey.trim()
        ? `contact-enquiry:${idempotencyKey.trim().slice(0, 120)}`
        : `contact-enquiry:${randomUUID()}`,
      to: recipient,
      replyTo: cleanEmail,
      subject: `Website enquiry — ${fullName.trim().slice(0, 100)}`,
      type: 'contact_enquiry',
      text: [
        `Name: ${fullName.trim()}`,
        `Email: ${cleanEmail}`,
        `Phone: ${typeof phone === 'string' ? phone.trim() : 'Not provided'}`,
        `Business: ${typeof businessName === 'string' ? businessName.trim() : 'Not provided'}`,
        `Enquiry type: ${typeof enquiryType === 'string' ? enquiryType.trim() : 'General enquiry'}`,
        '',
        message.trim(),
        referralCode ? `Referral code: ${String(referralCode).slice(0, 80)}` : '',
      ].filter(Boolean).join('\n'),
      html: `<div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;color:#171717"><h2>New AVIO CLOUD enquiry</h2><p><strong>Name:</strong> ${safeName}</p><p><strong>Email:</strong> ${escapeEmailHtml(cleanEmail)}</p><p><strong>Phone:</strong> ${safePhone}</p><p><strong>Business:</strong> ${safeBusiness}</p><p><strong>Enquiry type:</strong> ${safeType}</p><p><strong>Message:</strong></p><p>${safeMessage}</p><p>AVIO CLOUD<br/>hello@aviocloud.space</p></div>`,
      metadata: { referralCode: typeof referralCode === 'string' ? referralCode.slice(0, 80) : null },
    });

    return res.status(200).json({
      success: true,
      queued: result.queued,
      sent: result.sent,
      message: result.sent
        ? 'Your enquiry has been sent to AVIO CLOUD.'
        : 'Your enquiry has been received and is queued for delivery.',
    });
  } catch (err: any) {
    console.error('[ContactEnquiry] Failed to queue enquiry email:', err?.message || 'Unknown error.');
    return res.status(500).json({ success: false, error: 'Unable to submit your enquiry right now. Please try again.' });
  }
}
