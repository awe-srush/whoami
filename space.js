/* Studio backdrop: dreamy deep space. The site's blue, washed with soft violet nebula
   haze (everything blurred, nothing hard-edged), many tiny stars that breathe, a few big
   faint orbs drifting for depth, a planet's atmosphere glowing in the bottom-right corner,
   the odd soft shooting star, and a girl as a pale luminous silhouette, launched from the
   planet and drifting away into the deep until she is a speck, then again.
   window.SpaceBG.setPaused() freezes it. */
(() => {
  'use strict';

  const canvas = document.getElementById('space');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const FLIGHT = 40;      // seconds for one drift into the distance
  const REST = 8;         // seconds of empty sky before the next one
  const FRAME_MS = 33;

  let W = 0, H = 0, dpr = 1, bg = null, stars = [], orbs = [], ghost = null;
  let paused = reduce, last = 0, t0 = performance.now(), pausedAt = paused ? t0 : 0;
  let shooting = null, nextShot = 6, planet = { x: 0, y: 0, r: 1 };

  let seed = 20261216;
  const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

  // the girl's shape (arms out, hair streaming); drawn as a pale glowing silhouette, not in colour
  const girl = new Image();
  girl.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(`
<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100" fill="#fff" stroke="#fff" stroke-linecap="round">
  <path d="M50 24C36 10 20 6 4 9C15 14 22 21 30 29C21 30 13 36 6 45C20 41 31 38 41 36Z" stroke="none"/>
  <circle cx="50" cy="31" r="12.5" stroke="none"/>
  <path d="M45 46L21 37M59 46L83 34M47 75L42 94M57 75L66 92" fill="none" stroke-width="5.5"/>
  <path d="M44 41H60L71 76H33Z" stroke="none"/>
</svg>`);
  girl.onload = () => {
    // pre-render the silhouette with its own soft bloom
    const s = 200, c = document.createElement('canvas');
    c.width = c.height = s;
    const g = c.getContext('2d');
    g.filter = 'blur(6px)';
    g.globalAlpha = 0.7;
    g.drawImage(girl, 50, 50, 100, 100);
    g.filter = 'none';
    g.globalAlpha = 1;
    g.drawImage(girl, 50, 50, 100, 100);
    g.globalCompositeOperation = 'source-in';
    const tint = g.createLinearGradient(0, 0, s, s);
    tint.addColorStop(0, '#F4F0FF');
    tint.addColorStop(1, '#BFD3FF');
    g.fillStyle = tint;
    g.fillRect(0, 0, s, s);
    ghost = c;
    draw(true);
  };

  function blob(g, x, y, r, color) {
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, color);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }

  function build() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    W = innerWidth; H = innerHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    seed = 20261216;
    const M = Math.min(W, H), D = Math.hypot(W, H);

    bg = document.createElement('canvas');
    bg.width = canvas.width; bg.height = canvas.height;
    const g = bg.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);

    // the deep: Srushti's reference night sky, a dark azure blue (hue ~221°, ~13% light, ~80% saturated),
    // brightest along the Milky Way, darkest in the top-right corner
    const sky = g.createRadialGradient(W * 0.4, H * 0.55, 0, W * 0.4, H * 0.55, D * 0.75);
    sky.addColorStop(0, '#0a1e4c');
    sky.addColorStop(0.5, '#071841');
    sky.addColorStop(1, '#041030');
    g.fillStyle = sky;
    g.fillRect(0, 0, W, H);

    // nebula haze: big soft washes of blue and violet, blurred into one another
    g.filter = `blur(${Math.round(M * 0.06)}px)`;
    g.globalCompositeOperation = 'lighter';
    const band = (u) => [W * (-0.05 + 1.1 * u), H * (0.24 + 0.36 * u)];   // the Milky Way, gently across the sky
    const hues = ['rgba(40, 90, 200, 0.09)', 'rgba(60, 110, 210, 0.08)', 'rgba(90, 140, 220, 0.06)', 'rgba(30, 80, 180, 0.08)', 'rgba(90, 90, 210, 0.03)'];
    for (let i = 0; i < 26; i++) {
      const [bx, by] = band(rand());
      const off = (rand() - 0.5) * M * 0.45;
      blob(g, bx + off, by + off * 0.35, M * (0.14 + rand() * 0.22), hues[(rand() * hues.length) | 0]);
    }
    g.globalCompositeOperation = 'source-over';
    blob(g, W * 0.95, H * 0.02, M * 0.75, 'rgba(2, 8, 22, 0.55)');    // the darkest corner, top right
    blob(g, W * 0.05, H * 0.98, M * 0.55, 'rgba(3, 10, 28, 0.3)');
    blob(g, W * 0.62, H * 0.5, M * 0.18, 'rgba(3, 10, 30, 0.35)');    // a dark dust lane in the band
    g.filter = 'none';

    // a fine dust of faint stars, a little thicker along the haze
    const dust = Math.round((W * H) / 300);   // the photo is thick with stars
    for (let i = 0; i < dust; i++) {
      let x, y;
      if (rand() < 0.5) { const [bx, by] = band(rand()); x = bx + (rand() - 0.5) * 60; y = by + (rand() - 0.5) * M * 0.3; }
      else { x = rand() * W; y = rand() * H; }
      const tint = rand();
      g.fillStyle = tint < 0.15 ? `rgba(170, 205, 255, ${0.15 + rand() * 0.35})` : `rgba(225, 235, 255, ${0.12 + rand() * 0.4})`;
      g.beginPath(); g.arc(x, y, rand() < 0.92 ? 0.55 : 0.9, 0, Math.PI * 2); g.fill();
    }

    // a planet's atmosphere glowing in the corner: soft light only, no hard edge
    const R = Math.max(W, H) * 0.62;
    planet = { x: W + R * 0.42, y: H + R * 0.5, r: R };
    const body = g.createRadialGradient(planet.x - R * 0.25, planet.y - R * 0.25, R * 0.3, planet.x, planet.y, R);
    body.addColorStop(0, 'rgba(2, 7, 20, 0.95)');
    body.addColorStop(0.96, 'rgba(8, 26, 64, 0.9)');
    body.addColorStop(1, 'rgba(8, 26, 64, 0)');
    g.fillStyle = body;
    g.beginPath(); g.arc(planet.x, planet.y, R, 0, Math.PI * 2); g.fill();
    g.filter = `blur(${Math.round(M * 0.012)}px)`;
    const air = g.createRadialGradient(planet.x, planet.y, R * 0.965, planet.x, planet.y, R * 1.09);
    air.addColorStop(0, 'rgba(120, 180, 255, 0)');
    air.addColorStop(0.3, 'rgba(110, 160, 255, 0.24)');
    air.addColorStop(0.55, 'rgba(150, 130, 255, 0.12)');
    air.addColorStop(1, 'rgba(150, 130, 255, 0)');
    g.fillStyle = air;
    g.beginPath(); g.arc(planet.x, planet.y, R * 1.09, 0, Math.PI * 2); g.fill();
    g.filter = 'none';

    // stars that breathe: mostly tiny, a few brighter ones with soft halos
    stars = [];
    const count = Math.round((W * H) / 3200);
    for (let i = 0; i < count; i++) {
      const bright = rand() < 0.07;
      const tint = rand();
      stars.push({
        x: rand() * W, y: rand() * H,
        r: bright ? 1.3 + rand() * 0.8 : 0.5 + rand() * 0.7,
        bright,
        rgb: tint < 0.2 ? '170, 205, 255' : tint < 0.26 ? '255, 240, 220' : '230, 238, 255',
        ph: rand() * Math.PI * 2, sp: 0.25 + rand() * 0.7,
        drift: 0.6 + rand() * 1.6,
      });
    }
    // a few large, very faint orbs drifting slowly, for depth
    orbs = [];
    for (let i = 0; i < 7; i++) {
      orbs.push({ x: rand() * W, y: rand() * H, r: M * (0.05 + rand() * 0.09), a: 0.02 + rand() * 0.025,
        rgb: rand() < 0.6 ? '90, 140, 230' : '120, 130, 230', vx: (rand() - 0.5) * 3, vy: (rand() - 0.5) * 2 });
    }
    draw(true);
  }

  const clock = () => ((paused ? pausedAt : performance.now()) - t0) / 1000;

  function draw(force) {
    const t = clock();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(bg, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    for (const o of orbs) {
      const x = ((o.x + t * o.vx) % (W + 2 * o.r) + W + 2 * o.r) % (W + 2 * o.r) - o.r;
      const y = ((o.y + t * o.vy) % (H + 2 * o.r) + H + 2 * o.r) % (H + 2 * o.r) - o.r;
      blob(ctx, x, y, o.r, `rgba(${o.rgb}, ${o.a * (0.8 + 0.2 * Math.sin(t * 0.3 + o.x))})`);
    }

    for (const s of stars) {
      let x = (s.x - t * s.drift) % W; if (x < 0) x += W;
      const y = (s.y + t * s.drift * 0.3) % H;
      const a = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * s.sp + s.ph));
      if (s.bright) blob(ctx, x, y, s.r * 6, `rgba(${s.rgb}, ${0.18 * a})`);
      ctx.fillStyle = `rgba(${s.rgb}, ${a * (s.bright ? 0.95 : 0.7)})`;
      ctx.beginPath(); ctx.arc(x, y, s.r, 0, Math.PI * 2); ctx.fill();
    }

    // a soft shooting star now and then
    if (!paused || force) {
      if (!shooting && t > nextShot) shooting = { x: W * (0.35 + Math.random() * 0.6), y: H * Math.random() * 0.35, start: t, len: 120 + Math.random() * 120 };
      if (shooting) {
        const k = (t - shooting.start) / 1.4;
        if (k >= 1) { shooting = null; nextShot = t + 9 + Math.random() * 12; }
        else {
          const ease = Math.sin(k * Math.PI);
          const hx = shooting.x - k * 300, hy = shooting.y + k * 120;
          const grad = ctx.createLinearGradient(hx, hy, hx + shooting.len, hy - shooting.len * 0.4);
          grad.addColorStop(0, `rgba(235, 230, 255, ${0.7 * ease})`);
          grad.addColorStop(1, 'rgba(235, 230, 255, 0)');
          ctx.strokeStyle = grad; ctx.lineWidth = 1; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx + shooting.len, hy - shooting.len * 0.4); ctx.stroke();
          blob(ctx, hx, hy, 6, `rgba(235, 230, 255, ${0.35 * ease})`);
        }
      }
    }

    // the girl: a luminous silhouette, launched from the planet into the open sky on the right
    if (ghost) {
      const k = (t % (FLIGHT + REST)) / FLIGHT;
      if (k <= 1) {
        const { x: px, y: py, r: R } = planet;
        const c = Math.max(-1, Math.min(1, (W * 0.86 - px) / R));
        const a = Math.PI * 2 - Math.acos(c);
        const sx = px + Math.cos(a) * R, sy = py + Math.sin(a) * R;
        const ex = W * 0.93, ey = H * 0.1;
        const pos = (kk) => {
          const e = 1 - Math.pow(1 - kk, 2.2);
          return [sx + (ex - sx) * e + Math.sin(kk * Math.PI) * W * 0.025, sy + (ey - sy) * e, e];
        };
        const [x, y, e] = pos(k);
        const size = Math.max(4, 88 * Math.pow(1 - e, 1.4) + 4);
        const fade = k < 0.06 ? k / 0.06 : k > 0.88 ? (1 - k) / 0.12 : 1;
        // a faint trail of light behind her
        for (let i = 1; i <= 18; i++) {
          const [tx, ty] = pos(Math.max(0, k - i * 0.005));
          blob(ctx, tx, ty, Math.max(2, size * 0.22 * (1 - i / 20)), `rgba(200, 210, 255, ${0.08 * (1 - i / 18) * fade})`);
        }
        blob(ctx, x, y, size * 1.3, `rgba(190, 200, 255, ${0.22 * fade})`);   // her glow
        ctx.save();
        ctx.globalAlpha = 0.9 * fade;
        ctx.translate(x, y);
        ctx.rotate(-0.5 + t * 0.22);
        ctx.drawImage(ghost, -size, -size, size * 2, size * 2);
        ctx.restore();
      }
    }
  }

  function loop(ts) {
    requestAnimationFrame(loop);
    if (paused || ts - last < FRAME_MS) return;
    last = ts;
    draw(false);
  }

  window.SpaceBG = {
    setPaused(p) {
      if (p === paused) return;
      if (p) pausedAt = performance.now();
      else t0 += performance.now() - pausedAt;
      paused = p;
      draw(true);
    },
    get paused() { return paused; },
  };

  let queued = 0;
  addEventListener('resize', () => { cancelAnimationFrame(queued); queued = requestAnimationFrame(build); });
  build();
  requestAnimationFrame(loop);
})();
