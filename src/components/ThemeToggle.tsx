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
      className={`inline-flex items-center justify-center gap-2 px-3 py-2 rounded-full border transition-all duration-200 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5A1F] focus-visible:ring-offset-2 ${
        isDark
          ? 'bg-[#141E30] border-[#526984]/40 text-[#AAB7C7] hover:text-[#F1F4F8] hover:border-[#FF5A1F] hover:bg-[#1B2A40] shadow-xs'
          : 'bg-[#FFFFFF] border-[#DCE3EB] text-[#526984] hover:text-[#172438] hover:border-[#FF5A1F] hover:bg-[#EDF1F5] shadow-xs'
      } ${className}`}
    >
      {isDark ? (
        <Sun className="w-4 h-4 text-[#F1F4F8] transition-transform duration-200" aria-hidden="true" />
      ) : (
        <Moon className="w-4 h-4 text-[#172438] transition-transform duration-200" aria-hidden="true" />
      )}
      {showLabel && (
        <span className="text-xs font-semibold tracking-wide">
          {isDark ? 'Light' : 'Dark'}
        </span>
      )}
    </button>
  );
}
