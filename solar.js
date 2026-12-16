/* Writing page backdrop: the solar system, drawn once and left still.
   Light theme: faint pencil lines on the brown paper. Dark theme: starry space,
   planets in colour. Drawn at the screen's own resolution so every line is sharp. */
(() => {
  'use strict';

  const canvas = document.getElementById('solar');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const root = document.documentElement;

  const TILT = -0.16;     // the plane of the orbits, seen at a slant
  const SQUASH = 0.4;

  // a: orbit as a share of the outermost, at: where it sits (radians), r: radius in px
  const PLANETS = [
    { a: 0.15, at: 2.2, r: 4, color: '#9C9389' },                   // Mercury
    { a: 0.22, at: 1.6, r: 6.5, color: '#D9AE62' },                 // Venus
    { a: 0.30, at: 1.55, r: 7, color: '#5B86C2', moon: true },       // Earth
    { a: 0.38, at: 2.0, r: 5, color: '#C0603F' },                   // Mars
    { a: 0.53, at: 2.5, r: 14, color: '#C9A27A', bands: true },     // Jupiter
    { a: 0.67, at: 3.6, r: 11, color: '#DDBF7C', ring: true },      // Saturn
    { a: 0.82, at: 2.15, r: 8.5, color: '#86C3C9' },                 // Uranus
    { a: 0.96, at: 3.3, r: 8, color: '#5671C4' },                   // Neptune
  ];

  const hash = (n) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
  const isDark = () => root.dataset.theme === 'dark';

  function draw() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const W = innerWidth, H = innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const dark = isDark();
    const ink = dark ? '237, 230, 216' : '74, 58, 40';
    // the sun sits up in the top right corner so the orbits sweep across the page beside the bookcase
    const cx = W * 0.86, cy = H * 0.16;
    const R = Math.max(W * 0.95, H * 1.25);
    const at = (a, t) => {
      const x = Math.cos(t) * a, y = Math.sin(t) * a * SQUASH;
      return [cx + x * Math.cos(TILT) - y * Math.sin(TILT), cy + x * Math.sin(TILT) + y * Math.cos(TILT)];
    };

    // stars: a light dusting on paper, a proper sky at night
    const count = Math.round((W * H) / (dark ? 2200 : 9000));
    for (let k = 0; k < count; k++) {
      const x = hash(k * 3.1) * W, y = hash(k * 7.7) * H, s = hash(k * 1.9);
      ctx.fillStyle = `rgba(${ink}, ${dark ? 0.25 + s * 0.55 : 0.12 + s * 0.12})`;
      const size = s > 0.93 ? 2 : 1;
      ctx.fillRect(Math.round(x), Math.round(y), size, size);
      if (s > 0.97) {   // the odd bright one gets a little cross
        ctx.fillRect(Math.round(x) - 3, Math.round(y), 2, 1);
        ctx.fillRect(Math.round(x) + 3, Math.round(y), 2, 1);
        ctx.fillRect(Math.round(x), Math.round(y) - 3, 1, 2);
        ctx.fillRect(Math.round(x), Math.round(y) + 3, 1, 2);
      }
    }

    // orbits: one clean hairline each, the outer two dashed
    ctx.lineWidth = 1;
    PLANETS.forEach((p, i) => {
      ctx.strokeStyle = `rgba(${ink}, ${dark ? 0.16 : 0.2})`;
      ctx.setLineDash(i >= 6 ? [3, 6] : []);
      ctx.beginPath();
      ctx.ellipse(cx, cy, p.a * R, p.a * R * SQUASH, TILT, 0, Math.PI * 2);
      ctx.stroke();
    });
    ctx.setLineDash([]);

    // the sun
    if (dark) {
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 60);
      g.addColorStop(0, 'rgba(244, 197, 110, 0.55)');
      g.addColorStop(0.3, 'rgba(244, 197, 110, 0.25)');
      g.addColorStop(1, 'rgba(244, 197, 110, 0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(cx, cy, 60, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = dark ? 'rgba(244, 197, 110, 0.7)' : `rgba(${ink}, 0.22)`;
    ctx.fillStyle = dark ? 'rgba(244, 197, 110, 0.35)' : 'rgba(244, 197, 110, 0.18)';
    ctx.beginPath(); ctx.arc(cx, cy, 22, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath();
    for (let k = 0; k < 12; k++) {
      const t = (k / 12) * Math.PI * 2 + 0.2, d = k % 2 ? 9 : 14;
      ctx.moveTo(cx + Math.cos(t) * 30, cy + Math.sin(t) * 30);
      ctx.lineTo(cx + Math.cos(t) * (30 + d), cy + Math.sin(t) * (30 + d));
    }
    ctx.stroke();

    // planets
    PLANETS.forEach((p) => {
      const [x, y] = at(p.a * R, p.at);
      ctx.globalAlpha = dark ? 0.85 : 0.55;
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(x, y, p.r, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = `rgba(${ink}, ${dark ? 0.35 : 0.32})`;
      ctx.stroke();

      if (p.bands) {
        ctx.strokeStyle = `rgba(${dark ? '60, 40, 25' : ink}, 0.25)`;
        ctx.beginPath();
        ctx.moveTo(x - p.r * 0.9, y - 3); ctx.lineTo(x + p.r * 0.9, y - 3);
        ctx.moveTo(x - p.r * 0.8, y + 4); ctx.lineTo(x + p.r * 0.8, y + 4);
        ctx.stroke();
      }
      if (p.ring) {
        ctx.strokeStyle = dark ? 'rgba(221, 191, 124, 0.75)' : `rgba(${ink}, 0.32)`;
        ctx.beginPath();
        ctx.ellipse(x, y, p.r * 2, p.r * 0.6, -0.25, 0.08 * Math.PI, 0.92 * Math.PI, true);
        ctx.stroke();
      }
      if (p.moon) {
        ctx.fillStyle = `rgba(${ink}, ${dark ? 0.7 : 0.35})`;
        ctx.beginPath(); ctx.arc(x + 13, y - 6, 2, 0, Math.PI * 2); ctx.fill();
      }
    });
  }

  let queued = 0;
  addEventListener('resize', () => { cancelAnimationFrame(queued); queued = requestAnimationFrame(draw); });
  new MutationObserver(draw).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  draw();
})();
