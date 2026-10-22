import React from 'react';
import { useTheme } from '../context/ThemeContext';
import { Sun, Moon } from 'lucide-react';

interface ThemeToggleProps {
  className?: string;
}

export function ThemeToggle({ className = '' }: ThemeToggleProps) {
  const { isDark, toggleTheme } = useTheme();

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      className={`inline-flex items-center justify-center w-8 h-8 rounded-lg border transition-all duration-200 focus:outline-none focus-visible:ring-2 ${
        isDark
          ? 'bg-[#1C1C1F] border-[#2E2E33] text-[#A1A1AA] hover:text-[#FFFFFF] hover:border-[#404046] focus-visible:ring-[#FFFFFF]'
          : 'bg-[#FFFFFF] border-[#E4E4E7] text-[#71717A] hover:text-[#18181B] hover:border-[#D4D4D8] focus-visible:ring-[#18181B]'
      } ${className}`}
    >
      {isDark ? (
        <Sun className="w-4 h-4 text-[#F4F4F5]" aria-hidden="true" />
      ) : (
        <Moon className="w-4 h-4 text-[#18181B]" aria-hidden="true" />
      )}
    </button>
  );
}
