import React from 'react';
import { ShieldCheck, FileText, PencilLine } from 'lucide-react';
import { formatIntervalLabel, formatZar } from './pricing';
import type { ServicePackageBillingInterval } from '../../portal/types';

interface OrderSummaryPanelProps {
  packageName: string;
  billingInterval: ServicePackageBillingInterval;
  subtotalCents: number;
  vatRate: number;
  vatCents: number;
  totalCents: number;
  invoiceNumber?: string | null;
  customerName?: string;
  customerEmail?: string;
  websiteDomain?: string;
  onEditPackage?: () => void;
  onEditCustomer?: () => void;
}

export function OrderSummaryPanel({
  packageName,
  billingInterval,
  subtotalCents,
  vatRate,
  vatCents,
  totalCents,
  invoiceNumber,
  customerName,
  customerEmail,
  websiteDomain,
  onEditPackage,
  onEditCustomer,
}: OrderSummaryPanelProps) {
  return (
    <aside
      aria-label="Order and billing summary"
      className="checkout-surface-card rounded-2xl p-5 sm:p-6 flex flex-col gap-5"
    >
      <div className="flex items-start justify-between gap-3 pb-4 border-b border-[#DCE3EB] dark:border-[#526984]/30">
        <div>
          <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[#526984] dark:text-[#7F91A8]">
            Order Summary
          </span>
          <h2 className="text-base sm:text-lg font-bold text-[#172438] dark:text-[#F1F4F8] tracking-tight mt-0.5">
            {packageName}
          </h2>
          <p className="text-xs text-[#526984] dark:text-[#AAB7C7] mt-0.5">
            {formatIntervalLabel(billingInterval)} · ZAR
          </p>
        </div>

        {onEditPackage && (
          <button
            type="button"
            onClick={onEditPackage}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#526984] dark:text-[#AAB7C7] hover:text-[#172438] dark:hover:text-[#F1F4F8] transition-colors cursor-pointer py-1 px-2 rounded-lg"
          >
            <PencilLine className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Change</span>
          </button>
        )}
      </div>

      {invoiceNumber && (
        <div className="flex items-center justify-between text-xs py-2 px-3 rounded-xl bg-[#F4F6F9] dark:bg-[#0C1421] border border-[#DCE3EB] dark:border-[#526984]/30">
          <span className="inline-flex items-center gap-1.5 text-[#526984] dark:text-[#AAB7C7]">
            <FileText className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Invoice Ref</span>
          </span>
          <span className="font-mono font-semibold text-[#172438] dark:text-[#F1F4F8] tabular-nums">
            {invoiceNumber}
          </span>
        </div>
      )}

      {(customerName || customerEmail) && (
        <div className="text-xs space-y-1.5 pb-4 border-b border-[#DCE3EB] dark:border-[#526984]/30">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-mono uppercase tracking-wider text-[#7F8DA0] dark:text-[#7F91A8]">
              Billing Contact
            </span>
            {onEditCustomer && (
              <button
                type="button"
                onClick={onEditCustomer}
                className="text-[11px] font-semibold text-[#FF5A1F] hover:underline cursor-pointer"
              >
                Edit
              </button>
            )}
          </div>
          {customerName && (
            <div className="font-semibold text-[#172438] dark:text-[#F1F4F8] truncate">
              {customerName}
            </div>
          )}
          {customerEmail && (
            <div className="font-mono text-[11px] text-[#526984] dark:text-[#AAB7C7] truncate">
              {customerEmail}
            </div>
          )}
          {websiteDomain && (
            <div className="text-[11px] text-[#526984] dark:text-[#AAB7C7] truncate">
              Domain: <span className="font-mono text-[#172438] dark:text-[#F1F4F8]">{websiteDomain}</span>
            </div>
          )}
        </div>
      )}

      <dl className="space-y-2.5 text-xs">
        <div className="flex items-center justify-between text-[#526984] dark:text-[#AAB7C7]">
          <dt>Service fee (excl. VAT)</dt>
          <dd className="font-mono font-medium text-[#172438] dark:text-[#F1F4F8] tabular-nums">
            {formatZar(subtotalCents)}
          </dd>
        </div>
        <div className="flex items-center justify-between text-[#526984] dark:text-[#AAB7C7]">
          <dt>{vatRate > 0 ? `VAT (${vatRate}%)` : 'VAT (0%)'}</dt>
          <dd className="font-mono font-medium text-[#172438] dark:text-[#F1F4F8] tabular-nums">
            {formatZar(vatCents)}
          </dd>
        </div>
        <div className="pt-3 border-t border-[#DCE3EB] dark:border-[#526984]/30 flex items-baseline justify-between">
          <dt className="font-semibold text-sm text-[#172438] dark:text-[#F1F4F8]">
            Total due today
          </dt>
          <dd className="font-mono text-xl font-bold text-[#172438] dark:text-[#F1F4F8] tabular-nums">
            {formatZar(totalCents)}
          </dd>
        </div>
      </dl>

      <div className="rounded-xl border border-[#DCE3EB] dark:border-[#526984]/30 bg-[#F9FAFC] dark:bg-[#0C1421]/90 p-3.5 flex items-start gap-2.5 text-[11px] text-[#526984] dark:text-[#AAB7C7] leading-relaxed">
        <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
        <div>
          <span className="font-semibold text-[#172438] dark:text-[#F1F4F8] block">
            Manual renewal invoicing — no auto-debits
          </span>
          <span>
            Ongoing renewals are issued by invoice with your consent. AVIO CLOUD never stores card numbers or runs automatic recurring charges.
          </span>
        </div>
      </div>
    </aside>
  );
}
