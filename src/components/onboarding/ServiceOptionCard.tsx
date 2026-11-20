import React from 'react';
import { Check } from 'lucide-react';

interface ServiceOptionCardProps {
  title: string;
  description: string;
  priceDisplay: string;
  priceCaption?: string;
  selected: boolean;
  onSelect: () => void;
  eyebrow?: string;
  features?: string[];
  icon?: React.ComponentType<{ className?: string }>;
  highlighted?: boolean;
}

export function ServiceOptionCard({
  title,
  description,
  priceDisplay,
  priceCaption,
  selected,
  onSelect,
  eyebrow,
  features,
  icon: Icon,
  highlighted = false,
}: ServiceOptionCardProps) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={`w-full text-left rounded-2xl border p-4 sm:p-5 transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF5A1F] ${
        selected
          ? 'border-[#FF5A1F] bg-[#FFF8F5] dark:bg-[#172438] shadow-sm ring-1 ring-[#FF5A1F]/30'
          : highlighted
            ? 'border-[#DCE3EB] dark:border-[#526984]/55 bg-[#FFFFFF] dark:bg-[#141E30] hover:border-[#FF5A1F]/70'
            : 'border-[#DCE3EB] dark:border-[#526984]/35 bg-[#FFFFFF] dark:bg-[#0C1421]/80 hover:border-[#526984]/60'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          {Icon && (
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border transition-colors ${
                selected
                  ? 'bg-[#FF5A1F]/12 border-[#FF5A1F]/30 text-[#C83B0B] dark:text-[#FF7A47]'
                  : 'bg-[#F4F6F9] dark:bg-[#1B2A40] border-[#DCE3EB] dark:border-[#526984]/40 text-[#526984] dark:text-[#AAB7C7]'
              }`}
            >
              <Icon className="w-4 h-4" aria-hidden="true" />
            </div>
          )}

          <div className="min-w-0">
            {eyebrow && (
              <span className="text-[10px] font-mono font-semibold uppercase tracking-wider text-[#526984] dark:text-[#7F91A8] block mb-0.5">
                {eyebrow}
              </span>
            )}
            <div className="text-sm sm:text-base font-bold text-[#172438] dark:text-[#F1F4F8] tracking-tight">
              {title}
            </div>
            <p className="text-xs text-[#526984] dark:text-[#AAB7C7] mt-1 leading-relaxed">
              {description}
            </p>
          </div>
        </div>

        <div className="text-right shrink-0 pl-2">
          <div className="font-mono font-bold text-xs sm:text-sm text-[#172438] dark:text-[#F1F4F8] tabular-nums">
            {priceDisplay}
          </div>
          {priceCaption && (
            <div className="text-[11px] text-[#7F8DA0] dark:text-[#7F91A8] tabular-nums mt-0.5">
              {priceCaption}
            </div>
          )}
        </div>
      </div>

      {selected && features && features.length > 0 && (
        <div className="mt-3.5 pt-3 border-t border-[#DCE3EB] dark:border-[#526984]/30 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
          {features.slice(0, 4).map((feature) => (
            <div
              key={feature}
              className="flex items-start gap-2 text-[11px] text-[#526984] dark:text-[#AAB7C7]"
            >
              <Check
                className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>{feature}</span>
            </div>
          ))}
        </div>
      )}
    </button>
  );
}
