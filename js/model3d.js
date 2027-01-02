/* Close-up 3D mountains. Nothing here loads until the map is zoomed in on a ski area, and everything is
 * released again on the way out, so the wide map stays light. Each mountain's file in data/m holds its mapped
 * trails (r), lifts (l), buildings (g), water (w), roads (o), named peaks (k) and satellite land cover (t). The
 * ground shape comes from the same terrain tiles as the map, at the sharpest zoom that makes sense. */
(function () {
  'use strict';
  const IN = 11.3, OUT = 10.9, EARTH = 40075016.7;
  const K = window.Mountain3D = { on: true, low: false, active: null, ready: false, onchange: null };
  const COLOR = K.COLOR = ['#3f7d3a', '#2a62a8', '#1c1714', '#a32a1c'], NONE = '#8a7355', LIFT = K.LIFT = '#6f3f7d';     // easy, intermediate, advanced, expert
  const small = () => innerWidth < 900, rest = () => new Promise(r => setTimeout(r));      // rest: lets the page breathe between heavy steps
  const mx = lon => (lon + 180) / 360, my = lat => { const s = Math.sin(lat * Math.PI / 180); return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI); };
  const lonOf = x => x * 360 - 180, latOf = y => Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180 / Math.PI;
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  let map, gl, prog, G = null, token = 0, snow = null;
  const files = new Map(), waiting = {};

  // ---------- loading ----------
  window.MODEL = (i, d) => { files.set(i, d); if (waiting[i]) waiting[i](d); };
  function file(i) {
    if (files.has(i)) return Promise.resolve(files.get(i));
    return new Promise((ok, no) => { waiting[i] = ok; const s = document.createElement('script'); s.src = `data/m/${i}.js?v=2`; s.onerror = () => no(new Error('no model')); s.onload = () => s.remove(); document.head.append(s); });
  }
  if (small()) setTimeout(() => { reach = 1100; });
  const undelta = a => { const o = [[a[0] / 4095, a[1] / 4095]]; let x = a[0], y = a[1]; for (let k = 2; k < a.length; k += 2) { x += a[k]; y += a[k + 1]; o.push([x / 4095, y / 4095]); } return o; };
  /** Rounds the corners of a mapped line without moving its ends. */
  const curve = p => { for (let t = 0; t < 2 && p.length > 2; t++) { const o = [p[0]]; for (let k = 0; k < p.length - 1; k++) { const [a, b] = [p[k], p[k + 1]]; if (k) o.push([a[0] * .78 + b[0] * .22, a[1] * .78 + b[1] * .22]); if (k < p.length - 2) o.push([a[0] * .22 + b[0] * .78, a[1] * .22 + b[1] * .78]); } o.push(p[p.length - 1]); p = o; } return p; };
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h || w; return c; };

  /** Terrain tiles covering the box, as one sheet of heights in metres. Falls back to coarser tiles where the finest are missing. */
  async function sheet(b, z) {
    const s = 2 ** z, X0 = Math.floor(b.x0 * s - .02), X1 = Math.floor(b.x1 * s + .02), Y0 = Math.floor(b.y0 * s - .02), Y1 = Math.floor(b.y1 * s + .02);
    const cols = X1 - X0 + 1, rows = Y1 - Y0 + 1, W = cols * 256, H = rows * 256, all = new Float32Array(W * H), jobs = [];
    for (let ty = Y0; ty <= Y1; ty++) for (let tx = X0; tx <= X1; tx++) jobs.push((async () => {
      const r = await fetch(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${tx}/${ty}.png`); if (!r.ok) throw new Error('terrain ' + r.status);
      const bmp = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), c = canvas(256), g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(bmp, 0, 0); const d = g.getImageData(0, 0, 256, 256).data, ox = (tx - X0) * 256, oy = (ty - Y0) * 256;
      for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) { const o = (j * 256 + i) * 4; all[(oy + j) * W + ox + i] = d[o] * 256 + d[o + 1] + d[o + 2] / 256 - 32768; }
    })());
    try { await Promise.all(jobs); } catch (e) { if (z > 12) return sheet(b, z - 1); throw e; }
    return { all, W, H, z, fx: u => ((b.x0 + (b.x1 - b.x0) * u) * s - X0) * 256 - .5, fy: v => ((b.y0 + (b.y1 - b.y0) * v) * s - Y0) * 256 - .5 };
  }
  /** Lakes are flat, but radar heights over water are bumpy: level them to their usual height. Sloping water is left alone. */
  function level(S, lakes) {
    for (const p of lakes) {
      const X = p.map(q => S.fx(q[0])), Y = p.map(q => S.fy(q[1])), x0 = Math.max(0, Math.floor(Math.min(...X))), y0 = Math.max(0, Math.floor(Math.min(...Y))), w = Math.min(S.W, Math.ceil(Math.max(...X)) + 1) - x0, h = Math.min(S.H, Math.ceil(Math.max(...Y)) + 1) - y0; if (w < 3 || h < 3) continue;
      const g = canvas(w, h).getContext('2d', { willReadFrequently: true }); g.beginPath(); X.forEach((x, k) => g[k ? 'lineTo' : 'moveTo'](x - x0, Y[k] - y0)); g.fill();
      const a = g.getImageData(0, 0, w, h).data, at = []; for (let k = 0; k < w * h; k++) if (a[k * 4 + 3] > 127) at.push((y0 + (k / w | 0)) * S.W + x0 + k % w); if (at.length < 6) continue;
      const z = Float32Array.from(at, o => S.all[o]).sort(), q = f => z[f * (z.length - 1) | 0]; if (q(.7) - q(.3) > 9) continue;
      const mid = q(.45); for (const o of at) if (Math.abs(S.all[o] - mid) < 26) S.all[o] = mid;
    }
  }
  /** Smooth (cubic) resampling of the sheet to an n x n grid: across first, then down. */
  function grid(S, n) {
    const taps = (f, max) => { const at = new Int32Array(n * 4), wt = new Float32Array(n * 4); for (let i = 0; i < n; i++) { const p = f(i / (n - 1)), a = Math.floor(p), t = p - a, w = [((2 - t) * t - 1) * t / 2, ((3 * t - 5) * t * t + 2) / 2, ((4 - 3 * t) * t + 1) * t / 2, (t - 1) * t * t / 2]; for (let k = 0; k < 4; k++) { at[i * 4 + k] = Math.max(0, Math.min(max - 1, a - 1 + k)); wt[i * 4 + k] = w[k]; } } return [at, wt]; };
    const [ax, wx] = taps(S.fx, S.W), [ay, wy] = taps(S.fy, S.H), mid = new Float32Array(n * S.H), out = new Float32Array(n * n), A = S.all;
    for (let j = 0; j < S.H; j++) for (let i = 0, o = j * S.W, k = 0; i < n; i++, k += 4) mid[j * n + i] = A[o + ax[k]] * wx[k] + A[o + ax[k + 1]] * wx[k + 1] + A[o + ax[k + 2]] * wx[k + 2] + A[o + ax[k + 3]] * wx[k + 3];
    for (let j = 0; j < n; j++) { const k = j * 4, a = ay[k] * n, b = ay[k + 1] * n, c = ay[k + 2] * n, d = ay[k + 3] * n, p = wy[k], q = wy[k + 1], r = wy[k + 2], t = wy[k + 3]; for (let i = 0; i < n; i++) out[j * n + i] = mid[a + i] * p + mid[b + i] * q + mid[c + i] * r + mid[d + i] * t; }
    return out;
  }
  /** Average over a square of radius r cells. */
  function blur(H, n, r) {
    const a = new Float32Array(n * n), b = new Float32Array(n * n), q = 1 / (2 * r + 1), cl = k => k < 0 ? 0 : k > n - 1 ? n - 1 : k;
    for (let j = 0; j < n; j++) { const o = j * n; let s = 0; for (let k = -r; k <= r; k++) s += H[o + cl(k)]; for (let i = 0; i < n; i++) { a[o + i] = s * q; s += H[o + cl(i + r + 1)] - H[o + cl(i - r)]; } }
    const s = new Float64Array(n); for (let k = -r; k <= r; k++) for (let i = 0, o = cl(k) * n; i < n; i++) s[i] += a[o + i];
    for (let j = 0; j < n; j++) { const o = j * n, p = cl(j + r + 1) * n, m = cl(j - r) * n; for (let i = 0; i < n; i++) { b[o + i] = s[i] * q; s[i] += a[p + i] - a[m + i]; } }
    return b;
  }
  /** Fine relief for shading, with smaller copies for distance: slope east, slope south, hollow or crest, sun or cast shadow. */
  async function relief(S, n, size) {
    const E = grid(S, n), cell = size / (n - 1); await rest();
    const near = blur(E, n, Math.max(1, Math.round(22 / cell))), far = blur(E, n, Math.max(2, Math.round(110 / cell))); await rest();
    const q = 384, sun = new Float32Array(q * q), step = size / q, h = (x, y) => E[Math.min(n - 1, Math.max(0, Math.round(y / (q - 1) * (n - 1)))) * n + Math.min(n - 1, Math.max(0, Math.round(x / (q - 1) * (n - 1))))];
    for (let y = 0; y < q; y++) for (let x = 0; x < q; x++) { const z = h(x, y); let m = 0; for (let k = 2; k < 90 && x - k * .71 > 0 && y - k * .71 > 0; k += k < 12 ? 1 : 3) m = Math.max(m, (h(x - k * .71, y - k * .71) - z) / (k * step)); sun[y * q + x] = 1 - Math.min(1, Math.max(0, (m - .40) / .16)); }      // the sun stands in the northwest, as on old maps
    await rest();
    const soft = blur(sun, q, 1), D = new Float32Array(n * n * 4);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const o = j * n + i, x = i / (n - 1) * (q - 1.001), y = j / (n - 1) * (q - 1.001), a = x | 0, b = y | 0, u = x - a, v = y - b, k = b * q + a;
      D[o * 4] = (E[i < n - 1 ? o + 1 : o] - E[i ? o - 1 : o]) / (2 * cell); D[o * 4 + 1] = (E[j < n - 1 ? o + n : o] - E[j ? o - n : o]) / (2 * cell);
      D[o * 4 + 2] = Math.max(-1, Math.min(1, (E[o] - near[o]) / 5 + (E[o] - far[o]) / 34)); D[o * 4 + 3] = (soft[k] * (1 - u) + soft[k + 1] * u) * (1 - v) + (soft[k + q] * (1 - u) + soft[k + q + 1] * u) * v;
    }
    const levels = [[n, D]]; await rest();
    for (let m = n, P = D; m > 1;) { const w = m >> 1, Q = new Float32Array(w * w * 4); for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) for (let c = 0; c < 4; c++) { const o = (j * 2 * m + i * 2) * 4 + c; Q[(j * w + i) * 4 + c] = (P[o] + P[o + 4] + P[o + m * 4] + P[o + m * 4 + 4]) / 4; } levels.push([w, Q]); m = w; P = Q; }
    return levels;
  }

  async function build(i) {
    const t0 = performance.now(), d = await file(i), [w, s, e, n] = d.b, b = { x0: mx(w), x1: mx(e), y0: my(n), y1: my(s) }, lat = (s + n) / 2;
    const metre = 1 / (EARTH * Math.cos(lat * Math.PI / 180)), size = (b.x1 - b.x0) / metre;      // metres across
    const low = K.low, phone = small() || low, N = low ? 257 : phone ? 385 : 641,      // low: the visitor chose the light version
       wide = b.x1 - b.x0, S = await sheet(b, wide * 2 ** 15 <= (phone ? 0 : 3.6) ? 15 : wide * 2 ** 14 <= (low ? 0 : phone ? 2.8 : 6.2) ? 14 : 13);
    level(S, (d.w || []).filter(x => x[0] === 2).map(x => undelta(x[2])));
    const H = grid(S, N), fine = await relief(S, low ? 768 : phone ? 1024 : 1536, size), at = (u, v) => { const x = Math.min(N - 1.001, Math.max(0, u * (N - 1))), y = Math.min(N - 1.001, Math.max(0, v * (N - 1))), a = x | 0, c = y | 0, p = x - a, q = y - c, o = c * N + a; return (H[o] * (1 - p) + H[o + 1] * p) * (1 - q) + (H[o + N] * (1 - p) + H[o + N + 1] * p) * q; };
    await rest();
    const img = new Image(); img.src = 'data:image/png;base64,' + d.t; await img.decode();
    const CV = img.width, c0 = canvas(CV), g0 = c0.getContext('2d', { willReadFrequently: true }); g0.drawImage(img, 0, 0); const cov = g0.getImageData(0, 0, CV, CV).data;

    // cover map: red = trees, green = trail, blue = lakes. Second map: red = bare rock, green = roads, blue = streams
    const T = phone ? 1024 : 2048, soft = canvas(CV), sg = soft.getContext('2d'), id = sg.createImageData(CV, CV), stone = canvas(CV), tg = stone.getContext('2d'), ie = tg.createImageData(CV, CV);
    for (let k = 0; k < CV * CV; k++) { const v = Math.round(cov[k * 4] / 36); id.data[k * 4] = v === 1 ? 255 : v === 2 ? 70 : 0; id.data[k * 4 + 2] = v === 3 ? 255 : 0; ie.data[k * 4] = v === 4 ? 255 : 0; id.data[k * 4 + 3] = ie.data[k * 4 + 3] = 255; }
    sg.putImageData(id, 0, 0); tg.putImageData(ie, 0, 0);
    const mc = canvas(T), m = mc.getContext('2d', { willReadFrequently: true }), pc = canvas(T), w2 = pc.getContext('2d', { willReadFrequently: true });
    for (const [c, from] of [[m, soft], [w2, stone]]) { c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; c.drawImage(from, 0, 0, T, T); c.lineCap = c.lineJoin = 'round'; }
    const path = (c, p) => { c.beginPath(); p.forEach(([u, v], k) => c[k ? 'lineTo' : 'moveTo'](u * T, v * T)); }, wid = q => Math.max(1.6, q / size * T);
    const water = (d.w || []).map(([kind, name, raw]) => ({ kind, name, p: kind === 2 ? undelta(raw) : curve(undelta(raw)) })), roads = (d.o || []).map(([kind, raw]) => ({ kind, p: curve(undelta(raw)) }));
    for (const r of water) if (r.kind === 2) { path(m, r.p); m.closePath(); m.fillStyle = 'rgb(0,0,255)'; m.fill(); } else { path(w2, r.p); w2.strokeStyle = 'rgb(0,0,255)'; w2.lineWidth = wid(r.kind ? 9 : 5); w2.stroke(); }
    for (const r of roads) { path(w2, r.p); w2.strokeStyle = r.kind === 2 ? 'rgb(0,130,0)' : 'rgb(0,255,0)'; w2.lineWidth = wid([11, 7.5, 5, 6][r.kind]); w2.stroke(); }
    const runs = d.r.map(([dif, name, fl, pts]) => ({ dif, name, lit: fl & 1, glade: fl & 2, area: fl & 4, p: fl & 4 ? undelta(pts) : curve(undelta(pts)) }));
    for (const r of runs) {
      if (r.glade) continue;
      path(m, r.p); m.strokeStyle = m.fillStyle = 'rgb(0,255,0)'; m.lineWidth = Math.max(2, 36 / size * T);
      if (r.area) { m.closePath(); m.fill(); } else m.stroke();
    }
    const lifts = d.l.map(([type, name, , raw]) => ({ type, name, p: undelta(raw) }));
    const busy = canvas(1024), bz = busy.getContext('2d', { willReadFrequently: true }); bz.strokeStyle = bz.fillStyle = '#fff';      // where no tree may stand: under lifts and on buildings
    for (const l of lifts) { bz.beginPath(); l.p.forEach(([u, v], k) => bz[k ? 'lineTo' : 'moveTo'](u * 1024, v * 1024)); bz.lineWidth = Math.max(1.5, 17 / size * 1024); bz.stroke(); }
    const houses = []; { const g = d.g || []; let x = 0, y = 0; for (let k = 0; k < g.length; k += 6) { x += g[k]; y += g[k + 1]; const q = { u: x / 4095, v: y / 4095, a: g[k + 2], b: g[k + 3], t: g[k + 4] * Math.PI / 180, h: g[k + 5] }; houses.push(q); bz.beginPath(); bz.arc(q.u * 1024, q.v * 1024, (q.a / 2 + 7) / size * 1024, 0, 6.3); bz.fill(); } }
    await rest();

    // ground mesh: one height per point; position comes from the vertex number, slope from the relief texture
    const V = H;
    const I = new Uint32Array((N - 1) * (N - 1) * 6); let k = 0;
    for (let j = 0; j < N - 1; j++) for (let a = 0; a < N - 1; a++) { const o = j * N + a; I[k++] = o; I[k++] = o + N; I[k++] = o + 1; I[k++] = o + 1; I[k++] = o + N; I[k++] = o + N + 1; }

    // trees stand where satellites see forest, and never on a trail
    const mask = m.getImageData(0, 0, T, T).data, mask2 = w2.getImageData(0, 0, T, T).data, block = bz.getImageData(0, 0, 1024, 1024).data, step = low ? 95 : phone ? 130 : Math.round(Math.max(180, Math.min(290, size / 19))), east = w > -100 && w < -40;
    const CH = 10, bins = [0, 1].map(() => Array.from({ length: CH * CH }, () => [])), big = Math.max(.8, Math.min(1.35, size / step / 19));
    let seed = i * 7919 + 17; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let j = 0; j < step; j++) for (let a = 0; a < step; a++) {
      const u = (a + rnd()) / step, v = (j + rnd()) / step, o = (Math.min(T - 1, v * T | 0) * T + Math.min(T - 1, u * T | 0)) * 4, r1 = rnd(), r2 = rnd(), r3 = rnd();
      const edge = Math.hypot(u - .5, v - .5); if (edge > .47 || mask[o + 1] > 60 || mask[o + 2] > 90 || mask[o] / 255 < .3 + r1 * .4 || mask2[o + 1] > 70 || mask2[o + 2] > 90 || block[((v * 1024 | 0) * 1024 + (u * 1024 | 0)) * 4] > 90) continue;
      const kind = east && r3 < .55 ? 1 : 0; bins[kind][(v * CH | 0) * CH + (u * CH | 0)].push(u, v, at(u, v), (.62 + r2 * .62) * big * (east ? 1 : 1.1));
    }
    for (const B of bins) for (const x of B) for (let k = x.length / 4 - 1; k > 0; k--) { const q = (rnd() * (k + 1) | 0) * 4, o = k * 4; for (let c = 0; c < 4; c++) { const v = x[o + c]; x[o + c] = x[q + c]; x[q + c] = v; } }      // mixed order, so drawing fewer thins the forest evenly
    const trees = bins.map(B => { let n = 0; const first = B.map(x => { const f = n; n += x.length / 4; return [f, x.length / 4]; }), all = new Float32Array(n * 4); B.forEach((x, k) => all.set(x, first[k][0] * 4)); return { all, first, n }; });
    const span = []; for (let c = 0; c < CH * CH; c++) { let lo = 1e9, hi = -1e9; const x0 = Math.round(c % CH / CH * (N - 1)), y0 = Math.round((c / CH | 0) / CH * (N - 1)), q = Math.ceil((N - 1) / CH); for (let y = y0; y <= Math.min(N - 1, y0 + q); y += 4) for (let x = x0; x <= Math.min(N - 1, x0 + q); x += 4) { const h = H[y * N + x]; if (h < lo) lo = h; if (h > hi) hi = h; } span.push([lo, hi + 60]); }
    await rest();

    // trails and lifts as lines: a, b (u, v, height), colour, width
    const L = [], seg = (p, q, c, wd) => L.push(p[0], p[1], p[2], q[0], q[1], q[2], c[0], c[1], c[2], wd);
    for (const r of runs) {
      const c = rgb(COLOR[r.dif] || NONE), P = [], gap = 15 / size, pts = r.p;
      for (let q = 0; q < pts.length; q++) { if (q) { const [x0, y0] = pts[q - 1], [x1, y1] = pts[q], len = Math.hypot(x1 - x0, y1 - y0), parts = Math.max(1, Math.ceil(len / gap)); for (let h = 1; h <= parts; h++) P.push([x0 + (x1 - x0) * h / parts, y0 + (y1 - y0) * h / parts]); } else P.push(pts[0]); }
      for (let q = 1; q < P.length; q++) { if (r.glade && q % 3 === 0) continue; seg([...P[q - 1], at(...P[q - 1]) + 3], [...P[q], at(...P[q]) + 3], c, r.area ? .55 : 1); }
      if (r.area || r.glade) continue;
      for (let q = 9; q < P.length - 4; q += 18) {      // small arrows pointing downhill
        let A = P[q - 2], B = P[q + 2]; const drop = at(...A) - at(...B); if (Math.abs(drop) < 3) continue; if (drop < 0) [A, B] = [B, A];
        const l = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, x = (B[0] - A[0]) / l, y = (B[1] - A[1]) / l, k = 10 / size, tip = [P[q][0] + x * k, P[q][1] + y * k];
        for (const sd of [-1, 1]) { const e = [tip[0] - x * k * 1.5 - y * sd * k, tip[1] - y * k * 1.5 + x * sd * k]; seg([...tip, at(...tip) + 4], [...e, at(...e) + 4], c, .8); }
      }
    }

    // solid things, built from flat faces: position, normal, colour, and how much snow can lie on it
    const F = [], M1 = 1 / size, face = (c, pts, col, lay) => {      // c = middle of the object, so faces can be turned outward
      const [a, b1, c1] = pts, p = [0, 1, 2].map(k => (b1[k] - a[k]) * (k < 2 ? size : 1.7)), q = [0, 1, 2].map(k => (c1[k] - a[k]) * (k < 2 ? size : 1.7));
      let n = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]]; const l = Math.hypot(...n) || 1, out = (a[0] - c[0]) * size * n[0] + (a[1] - c[1]) * size * n[1] + (a[2] - c[2]) * n[2]; n = n.map(x => x / l * (out < 0 ? -1 : 1));
      for (let k = 1; k < pts.length - 1; k++) for (const v of [pts[0], pts[k], pts[k + 1]]) F.push(v[0], v[1], v[2], n[0], n[1], n[2], col[0], col[1], col[2], lay);
    };
    /** Box: half-length a along (x, y), half-width b across, from height z0 to z1, with a gable roof rising by `roof`. */
    const block3 = (u, v, x, y, a, b, z0, z1, wall, top, roof) => {
      const P = (s, t, z) => [u + (x * s * a - y * t * b) * M1, v + (y * s * a + x * t * b) * M1, z], c = [u, v, (z0 + z1) / 2], K4 = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
      for (let k = 0; k < 4; k++) { const [p, q] = [K4[k], K4[(k + 1) % 4]]; face(c, [P(...p, z0), P(...q, z0), P(...q, z1), P(...p, z1)], wall, 0); }
      if (!roof) return face(c, K4.map(q => P(...q, z1)), top, 1);
      const o = 1.12, r0 = P(-o, 0, z1 + roof), r1 = P(o, 0, z1 + roof), lip = z1 - roof * .12;
      for (const t of [-1, 1]) { face(c, [P(-o, t * o, lip), P(o, t * o, lip), r1, r0], top, 1); face(c, [P(t, -1, z1), P(t, 1, z1), P(t, 0, z1 + roof * .96)], wall, 0); }
    };
    const WALL = ['#b08a5e', '#9a7450', '#c9b18a', '#8a6a4c', '#d6c6a4', '#a89880'].map(rgb), ROOF = ['#6b4a38', '#5a5148', '#7c3f30', '#4d5358', '#806048'].map(rgb);
    for (const q of low ? houses.sort((a, b) => b.a * b.b - a.a * a.b).slice(0, 300) : houses) {
      const x = Math.cos(q.t), y = Math.sin(q.t), a = q.a / 2, c = q.b / 2, g = [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([s, t]) => at(q.u + (x * s * a - y * t * c) * M1, q.v + (y * s * a + x * t * c) * M1)), lo = Math.min(...g) - 1, hi = Math.max(...g) + q.h * .8, flat = q.b > 26 || q.h > 20;
      block3(q.u, q.v, x, y, a, c, lo, hi, WALL[rnd() * 6 | 0], ROOF[rnd() * 5 | 0], flat ? 0 : Math.min(6, 1 + q.b * .22));
    }
    const ink = rgb(LIFT), steel = rgb('#5d5a63'), seat = rgb('#3c3540'), cabin = rgb('#8c3a34'), hut = rgb('#7d6a86'); let hung = 0;
    for (const { type, p } of lifts) {
      const drag = type === 'S', up = drag ? 4 : 13; let total = 0; const cum = [0];
      for (let q = 1; q < p.length; q++) cum.push(total += Math.hypot(p[q][0] - p[q - 1][0], p[q][1] - p[q - 1][1])); if (!total) continue;
      const along = t => { const x = t * total; let q = 1; while (q < p.length - 1 && cum[q] < x) q++; const f = (x - cum[q - 1]) / Math.max(1e-9, cum[q] - cum[q - 1]); return [p[q - 1][0] + (p[q][0] - p[q - 1][0]) * f, p[q - 1][1] + (p[q][1] - p[q - 1][1]) * f]; };
      const dir = t => { const a = along(Math.max(0, t - .01)), b = along(Math.min(1, t + .01)), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
      const n2 = Math.max(1, Math.round(total * size / (drag ? 55 : 95))), tops = []; for (let q = 0; q <= n2; q++) { const c = along(q / n2); tops.push([...c, at(...c) + (q % n2 || drag ? up : 7)]); }
      const cable = t => { const q = Math.min(n2 - 1, Math.floor(t * n2)), f = t * n2 - q, c = along(t), h = tops[q][2] * (1 - f) + tops[q + 1][2] * f - (drag ? .5 : 2.6) * 4 * f * (1 - f); return [...c, Math.max(h, at(...c) + (drag ? 2 : 5))]; };      // the cable sags between towers
      let prev = cable(0); for (let q = 1; q <= n2 * 4; q++) { const c = cable(q / (n2 * 4)); seg(prev, c, ink, drag ? -.5 : -.72); prev = c; }
      for (let q = 0; q <= n2; q++) {
        const [u, v, z] = tops[q], [x, y] = dir(q / n2), g = at(u, v);
        if (q % n2 === 0 && !drag) { block3(u, v, x, y, 11, 5.5, g - 2, g + 8, hut, rgb('#5a4a63'), 2.5); continue; }
        seg([u, v, g], [u, v, z], ink, -.45); block3(u, v, x, y, drag ? .4 : .8, drag ? .4 : .8, g - 1, z + .4, steel, steel, 0); if (!drag) block3(u, v, x, y, .7, 5.4, z - .3, z + .7, steel, steel, 0);
      }
      if (drag || low) continue;
      const gap = type === 'G' ? 130 : phone ? 95 : 62, cars = Math.min(70, Math.floor(total * size / gap));
      for (let k = 1; k < cars; k++) for (const sd of [-1, 1]) {
        const t = (k + (sd > 0 ? .5 : 0)) / cars; if (t >= .99) continue; const c = cable(t), [x, y] = dir(t), u = c[0] - y * sd * 4.6 * M1, v = c[1] + x * sd * 4.6 * M1, z = c[2]; hung++;
        if (type === 'G') { block3(u, v, x, y, .25, .25, z - 2, z, steel, steel, 0); block3(u, v, x, y, 2, 1.7, z - 5, z - 2, cabin, rgb('#5f2a26'), 0); }
        else { block3(u, v, x, y, .2, .2, z - 3, z, steel, steel, 0); block3(u, v, x, y, .9, 2.3, z - 3.7, z - 3.1, seat, seat, 0); block3(u - x * .8 * M1, v - y * .8 * M1, x, y, .2, 2.3, z - 3.2, z - 1.7, seat, seat, 0); }
      }
    }
    await rest();
    K.stats = { low, ms: Math.round(performance.now() - t0),  mesh: N, terrain: S.z, trees: trees[0].n + trees[1].n, houses: houses.length, faces: F.length / 30, chairs: hung, roads: roads.length, water: water.length };
    return { low, i, d, b, lat, metre, size, N, V, I, mc, pc, fine, trees, span, CH, solid: new Float32Array(F), lines: new Float32Array(L), runs, lifts, water, at };
  }

  // ---------- drawing ----------
  /* Depth is nudged toward the eye by `pull` so the model wins over the coarser map terrain beneath it, while
   * nearer ridges still hide it. */
  const HEAD = `#version 300 es
  precision highp float; uniform mat4 M; uniform vec2 AB; uniform float ex, pull;
  vec4 place(vec3 p){ vec4 c = M * vec4(p.xy, p.z * ex, 1.); float w = max(c.w - pull, c.w * .2); c.z = c.w * (AB.x + AB.y / w); return c; }`;
  const GROUND_V = HEAD + `
  layout(location=0) in float h; uniform int N; out vec2 uv; out float ht;
  void main(){ uv = vec2(float(gl_VertexID % N), float(gl_VertexID / N)) / float(N - 1); ht = h; gl_Position = place(vec3(uv, h)); }`;
  const SUN = 'normalize(vec3(-.55, -.55, .62))', LIGHT = `
  vec3 lightOn(vec3 col, float l, float open){ float s = clamp(l, 0., 1.); return col * mix(vec3(.50,.57,.74), vec3(1.05,1.01,.94), s) * mix(.80, 1., open); }`;
  const GROUND_F = `#version 300 es
  precision highp float; in vec2 uv; in float ht; out vec4 o;
  uniform sampler2D cover, paint, relief; uniform vec3 open, woods, trail; uniform vec2 span; uniform float ex, size, dust;
  float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
  float band(vec3 v, float f){ return f < .5 ? mix(v.x, v.y, f * 2.) : mix(v.y, v.z, f * 2. - 1.); }
  ${LIGHT}
  void main(){
    float r = length(uv - .5), a = 1. - smoothstep(.43, .5, r); if (a <= 0.) discard;
    vec3 c = texture(cover, uv).rgb, p = texture(paint, uv).rgb; vec4 R = texture(relief, uv); vec2 sl = R.xy; float steep = length(sl);
    float f = clamp((ht - span.x) / max(1., span.y - span.x), 0., 1.), mpp = length(fwidth(uv)) * size, near = 1. - smoothstep(1.2, 5., mpp);      // mpp: metres per pixel; near adds close-up texture
    vec2 q = uv * size; float n = .55 * noise(q / 46.) + .3 * noise(q / 17.) + .15 * noise(q / 7.); n = clamp((n - .5) * 1.7 + .5, 0., 1.);
    float tr = smoothstep(.3, .6, c.g), wd = smoothstep(.25, .75, c.r) * (1. - tr), road = smoothstep(.2, .5, p.g) * (1. - tr), paved = smoothstep(.6, .85, p.g);
    // rock: cliffs, and ground the satellite sees as bare where it is steep
    float rough = noise(q / 11.) * .6 + noise(q / 4.) * .4, rock = smoothstep(.95, 1.35, steep + (rough - .5) * .5 + p.r * .28) * (1. - tr) * (1. - .6 * wd);
    float amount = mix(mix(band(open, f), band(woods, f), wd), band(trail, f), tr); amount = mix(amount, amount * (.2 + .6 * smoothstep(.55, .2, rough)), rock); amount = mix(amount, amount * .35, road * paved);
    amount *= 1. - .12 * clamp(R.z, 0., 1.) * (1. - tr);      // wind scours crests first
    float s = smoothstep(n - .06, n + .06, amount * 1.12 - .06);
    vec3 dirt = mix(vec3(.80,.67,.46), vec3(.67,.55,.39), noise(q / 30.)); dirt = mix(dirt, vec3(.70,.66,.44), .35 * noise(q / 90. + 7.)); dirt = mix(dirt, vec3(.60,.50,.35), wd * .6); dirt *= 1. + near * (noise(q / 1.6) - .5) * .22;
    float layers = noise(vec2(ht / 5. + noise(q / 40.) * 3., (q.x + q.y) / 160.)); vec3 stone = mix(vec3(.45,.41,.38), vec3(.68,.62,.54), layers * .7 + rough * .3);
    dirt = mix(dirt, stone, max(rock, smoothstep(.75, 1.2, steep) * .6));
    vec3 white = mix(vec3(.975,.97,.95), vec3(1.), tr); white *= 1. - near * .05 * noise(vec2(q.x + q.y * .4, q.y - q.x * .4) / vec2(2.2, 7.)) * (1. - tr);
    vec3 col = mix(dirt, white, s); col = mix(col, vec3(.42,.46,.33), wd * .34);
    col = mix(col, mix(vec3(.66,.55,.40), mix(vec3(.47,.44,.42), vec3(.80,.79,.77), s * .6), paved), road * (.45 + .4 * paved));
    float bumps = near * .27 * (1. - .75 * tr); vec2 e = vec2(1.5, 0.); vec2 jog = vec2(noise((q + e) / 5.) - noise((q - e) / 5.), noise((q + e.yx) / 5.) - noise((q - e.yx) / 5.)) * bumps + rock * (vec2(noise((q + e * 2.) / 9.) - noise((q - e * 2.) / 9.), noise((q + e.yx * 2.) / 9.) - noise((q - e.yx * 2.) / 9.)) * 1.1);
    vec3 N3 = normalize(vec3(-(sl + jog) * ex, 1.)); float l = dot(N3, ${SUN});
    col = lightOn(col, (.16 + 1.12 * l) * mix(.42, 1., R.w), .5 + .5 * R.z);
    float edge = smoothstep(.12, .3, c.g) * (1. - smoothstep(.3, .5, c.g)); col *= 1. - .13 * edge * smoothstep(.2, .6, c.r + .35);      // shaded edge where a trail is cut through the woods
    // contour lines every 100 feet, heavier every 500
    float k = ht / 30.48, w = fwidth(k), thin = 1. - smoothstep(.5, 1.3, abs(fract(k - .5) - .5) / max(w, 1e-4)), k5 = k / 5., w5 = fwidth(k5), bold = 1. - smoothstep(.7, 1.6, abs(fract(k5 - .5) - .5) / max(w5, 1e-4));
    col = mix(col, vec3(.45,.30,.18), max(thin * .17 * (1. - smoothstep(.15, .4, w)), bold * .34 * (1. - smoothstep(.15, .4, w5))));
    float ice = 1. - .75 * band(open, f); vec3 lake = mix(vec3(.80,.85,.86), vec3(.47,.61,.63), ice); lake *= 1. + .05 * noise(q / vec2(18., 5.));
    col = mix(col, lake, smoothstep(.35, .6, c.b) * (1. - smoothstep(.22, .5, steep))); col = mix(col, mix(vec3(.66,.75,.79), vec3(.42,.57,.61), ice), smoothstep(.3, .6, p.b) * .75 * (1. - tr));
    o = vec4(col * a, a);
  }`;
  const TREE_V = HEAD + `
  layout(location=0) in vec4 p; layout(location=1) in vec4 t; uniform float size, kind, dust; out vec3 col; out vec3 tw; ${LIGHT}
  void main(){
    float v = fract(sin(dot(t.xy, vec2(127.1, 311.7))) * 43758.5), v2 = fract(v * 57.31), turn = v * 6.28, cs = cos(turn), sn = sin(turn);
    float tall = (kind > .5 ? 15. : 19.) * t.w, wide = (kind > .5 ? 6.4 : 5.6 + 1.6 * v2) * t.w; vec2 xy = mat2(cs, sn, -sn, cs) * p.xy;
    vec3 at = vec3(t.xy + xy * wide / size, t.z + p.z * tall - 1.);
    float trunk = step(p.w, -.5), l = .44 + .36 * dot(normalize(xy + 1e-4), vec2(-.707)) + .26 * p.z;
    vec3 base = kind > .5 ? mix(vec3(.44,.37,.31), vec3(.60,.52,.43), v) : mix(vec3(.20,.31,.20), vec3(.38,.47,.28), v); base = mix(base, vec3(.36,.26,.18), trunk);
    base = mix(base, vec3(.95,.96,.95), dust * (1. - trunk) * clamp(p.w * (kind > .5 ? .45 : .95) + .12, 0., 1.));
    col = lightOn(base, l + .12, .35 + .65 * p.z); tw = vec3(xy, kind > .5 && trunk < .5 ? p.z : -1.); gl_Position = place(at);
  }`;
  const TREE_F = `#version 300 es
  precision highp float; in vec3 col; in vec3 tw; out vec4 o;
  void main(){ if (tw.z > 0.) { vec2 g = floor(vec2(atan(tw.y, tw.x) * 4.5 + tw.z * 3., tw.z * 15.)); if (fract(sin(dot(g, vec2(12.99, 78.23))) * 43758.5) > .60) discard; } o = vec4(col, 1.); }`;      // leafless crowns: see-through between the twigs
  const SOLID_F = `#version 300 es
  precision mediump float; in vec3 col; out vec4 o; void main(){ o = vec4(col, 1.); }`;
  const SOLID_V = HEAD + `
  layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec4 c; uniform vec3 open; uniform vec2 span; out vec3 col; ${LIGHT}
  void main(){
    float f = clamp((p.z - span.x) / max(1., span.y - span.x), 0., 1.), snow = f < .5 ? mix(open.x, open.y, f * 2.) : mix(open.y, open.z, f * 2. - 1.);
    col = lightOn(mix(c.rgb, vec3(.97,.97,.95), c.a * smoothstep(.25, .8, snow) * .9), .3 + .85 * dot(n, ${SUN}), .8); gl_Position = place(p);
    if (distance(p.xy, vec2(.5)) > .47) gl_Position = vec4(2., 2., 2., 1.);
  }`;
  const LINE_V = HEAD + `
  layout(location=0) in vec2 q; layout(location=1) in vec3 a; layout(location=2) in vec3 b; layout(location=3) in vec4 cw; uniform vec2 view; uniform float width, halo, slim; out vec3 col; out float side;
  void main(){
    vec4 A = place(a), B = place(b); if (A.w < 1e-6 || B.w < 1e-6 || distance(a.xy, vec2(.5)) > .47) { gl_Position = vec4(2.,2.,2.,1.); return; }
    vec2 d = (B.xy / B.w - A.xy / A.w) * view; float len = length(d); d = len < 1e-4 ? vec2(1.,0.) : d / len; vec2 n = vec2(-d.y, d.x);
    float w = cw.w < 0. ? -width * cw.w * slim + halo * slim : width * cw.w + halo; vec4 P = mix(A, B, q.x); P.xy += (n * q.y + d * (q.x * 2. - 1.) * .5) * w / view * P.w; gl_Position = P;
    col = halo > 0. ? vec3(.985,.96,.88) : cw.rgb; side = q.y;
  }`;
  const LINE_F = `#version 300 es
  precision highp float; in vec3 col; in float side; uniform float halo; out vec4 o;
  void main(){ float a = (1. - smoothstep(.72, 1., abs(side))) * (halo > 0. ? .8 : 1.); o = vec4(col * a, a); }`;

  function program(v, f) {
    const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); }
    return { p, u };
  }
  function buffer(kind, data) { const b = gl.createBuffer(); gl.bindBuffer(kind, b); gl.bufferData(kind, data, gl.STATIC_DRAW); return b; }
  function attr(loc, n, stride, off, div) { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, gl.FLOAT, false, stride * 4, off * 4); gl.vertexAttribDivisor(loc, div || 0); }
  /** Tree shapes as triangles: x, y, height (0 to 1), and how much snow the spot holds (-1 = trunk). */
  function crown(kind, near) {
    const o = [], S = near ? 6 : 5, ring = (r0, z0, s0, r1, z1, s1, n = S) => { for (let k = 0; k < n; k++) { const a = k / n * 6.2832, c = (k + 1) / n * 6.2832, A = [Math.cos(a) * r0, Math.sin(a) * r0, z0, s0], B = [Math.cos(c) * r0, Math.sin(c) * r0, z0, s0], C = [Math.cos(a) * r1, Math.sin(a) * r1, z1, s1], D = [Math.cos(c) * r1, Math.sin(c) * r1, z1, s1]; if (r0) o.push(...A, ...B, ...C); if (r1) o.push(...B, ...D, ...C); } };
    if (kind) { if (near) { ring(.1, 0, -1, .08, .3, -1, 3); ring(.02, .2, 0, .78, .4, .1); ring(.78, .4, .1, 1, .62, .3); ring(1, .62, .3, .62, .86, .8); ring(.62, .86, .8, 0, 1, 1); } else { ring(.05, .12, 0, 1, .55, .2); ring(1, .55, .2, 0, 1, 1); } }
    else if (near) { ring(.12, 0, -1, .1, .16, -1, 3); ring(1, .1, .55, 0, .58, .25); ring(.76, .36, .65, 0, .8, .35); ring(.5, .6, .8, 0, 1, 1); }
    else ring(1, .06, .25, 0, 1, .9);
    return new Float32Array(o);
  }
  /* Detail drops by itself on slower machines: `reach` is how near, in metres, a tree must be to get its full
   * shape, and `share` how many trees are drawn. Judged from the gap between frames while the map moves. */
  let reach = 2600, share = 1, before = 0, slow = 0, count = 0;
  function pace() {
    const now = performance.now(), gap = now - before; before = now; if (!map.isMoving() || gap > 1500) { slow = count = 0; return; }
    count++; slow += gap; if (count < 14) return;
    if (slow / count > 48) { if (reach > 500) reach *= .5; else if (share > .4) share -= .2; } slow = count = 0; K.detail = [Math.round(reach), +share.toFixed(1)];
  }
  function upload(m) {
    if (!prog) prog = { ground: program(GROUND_V, GROUND_F), tree: program(TREE_V, TREE_F), solid: program(SOLID_V, SOLID_F), line: program(LINE_V, LINE_F) };
    const g = { bufs: [], vaos: [], m }, vao = () => { const v = gl.createVertexArray(); gl.bindVertexArray(v); g.vaos.push(v); return v; }, buf = (k, d) => { const b = buffer(k, d); g.bufs.push(b); return b; };
    g.ground = vao(); buf(gl.ARRAY_BUFFER, m.V); attr(0, 1, 1, 0); buf(gl.ELEMENT_ARRAY_BUFFER, m.I); g.count = m.I.length;
    g.trees = m.trees.map((t, kind) => { const inst = buf(gl.ARRAY_BUFFER, t.all), shape = pts => { const v = vao(); buf(gl.ARRAY_BUFFER, pts); attr(0, 4, 4, 0); return { v, n: pts.length / 4 }; }; return { ...t, all: null, inst, near: shape(crown(kind, true)), far: shape(crown(kind, false)) }; });
    g.solid = vao(); buf(gl.ARRAY_BUFFER, m.solid); attr(0, 3, 10, 0); attr(1, 3, 10, 3); attr(2, 4, 10, 6); g.solidN = m.solid.length / 10;
    g.line = vao(); buf(gl.ARRAY_BUFFER, new Float32Array([0, -1, 1, -1, 0, 1, 1, 1])); attr(0, 2, 2, 0); buf(gl.ARRAY_BUFFER, m.lines); attr(1, 3, 10, 0, 1); attr(2, 3, 10, 3, 1); attr(3, 4, 10, 6, 1); g.lineN = m.lines.length / 10;
    gl.bindVertexArray(null);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.activeTexture(gl.TEXTURE0);
    const tex = fill => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); fill(); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); return t; };
    const pic = c => tex(() => { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D); });
    g.tex = [pic(m.mc), pic(m.pc), tex(() => m.fine.forEach(([w, D], k) => gl.texImage2D(gl.TEXTURE_2D, k, gl.RGBA16F, w, w, 0, gl.RGBA, gl.FLOAT, D)))];
    m.V = m.I = m.mc = m.pc = m.fine = m.trees = m.solid = m.lines = m.at = null;        // the graphics card has them now
    return g;
  }
  function release(g) { if (!g) return; g.bufs.forEach(b => gl.deleteBuffer(b)); g.vaos.forEach(v => gl.deleteVertexArray(v)); g.tex.forEach(t => gl.deleteTexture(t)); }

  const layer = {
    id: 'model3d', type: 'custom', renderingMode: '3d',
    onAdd(mp, g) { gl = g; }, onRemove() { release(G); G = null; prog = null; },
    render(g0, args) {
      if (K.pending) { release(G); G = null; try { G = upload(K.pending); } catch (e) { console.error(e); K.on = false; } K.pending = null; }
      if (!G || !map.terrain) return; pace();
      const P = args.defaultProjectionData.mainMatrix, { b, metre, size, d } = G.m, ex = map.terrain.exaggeration, dx = b.x1 - b.x0, dy = b.y1 - b.y0;
      // mercator matrix re-based on this mountain, in double precision so nothing jitters
      const M = new Float64Array(16); for (let r = 0; r < 4; r++) { M[r] = P[r] * dx; M[4 + r] = P[4 + r] * dy; M[8 + r] = P[8 + r] * metre; M[12 + r] = P[12 + r] + P[r] * b.x0 + P[4 + r] * b.y0; }
      const zz = [P[2], P[6], P[10]], ww = [P[3], P[7], P[11]], q = ww.reduce((a, v, k) => Math.abs(v) > Math.abs(ww[a]) ? k : a, 0), A = zz[q] / ww[q], B = M[14] - A * M[15], perM = Math.hypot(...ww) * metre;
      const use = (pr, pull) => { gl.useProgram(pr.p); gl.uniformMatrix4fv(pr.u.M, false, new Float32Array(M)); gl.uniform2f(pr.u.AB, A, B); gl.uniform1f(pr.u.ex, ex); gl.uniform1f(pr.u.pull, pull * perM); };
      const s = snow || { open: [1, 1, 1], woods: [1, 1, 1], trail: [1, 1, 1], lo: 0, hi: 1, dust: 0 };
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.disable(gl.CULL_FACE); gl.disable(gl.STENCIL_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      use(prog.ground, 70 * ex); const u = prog.ground.u; ['cover', 'paint', 'relief'].forEach((n, k) => { gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(gl.TEXTURE_2D, G.tex[k]); gl.uniform1i(u[n], k); }); gl.activeTexture(gl.TEXTURE0);
      gl.uniform1i(u.N, G.m.N); gl.uniform3fv(u.open, s.open); gl.uniform3fv(u.woods, s.woods); gl.uniform3fv(u.trail, s.trail); gl.uniform2f(u.span, s.lo, s.hi); gl.uniform1f(u.size, size);
      gl.bindVertexArray(G.ground); gl.drawElements(gl.TRIANGLES, G.count, gl.UNSIGNED_INT, 0);
      // trees are drawn block by block: blocks off screen are skipped, and only near ones get the full shape
      use(prog.tree, 72 * ex); const t = prog.tree.u; gl.uniform1f(t.size, size); gl.uniform1f(t.dust, s.dust); const { CH, span } = G.m, seen = [];
      for (let c = 0; c < CH * CH; c++) {
        let out = 63, dist = 1e9; for (let k = 0; k < 8; k++) { const x = (c % CH + (k & 1)) / CH, y = ((c / CH | 0) + (k >> 1 & 1)) / CH, z = span[c][k >> 2] * ex, X = M[0] * x + M[4] * y + M[8] * z + M[12], Y = M[1] * x + M[5] * y + M[9] * z + M[13], w = M[3] * x + M[7] * y + M[11] * z + M[15]; out &= (X < -w ? 1 : 0) | (X > w ? 2 : 0) | (Y < -w ? 4 : 0) | (Y > w ? 8 : 0) | (w < 0 ? 16 : 0); dist = Math.min(dist, w / perM); }
        if (!out) seen.push([c, !G.m.low && dist < reach]);
      }
      G.trees.forEach((g, kind) => { gl.uniform1f(t.kind, kind); for (const near of [true, false]) { const shape = near ? g.near : g.far; gl.bindVertexArray(shape.v); gl.bindBuffer(gl.ARRAY_BUFFER, g.inst); for (const [c, n] of seen) if (n === near && g.first[c][1]) { attr(1, 4, 4, g.first[c][0] * 4, 1); gl.drawArraysInstanced(gl.TRIANGLES, 0, shape.n, Math.ceil(g.first[c][1] * share)); } } });
      if (G.solidN && map.getZoom() > 12.2) { use(prog.solid, 72 * ex); gl.uniform3fv(prog.solid.u.open, s.open); gl.uniform2f(prog.solid.u.span, s.lo, s.hi); gl.bindVertexArray(G.solid); gl.drawArrays(gl.TRIANGLES, 0, G.solidN); }
      const zm = map.getZoom(), px = devicePixelRatio || 1, width = Math.min(4.4, 1.25 + (zm - 11.3) * .95) * px; gl.depthMask(false); gl.bindVertexArray(G.line);
      for (const halo of [1.4 * px, 0]) { use(prog.line, 100 * ex); const l = prog.line.u; gl.uniform2f(l.view, gl.drawingBufferWidth, gl.drawingBufferHeight); gl.uniform1f(l.width, width); gl.uniform1f(l.halo, halo); gl.uniform1f(l.slim, Math.max(.3, Math.min(1, 1 - (zm - 13.4) * .4))); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, G.lineN); }
      gl.depthMask(true); gl.bindVertexArray(null);
    }
  };

  // ---------- when to show ----------
  const empty = { type: 'FeatureCollection', features: [] };
  const middle = (p, half) => { for (let k = 1, l = 0; k < p.length; k++) { const s = Math.hypot(p[k][0] - p[k - 1][0], p[k][1] - p[k - 1][1]); if (l + s >= half && s) { const f = (half - l) / s; return [p[k - 1][0] + (p[k][0] - p[k - 1][0]) * f, p[k - 1][1] + (p[k][1] - p[k - 1][1]) * f]; } l += s; } return p[p.length >> 1]; };
  function names(m) {
    const best = {}; if (m) { const add = (n, c, lift, p) => { if (!n) return; let l = 0; for (let k = 1; k < p.length; k++) l += Math.hypot(p[k][0] - p[k - 1][0], p[k][1] - p[k - 1][1]); const id = n + lift; if (!best[id] || best[id].l < l) best[id] = { n, c, lift, p, l }; };
      m.runs.forEach(r => add(r.name, COLOR[r.dif] || NONE, 0, r.p)); m.lifts.forEach(l => add(l.name, LIFT, 1, l.p));
      m.water.forEach(w => { const l = best['~' + w.name]; if (w.name && w.p.length > 1 && !l) { add(w.name, '#3f6f7c', 1, w.p); const o = best[w.name + 1]; if (o && o.p === w.p) { o.l *= .25; o.lake = w.kind === 2; } } });
      (m.d.k || []).forEach(([n, h, x, y]) => { best['^' + n] = { n: n + (h ? '\n' + Math.round(h * 3.28084).toLocaleString('en-US') + ' ft' : ''), c: '#5b3a22', lift: 0, p: [[x / 4095, y / 4095]], l: 9 }; }); }
    map.getSource('trailnames').setData(m ? { type: 'FeatureCollection', features: Object.values(best).filter(o => { if (o.lake) { const q = o.p.reduce((a, p) => [a[0] + p[0] / o.p.length, a[1] + p[1] / o.p.length], [0, 0]); o.p = [q]; } const [u, v] = middle(o.p, o.l / 2); return Math.hypot(u - .5, v - .5) < .46; }).map(o => ({ type: 'Feature', properties: { n: o.n, c: o.c, lift: o.lift, rank: -o.l }, geometry: { type: 'Point', coordinates: (([u, v]) => [lonOf(m.b.x0 + (m.b.x1 - m.b.x0) * u), latOf(m.b.y0 + (m.b.y1 - m.b.y0) * v)])(middle(o.p, o.l / 2)) } })) } : empty);
  }
  function hide() { token++; if (K.active == null && !G) return; K.active = null; K.ready = false; K.pending = null; if (G) { release(G); G = null; } names(null); K.onchange && K.onchange(); map.triggerRepaint(); }
  async function show(i) {
    const t = ++token; K.active = i; K.ready = false; K.onchange && K.onchange();
    try {
      const m = await build(i); if (t !== token) return;
      K.pending = m; K.ready = true; names(m); K.onchange && K.onchange(); map.triggerRepaint();
    } catch (e) { if (t === token) { K.active = null; K.failed = i; names(null); K.onchange && K.onchange(); } }
  }
  function check() {
    const z = map.getZoom(); if (!K.on || z < (K.active == null ? IN : OUT)) { K.failed = null; return hide(); }
    const c = map.getCenter(), kx = Math.cos(c.lat * Math.PI / 180); let best = null, bd = 0.055;
    RESORTS.forEach((r, i) => { const d = Math.hypot((r.c[0] - c.lng) * kx, r.c[1] - c.lat) * (i === K.active ? .8 : 1); if (d < bd) { bd = d; best = i; } });
    if (best == null) return hide(); if (best !== K.active && best !== K.failed) show(best);
  }
  /** Snow and bare ground for the chosen day: shares 0..1 at base, middle and summit. */
  K.setSnow = s => { snow = s; if (G) map.triggerRepaint(); };
  /** Light or full mountains. The one on screen is rebuilt and stays visible until the new one is ready. */
  K.setLow = low => { if (K.low === low) return; K.low = low; reach = small() ? 1100 : 2600; share = 1; slow = count = 0; if (K.active != null) show(K.active); };
  K.enable = on => { K.on = on; check(); };
  K.start = mp => { map = mp; map.addLayer(layer, 'ringlab'); map.on('moveend', check); let last = 0; map.on('move', () => { const n = performance.now(); if (n - last > 250) { last = n; if (map.getZoom() < OUT) check(); } }); check(); };
  /** Zoom that fits a mountain of half-width h metres in the free part of the screen. */
  K.zoomFor = (h, lat, room) => Math.max(IN + .3, Math.min(14, Math.log2(EARTH * Math.cos(lat * Math.PI / 180) / 512 / (2 * h / room))));
})();
