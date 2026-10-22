import express from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { portalRouter } from './server/portalRoutes.js';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function startServer() {
  const app = express();
  const PORT = parseInt(process.env.PORT || '3000', 10);

  app.use(
    express.json({
      verify: (req: any, _res, buf) => {
        req.rawBody = buf;
      },
    })
  );

  // Mount Client Portal API endpoints
  app.use('/api/portal', portalRouter);

  // API Route: POST /api/contact
  // API Route: POST /api/contact — Upgraded Dynamic Inquiry Endpoint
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


  if (process.env.NODE_ENV === 'production') {
    app.use(express.static(path.join(__dirname, 'dist')));
    app.get('*', (req, res) => {
      res.sendFile(path.join(__dirname, 'dist', 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AVIO CLOUD server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
