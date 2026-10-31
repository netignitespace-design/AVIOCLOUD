# Management Pricing Annual Billing Toggle & 20% Discount

Add an accessible, segmented Monthly vs. Yearly pricing toggle positioned above the three management tiers on `/managed-hosting`. When switched to Yearly, plans dynamically update to show discounted effective monthly rates (20% off) accompanied by clear total annual billing notes.

## User Review & Critical Decisions

> [!IMPORTANT]
> The following requirements have been confirmed based on your selections:
> - **Display Format**: When Yearly is toggled, cards will display the **effective monthly rate** (e.g., R160/mo, R800/mo, R4,000/mo) with a clear secondary note showing total annual billing (`Billed annually at R1,920/yr`, `Save 20%`).
> - **Onboarding Modal Flow**: Standard monthly pricing is preserved as the default in the enquiry modal, allowing clients to confirm or adjust their preferred billing terms during onboarding.

---

### 1. Overview & Core Concept

- **What It Does**: Introduces a polished, segmented switch (`Monthly` | `Yearly (Save 20%)`) above the 3 management cards on `/managed-hosting`. Switching between modes updates rates smoothly with no page reload.
- **Target Audience**: South African businesses seeking predictable ongoing technical maintenance, with an incentive to commit annually for a 20% cost savings.
- **Key Value**: Clear transparency between flexible month-to-month contracts and discounted annual agreements.

---

### 2. User Experience & Visual Design

#### Key User Flow
1. Visitor navigates to `/managed-hosting#pricing` or scrolls to the pricing section.
2. Above the 3 cards, an interactive segmented control is visible with two states: `Monthly` (default) and `Yearly · Save 20%`.
3. Clicking `Yearly` instantly updates:
   - **Plan 1 (Managed Hosting)**: `R200 / month` $\rightarrow$ `R160 / month` (`Billed annually at R1,920 / yr · Save R480`).
   - **Plan 2 (Website Care)**: `R1,000 / month` $\rightarrow$ `R800 / month` (`Billed annually at R9,600 / yr · Save R2,400`).
   - **Plan 3 (Systems Management)**: `R5,000 / month` $\rightarrow$ `R4,000 / month` (`Billed annually from R48,000 / yr · Save R12,000`).
4. Clicking `Monthly` returns all numbers and subtext to standard month-to-month billing.
5. Smooth numeric transition with `tabular-nums` prevents visual layout shifts or jumpiness.

#### Visual Hierarchy & Styling
- **Segmented Control Pattern**: Crafted using clean unboxed discipline from the design constitution—a high-contrast container (`bg-[#F1F5F9] dark:bg-[#1A1A1A]`) with an active segment pill (`bg-white dark:bg-[#262626] text-[#171717] dark:text-[#F5F5F5] shadow-xs`).
- **Discount Callout**: A subtle `Save 20%` text badge integrated directly into the `Yearly` button tab in emerald typography (`text-emerald-600 dark:text-emerald-400 font-semibold`).
- **Typography & Accessibility**: Full keyboard navigation support (`tabIndex`, `Enter`/`Space` activation), `aria-pressed` or `role="radiogroup"` accessibility semantics, and WCAG AA contrast compliance in both light and dark themes.

---

### 3. Key Product Decisions & Trade-Offs

- **Decision 1: Effective Monthly Rate with Annual Total Subtext**
  - *Chosen Approach*: Show `R160 / month` in large typography and `R1,920 billed annually` directly below.
  - *Why*: Industry standard across modern SaaS and agency tiers (Stripe, Vercel, Linear). Allows visitors to directly compare monthly value proposition while remaining 100% transparent about the upfront annual invoice total.
  - *Alternatives Considered*: Showing only `R1,920 / year` upfront makes tier-to-tier comparison harder for visitors accustomed to monthly budgeting.

- **Decision 2: Client-Side State with Zero Layout Shift**
  - *Chosen Approach*: React `useState<'monthly' | 'yearly'>('monthly')` local to `ManagedHostingPage.tsx`.
  - *Why*: Instantaneous zero-latency switching with zero network roundtrips.

---

### 4. Technical Architecture & Component Structure

```
┌─────────────────────────────────────────────────────────────┐
│                    ManagedHostingPage                       │
│                                                             │
│   [ Section Header: Transparent, Fixed-Scope Management ]   │
│                                                             │
│   ┌─────────────────────────────────────────────────────┐   │
│   │           BillingToggle (Segmented Control)         │   │
│   │   [ Monthly ]  │  [ Yearly · Save 20% (Active) ]     │   │
│   └─────────────────────────────────────────────────────┘   │
│                                                             │
│   ┌──────────────────┐ ┌──────────────────┐ ┌─────────────┐ │
│   │ Managed Hosting  │ │   Website Care   │ │   Systems   │ │
│   │                  │ │   (Featured)     │ │ Management  │ │
│   │ R160 / mo        │ │ R800 / mo        │ │ R4,000 / mo │ │
│   │ R1,920/yr billed │ │ R9,600/yr billed │ │ R48k/yr bld │ │
│   └──────────────────┘ └──────────────────┘ └─────────────┘ │
└─────────────────────────────────────────────────────────────┘
```

#### Calculated Pricing Matrix

| Plan Name | Monthly Rate | Yearly Effective Monthly | Total Annual Investment | Annual Savings (20%) |
| :--- | :--- | :--- | :--- | :--- |
| **Managed Hosting** | R200 / month | **R160 / month** | R1,920 / year | R480 saved |
| **Website Care** | R1,000 / month | **R800 / month** | R9,600 / year | R2,400 saved |
| **Systems Management** | R5,000 / month | **R4,000 / month** | R48,000 / year | R12,000 saved |

---

### 5. Verification & Testing Steps

1. Verify toggle renders cleanly centered above the three pricing cards in both desktop and mobile viewports.
2. Confirm switching between `Monthly` and `Yearly` instantly toggles all three cards between standard and discounted pricing.
3. Validate light and dark mode styling to ensure sharp contrast, legible text, and zero layout shift.
4. Test clicking all three CTA buttons to ensure the onboarding enquiry modal continues to open reliably.
5. Run `compile_applet` and check linting to ensure zero TypeScript errors or regressions.
