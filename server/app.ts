import express from 'express';
import dotenv from 'dotenv';
import { portalRouter } from './portalRoutes.js';
import { dbManager } from './db.js';
import { getSupabaseAdmin, getSupabaseClient, isSupabaseConfigured } from './supabase.js';

dotenv.config();

export function createExpressApp() {
  const app = express();

  app.use(
    express.json({
      verify: (req: any, _res, buf) => {
        req.rawBody = buf;
      },
    })
  );

  // Mount Client Portal API endpoints
  app.use('/api/portal', portalRouter);

  // Safe system configuration healthcheck (never returns sensitive values)
  app.get('/api/system/status', (_req, res) => {
    return res.status(200).json({
      success: true,
      supabaseConnected: isSupabaseConfigured(),
      timestamp: new Date().toISOString(),
    });
  });

  // API Route: POST /api/management-leads: Public 3-Step Management Funnel Endpoint
  app.post('/api/management-leads', async (req, res) => {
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

      // If Supabase is configured with URL and publishable/anon key, sync lead to Supabase
      if (isSupabaseConfigured()) {
        (async () => {
          try {
            const supabase = getSupabaseAdmin() || getSupabaseClient();
            if (supabase) {
              const { error } = await supabase.from('management_leads').insert({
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
              if (error) {
                console.info('Supabase lead write notice (table check):', error.message);
              }
            }
          } catch (sbErr: any) {
            console.info('Supabase sync skipped:', sbErr.message);
          }
        })();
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

  // API Route: POST /api/contact: Upgraded Dynamic Inquiry Endpoint
  app.post('/api/contact', async (req, res) => {
    try {
      const {
        fullName,
        businessName,
        email,
        phone,
        service,
        websiteType,
        budget,
        timeline,
        currentUrl,
        hasWebsite,
        hostingNeed,
        supportNeed,
        description,
        honeypot
      } = req.body || {};

      // Basic bot spam protection (honeypot field)
      if (honeypot && typeof honeypot === 'string' && honeypot.trim().length > 0) {
        return res.status(400).json({ success: false, error: 'Spam submission detected.' });
      }

      // Required base contact fields
      if (!fullName || typeof fullName !== 'string' || !fullName.trim()) {
        return res.status(400).json({ success: false, error: 'Full name is required.' });
      }

      if (!email || typeof email !== 'string' || !email.includes('@') || !email.includes('.')) {
        return res.status(400).json({ success: false, error: 'A valid email address is required.' });
      }

      if (!phone || typeof phone !== 'string' || !phone.trim()) {
        return res.status(400).json({ success: false, error: 'Phone / WhatsApp number is required.' });
      }

      if (!service || typeof service !== 'string' || !service.trim()) {
        return res.status(400).json({ success: false, error: 'Please select what we can help you with.' });
      }

      // Conditional required description validations
      if (service === 'Build a new website' || service === 'Website Design') {
        if (!description || typeof description !== 'string' || !description.trim()) {
          return res.status(400).json({ success: false, error: 'Project details are required for new website inquiries.' });
        }
      } else if (service === 'Redesign my existing website' || service === 'Redesign') {
        if (!description || typeof description !== 'string' || !description.trim()) {
          return res.status(400).json({ success: false, error: 'Redesign goals are required for website redesign inquiries.' });
        }
      } else if (service === 'Website maintenance and support' || service === 'Maintenance') {
        if (!description || typeof description !== 'string' || !description.trim()) {
          return res.status(400).json({ success: false, error: 'Please describe the support or problem you need help with.' });
        }
      } else if (service === 'Something else' || service === 'Other') {
        if (!description || typeof description !== 'string' || !description.trim()) {
          return res.status(400).json({ success: false, error: 'Please tell us how we can help.' });
        }
      }

      // URL format validation if supplied
      if (currentUrl && typeof currentUrl === 'string' && currentUrl.trim()) {
        const urlStr = currentUrl.trim();
        const urlPattern = /^(https?:\/\/)?([a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}(\/.*)?$/;
        if (!urlPattern.test(urlStr)) {
          return res.status(400).json({ success: false, error: 'Please provide a valid website URL (e.g. https://yourwebsite.com).' });
        }
      }

      const resendApiKey = process.env.RESEND_API_KEY;
      const contactEmail = process.env.CONTACT_EMAIL || 'enquiries@aviocloud.co.za';
      const timestamp = new Date().toISOString();

      if (resendApiKey) {
        let detailsBlock = `AVIO CLOUD Project Inquiry\n----------------------------------------\n`;
        detailsBlock += `Full Name: ${fullName.trim()}\n`;
        detailsBlock += `Email Address: ${email.trim()}\n`;
        detailsBlock += `Phone / WhatsApp: ${phone.trim()}\n`;
        detailsBlock += `Business / Brand: ${businessName?.trim() || 'Not specified'}\n\n`;
        detailsBlock += `Selected Service: ${service.trim()}\n`;
        if (websiteType) detailsBlock += `Website Type: ${websiteType.trim()}\n`;
        if (hasWebsite) detailsBlock += `Has Existing Website: ${hasWebsite}\n`;
        if (currentUrl) detailsBlock += `Website URL: ${currentUrl.trim()}\n`;
        if (hostingNeed) detailsBlock += `Hosting Requirement: ${hostingNeed.trim()}\n`;
        if (supportNeed) detailsBlock += `Support Need: ${supportNeed.trim()}\n`;
        if (budget) detailsBlock += `Estimated Budget: ${budget.trim()}\n`;
        if (timeline) detailsBlock += `Desired Timeline: ${timeline.trim()}\n`;
        detailsBlock += `\nProject / Support Details:\n${description?.trim() || 'None provided'}\n\n`;
        detailsBlock += `Submitted at: ${timestamp}`;

        const emailPayload = {
          from: 'AVIO CLOUD Inquiries <onboarding@resend.dev>',
          to: [contactEmail],
          reply_to: email.trim(),
          subject: `New AVIO CLOUD Inquiry: ${service} - ${fullName.trim()}`,
          text: detailsBlock
        };

        const resendRes = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${resendApiKey}`
          },
          body: JSON.stringify(emailPayload)
        });

        if (!resendRes.ok) {
          const errText = await resendRes.text();
          return res.status(502).json({ success: false, error: 'Email provider delivery error', details: errText });
        }

        return res.status(200).json({
          success: true,
          delivered: true,
          status: 'sent',
          message: 'Your inquiry has been successfully delivered to AVIO CLOUD.'
        });
      }

      // Transparent handling: credentials pending configuration
      return res.status(200).json({
        success: true,
        delivered: false,
        status: 'setup_required',
        message: 'Inquiry details validated. Note: Automated email delivery requires RESEND_API_KEY and CONTACT_EMAIL in environment variables.',
        enquirySummary: {
          fullName: fullName.trim(),
          email: email.trim(),
          phone: phone.trim(),
          businessName: businessName?.trim() || null,
          service: service.trim(),
          websiteType: websiteType?.trim() || null,
          hasWebsite: hasWebsite || null,
          currentUrl: currentUrl?.trim() || null,
          hostingNeed: hostingNeed?.trim() || null,
          supportNeed: supportNeed?.trim() || null,
          budget: budget || null,
          timeline: timeline || null,
          description: description?.trim() || null,
          timestamp
        }
      });
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: err.message || 'Internal server error processing inquiry.'
      });
    }
  });

  return app;
}
