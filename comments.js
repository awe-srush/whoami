/* Post comments via giscus: stored as GitHub Discussions in awe-srush/whoami,
   commenters sign in with GitHub. Follows the site's light/dark toggle. */
(() => {
  'use strict';

  const slot = document.querySelector('.giscus');
  if (!slot) return;

  const CONFIG = {
    repo: 'awe-srush/whoami',
    repoId: 'R_kgDORLH4Gg',
    category: 'Announcements',
    categoryId: 'DIC_kwDORLH4Gs4DHCwk',
  };

  if (!CONFIG.categoryId) {
    slot.innerHTML = '<p class="no-comments">Comments open soon.</p>';
    return;
  }

  // the custom themes are fetched by giscus from this site, so they only work once it's live
  // on https (srushtichaukhande.dev); locally fall back to giscus' own light/dark
  const live = location.protocol === 'https:';
  const themeUrl = (t) => (live ? new URL(`giscus-${t}.css`, location.href).href : t === 'dark' ? 'dark_dimmed' : 'light');
  const current = () => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');

  // one thread per post whichever address was used: /post, /post.html and /post/ all map to "post"
  const term = location.pathname.replace(/^\/+|\/+$/g, '').replace(/\.html$/, '') || 'home';

  const s = document.createElement('script');
  s.src = 'https://giscus.app/client.js';
  Object.entries({
    'data-repo': CONFIG.repo,
    'data-repo-id': CONFIG.repoId,
    'data-category': CONFIG.category,
    'data-category-id': CONFIG.categoryId,
    'data-mapping': 'specific',
    'data-term': term,
    'data-strict': '1',
    'data-reactions-enabled': '1',
    'data-emit-metadata': '0',
    'data-input-position': 'top',
    'data-theme': themeUrl(current()),
    'data-lang': 'en',
    'data-loading': 'lazy',
  }).forEach(([k, v]) => s.setAttribute(k, v));
  s.crossOrigin = 'anonymous';
  s.async = true;
  slot.appendChild(s);

  new MutationObserver(() => {
    const frame = document.querySelector('iframe.giscus-frame');
    if (frame) frame.contentWindow.postMessage({ giscus: { setConfig: { theme: themeUrl(current()) } } }, 'https://giscus.app');
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
})();
