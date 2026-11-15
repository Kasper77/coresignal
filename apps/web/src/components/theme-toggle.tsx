'use client';

import { useEffect } from 'react';

export default function ThemeToggle() {
  useEffect(() => {
    const saved = window.localStorage.getItem('coresignal-theme');
    document.documentElement.dataset.theme =
      saved === 'dark' ? 'dark' : 'light';
  }, []);

  function toggleTheme() {
    const current = document.documentElement.dataset.theme;
    const next = current === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    window.localStorage.setItem('coresignal-theme', next);
  }

  return (
    <button
      className="theme-toggle"
      type="button"
      onClick={toggleTheme}
      aria-label="Toggle dark theme"
      title="Toggle dark theme"
    >
      ◐ Theme
    </button>
  );
}
