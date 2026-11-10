import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { FAQItem } from '../types';

interface AccordionProps {
  items: FAQItem[];
  allowMultiple?: boolean;
}

export function Accordion({ items, allowMultiple = false }: AccordionProps) {
  const [openIds, setOpenIds] = useState<string[]>([]);

  const toggle = (id: string) => {
    if (allowMultiple) {
      setOpenIds(prev =>
        prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
      );
    } else {
      setOpenIds(prev => (prev.includes(id) ? [] : [id]));
    }
  };

  return (
    <div className="flex flex-col gap-3">
      {items.map((item) => {
        const isOpen = openIds.includes(item.id);
        const headingId = `faq-heading-${item.id}`;
        const contentId = `faq-content-${item.id}`;

        return (
          <div
            key={item.id}
            className="border border-[#D6DEE8] dark:border-[#526984]/35 rounded-2xl bg-[#FFFFFF] dark:bg-[#1B2A40] hover:border-[#35577D] dark:hover:border-[#35577D] transition-colors overflow-hidden shadow-xs"
          >
            <h3>
              <button
                type="button"
                id={headingId}
                aria-expanded={isOpen}
                aria-controls={contentId}
                onClick={() => toggle(item.id)}
                className="w-full py-5 px-6 sm:px-7 flex items-center justify-between gap-4 text-left font-medium text-[#172438] dark:text-[#F1F4F8] focus-visible:ring-2 focus-visible:ring-[#35577D] focus-visible:outline-none cursor-pointer"
              >
                <span className="text-base sm:text-lg leading-snug font-semibold">{item.question}</span>
                <span
                  className={`p-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#141E30] text-[#526174] dark:text-[#AAB7C7] transition-transform duration-200 shrink-0 ${
                    isOpen ? 'rotate-180 text-[#35577D] dark:text-[#F1F4F8]' : ''
                  }`}
                  aria-hidden="true"
                >
                  <ChevronDown className="w-4 h-4" />
                </span>
              </button>
            </h3>
            {isOpen && (
              <div
                id={contentId}
                role="region"
                aria-labelledby={headingId}
                className="px-6 sm:px-7 pb-6 pt-2 text-sm sm:text-base leading-relaxed text-[#526174] dark:text-[#AAB7C7] border-t border-[#D6DEE8]/70 dark:border-[#526984]/30"
              >
                <p>{item.answer}</p>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
