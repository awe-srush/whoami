/* Light/dark theme. Loaded in <head> so the page never flashes the wrong colours.
   Every page opens in its own default: dark where <html data-default-theme="dark">
   (the Writing page and posts), light everywhere else (the home page). The toggle
   switches the page you're on; nothing is remembered between pages or visits. */
(() => {
  'use strict';
  const root = document.documentElement;

  const apply = (theme) => {
    root.dataset.theme = theme;
    document.querySelectorAll('.theme-toggle').forEach((b) => {
      b.setAttribute('aria-pressed', String(theme === 'dark'));
      b.setAttribute('aria-label', theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
    });
  };

  apply(root.dataset.defaultTheme || 'light');

  document.addEventListener('DOMContentLoaded', () => {
    apply(root.dataset.theme);
    document.addEventListener('click', (e) => {
      if (!e.target.closest('.theme-toggle')) return;
      apply(root.dataset.theme === 'dark' ? 'light' : 'dark');
    });
  });
})();
