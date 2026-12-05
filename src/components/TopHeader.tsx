import React from 'react';
import { BarChart3, Eye, Moon, Sun } from 'lucide-react';

interface TopHeaderProps {
  darkMode: boolean;
  onToggleDarkMode: () => void;
  a11yMode: boolean;
  onToggleA11yMode: () => void;
  onOpenAnalytics: () => void;
}

export const TopHeader: React.FC<TopHeaderProps> = ({
  darkMode,
  onToggleDarkMode,
  a11yMode,
  onToggleA11yMode,
  onOpenAnalytics,
}) => {
  return (
    <header className="sticky top-0 z-40 h-14 w-full border-b border-slate-200 bg-white/95 backdrop-blur-sm dark:border-slate-800 dark:bg-[#0B0D12]/95">
      <div className="mx-auto flex h-full max-w-5xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-10">
        {/* Left: Monospace Brand Title */}
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className="font-mono text-[15px] font-bold tracking-tight text-slate-950 transition-opacity hover:opacity-80 whitespace-nowrap shrink-0 dark:text-white"
        >
          {'{ DEV } _'}
        </button>

        {/* Right: Query Log, Accessibility & Dark/Light Theme Toggles */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenAnalytics}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 px-2.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-950 whitespace-nowrap shrink-0 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
            title="View stored user queries for analysis (Admin)"
          >
            <BarChart3 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Query Log</span>
          </button>

          <button
            type="button"
            onClick={onToggleA11yMode}
            aria-pressed={a11yMode}
            className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              a11yMode
                ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-950/50 dark:text-blue-300'
                : 'border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-950 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
            }`}
            title={a11yMode ? 'Disable larger text & high-contrast focus' : 'Enable larger text & high-contrast focus'}
          >
            <Eye className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Accessibility</span>
          </button>

          <button
            type="button"
            onClick={onToggleDarkMode}
            aria-pressed={darkMode}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 px-2.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-950 whitespace-nowrap shrink-0 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
            aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            title={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {darkMode ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{darkMode ? 'Light' : 'Dark'}</span>
          </button>
        </div>
      </div>
    </header>
  );
};
