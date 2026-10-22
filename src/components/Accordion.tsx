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
            className="border border-[#262626] rounded-2xl bg-[#171717] hover:bg-[#1C1C1C] hover:border-[#404040] transition-colors overflow-hidden"
          >
            <h3>
              <button
                type="button"
                id={headingId}
                aria-expanded={isOpen}
                aria-controls={contentId}
                onClick={() => toggle(item.id)}
                className="w-full py-5 px-6 sm:px-7 flex items-center justify-between gap-4 text-left font-medium text-[#FFFFFF] focus-visible:ring-2 focus-visible:ring-[#FFFFFF] focus-visible:outline-none"
              >
                <span className="text-base sm:text-lg leading-snug">{item.question}</span>
                <span
                  className={`p-1.5 rounded-md bg-[#262626] text-[#A3A3A3] transition-transform duration-200 shrink-0 ${
                    isOpen ? 'rotate-180 text-[#FFFFFF]' : ''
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
                className="px-6 sm:px-7 pb-6 pt-1 text-sm sm:text-base leading-relaxed text-[#8E8E8E] border-t border-[#262626] mt-1"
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
