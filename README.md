# AVIO CLOUD — Premium Production Web Application

Professional website for **AVIO CLOUD**, a digital services agency based in South Africa specializing in website design, custom digital development, and managed website hosting.

Designed with an Apple, iStore, and Tesla-inspired digital aesthetic, strict typographic hierarchy, responsive layouts, accessible components, and full production readiness for deployment to **Vercel**.

---

## 1. Project Overview & Business Services

AVIO CLOUD assists companies with modern, performance-oriented digital solutions. All pricing is confirmed in South African Rand (ZAR):

- **Website Design**: From **R9,000 once-off**. Tailored responsive websites, redesigns, and landing pages.
- **Custom Development**: From **R15,000 once-off**. Purpose-built portals, dashboards, workflow automations, and web applications (accessible via `/website-design#custom-development`).
- **Managed Hosting Essential**: **R200/month**. Reliable hosting environment maintenance, SSL support, and agreed backup arrangements.
- **Managed Hosting Plus**: **R500/month**. Managed hosting combined with content assistance, text refinement, and promotional copy support.
- **Website Migration**: Technical review and structured onboarding for existing websites built elsewhere.

---

## 2. Technology Stack

- **Framework**: React 19 SPA with Vite 8
- **Styling**: Tailwind CSS v4 with custom brand tokens (Obsidian `#101216`, Cloud White `#F5F6F8`, Electric Blue `#365CFF`, Slate `#242833`)
- **Icons**: Lucide React
- **Typography**: Plus Jakarta Sans (Headings & Body), JetBrains Mono (Data & Tabular Numerals)
- **Routing**: Client-side history router with pushState, popstate, query parameter parsing, and smooth hash anchor scrolling
- **Backend API**:
  - Express full-stack handler in `server.ts`
  - Vercel Serverless Function in `api/contact.ts`
- **Validation**: Client & server-side form validation with duplicate prevention

---

## 3. Sitemap & Page Structure

| Route | Page / Section | Description |
|---|---|---|
| `/` | Home | Hero with cinematic monolith rendering, 3 core services, concept showcases, approach, pricing, hosting spotlight, FAQs, CTA |
| `/website-design` | Website Design | Deliverables, 5-stage process, work showcase, and **Custom Development** section (`#custom-development`) |
| `/managed-hosting` | Managed Hosting | Essential (R200/mo) vs Plus (R500/mo) cards, feature comparison table, 5-step migration process, FAQs |
| `/work` | Our Work | Category-filtered concept showcase (Business Websites, Custom Development, Landing Pages, Redesigns) |
| `/contact` | Contact | Lead capture form supporting URL parameters (`?service=custom-development`, `?service=hosting-essential`, `?service=hosting-plus`, `?service=website-migration`) |
| `/privacy-policy` | Privacy Policy | Honest data handling policy with clearly flagged business placeholders for future registration details |
| `/terms` | Terms & Conditions | Scope of digital services, hosting conditions, IP, and South African jurisdiction |

*Note: In accordance with brand specifications, **Home** is not an item in the navigation bar; the AVIO CLOUD logo links directly to `/` across desktop, mobile, and footer.*

---

## 4. Local Installation & Development

### Prerequisites
- Node.js (version 20 or higher recommended)
- npm, pnpm, or yarn

### Installation
```bash
# Clone the repository
git clone https://github.com/your-org/avio-cloud.git
cd avio-cloud

# Install dependencies
npm install
```

### Development Server
```bash
# Start Vite development server (port 3000)
npm run dev
```
Open your browser at `http://localhost:3000`.

### Full-Stack Express Server (Alternative)
```bash
# Run server.ts with tsx (Express + Vite middleware)
npm run start
```

---

## 5. Type Checking & Production Build

```bash
# Run TypeScript type check
npm run typecheck

# Run linter
npm run lint

# Build production assets for deployment
npm run build
```
The compiled static assets will be output to the `dist/` directory.

---

## 6. Environment Variables Configuration

Copy `.env.example` to `.env`:
```bash
cp .env.example .env
```

| Variable | Description | Required | Default |
|---|---|---|---|
| `PORT` | Local or container server port | No | `3000` |
| `APP_URL` | Canonical production URL | Recommended | `https://aviocloud.co.za` |
| `CONTACT_EMAIL` | Email address receiving contact form leads | Recommended | `enquiries@aviocloud.co.za` |
| `RESEND_API_KEY` | Resend API key for automatic email delivery | Optional | Unset |

---

## 7. Contact Form & Email Provider Setup

The contact form in `/contact` submits to `/api/contact`. It handles submission states with integrity:

1. **When `RESEND_API_KEY` is configured in environment variables:**
   - Inbound enquiries are dispatched via Resend to `CONTACT_EMAIL`.
   - The user sees a verified delivery confirmation.
2. **When `RESEND_API_KEY` is not yet configured:**
   - The form validates all required fields, valid email format, and description length.
   - It displays an honest environment status explaining that automated email credentials are not yet configured.
   - It provides a one-click **"Copy Formatted Details"** button and an **"Open in Mail Client"** link pre-filled with the exact enquiry subject and message.
   - It **never falsely reports delivery** if no provider is present.

---

## 8. Vercel Deployment Instructions

This repository is pre-configured with `vercel.json` for seamless deployment to Vercel.

### Option A: Deploy via Vercel Dashboard (Recommended)
1. Push your repository to GitHub, GitLab, or Bitbucket.
2. Log in to [vercel.com](https://vercel.com) and click **"Add New Project"**.
3. Import your repository.
4. Verify the build settings:
   - **Framework Preset**: `Vite`
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
   - **Install Command**: `npm install`
5. Under **Environment Variables**, add:
   - `CONTACT_EMAIL`: `your-email@yourdomain.co.za`
   - `RESEND_API_KEY`: `re_your_api_key_here` (optional, for automated lead emails)
6. Click **Deploy**.

### Custom Domain Configuration on Vercel
1. In the Vercel project dashboard, navigate to **Settings > Domains**.
2. Enter your custom domain (e.g., `aviocloud.co.za` or `www.aviocloud.co.za`).
3. Follow the DNS instructions to add the required `CNAME` and `A` records with your DNS provider.
4. Vercel will automatically provision and renew an SSL/TLS certificate.

---

## 9. Verification & Quality Checklist

- [x] **Brand consistency**: AVIO CLOUD across all pages, metadata, header, footer, and documentation.
- [x] **No Home link in navigation**: AVIO CLOUD logo links to `/`.
- [x] **No separate About page**: Replaced by Section 4 "The AVIO Ethos" on the homepage.
- [x] **Custom Development**: Dedicated anchor section at `/website-design#custom-development`.
- [x] **Pricing Accuracy**: Confirmed ZAR prices (R9,000, R15,000, R200/mo, R500/mo) throughout.
- [x] **Portfolio Integrity**: Clearly labelled "Concept Project" on all showcases; no fabricated metrics.
- [x] **Query Parameter Pre-selection**: `/contact?service=custom-development`, etc., preselects dropdown smoothly.
- [x] **No Placeholder Contact Info**: No fake phone numbers, fake street addresses, or fake testimonials.
- [x] **Accessibility**: WCAG AA contrast, keyboard visible focus, semantic tags, mobile menu escape handling.
- [x] **Vercel Routing**: `vercel.json` configured with SPA rewrites to eliminate 404s on direct URL refreshes.
