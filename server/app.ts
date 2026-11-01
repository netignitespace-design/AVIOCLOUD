import express from 'express';
import dotenv from 'dotenv';
import { portalRouter } from './portalRoutes.js';
import { dbManager } from './db.js';
import { getSupabaseAdmin, isSupabaseConfigured, isSupabasePrivilegedConfigured } from './supabase.js';
import { contactLimiter, designLimiter, managementLimiter } from './rateLimiter.js';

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

  // Mount Client Portal API endpoints
  app.use('/api/portal', portalRouter);

  // Dedicated standard webhook route alias: /api/payments/webhook/yoco
  app.post('/api/payments/webhook/yoco', (req, res, next) => {
    req.url = '/payments/webhook/yoco';
    return (portalRouter as any)(req, res, next);
  });

  // Safe system configuration healthcheck (never returns sensitive values)
  app.get('/api/system/status', (_req, res) => {
    return res.status(200).json({
      success: true,
      supabaseConnected: isSupabaseConfigured(),
      timestamp: new Date().toISOString(),
    });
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

      if (!email || typeof email !== 'string' || !email.includes('@') || !email.includes('.')) {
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
        email: email.trim(),
        phone: phone.trim(),
        businessName: businessName?.trim() || undefined,
        requestedService: requestedService.trim(),
        websiteUrl: websiteUrl?.trim() || undefined,
        requirements: requirements.trim(),
        preferredContactMethod: preferredContactMethod || 'Email',
        sourcePage: sourcePage || '/managed-hosting',
      });

      if (!result.success) {
        return res.status(400).json({ success: false, error: result.error });
      }

      // If Supabase is configured with privileged service-role key, sync lead to Supabase
      if (isSupabasePrivilegedConfigured()) {
        try {
          const supabase = getSupabaseAdmin();
          if (supabase) {
            const { error: sbError } = await supabase.from('management_leads').insert({
              full_name: fullName.trim(),
              email: email.trim(),
              phone: phone.trim(),
              business_name: businessName?.trim() || null,
              requested_service: requestedService.trim(),
              website_url: websiteUrl?.trim() || null,
              requirements: requirements.trim(),
              preferred_contact_method: preferredContactMethod || 'Email',
              source_page: sourcePage || '/managed-hosting',
              status: 'new',
            });
            if (sbError) {
              console.error('Supabase lead write error:', sbError.message);
              return res.status(500).json({
                success: false,
                error: `Unable to save request to Supabase: ${sbError.message}`,
              });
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

      // If Supabase is configured with privileged service-role key, sync lead to Supabase
      if (isSupabasePrivilegedConfigured()) {
        try {
          const supabase = getSupabaseAdmin();
          if (supabase) {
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
            };

            let { error: sbError } = await supabase.from('management_leads').insert(insertPayload);
            // If lead_type column does not exist yet on Supabase instance, retry without it
            if (sbError && sbError.message && sbError.message.includes('lead_type')) {
              delete insertPayload.lead_type;
              const retry = await supabase.from('management_leads').insert(insertPayload);
              sbError = retry.error;
            }

            if (sbError) {
              console.error('Supabase lead write error:', sbError.message);
              return res.status(500).json({
                success: false,
                error: `Unable to save request to Supabase: ${sbError.message}`,
              });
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

      // If Supabase is configured with privileged service-role key, sync lead to Supabase
      if (isSupabasePrivilegedConfigured()) {
        try {
          const supabase = getSupabaseAdmin();
          if (supabase) {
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
            };

            let { error: sbError } = await supabase.from('management_leads').insert(insertPayload);
            // If lead_type column does not exist yet on Supabase instance, retry without it
            if (sbError && sbError.message && sbError.message.includes('lead_type')) {
              delete insertPayload.lead_type;
              const retry = await supabase.from('management_leads').insert(insertPayload);
              sbError = retry.error;
            }

            if (sbError) {
              console.error('Supabase contact lead write error:', sbError.message);
              return res.status(500).json({
                success: false,
                error: `Unable to save enquiry to Supabase: ${sbError.message}`,
              });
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

  return app;
}
