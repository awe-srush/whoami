/* The bookcase cat. She wanders the top board: walks somewhere, then sits, stretches
   or just looks about for a bit, and turns round. She hops over any dandelion in her
   way, and stops to say "mrrp" if you hover over her. CSS draws each pose
   (.is-walking, .is-sitting, .is-stretching, .is-hopping); this only decides which. */
(() => {
  'use strict';

  const top = document.querySelector('.bookcase-top');
  const run = top && top.querySelector('.cat-run');
  if (!run) return;
  const flip = run.querySelector('.cat-flip');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const SPEED = 58;        // px per second
  const HOP_TIME = 0.6;    // seconds in the air
  const HOP_HEIGHT = 26;
  const POSES = [
    { pose: 'is-sitting', time: [2.4, 4] },
    { pose: 'is-stretching', time: [1.6, 1.9] },
    { pose: 'is-looking', time: [1.2, 2.2] },
  ];

  let width = 0, catW = 0, lo = 0, hi = 0, hurdles = [];
  let x = 0, dir = 1, target = 0, mode = 'walk', until = 0, hopStart = -1, last = 0;
  const rand = (a, b) => a + Math.random() * (b - a);

  // where she may roam (between the end clumps of dandelions) and what she must hop over
  function measure() {
    const box = top.getBoundingClientRect();
    width = box.width;
    catW = run.getBoundingClientRect().width || 84;
    lo = width * 0.16;
    hi = width * 0.82 - catW;
    hurdles = [...top.querySelectorAll('.blooms .bloom')]
      .map((b) => { const r = b.getBoundingClientRect(); return r.left - box.left + r.width / 2; })
      .filter((c) => c > lo && c < hi + catW);
    x = Math.min(Math.max(x || lo, lo), hi);
  }

  function setPose(name) {
    run.classList.remove('is-walking', 'is-sitting', 'is-stretching', 'is-looking', 'is-hopping', 'is-talking');
    if (name) run.classList.add(name);
  }

  function walkSomewhere() {
    let next = rand(lo, hi);
    if (Math.abs(next - x) < 110) next = x < (lo + hi) / 2 ? hi - rand(0, 60) : lo + rand(0, 60);
    target = next;
    dir = target > x ? 1 : -1;
    mode = 'walk';
    setPose('is-walking');
  }

  function pause(now, pose, seconds) {
    mode = 'pause';
    until = now + seconds * 1000;
    setPose(pose);
  }

  function place(y) {
    run.style.transform = `translate(${x.toFixed(1)}px, ${(-y).toFixed(1)}px)`;
    flip.style.transform = `scaleX(${dir})`;
  }

  function tick(now) {
    requestAnimationFrame(tick);
    const dt = Math.min(0.05, (now - (last || now)) / 1000);
    last = now;
    let y = 0;

    if (mode === 'walk') {
      x += dir * SPEED * dt;
      // a dandelion just ahead of her front paws: up and over
      const front = dir > 0 ? x + catW * 0.8 : x + catW * 0.2;
      if (hopStart < 0 && hurdles.some((c) => (c - front) * dir > 0 && (c - front) * dir < 16)) {
        hopStart = now;
        run.classList.add('is-hopping');
      }
      if (hopStart >= 0) {
        const t = (now - hopStart) / 1000 / HOP_TIME;
        if (t >= 1) { hopStart = -1; run.classList.remove('is-hopping'); }
        else y = Math.sin(Math.PI * t) * HOP_HEIGHT;
      }
      if (hopStart < 0 && (dir > 0 ? x >= target : x <= target)) {
        x = target;
        const p = POSES[Math.floor(Math.random() * POSES.length)];
        pause(now, p.pose, rand(p.time[0], p.time[1]));
      }
    } else if (now >= until) {
      walkSomewhere();
    }
    place(y);
  }

  // say hello
  run.addEventListener('pointerenter', () => {
    if (reduce || hopStart >= 0) return;
    pause(performance.now(), 'is-sitting', 2.6);
    run.classList.add('is-talking');
  });

  let queued = 0;
  addEventListener('resize', () => { cancelAnimationFrame(queued); queued = requestAnimationFrame(measure); });

  measure();
  if (reduce) {   // no wandering: she just sits in the middle
    x = (lo + hi) / 2;
    setPose('is-sitting');
    place(0);
    return;
  }
  x = lo;
  walkSomewhere();
  requestAnimationFrame(tick);
})();
