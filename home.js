/* Home page timeline: entries glide in from their side as they scroll into view,
   and a clay line fills the rail as you read down it. */
(() => {
  'use strict';

  const list = document.querySelector('.timeline');
  if (!list) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const bar = document.createElement('div');
  bar.className = 'tl-progress';
  bar.setAttribute('aria-hidden', 'true');
  list.prepend(bar);
  if (reduce || !('IntersectionObserver' in window)) return;

  list.classList.add('tl-js');
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      e.target.classList.add('is-in');
      io.unobserve(e.target);
    }
  }, { rootMargin: '0px 0px -12% 0px' });
  list.querySelectorAll('.tl-item').forEach((li) => io.observe(li));

  let queued = false;
  function fill() {
    queued = false;
    const r = list.getBoundingClientRect();
    const p = (innerHeight * 0.7 - r.top) / r.height;
    list.style.setProperty('--p', Math.min(1, Math.max(0, p)).toFixed(3));
  }
  const onScroll = () => { if (!queued) { queued = true; requestAnimationFrame(fill); } };
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll);
  fill();
})();

/* Current projects: a winding flight path is drawn around the entries (swinging out past
   each one, crossing over in the gaps), and a broom rides it as you scroll, trailing clay. */
(() => {
  'use strict';

  const flight = document.querySelector('.flight');
  if (!flight) return;
  const svg = flight.querySelector('.flight-svg');
  const track = svg.querySelector('.fp-track');
  const trail = svg.querySelector('.fp-trail');
  const nodesEl = svg.querySelector('.fp-nodes');
  const broom = svg.querySelector('.broom');
  const tilt = svg.querySelector('.broom-tilt');
  const items = [...flight.querySelectorAll('.fl-item')];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const NS = 'http://www.w3.org/2000/svg';

  let len = 0;
  let stops = [];      // path length at each project's node
  let facing = 1;      // 1 = flying right, -1 = flying left

  // Catmull-Rom through the points, as cubic Béziers: a smooth curve that passes through each one
  function smooth(pts) {
    let d = `M${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      const c1x = p1.x + (p2.x - p0.x) / 6, c1y = p1.y + (p2.y - p0.y) / 6;
      const c2x = p2.x - (p3.x - p1.x) / 6, c2y = p2.y - (p3.y - p1.y) / 6;
      d += `C${c1x.toFixed(1)} ${c1y.toFixed(1)} ${c2x.toFixed(1)} ${c2y.toFixed(1)} ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
    }
    return d;
  }

  function build() {
    const box = flight.getBoundingClientRect();
    const W = box.width, H = box.height;
    const narrow = W < 640;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);

    // each entry sits in a loop of the curve: swing out on its open side, cross in the gap below
    const sideX = (i) => narrow ? (i % 2 ? 30 : 8) : (i % 2 ? W * 0.21 : W * 0.79);
    const midX = narrow ? 19 : W * 0.5;
    const rects = items.map((el) => {
      const r = el.getBoundingClientRect();
      return { top: r.top - box.top, bottom: r.bottom - box.top };
    });

    const pts = [{ x: narrow ? 19 : W * 0.66, y: 0 }];
    const apex = [];
    rects.forEach((r, i) => {
      const p = { x: sideX(i), y: (r.top + r.bottom) / 2 };
      pts.push(p);
      apex.push(pts.length - 1);
      const next = rects[i + 1];
      if (next) pts.push({ x: midX, y: (r.bottom + next.top) / 2 });
    });
    pts.push({ x: midX, y: H - 12 });

    const d = smooth(pts);
    track.setAttribute('d', d);
    trail.setAttribute('d', d);
    len = trail.getTotalLength();
    trail.style.strokeDasharray = `${len} ${len}`;

    // find how far along the path each project's node is (sampled, close enough for lighting nodes)
    nodesEl.textContent = '';
    stops = apex.map((k) => {
      const target = pts[k];
      let best = 0, bestDist = Infinity;
      for (let s = 0; s <= len; s += 4) {
        const q = trail.getPointAtLength(s);
        const dist = Math.hypot(q.x - target.x, q.y - target.y);
        if (dist < bestDist) { bestDist = dist; best = s; }
      }
      const c = document.createElementNS(NS, 'circle');
      c.setAttribute('cx', target.x.toFixed(1));
      c.setAttribute('cy', target.y.toFixed(1));
      c.setAttribute('r', narrow ? 4 : 5);
      nodesEl.appendChild(c);
      return best;
    });

    broom.dataset.scale = narrow ? 0.62 : 1;
    flight.classList.add('is-flying');
    place();
  }

  function place() {
    if (!len) return;
    const r = flight.getBoundingClientRect();
    const p = reduce ? 1 : Math.min(1, Math.max(0, (innerHeight * 0.55 - r.top) / r.height));
    const at = p * len;
    trail.style.strokeDashoffset = (len - at).toFixed(1);
    [...nodesEl.children].forEach((c, i) => c.classList.toggle('lit', at >= stops[i] - 2));

    // heading from a little behind to a little ahead; flip to face the way we're flying,
    // and keep the nose within ±50° so she dives and climbs rather than flying upside down
    const pt = trail.getPointAtLength(at);
    const a = trail.getPointAtLength(Math.max(0, at - 24));
    const b = trail.getPointAtLength(Math.min(len, at + 24));
    const dx = b.x - a.x, dy = b.y - a.y;
    if (Math.abs(dx) > 6) facing = dx > 0 ? 1 : -1;
    const pitch = Math.max(-50, Math.min(50, Math.atan2(dy, Math.abs(dx) || 0.001) * 180 / Math.PI));
    const s = +broom.dataset.scale || 1;
    broom.setAttribute('transform', `translate(${pt.x.toFixed(1)} ${(pt.y - 6 * s).toFixed(1)}) scale(${s})`);
    tilt.style.transform = `scaleX(${facing}) rotate(${pitch.toFixed(1)}deg)`;
  }

  let queued = false;
  const onScroll = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; place(); }); } };
  addEventListener('scroll', onScroll, { passive: true });

  let rebuild = 0;
  const schedule = () => { cancelAnimationFrame(rebuild); rebuild = requestAnimationFrame(build); };
  if ('ResizeObserver' in window) new ResizeObserver(schedule).observe(flight);
  else addEventListener('resize', schedule);
  if (document.fonts) document.fonts.ready.then(schedule);
  build();
})();
