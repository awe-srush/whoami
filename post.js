/* Post pages: the pinned contents rail. Marks the section being read and fills in
   the read time; the expand-on-hover effect is pure CSS. Also the copy buttons on code. */
(() => {
  'use strict';

  const links = [...document.querySelectorAll('.toc-link[data-section]')];
  const head = document.querySelector('.toc-head');
  const prose = document.querySelector('.prose');

  const time = document.querySelector('.toc-time');
  if (time && prose) {
    const words = prose.textContent.trim().split(/\s+/).length;
    time.textContent = `${Math.max(1, Math.round(words / 230))} min read`;
  }

  // a copy button on every code window
  document.querySelectorAll('.term').forEach((win) => {
    const bar = win.querySelector('figcaption'), code = win.querySelector('code');
    if (!bar || !code || !navigator.clipboard) return;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'term-copy';
    b.textContent = 'copy';
    b.addEventListener('click', () => navigator.clipboard.writeText(code.textContent).then(() => {
      b.textContent = 'copied';
      setTimeout(() => { b.textContent = 'copy'; }, 1500);
    }));
    bar.appendChild(b);
  });

  const sections = links.map((a) => document.getElementById(a.dataset.section)).filter(Boolean);
  if (!sections.length) return;

  let queued = false;
  function update() {
    queued = false;
    let current = -1;
    sections.forEach((s, i) => { if (s.getBoundingClientRect().top <= innerHeight * 0.3) current = i; });
    links.forEach((a, i) => a.classList.toggle('active', i === current));
    if (head) head.classList.toggle('active', current === -1);
  }
  const onScroll = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll);
  update();
})();
