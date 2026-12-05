import React from 'react';

export const SiteFooter: React.FC = () => {
  return (
    <footer className="mt-20 border-t border-slate-200 bg-slate-50/60 dark:border-slate-800 dark:bg-[#0E1117]">
      <div className="mx-auto flex max-w-5xl flex-col items-start justify-between gap-3 px-4 py-8 text-xs text-slate-500 sm:flex-row sm:items-center sm:px-6 lg:px-10 dark:text-slate-400">
        <div className="flex items-center gap-2.5">
          <span className="font-mono text-sm font-bold tracking-tight text-slate-950 dark:text-white">
            {'{ DEV } _'}
          </span>
          <span aria-hidden="true">·</span>
          <span>AI Tech Stack Advisor</span>
        </div>
        <div>
          Full chat threads stay in localStorage · Submitted queries only (no answers) logged for analysis.
        </div>
      </div>
    </footer>
  );
};
