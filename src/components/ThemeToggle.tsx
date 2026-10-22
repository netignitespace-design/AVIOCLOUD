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
          ? 'bg-[#141414] border-[#2E2E33] text-[#A1A1AA] hover:text-[#FFFFFF] hover:border-[#404046] hover:bg-[#1C1C1F] focus-visible:ring-[#FFFFFF]'
          : 'bg-[#FFFFFF] border-[#E4E4E7] text-[#525252] hover:text-[#0A0A0A] hover:border-[#D4D4D8] hover:bg-[#F5F5F5] focus-visible:ring-[#0A0A0A] shadow-xs'
      } ${className}`}
    >
      {isDark ? (
        <Sun className="w-4 h-4 text-[#F4F4F5] transition-transform duration-200" aria-hidden="true" />
      ) : (
        <Moon className="w-4 h-4 text-[#0A0A0A] transition-transform duration-200" aria-hidden="true" />
      )}
      {showLabel && (
        <span className="text-xs font-semibold tracking-wide">
          {isDark ? 'Light' : 'Dark'}
        </span>
      )}
    </button>
  );
}
