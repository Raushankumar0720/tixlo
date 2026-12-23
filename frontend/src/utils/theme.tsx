import { ReactNode, useEffect } from 'react';

export function ThemeProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    try {
      localStorage.removeItem('tf_theme');
      localStorage.removeItem('tixlo_theme');
    } catch {
      // ignore storage errors
    }
  }, []);
  return <>{children}</>;
}

export function useTheme() {
  useEffect(() => {
    try {
      localStorage.removeItem('tf_theme');
      localStorage.removeItem('tixlo_theme');
    } catch {
      // ignore storage errors
    }
  }, []);

  return {
    theme: 'dark' as const,
    resolvedTheme: 'dark' as const,
    setTheme: () => {},
  };
}

export function ThemeToggle(_props: { compact?: boolean }) {
  return null;
}
