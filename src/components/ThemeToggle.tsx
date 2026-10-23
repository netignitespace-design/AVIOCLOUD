import React from 'react';
import { useTheme } from '../context/ThemeContext';
import { Sun, Moon } from 'lucide-react';

interface ThemeToggleProps {
  className?: string;
  showLabel?: boolean;
}

export function ThemeToggle({ className = '', showLabel = false }: ThemeToggleProps) {
  const { isDark, toggleTheme } = useTheme();

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      className={`inline-flex items-center justify-center gap-2 px-2.5 py-2 rounded-xl border transition-all duration-200 cursor-pointer focus:outline-none focus-visible:ring-2 ${
        isDark
          ? 'bg-[#141414] border-[#303030] text-[#A3A3A3] hover:text-[#F5F5F5] hover:border-[#737373] hover:bg-[#202020] focus-visible:ring-[#F5F5F5]'
          : 'bg-[#FFFFFF] border-[#E2E2E2] text-[#666666] hover:text-[#171717] hover:border-[#858585] hover:bg-[#F1F1F1] focus-visible:ring-[#171717] shadow-xs'
      } ${className}`}
    >
      {isDark ? (
        <Sun className="w-4 h-4 text-[#F5F5F5] transition-transform duration-200" aria-hidden="true" />
      ) : (
        <Moon className="w-4 h-4 text-[#171717] transition-transform duration-200" aria-hidden="true" />
      )}
      {showLabel && (
        <span className="text-xs font-semibold tracking-wide">
          {isDark ? 'Light' : 'Dark'}
        </span>
      )}
    </button>
  );
}
