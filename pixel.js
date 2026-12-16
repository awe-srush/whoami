/* Writing page pixel art: sprites (dandelions, potted dandelions) drawn from little character maps
   into crisp SVG, and a pixel wood grain generated once and used as the bookcase texture. */
(() => {
  'use strict';

  const PAL = {
    k: '#26212B', d: '#3B3442', y: '#F2C14E', p: '#D98C8C', r: '#C8553D', g: '#E8C46A',
    Y: '#F6CF4A', o: '#E08A2E', G: '#5E8A3A', L: '#3F6B2A', W: '#FBF6EA', c: '#D9C9A3', T: '#B4572E', t: '#86391C',
  };

  // ---------- sprite maps ('.' is empty) ----------

  const HEADS = {
    flower: ['..Y.Y.Y..', '.YYoYoYY.', 'YYoooooYY', '.YoooooY.', 'YYoooooYY', '.YYoYoYY.', '..Y.G.Y..'],
    puff: ['..W.W.W..', '.W.WWW.W.', 'W.WWWWW.W', '.WWWcWWW.', 'W.WWWWW.W', '.W.WWW.W.', '..W.G.W..'],
    bud: ['.........', '...YYY...', '...YoY...', '...GGG...'],
  };
  const STEM = '....G....';
  const LEAVES = ['.L..G..L.', '.LL.G.LL.', '..LLGLL..', '...LLL...'];

  const POT = ['TTTTTTTTT', 'ttttttttt', '.TTTTTTT.', '.TTTTTTT.', '..TTTTT..', '..ttttt..'];

  function dandelion(kind, stem) {
    return HEADS[kind].concat(Array(stem).fill(STEM), LEAVES);
  }
  function potted(head) {
    return HEADS[head].concat([STEM, STEM, '..LLGLL..'], POT);
  }

  // one <rect> per run of same-coloured pixels
  function svg(frames, scale) {
    const h = frames[0].length, w = frames[0][0].length;
    let out = `<svg viewBox="0 0 ${w} ${h}" width="${w * scale}" height="${h * scale}" shape-rendering="crispEdges" focusable="false">`;
    frames.forEach((rows, f) => {
      out += frames.length > 1 ? `<g class="frame frame-${f}">` : '<g>';
      rows.forEach((row, y) => {
        for (let x = 0; x < row.length;) {
          const ch = row[x];
          let end = x + 1;
          while (end < row.length && row[end] === ch) end++;
          if (ch !== '.') out += `<rect x="${x}" y="${y}" width="${end - x}" height="1" fill="${PAL[ch]}"/>`;
          x = end;
        }
      });
      out += '</g>';
    });
    return out + '</svg>';
  }

  document.querySelectorAll('[data-sprite]').forEach((el) => {
    const kind = el.dataset.sprite;
    el.innerHTML = kind === 'pot' ? svg([potted(el.dataset.head || 'flower')], 3)
      : svg([dandelion(kind, Number(el.dataset.stem) || 3)], 3);
  });

  // ---------- pixel wood ----------

  let seed = 7;
  const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

  // a tile that repeats seamlessly: planks 16 pixels deep, grain running along them
  function wood(pal, seam, vertical) {
    const w = 96, h = 48;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    const k = (Math.PI * 2) / (vertical ? h : w);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const u = vertical ? y : x, v = vertical ? x : y;
      const plank = Math.floor(v / 16);
      let col;
      if (v % 16 === 15) col = seam;
      else {
        const n = Math.sin(u * k * 2 + plank * 5 + Math.sin(v * 0.9 + plank) * 1.3)
                + Math.sin(u * k * 5 + v * 0.4 + plank) * 0.5 + (rand() - 0.5) * 0.45;
        col = pal[n > 0.75 ? 0 : n < -0.6 ? 2 : 1];
      }
      g.fillStyle = col;
      g.fillRect(x, y, 1, 1);
    }
    // a knot or two
    g.fillStyle = seam;
    [[vertical ? 8 : 30, vertical ? 30 : 7], [vertical ? 40 : 74, vertical ? 12 : 39]].forEach(([x, y]) => {
      g.fillRect(x - 2, y, 5, 1); g.fillRect(x - 1, y - 1, 3, 1); g.fillRect(x - 1, y + 1, 3, 1);
    });
    return `url(${c.toDataURL()})`;
  }

  document.querySelectorAll('.bookcase').forEach((el) => {
    el.style.setProperty('--wood', wood(['#A06A3E', '#8B5A33', '#7A4D2B'], '#4F2F1A', false));
    el.style.setProperty('--wood-back', wood(['#4D3020', '#43291B', '#392215'], '#26160D', true));
  });
})();
