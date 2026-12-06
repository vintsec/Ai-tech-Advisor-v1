import { useEffect, useState } from 'react';
import { TopHeader } from './components/TopHeader';
import { SiteFooter } from './components/SiteFooter';
import { TechAdvisorPage } from './pages/TechAdvisorPage';
import { QueryAnalyticsModal } from './components/QueryAnalyticsModal';
import { ErrorBoundary } from './components/ErrorBoundary';

const DARK_STORAGE_KEY = 'dev_pref_dark_mode';
const A11Y_STORAGE_KEY = 'dev_pref_a11y_mode';

export default function App() {
  // Crisp light mode by default (Dark mode: Off)
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(DARK_STORAGE_KEY);
      if (saved !== null) {
        return saved === 'true';
      }
      return true; // Dark mode enabled by default for first-time visitors
    } catch {
      return true;
    }
  });

  const [a11yMode, setA11yMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem(A11Y_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const [analyticsOpen, setAnalyticsOpen] = useState<boolean>(false);

  // Apply Dark Mode class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      localStorage.setItem(DARK_STORAGE_KEY, String(darkMode));
    } catch {
      // ignore
    }
  }, [darkMode]);

  // Apply Accessibility Mode class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('a11y-mode', a11yMode);
    try {
      localStorage.setItem(A11Y_STORAGE_KEY, String(a11yMode));
    } catch {
      // ignore
    }
  }, [a11yMode]);

  return (
    <ErrorBoundary>
      <div className="flex min-h-screen flex-col bg-white text-slate-900 dark:bg-[#0B0D12] dark:text-slate-100">
        <TopHeader
          darkMode={darkMode}
          onToggleDarkMode={() => setDarkMode((prev) => !prev)}
          a11yMode={a11yMode}
          onToggleA11yMode={() => setA11yMode((prev) => !prev)}
          onOpenAnalytics={() => setAnalyticsOpen(true)}
        />

        <main className="flex-1">
          <TechAdvisorPage />
        </main>

        <SiteFooter />

        <QueryAnalyticsModal
          open={analyticsOpen}
          onClose={() => setAnalyticsOpen(false)}
        />
      </div>
    </ErrorBoundary>
  );
}
