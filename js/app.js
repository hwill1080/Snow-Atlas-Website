(function () {
  'use strict';
  const $ = s => document.querySelector(s), D = SnowData, M = SnowModel, IN = 1 / 2.54, FT = 3.28084;
  const el = (h) => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstChild; };
  const fold = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();      // so “Cote” finds “Côte”
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const num = n => Math.round(n).toLocaleString('en-US'), inch = cm => { const v = cm * IN; return v > 0 && v < 0.95 ? (v < 0.1 ? '0' : v.toFixed(1)) : String(Math.round(v)); };
  const F = c => Math.round(c * 1.8 + 32);
  const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('sa-' + k)) ?? d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('sa-' + k, JSON.stringify(v)); } catch (e) { } } };
  const STATE = { AK: 'Alaska', AZ: 'Arizona', CA: 'California', CO: 'Colorado', CT: 'Connecticut', IA: 'Iowa', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', MA: 'Massachusetts', MD: 'Maryland', ME: 'Maine', MI: 'Michigan', MN: 'Minnesota', MT: 'Montana', NC: 'North Carolina', ND: 'North Dakota', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NV: 'Nevada', NY: 'New York', OR: 'Oregon', PA: 'Pennsylvania', SD: 'South Dakota', TN: 'Tennessee', UT: 'Utah', VA: 'Virginia', VT: 'Vermont', WA: 'Washington', WI: 'Wisconsin', WV: 'West Virginia', WY: 'Wyoming',
    AB: 'Alberta', BC: 'British Columbia', MB: 'Manitoba', NB: 'New Brunswick', NL: 'Newfoundland and Labrador', NS: 'Nova Scotia', NT: 'Northwest Territories', ON: 'Ontario', PE: 'Prince Edward Island', QC: 'Quebec', SK: 'Saskatchewan', YT: 'Yukon',
    // European countries carry an “e” in front, because some codes are also states or provinces (SK, DE)
    eAD: 'Andorra', eAT: 'Austria', eBA: 'Bosnia and Herzegovina', eBG: 'Bulgaria', eBY: 'Belarus', eCH: 'Switzerland', eCY: 'Cyprus', eCZ: 'Czechia', eDE: 'Germany', eES: 'Spain', eFI: 'Finland', eFR: 'France', eGB: 'United Kingdom', eGR: 'Greece', eHR: 'Croatia', eHU: 'Hungary', eIS: 'Iceland', eIT: 'Italy', eLI: 'Liechtenstein', eLT: 'Lithuania', eLV: 'Latvia', eME: 'Montenegro', eMK: 'North Macedonia', eNO: 'Norway', ePL: 'Poland', eRO: 'Romania', eRS: 'Serbia', eRU: 'Russia', eSE: 'Sweden', eSI: 'Slovenia', eSK: 'Slovakia', eUA: 'Ukraine', eXK: 'Kosovo',
    sAR: 'Argentina', sCL: 'Chile', oAU: 'Australia', oNZ: 'New Zealand' };
  const CANADA = 'BC AB SK MB ON QC NB NS PE NL YT NT'.split(' '), countryOf = s => ({ e: 'Europe', s: 'South America', o: 'Oceania' })[s[0]] || (CANADA.includes(s) ? 'Canada' : 'United States');

  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const SNOW = ['#dbe3dd', '#bfd2d3', '#9abbc7', '#739fb6', '#517f9f', '#3b6189', '#2e4672', '#262f5a'].map(hex);
  const TRAIL = ['#efe0a6', '#e2cf80', '#cdbb62', '#acab58', '#88994f', '#648549', '#456f43', '#2c553a'].map(hex);
  const HEAT = ['#8f3226', '#bb5f36', '#d7994c', '#e2c56c', '#a9b160', '#66904f', '#2f6a45'].map(hex);
  const DIRT = ['#e3e8e0', '#d9cfae', '#c7a873', '#a97f4c', '#825a34', '#553620'].map(hex);
  const GRADE = ['#7a4f2e', '#b98d55', '#d8cda4', '#8fb4c3', '#34598a'].map(hex);   // F D C B A
  const RAIN = ['#e9e2cc', '#c9cfd0', '#9fb2c0', '#7390ab', '#56688f', '#4a4370'].map(hex);
  const WARM = ['#2e4672', '#517f9f', '#9abbc7', '#e6dcc0', '#dba35c', '#b8552f', '#7f2a20'].map(hex);
  const WIND = ['#e9e2cc', '#d3d3b4', '#b3bb98', '#8b9c86', '#637a77', '#43565f'].map(hex);
  const ICE = ['#e9e2cc', '#cfdcdc', '#a5c6cf', '#74a5b8', '#4a7c99', '#2f4f74'].map(hex);
  const DROP = ['#e6cf9a', '#d6ac6c', '#bd8149', '#9c5b38', '#74392a', '#4d221c'].map(hex);

  const ICON = {
    quality: '<path d="M4 19 13 4l4 6 2-2 5 11z"/><path d="m9.500 10 2.500-.800 1.500 1.800 2-2"/>',
    snow: '<path d="M14 2v18M6.200 6.500l15.600 9M21.800 6.500l-15.600 9M11.500 3.500 14 6l2.500-2.500M11.500 18.500 14 16l2.500 2.500"/>',
    forecast: '<path d="M7 12a4 4 0 0 1 .500-8 6 6 0 0 1 11.200 1.300A3.500 3.500 0 0 1 20 12z"/><path d="M9 15v.100M14 15v.100M19 15v.100M11.500 19v.100M16.500 19v.100" stroke-width="2.600"/>',
    base: '<path d="M2 20 14 4l12 16z"/><path d="M5 16h18l3 4H2z" fill="currentColor"/>',
    summit: '<path d="M2 20 14 4l12 16z"/><path d="m14 4 4.500 6-2.500-.700-2 2-2-2-2.500.700z" fill="currentColor"/>',
    trails: '<path d="M4 20 13 3l11 17"/><path d="M13 5c-3 4 4 5 1 9-2 2.500 1 4 0 6"/>',
    woods: '<path d="M8 3 3 11h2.500L2 17h12l-3.500-6H13zM8 17v3M20 7l-4 6h2l-2.500 4h9L22 13h2zM20 17v3"/>',
    weather: '<path d="M7 11a4 4 0 0 1 .5-8 6 6 0 0 1 11.200 1.300A3.300 3.300 0 0 1 20 11zM9 14l-1.500 4M14 14l-1.500 4M19 14l-1.500 4"/>',
    plain: '<path d="m3 5 7-2.500 8 2.500 7-2.500v15L18 20l-8-2.500L3 20zM10 2.500v15M18 5v15"/>',
    topo: '<path d="M2 20c4-1 6-15 11-15s8 14 13 15"/><path d="M7 20c2-1 3.500-9 6-9s5 8 8 9M11 20c.700-.500 1-3 2-3s2 2.500 3 3"/>'
  };
  const MODES = {
    quality: { t: 'Best skiing', kind: 'heat', ramp: HEAT, unit: '', subs: [['day', 'Chosen day'], ['best', 'Best day ahead']], sub: 'day', views: {
      day: { min: 'Score of at least', help: 'A 0 to 100 score for the chosen day, from base, open terrain, fresh snow, surface, weather and mountain size.' },
      best: { min: 'Best score of at least', help: 'Each mountain’s highest score from today to the end of the forecast. The list says which day. Days more than a week out are rough.' }
    }, max: 100, cap: 'Color shows how good the skiing should be. Rain, thaw, ice and wind pull a mountain down.' },
    snow: { t: 'Snowfall', kind: 'mound', ramp: SNOW, unit: '″', subs: [['1', '24 hours'], ['3', '3 days'], ['7', '7 days']], sub: '3', help: 'Snow that fell in the days ending on the chosen date.', cap: 'Taller hills mean more snowfall.' },
    forecast: { t: 'Predicted snow by date', kind: 'mound', ramp: SNOW, unit: '″', subs: [['total', 'In total'], ['day', 'That day'], ['net', 'After melt']], sub: 'total', src: 'nat', help: '', cap: '' },
    base: { t: 'Base depth', kind: 'mound', ramp: SNOW, unit: '″', src: 'all', help: '', cap: 'Taller hills mean a deeper base.' },
    summit: { t: 'Summit depth', kind: 'mound', ramp: SNOW, unit: '″', src: 'all', help: '', cap: 'Taller hills mean a deeper summit.' },
    trails: { t: 'Trails open', kind: 'mound', ramp: TRAIL, unit: '%', max: 100, src: 'all', help: 'Estimated from depth and snowmaking. Open a mountain to enter the official count.', cap: 'Taller hills have more of their trails open.' },
    woods: { t: 'Snow vs. dirt', subs: [['grade', 'Snowy grade'], ['dirt', 'Dirt overall'], ['depth', 'Woods depth'], ['quality', 'Woods quality'], ['wdirt', 'Woods dirt'], ['tdirt', 'Trail dirt']], sub: 'grade', views: {
      grade: { kind: 'heat', ramp: GRADE, unit: '', max: 100, less: false, min: 'Grade score of at least', help: 'How snowy the whole place is, not just the trails. A is deep white woods, F is mostly bare ground.', cap: 'Blue is snowy, brown is bare. The score counts ground covered, depth in the woods and fresh snow.' },
      dirt: { kind: 'mound', ramp: DIRT, unit: '%', max: 100, less: true, min: 'Dirt of no more than', help: 'Share of all the ground showing through, woods and trails together. The rest is snow.', cap: 'Taller, browner hills mean more dirt.' },
      depth: { kind: 'mound', ramp: SNOW, unit: '″', max: 0, less: false, min: 'Woods snow of at least', help: 'Natural snow on the forest floor. Branches catch some, and snow guns do not reach here.', cap: 'Taller hills mean deeper snow in the woods.' },
      quality: { kind: 'heat', ramp: HEAT, unit: '', max: 100, less: false, min: 'Woods score of at least', help: 'A 0 to 100 score for the snow in the woods, from its depth, fresh snow, thaw, rain and ice.', cap: 'Green is deep, soft snow. Red is thin, wet or icy.' },
      wdirt: { kind: 'mound', ramp: DIRT, unit: '%', max: 100, less: true, min: 'Dirt of no more than', help: 'Share of the forest floor with no snow on it.', cap: 'Taller, browner hills mean more dirt in the woods.' },
      tdirt: { kind: 'mound', ramp: DIRT, unit: '%', max: 100, less: true, min: 'Dirt of no more than', help: 'Share of all trail ground with no snow on it, natural or man-made. Closed trails count, so the open ones will look better than this.', cap: 'Taller, browner hills mean more dirt on the trails.' }
    } },
    weather: { t: 'Rain, warmth and wind', subs: [['rain', 'Rain'], ['high', 'High temp'], ['wind', 'Wind'], ['ice', 'Ice risk']], sub: 'rain', views: {
      rain: { kind: 'mound', ramp: RAIN, unit: '″', max: 2, less: true, min: 'Rain of no more than', help: 'Rain at the base on the chosen day.', cap: 'Taller, darker hills mean more rain. The list starts with the driest.' },
      high: { kind: 'heat', ramp: WARM, unit: '°', max: 60, less: true, min: 'High of no more than', help: 'The day’s high at the base, in °F. Snow softens above freezing and melts fast above 40°.', cap: 'Blue is cold and holds snow. Red is a thaw. The list starts with the coldest.' },
      wind: { kind: 'mound', ramp: WIND, unit: ' mph', max: 80, less: true, min: 'Gusts of no more than', help: 'Strongest daytime gust. Upper lifts often close above about 40 to 50 mph.', cap: 'Taller hills mean stronger gusts. The list starts with the calmest.' },
      ice: { kind: 'mound', ramp: ICE, unit: '%', max: 100, less: true, min: 'Ice risk of no more than', help: 'Chance of a hard, icy surface: a thaw or rain in the last three days, then a freeze, with little new snow on top.', cap: 'Taller, bluer hills mean more ice. The list starts with the least.' }
    } },
    topo: { t: 'Mountain heights', kind: 'topo', ramp: DROP, unit: ' ft', help: 'The real terrain, raised. Each label gives the summit height and vertical drop. Contour lines join points of equal height, and get closer together as you zoom in.', max: 4500, cap: 'Bigger, darker peaks have more vertical drop. The land is stretched upward so ranges read from far away.' }
  };
  // the chosen reading of a view with several supplies its own colours, unit and wording
  const setSub = (m, v) => { m.sub = v; if (m.views) Object.assign(m, m.views[v]); };
  Object.values(MODES).forEach(m => { if (m.views) setSub(m, m.sub); });
  const letter = v => 'FDCBA'[Math.max(0, Math.min(4, Math.floor(Math.round(v) / 20)))];
  MODES.plain = { t: 'Just the map', kind: 'plain', ramp: DROP, unit: '', max: 100, help: 'The raised land, contour lines and mountain names, nothing else. Click a mountain to see it in 3D. Pick any view above to bring everything back.', cap: '' };
  const FHELP = { total: ['All the snow expected from tomorrow through the chosen date.', 'Taller hills mean more snow on the way.'], day: ['Snow expected on the chosen date alone.', 'Taller hills mean more snow that day.'], net: ['How much deeper the snow will be than today, after rain, warmth and settling.', 'Flat ground means no gain, or a loss.'] };

  // views that can count natural snow alone, or natural snow plus what the snow guns make
  const SRC = [['nat', 'Natural only'], ['all', 'With snowmaking']], SHELP = {
    forecast: { nat: 'Only snow falling from the sky.', all: 'Falling snow plus what the snow guns should add to the trails when it is cold enough.' },
    base: { nat: 'Natural snow on the ground at the bottom of the lifts. Nothing from snow guns.', all: 'Snow on the trails at the bottom of the lifts, natural and man-made together.' },
    summit: { nat: 'Natural snow on the ground at the top of the mountain. Nothing from snow guns.', all: 'Snow on the trails at the top of the mountain, natural and man-made together.' },
    trails: { nat: 'Trails that natural snow alone could open.', all: 'Estimated from natural snow and snowmaking. Open a mountain to enter the official count.' } };
  const natural = mode => MODES[mode].src === 'nat';

  const ui = { mode: 'quality', day: 0, sort: 'best', sel: null, ikon: false, bonus: true, open: false, dist: 100, min: 0, saved: store.get('saved', []), fair: false, savedOnly: false, state: '', good: '', drop: 0, home: store.get('home', null),   // null until the visitor sets one
    actual: store.get('actual', {}) };
  let map, now, evals = [], cache = new Map(), maxes = {}, bests = null, shown = [];

  // ---------- numbers ----------
  const miles = (a, r) => { if (!a) return 0; const q = Math.PI / 180, h = Math.sin((r.c[1] - a.lat) * q / 2) ** 2 + Math.cos(a.lat * q) * Math.cos(r.c[1] * q) * Math.sin((r.c[0] - a.lon) * q / 2) ** 2; return 7917.6 * Math.asin(Math.sqrt(h)); };
  const drop = r => (r.hi - r.lo) * FT;
  const evalDay = i => { if (!cache.has(i)) cache.set(i, RESORTS.map((r, k) => M.evaluate(r, D.days[k], i, D.cal[k], now))); return cache.get(i); };
  /** Every forecast day for a mountain, best score first. */
  const outlookDays = i => { bests = bests || []; return bests[i] = bests[i] || Array.from({ length: D.horizon() - now + 1 }, (_, k) => ({ day: now + k, q: evalDay(now + k)[i].q })).sort((a, b) => b.q - a.q || a.day - b.day); };
  const key = r => r.n + r.s, isSaved = r => ui.saved.includes(key(r));
  const REGION = { Northeast: 'CT MA ME NH NJ NY PA RI VT', Southeast: 'MD NC TN VA WV', Midwest: 'IA IL IN MI MN ND SD WI', Rockies: 'CO ID MT NM UT WY', 'Far West': 'AZ CA NV OR WA', Alaska: 'AK',
    'Western Canada': 'BC AB YT NT', 'Canadian Prairies': 'SK MB', 'Eastern Canada': 'ON QC', 'Atlantic Canada': 'NB NS PE NL',
    'Alpine countries': 'eAT eCH eDE eFR eIT eLI eSI', 'Spain and Andorra': 'eES eAD', 'Nordic countries': 'eFI eIS eNO eSE', 'Central Europe': 'eCZ eHU ePL eSK', 'Baltics and Eastern Europe': 'eBY eLT eLV eRU eUA', 'Balkans and Southeast': 'eBA eBG eCY eGR eHR eME eMK eRO eRS eXK' };
  const inState = (r, s) => !s || (AREAS[s] ? countryOf(r.s) === s : REGION[s] ? REGION[s].split(' ').includes(r.s) : r.s === s);
  const share = (r, ks) => { const t = r.d.reduce((a, b) => a + b, 0); return t ? ks.reduce((a, k) => a + r.d[k], 0) / t : 0; };
  const goodFor = (r, g) => !g || (g === 'easy' ? r.d[0] >= 4 && share(r, [0]) >= 0.33 : g === 'hard' ? r.d[2] + r.d[3] >= 8 && share(r, [2, 3]) >= 0.4 : g === 'woods' ? r.gl > 0 : r.nt > 0);
  const fair = e => e.rain[0] < 1 && e.baseHi < 3 && e.ice < 35;
  const actualFor = r => { const a = ui.actual[r.n + r.s]; return a && a.date === D.add(D.start, ui.day) ? a : null; };
  /** Inches the snow guns should add to the trails at mid-mountain, from day a through day b. */
  const made = (i, a, b) => { let t = 0; for (let j = a; j <= b; j++) t += Math.max(0, evalDay(j)[i].man[1] - evalDay(j - 1)[i].man[1]); return t * IN; };
  /** The same day with no snow guns anywhere. */
  let bare = new Map();
  function noGuns(day) {
    if (!bare.has(day)) bare.set(day, RESORTS.map((r, i) => M.evaluate(Object.assign({}, r, { m: 0 }), D.days[i].map(d => Object.assign({}, d, { st: d.st.map(s => Object.assign({}, s, { man: 0 })) })), day, D.cal[i], now)));
    return bare.get(day);
  }
  function value(mode, i, e, day, sub) {
    const r = RESORTS[i];
    switch (mode) {
      case 'quality': return sub === 'best' ? outlookDays(i)[0].q : e.q;
      case 'weather': return sub === 'rain' ? e.rain[0] / 25.4 : sub === 'high' ? e.baseHi * 1.8 + 32 : sub === 'wind' ? e.gust * 0.621 : e.ice;
      case 'snow': return ({ 1: e.s1, 3: e.s3, 7: e.s7 })[sub] * IN;
      case 'forecast':
        if (sub === 'net') { const n = evalDay(now)[i]; return (e.nat[1] - n.nat[1] + (natural(mode) ? 0 : e.man[1] - n.man[1])) * IN; }
        if (sub === 'day') return e.snow[1] * IN + (natural(mode) || day < 1 ? 0 : made(i, day, day));
        { let t = 0; for (let j = now + 1; j <= day; j++) t += D.days[i][j].s[1]; return t * IN + (natural(mode) ? 0 : made(i, now + 1, day)); }
      case 'base': { if (natural(mode)) return e.nat[0] * IN; const a = day === ui.day && actualFor(r); return a && a.base != null ? a.base : e.base * IN; }
      case 'summit': return (natural(mode) ? e.nat[2] : e.summit) * IN;
      case 'trails': { if (natural(mode)) { const n = noGuns(day)[i]; return n.closed ? 0 : n.openF * 100; } const a = day === ui.day && actualFor(r); return a ? Math.min(100, a.n / a.of * 100) : e.openF * 100 * (e.closed ? 0 : 1); }
      case 'woods': { const g = e.woods; return { grade: g.snowy, dirt: g.dirt, depth: g.depth * IN, quality: g.quality, wdirt: g.woodsDirt, tdirt: g.trailDirt }[sub]; }
      default: return drop(r);
    }
  }
  /** Top of the scale is fixed across every date, so hills can be compared as the slider moves. */
  function scaleMax(mode, sub) {
    if (MODES[mode].max) return MODES[mode].max;
    const k = mode + sub + (MODES[mode].src || ''); if (maxes[k]) return maxes[k];
    const all = [];
    for (let d = mode === 'forecast' ? now + 1 : Math.max(0, now - 7); d <= D.horizon(); d++) evalDay(d).forEach((e, i) => { all.push(value(mode, i, e, d, sub)); });
    all.sort((a, b) => a - b);
    const top = Math.max(4, all[Math.floor(all.length * 0.96)]);
    return maxes[k] = [4, 6, 8, 12, 16, 20, 24, 32, 40, 48, 60, 72, 80, 96, 120, 160, 200, 240, 320].find(x => x >= top) || Math.ceil(top / 80) * 80;
  }
  const fmt = (v, mode) => mode === 'woods' && MODES.woods.sub === 'grade' ? `${letter(v)} ${Math.round(v)}` : MODES[mode].views && MODES[mode].unit && MODES[mode].unit !== '″' ? Math.round(v) + MODES[mode].unit : mode === 'quality' || mode === 'woods' && MODES.woods.sub === 'quality' ? String(Math.round(v)) : mode === 'trails' ? Math.round(v) + '%' : mode === 'topo' ? num(v) + ' ft' : (v < 0 && v > -0.5 ? '0' : v > 0 && v < 0.95 ? (v < 0.1 ? '0' : v.toFixed(1)) : Math.round(v)) + '″';
  const count = o => { const nat = ui.mode === 'trails' && natural('trails'), a = !nat && actualFor(o.r), e = nat ? noGuns(ui.day)[o.i] : evals[o.i]; return a ? `${a.n} of ${a.of} open (official)` : e.closed ? 'Likely closed' : `About ${e.runs} of ${o.r.r} open`; };
  const rgb = c => '#' + c.map(x => Math.round(x).toString(16).padStart(2, '0')).join('');
  const colorOf = (v, mode, mx) => { const R = MODES[mode].ramp; return rgb(R[Math.max(0, Math.min(R.length - 1, Math.floor(v / mx * R.length)))]); };
  const word = q => q >= 80 ? 'Excellent' : q >= 65 ? 'Very good' : q >= 50 ? 'Good' : q >= 35 ? 'Fair' : q >= 15 ? 'Poor' : 'Not worth the trip';

  // ---------- drawing ----------
  const distMax = () => !ui.home || ui.dist >= 100 ? Infinity : Math.round((40 * Math.pow(75, ui.dist / 100)) / 10) * 10;
  function draw(animate) {
    const mode = ui.mode, m = MODES[mode], sub = m.sub, mx = scaleMax(mode, sub), dm = distMax(), minV = (m.less ? 1 - ui.min / 100 : ui.min / 100) * mx;
    evals = evalDay(ui.day);
    if (mode === 'plain') { shown = []; SnowMap.setField([], m.ramp, m.kind, animate);
      map.getSource('resorts').setData({ type: 'FeatureCollection', features: RESORTS.map((r, i) => ({ type: 'Feature', id: i, geometry: { type: 'Point', coordinates: r.c }, properties: { i, icon: `p-${rgb(DROP[0])}-0`, size: 0.42, op: Mountain3D.ready && Mountain3D.active === i ? 0 : 1, rank: -drop(r), name: r.n, short: r.n, val: '' } })) });
      snowOn3D(); return;
    }
    const rows = RESORTS.map((r, i) => ({ r, i, e: evals[i], v: value(mode, i, evals[i], ui.day, sub), mi: miles(ui.home, r) }));
    shown = rows.filter(o => (!ui.ikon || o.r.k === 2 || (ui.bonus && o.r.k === 1)) && (!ui.open || !o.e.closed) && (!ui.fair || fair(o.e)) && (!ui.savedOnly || isSaved(o.r)) && inState(o.r, ui.state) && goodFor(o.r, ui.good) && drop(o.r) >= ui.drop && o.mi <= dm && (ui.min === 0 || (m.less ? o.v <= minV : o.v >= minV)));
    SnowMap.setField(shown.map(o => ({ lon: o.r.c[0], lat: o.r.c[1], v: m.kind === 'heat' ? Math.max(0.01, o.v / mx) : o.v / mx })), m.ramp, m.kind, animate);
    map.getSource('resorts').setData({ type: 'FeatureCollection', features: shown.map(o => {
      const topo = mode === 'topo', big = Math.min(1, drop(o.r) / 4200), nv = Math.max(0, Math.min(1, o.v / mx));
      return { type: 'Feature', id: o.i, geometry: { type: 'Point', coordinates: o.r.c }, properties: {
        i: o.i, icon: `p-${colorOf(o.v, mode, mx)}-${o.r.k ? 1 : 0}`, size: ui.sel === o.i ? 1.35 : topo ? 0.42 + big * 0.95 : 0.5 + nv * 0.4,
        op: Mountain3D.ready && Mountain3D.active === o.i ? 0 : 1, rank: ui.sel === o.i ? -9999 : -o.v - drop(o.r) / 1e5, name: o.r.n,
        short: topo ? `${o.r.n}\n${num(o.r.hi * FT)} ft` : fmt(o.v, mode), val: topo ? `${num(o.r.hi * FT)} ft, drop ${num(drop(o.r))} ft` : mode === 'trails' ? count(o).replace('About ', '') : fmt(o.v, mode) } };
    }) });
    snowOn3D(); list(); legend(mx); if (ui.sel != null) detail(); time();
    $('#o-min').textContent = ui.min ? fmt(minV, mode) : 'Any';
    $('#l-min').textContent = m.min || { topo: 'Vertical drop of at least', trails: 'Trails open, at least', base: 'Base of at least', summit: 'Summit of at least' }[mode] || 'Snow of at least';
    $('#o-dist').textContent = !ui.home ? 'Set a home first' : dm === Infinity ? 'Any' : num(dm) + ' mi';
    $('#o-drop').textContent = ui.drop ? num(ui.drop) + ' ft' : 'Any';
    $('#clear').hidden = !(ui.fair || ui.savedOnly || ui.state || ui.good || ui.drop || ui.ikon || ui.open || ui.dist < 100 || ui.min);
    $('#ikon-sub').hidden = !ui.ikon;
  }
  /** Paint the close-up mountain with the chosen day's snow. */
  function snowOn3D() {
    const i = Mountain3D.active; if (i == null || !evals[i]) return;
    const r = RESORTS[i], e = evals[i], c = e.woods.cover;
    Mountain3D.setSnow({ open: c.open, woods: c.woods, trail: c.trail, lo: r.lo, hi: r.hi, dust: Math.min(1, e.s3 / 20) * (e.baseHi < 2 ? 1 : 0.25) });
  }
  /** High or low quality switch, shown in the panel and beside a mountain's trail colors. */
  function qualityUI(box) {
    const g = el('<div class="seg small" role="group" aria-label="3D mountain quality"></div>');
    for (const [low, t, why] of [[false, 'High', 'Most detail'], [true, 'Low', 'Loads faster and runs smoother']]) { const b = el(`<button aria-pressed="${Mountain3D.low === low}" title="${why}">${t}</button>`); b.onclick = () => { store.set('low3d', low); Mountain3D.setLow(low); qualityUI($('#f-quality')); modelKey(); }; g.append(b); }
    box.replaceChildren(el('<span>3D quality</span>'), g); if (box.id) box.hidden = !Mountain3D.on;
  }
  function modelKey() {
    const k = $('#model-key'), i = Mountain3D.active; soon(); k.hidden = i == null; if (i == null) return;
    const names = ['Easy', 'Intermediate', 'Advanced', 'Expert'];
    k.innerHTML = Mountain3D.ready ? `<b>${esc(RESORTS[i].n)}</b>${names.map((n, q) => `<span><i style="background:${Mountain3D.COLOR[q]}"></i>${n}</span>`).join('')}<span><i style="background:${Mountain3D.LIFT}"></i>Lift</span><small>White is snow, brown is bare ground. Move the date to see it change.</small>` : `<b>${esc(RESORTS[i].n)}</b><small>Building the mountain…</small>`;
    const q = el('<div class="quality"></div>'); qualityUI(q); k.append(q);
    snowOn3D();
  }
  let queued = false; const soon = () => { if (queued) return; queued = true; setTimeout(() => { queued = false; draw(); }, 60); };

  function modesUI() {
    const box = $('#modes'); box.innerHTML = '';
    for (const k in MODES) {
      const m = MODES[k], on = k === ui.mode, b = el(`<button class="mode" role="radio" aria-checked="${on}"><svg viewBox="0 0 28 22" aria-hidden="true">${ICON[k]}</svg><span>${m.t}</span></button>`);
      b.onclick = () => setMode(k); box.append(b);
      if (on) {
        const s = el(`<div class="sub"><p>${(k === 'forecast' ? FHELP[m.sub][0] + ' ' : '') + (m.src ? SHELP[k][m.src] : m.help)}</p></div>`);
        if (m.subs) { const g = el(`<div class="seg${m.subs.length > 3 ? ' grid' : ''}"></div>`); m.subs.forEach(([v, t]) => { const x = el(`<button aria-pressed="${m.sub === v}">${t}</button>`); x.onclick = () => { setSub(m, v); if (m.views) { ui.min = 0; $('#f-min').value = 0; } modesUI(); draw(true); }; g.append(x); }); s.append(g); }
        if (m.src) { const g = el('<div class="seg src" role="group" aria-label="Which snow to count"></div>'); SRC.forEach(([v, t]) => { const x = el(`<button aria-pressed="${m.src === v}">${t}</button>`); x.onclick = () => { m.src = v; modesUI(); draw(true); }; g.append(x); }); s.append(g); }
        box.append(s);
      }
    }
  }
  function setMode(k) {
    ui.mode = k; ui.min = 0; $('#f-min').value = 0;
    document.body.classList.toggle('plain', k === 'plain');
    if (k === 'plain') { ui.sel = null; $('#detail').hidden = true; $('#right').hidden = false; $('#tip').hidden = true; }
    route();
    if (k === 'forecast' && ui.day <= now) setDay(Math.min(now + 5, D.horizon()), true);
    modesUI(); draw(true);
    if ((k === 'topo' || k === 'plain') && map.getPitch() < 40) map.easeTo({ pitch: 55, duration: 900 });
  }
  function legend(mx) {
    const m = MODES[ui.mode], R = m.ramp, graded = ui.mode === 'woods' && m.sub === 'grade', steps = graded ? ['F', 'D', 'C', 'B', 'A'] : ui.mode === 'quality' || ui.mode === 'woods' && m.sub === 'quality' ? ['Poor', 'Fair', 'Good', 'Ideal'] : [0, .25, .5, .75, 1].map((f, i) => { const v = f * mx; return ui.mode === 'topo' ? num(v) + (i === 4 ? '+ ft' : '') : (v % 1 ? v.toFixed(1) : v) + m.unit + (i === 4 && !m.max ? '+' : ''); });
    const B = SnowMap.BANDS, elev = ui.mode === 'topo' ? `<h2>Elevation</h2><div class="ramp">${B.map(b => `<i style="background:${b[1]}"></i>`).join('')}</div><div class="rlab bands">${B.map(b => `<span>${b[0] / 1000}</span>`).join('')}</div><p class="gap">Thousands of feet above sea level. Colors change on a contour line.</p>` : '';
    $('#legend').innerHTML = `${elev}<h2>${ui.mode === 'topo' ? 'Vertical drop' : 'Key'}</h2><div class="ramp">${R.map(c => `<i style="background:${rgb(c)}"></i>`).join('')}</div><div class="rlab${graded ? ' grades' : ''}">${steps.map(s => `<span>${s}</span>`).join('')}</div><p>${ui.mode === 'forecast' ? FHELP[m.sub][1] : m.cap} A dot on a peak marks an Ikon mountain.</p>`;
  }
  const away = mi => { if (mi > 650) return `${num(mi)} mi away`; const h = mi * 1.22 / 52, t = h < 0.9 ? Math.max(10, Math.round(h * 12) * 5) + ' min' : (Math.round(h * 2) / 2) + ' hr'; return `${num(mi)} mi, about ${t} drive`; };
  const ik = r => r.k ? ` · <span class="ik">${r.k === 2 ? 'Ikon' : 'Ikon bonus'}</span>` : '';
  // ---------- villages ----------
  const V = { on: false, place: null, hits: null, say: '' }; let vilPin, vilTimer, vilTurn = 0;
  const near = mi => mi < 10 ? mi.toFixed(1) : num(mi);
  const closest = at => RESORTS.map((r, i) => ({ r, i, mi: miles(at, r) })).sort((a, b) => a.mi - b.mi);
  /** Places with the typed name. Many names repeat: those within 60 miles of a ski mountain come first, best-known first. */
  async function findVillage(now) {
    clearTimeout(vilTimer); const text = $('#search').value.trim(), turn = ++vilTurn; V.hits = null;
    if (text.length < 3) { V.say = ''; return list(); }
    V.say = 'Looking…'; list(); if (!now) await new Promise(r => { vilTimer = setTimeout(r, 450); }); if (turn !== vilTurn) return;
    try {
      const L = await places(text); if (turn !== vilTurn) return;
      V.hits = L.filter(x => !x.feature_code || /^PPL/.test(x.feature_code)).map(x => { const at = { lat: x.latitude, lon: x.longitude }, c = closest(at)[0]; return { ...at, name: x.name, where: [x.admin1, HOMES[x.country_code]].filter(Boolean).join(', '), first: c }; }).sort((a, b) => (a.first.mi > 60) - (b.first.mi > 60)).slice(0, 12);
      V.say = V.hits.length ? '' : 'No village by that name. Check the spelling, or add the state or country, like “Stowe, Vermont”.';
    } catch (e) { if (turn !== vilTurn) return; V.say = 'The place search could not be reached. Try again in a moment.'; }
    list();
  }
  function setVillage(p) {
    V.place = p; V.hits = null; V.say = ''; vilTurn++; if (vilPin) { vilPin.remove(); vilPin = null; }
    if (p) {
      $('#search').value = '';
      vilPin = new maplibregl.Marker({ element: el(`<div class="home-pin village-pin"><b>${esc(p.name)}</b><svg viewBox="0 0 26 26" width="24" height="24"><path d="M2 24V13l6-5 6 5v11zM12 24V9l6-6 6 6v15z" fill="#2f5d62" stroke="#fbf0d8" stroke-width="1.5" stroke-linejoin="round"/></svg></div>`), anchor: 'bottom' }).setLngLat([p.lon, p.lat]).addTo(map);
      const L = closest(p), some = L.slice(0, 5).filter((o, k) => !k || o.mi < 60); fit([[p.lon, p.lat], ...some.map(o => { const x = o.r.c[0]; return [x - p.lon > 180 ? x - 360 : p.lon - x > 180 ? x + 360 : x, o.r.c[1]]; })], .03, 11, L[0].r.lo);
    }
    list();
  }
  function villageList(ol) {
    const p = V.place;
    if (V.hits || V.say) {
      $('#list-title').textContent = V.hits ? 'Which one?' : 'Village'; if (V.say) ol.append(el(`<li class="empty">${V.say}</li>`));
      (V.hits || []).forEach((h, n) => { const li = el(`<li><button><span class="n">${n + 1}</span><span>${esc(h.name)}</span><span></span><small>${esc(h.where)}<br>${esc(h.first.r.n)} is ${near(h.first.mi)} mi away</small></button></li>`); li.firstChild.onclick = () => setVillage(h); ol.append(li); });
      return;
    }
    if (!p) { $('#list-title').textContent = 'Nearest mountains'; return ol.append(el('<li class="empty">Type a village or town to see the ski mountains closest to it.</li>')); }
    $('#list-title').textContent = 'Near ' + p.name;
    const top = el(`<li class="empty at">${esc(p.where)}. Straight-line miles to the middle of each ski area. Filters are not applied.<br><button class="link">See the village</button><button class="link">Clear</button></li>`), [see, clear] = top.querySelectorAll('button');
    see.onclick = () => { if (ui.sel != null) $('#detail .x').click(); SnowMap.fly({ center: [p.lon, p.lat], zoom: 13.4, pitch: 60, duration: 3000, padding: pad() }, RESORTS[closest(p)[0].i].lo); }; clear.onclick = () => { setVillage(null); $('#search').focus(); }; ol.append(top);
    const m = MODES[ui.mode].sub;
    closest(p).slice(0, 25).forEach((o, n) => { const li = el(`<li><button><span class="n">${n + 1}</span><span>${esc(o.r.n)}</span><span class="v">${near(o.mi)} mi</span><small>${STATE[o.r.s]}${ui.mode === 'plain' ? '' : ` · ${MODES[ui.mode].t}: ${fmt(value(ui.mode, o.i, evals[o.i], ui.day, m), ui.mode)}`}${ik(o.r)}</small></button></li>`); li.firstChild.onclick = () => select(o.i, true); ol.append(li); });
  }
  function findWhat(v) {
    V.on = v; document.querySelectorAll('#find button').forEach(b => b.setAttribute('aria-pressed', (b.dataset.f === 'village') === v));
    const s = $('#search'); s.value = ''; s.placeholder = v ? 'Find a village or town' : 'Find a mountain'; s.setAttribute('aria-label', s.placeholder); $('#sort').hidden = v;
    if (v) { V.hits = null; V.say = ''; list(); } else setVillage(null);
  }

  function list() {
    if (V.on) { $('#list').innerHTML = ''; return villageList($('#list')); }
    const q = fold($('#search').value.trim()), ol = $('#list');
    let L = q ? RESORTS.map((r, i) => ({ r, i, v: value(ui.mode, i, evals[i], ui.day, MODES[ui.mode].sub), mi: miles(ui.home, r) })).filter(o => fold(o.r.n + ' ' + STATE[o.r.s] + ' ' + countryOf(o.r.s)).includes(q)) : shown.slice();
    L.sort(ui.sort === 'near' ? (a, b) => a.mi - b.mi : (a, b) => (MODES[ui.mode].less ? a.v - b.v : b.v - a.v) || a.mi - b.mi);
    $('#list-title').textContent = q ? `${L.length} found` : `${shown.length} ${shown.length === 1 ? 'mountain' : 'mountains'}`;
    ol.innerHTML = '';
    if (!L.length) { ol.append(el(`<li class="empty">${q ? 'No mountain by that name.' : `${ui.savedOnly && !ui.saved.length ? 'Nothing saved yet. Open a mountain and choose Save.' : 'No mountains match these filters. Try clearing one.'}`}</li>`)); return; }
    L.slice(0, 40).forEach((o, n) => { const li = el(`<li><button><span class="n">${n + 1}</span><span>${esc(o.r.n)}</span><span class="v">${fmt(o.v, ui.mode)}</span><small>${ui.mode === 'trails' ? count(o) + ' · ' + o.r.s : ui.mode === 'quality' && MODES.quality.sub === 'best' ? nice(outlookDays(o.i)[0].day, { weekday: 'short', month: 'short', day: 'numeric' }) + ' · ' + o.r.s : STATE[o.r.s]}${ui.home ? ` · ${num(o.mi)} mi` : ''}${ik(o.r)}</small></button></li>`); li.firstChild.onclick = () => select(o.i, true); ol.append(li); });
  }

  // ---------- time ----------
  const dateOf = i => new Date(D.add(D.start, i) + 'T12:00:00');
  const nice = (i, o) => dateOf(i).toLocaleDateString('en-US', o || { weekday: 'long', month: 'short', day: 'numeric' });
  function setDay(i, quiet) { ui.day = Math.max(+$('#day').min, Math.min(D.horizon(), i)); $('#day').value = ui.day; if (!quiet) soon(); }
  function timeUI() {
    const s = $('#day'), a = Math.max(0, now - 5), b = D.horizon(); s.min = a; s.max = b; s.value = ui.day;
    $('#date').min = D.add(D.start, a); $('#date').max = D.add(D.start, b);
    $('#ticks').innerHTML = Array.from({ length: b - a + 1 }, (_, k) => `<span data-i="${a + k}" class="${a + k === now ? 'now' : ''} ${(a + k - now) % 3 ? 'odd' : ''}" style="left:${k / (b - a) * 100}%">${a + k === now ? 'Today' : nice(a + k, { weekday: 'short' })}<br>${dateOf(a + k).getDate()}</span>`).join('');
  }
  let seen = D.today;      // the date on screen, kept when new weather moves the first day
  function time() {
    seen = $('#date').value = D.add(D.start, ui.day); const n = ui.day - now;
    $('#lead').textContent = n < 0 ? `${-n} day${n < -1 ? 's' : ''} ago` : n === 0 ? 'Today' : `${n} day${n > 1 ? 's' : ''} ahead, ${n <= 3 ? 'reliable' : n <= 7 ? 'fairly reliable' : 'a rough guide only'}`;
    document.querySelectorAll('#ticks span').forEach(s => s.classList.toggle('sel', +s.dataset.i === ui.day));
    $('#day').setAttribute('aria-valuetext', nice(ui.day));
  }
  // drawn, because Safari shows the play character as an emoji or very small
  const PLAY = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M4 2v12l10-6z" fill="currentColor"/></svg>', PAUSE = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M3 2h4v12H3zM9 2h4v12H9z" fill="currentColor"/></svg>';
  let timer = null;
  function play() {
    const b = $('#play'); if (timer) { clearInterval(timer); timer = null; b.innerHTML = PLAY; b.setAttribute('aria-label', 'Play through the forecast'); return; }
    if (ui.day >= D.horizon()) setDay(now); b.innerHTML = PAUSE; b.setAttribute('aria-label', 'Pause');
    timer = setInterval(() => { if (ui.day >= D.horizon()) return play(); setDay(ui.day + 1); }, 1100);
  }

  // ---------- one mountain ----------
  function outlook(i) {
    const e = evals[i], p = [];
    if (e.closed) return offSeason(RESORTS[i]) ? 'Out of season. Skiing here usually runs from June to early October.' : 'Too little snow to ski. Probably closed.';
    if (e.rain[1] > 3) p.push('Rain on much of the mountain'); else if (e.rain[0] > 1.5) p.push('Rain near the base');
    if (e.snow[1] * IN >= 1) p.push(`${inch(e.snow[1])}″ of new snow that day`);
    else if (e.s3 * IN >= 3) p.push(`${inch(e.s3)}″ of fresh snow from the last 3 days`);
    if (e.refreeze) p.push('icy after a thaw and freeze'); else if (e.baseHi > 4) p.push('soft, wet snow in the warmth');
    if (e.gust > 65) p.push('wind may close upper lifts');
    if (F(e.hi) < 10) p.push('bitterly cold');
    if (!p.length) p.push(e.base * IN > 24 ? 'Settled weather on a solid base' : e.base * IN > 12 ? 'Settled weather, moderate base' : 'Settled weather, thin base');
    const s = p.join(', '); return s[0].toUpperCase() + s.slice(1) + '.';
  }
  /** What the woods will be like, in words. */
  function woodsWords(e) {
    const g = e.woods, d = g.depth * IN;
    const snow = d < 1 ? 'Little or no snow in the woods' : e.refreeze ? 'Icy, crusty snow in the woods' : e.rain2 > 2 || e.thaw > 4 ? 'Wet, heavy snow in the woods' : e.s3 * IN >= 6 ? 'Fresh powder in the woods' : e.s3 * IN >= 2 ? 'Some soft new snow in the woods' : 'Settled, older snow in the woods';
    const cover = d < 1 ? '' : d < 12 ? ' Thin, with logs and rocks showing or just hidden.' : d < 24 ? ' Enough to look white, but still thin for skiing between trees.' : ' Deep enough to cover most logs and rocks.';
    return `${snow}.${cover}`;
  }
  function groundHTML(e) {
    const g = e.woods, row = (t, v) => { const b = Math.round(v); return `<span>${t}</span><i style="--v:${100 - b}%" role="img" aria-label="${100 - b}% snow, ${b}% dirt"></i><b>${b}% dirt</b>`; };
    return `<h3>Snow vs. dirt</h3><p class="grade"><b>${letter(g.snowy)}</b><span>${woodsWords(e)}</span></p>
      <div class="ground"><span></span><small><em>Snow</em><em>Dirt</em></small><span></span>${row('Woods', g.woodsDirt)}${row('Trails', g.trailDirt)}${row('Overall', g.dirt)}</div>
      <p class="note">Snow in the woods: ${inch(g.deep[2])}″ near the summit, ${inch(g.deep[1])}″ in the middle, ${inch(g.deep[0])}″ near the base. Estimated from natural snow, not observed. Trails include closed ones.</p>`;
  }
  function daysHTML(i) {
    const top = outlookDays(i).slice(0, 3).filter(x => x.q >= 15);
    if (!top.length) return '';
    return `<h3>Best days ahead</h3><div class="days">${top.map(x => `<button data-day="${x.day}" aria-pressed="${x.day === ui.day}"><b>${x.q}</b>${nice(x.day, { weekday: 'short', month: 'short', day: 'numeric' })}</button>`).join('')}</div>${top.some(x => x.day - now > 7) ? '<p class="note">Days more than a week out are a rough guide.</p>' : ''}`;
  }
  /** The mountain itself, from mapped trails and lifts. */
  function factsHTML(r) {
    const t = r.d.reduce((a, b) => a + b, 0), names = ['Easy', 'Intermediate', 'Advanced', 'Expert'], L = r.lf || [0, 0, 0], one = (n, s, p) => n ? `${n} ${n === 1 ? s : p}` : '';
    const lifts = [one(L[0], 'gondola or tram', 'gondolas and trams'), one(L[1], 'chairlift', 'chairlifts'), one(L[2], 'carpet or tow', 'carpets and tows')].filter(Boolean).join(', ');
    const more = [r.run && r.run[1] > 400 ? `Longest named trail: ${esc(r.run[0])}, ${(r.run[1] / 1609.34).toFixed(1)} mi.` : '', lifts ? lifts + '.' : '', r.gl ? `${r.gl} mapped tree-skiing area${r.gl > 1 ? 's' : ''}.` : '', r.nt ? 'Some trails are lit for night skiing.' : '', r.k === 1 ? 'Ikon bonus days are reported as blacked out Dec 26–30, Jan 16–17 and Feb 13–14. Check with Ikon.' : ''].filter(Boolean);
    return `<h3>Trails and lifts</h3>${t ? `<div class="mix" role="img" aria-label="${r.d.map((n, k) => n + ' ' + names[k]).join(', ')}">${r.d.map((n, k) => n ? `<i class="d${k}" style="flex:${n}"></i>` : '').join('')}</div><p class="key">${r.d.map((n, k) => n ? `<span><i class="d${k}"></i>${n} ${names[k].toLowerCase()}</span>` : '').join('')}</p>` : ''}<p class="note">${more.join(' ')} Counted from OpenStreetMap, so some may be missing.</p>`;
  }
  function mountainSVG(r, e) {
    const D3 = [e.summit, e.mid, e.base].map(x => inch(x) + '″');
    return `<svg viewBox="0 0 330 132" role="img" aria-label="Snow depth: summit ${D3[0]}, middle ${D3[1]}, base ${D3[2]}">
      <path d="M8 118 L52 92 L70 97 L112 46 L124 54 L150 16 L170 42 L180 38 L214 84 L226 80 L268 118 Z" fill="#e6d3a5" stroke="#36271a" stroke-width="1.4" stroke-linejoin="round"/>
      <path d="M150 16 L170 42 L180 38 L190 52 L178 50 L168 60 L158 48 L150 62 L140 50 L128 60 L124 54Z" fill="#fffaf0" stroke="#36271a" stroke-width=".8"/>
      <g stroke="#6b543d" stroke-width=".7" fill="none"><path d="M168 64l22 40M178 60l26 44M190 62l28 42M158 66l16 38M200 72l22 32M112 60l-20 44M122 66l-14 38M100 70l-22 32"/></g>
      <g stroke="#36271a" stroke-width=".8" stroke-dasharray="2 2"><path d="M150 16H236M196 62H236M262 113H272"/></g>
      <g font-size="14"><text x="240" y="20" font-weight="700">${D3[0]}</text><text x="240" y="66" font-weight="700">${D3[1]}</text><text x="276" y="113" font-weight="700">${D3[2]}</text></g>
      <g font-size="11.5"><text x="240" y="34">${num(r.hi * FT)} ft top</text><text x="240" y="79">middle</text><text x="276" y="127">base</text></g>
      <path d="M22 16V118M18 16h8M18 118h8" stroke="#8c2f22" stroke-width="1.2" fill="none"/><text x="30" y="30" font-size="13" style="fill:#8c2f22">${num(drop(r))} ft drop</text>
      <text x="30" y="131" font-size="11.5">${num(r.lo * FT)} ft</text></svg>`;
  }
  function forecastSVG(i) {
    const a = now, b = D.horizon(), n = b - a + 1, W = 330, cw = W / n, ds = D.days[i].slice(a, b + 1), top = Math.max(4, ...ds.map(d => d.s[1] * IN)), rt = Math.max(.5, ...ds.map(d => d.r[0] / 25.4)), y0 = 84;
    return `<svg viewBox="0 0 ${W} 150" role="group" aria-label="Daily forecast">${ds.map((d, k) => {
      const s = d.s[1] * IN, r = d.r[0] / 25.4, x = k * cw, h = s / top * 56, rh = r / rt * 18, sel = a + k === ui.day, lab = s >= 0.95 ? Math.round(s) : '';
      return `<g class="day-col" data-i="${a + k}"><title>${nice(a + k)}: ${s.toFixed(1)}″ snow, ${r.toFixed(2)}″ rain at the base, ${F(d.lo)}° to ${F(d.hi)}°F, gusts ${Math.round(d.g * .621)} mph</title><rect class="hit" x="${x}" y="0" width="${cw}" height="150" fill="${sel ? 'rgba(140,47,34,.16)' : 'transparent'}"/>
      ${s > .05 ? `<rect x="${x + 3}" y="${y0 - h}" width="${cw - 6}" height="${h}" fill="#517f9f" stroke="#36271a" stroke-width=".7"/>` : ''}${r > .02 ? `<rect x="${x + 3}" y="${y0}" width="${cw - 6}" height="${rh}" fill="#b0523c" stroke="#36271a" stroke-width=".7"/>` : ''}
      <text x="${x + cw / 2}" y="${y0 - h - 4}" text-anchor="middle" font-size="12.5" font-weight="700">${lab}</text><text x="${x + cw / 2}" y="117" text-anchor="middle" font-size="11.5" ${d.hi > 1 ? 'style="fill:#8c2f22"' : ''}>${F(d.hi)}°</text><text x="${x + cw / 2}" y="132" text-anchor="middle" font-size="11">${'SMTWTFS'[dateOf(a + k).getDay()]}</text><text x="${x + cw / 2}" y="145" text-anchor="middle" font-size="11">${dateOf(a + k).getDate()}</text></g>`; }).join('')}<path d="M0 ${y0}H${W}" stroke="#36271a"/></svg>`;
  }
  const offSeason = r => r.c[1] < 0 && D.offSeason(D.add(D.start, ui.day));
  /** Everything that has fallen since the season began, through the chosen day. */
  function seasonHTML(i) {
    const q = D.season(i, ui.day); if (!q) return ''; const t = q.cm;
    const by = ui.day === now ? 'so far' : ui.day < now ? `through ${nice(ui.day, { month: 'long', day: 'numeric' })}` : `expected by ${nice(ui.day, { month: 'long', day: 'numeric' })}`;
    const since = new Date(q.since + 'T12:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
    const late = q.since !== q.from ? ` Winter here runs from about June to October. Snow before ${since} is missing because older weather was not available.` : offSeason(RESORTS[i]) ? ' Winter here runs from about June to October. The count starts again on April 1.' : '';
    return `<h3>Snowfall this season</h3><div class="season"><b>${inch(t[1])}″</b><p>${by}, since ${since}, at mid-mountain.<br>Summit ${inch(t[2])}″ · Base ${inch(t[0])}″</p></div>
      <p class="note">Natural snow only, estimated from weather data${q.checked ? ' and adjusted to season totals measured by observers nearby' : ''}. A resort’s own total can differ, because each measures in its own spot and starts on its own date.${late}</p>`;
  }
  /** What the resort has on its trails, beside what nature put on the ground around it. */
  function reportHTML(r, e, a, i) {
    const row = (t, v, s) => `<div><dt>${t}</dt><dd>${v}${s ? ` <small>${s}</small>` : ''}</dd></div>`, L = r.lf || [0, 0, 0], lifts = L[0] + L[1] + L[2], web = r.w && /^https?:\/\//.test(r.w) ? r.w : null;
    return `<h3>Resort report and natural snow</h3><div class="two">
      <dl class="resort"><h4>At the resort</h4>
        ${a ? row('Trails open', `${a.n} of ${a.of}`, 'official') : e.closed ? row('Trails open', 'Likely closed', `${r.r} mapped`) : row('Trails open', `About ${e.runs} of ${r.r}`, 'estimate')}
        ${a && a.base != null ? row('Base on trails', a.base + '″', 'official') : row('Base on trails', inch(e.base) + '″', 'estimate')}
        ${row('Summit trails', inch(e.summit) + '″', 'estimate')}${r.m > 0.1 && ui.day < D.horizon() ? row('Snowmaking ahead', '+' + inch(made(i, ui.day + 1, Math.min(D.horizon(), ui.day + 7)) / IN) + '″', 'next 7 days') : ''}${lifts ? row('Lifts', lifts, 'in total') : ''}</dl>
      <dl class="natural"><h4>Natural snow in the area</h4>
        ${row('At the base', inch(e.nat[0]) + '″')}${row('At the summit', inch(e.nat[2]) + '″')}
        ${row('Fell in 3 days', inch(e.s3) + '″')}${row('Fell in 7 days', inch(e.s7) + '″')}</dl></div>
      <p class="note">The resort side includes man-made snow. The natural side does not. ${web ? `<a href="${esc(web)}" target="_blank" rel="noopener noreferrer">Check the resort’s own report</a>, then enter its numbers here:` : 'If you know the resort’s own numbers, enter them here:'}</p>
      <form class="actual"><label>Trails open <input name="n" type="number" min="0" max="999" required value="${a ? a.n : ''}"></label><label>of <input name="of" type="number" min="1" max="999" required aria-label="Total trails" value="${a ? a.of : r.r}"></label><label>Base, inches <input name="base" type="number" min="0" max="400" value="${a && a.base != null ? a.base : ''}"></label><button class="link">Save for this day</button>${a ? '<button type="button" class="link undo">Undo</button>' : ''}</form>`;
  }
  /** Nearby snow stations: the last real reading, then what each should read on the chosen day and after. */
  function stationsHTML(i) {
    const L = D.stations(i); if (!L.length) return '';
    const first = Math.max(ui.day, now), ks = [...new Set([first, first + 3, first + 7].map(k => Math.min(k, D.horizon())))], md = k => nice(k, { month: 'short', day: 'numeric' });
    return `<h3>Snow stations nearby</h3><table class="stn"><thead><tr><th>Station</th><th>Measured</th>${ks.map(k => `<th>${k === now ? 'Today' : md(k)}</th>`).join('')}</tr></thead><tbody>${L.map(s =>
      `<tr><td>${esc(s.name)}<small>${num(s.elev * FT)} ft, ${Math.max(1, Math.round(s.km * .621))} mi</small></td><td><b>${inch(s.cm)}″</b><small>${s.from === now ? 'today' : md(s.from)}</small></td>${ks.map(k => { const v = s.on(k); return `<td>${v == null ? '–' : inch(v) + '″'}</td>`; }).join('')}</tr>`).join('')}</tbody></table>
      <p class="note">Measured is the real reading. The other columns predict what the station will read, from that reading plus expected snow and melting. A dash means it has already been measured. Predictions more than a week out are a rough guide.</p>`;
  }
  function detail() {
    const i = ui.sel, r = RESORTS[i], e = evals[i], c = D.cal[i], box = $('#detail'), mi = miles(ui.home, r), a = actualFor(r), y = box.scrollTop;
    const P = [['Snow base', e.parts.cover], ['Open terrain', e.parts.terrain], ['Fresh snow', e.parts.fresh], ['Surface', e.parts.surface], ['Weather', e.parts.weather], ['Mountain size', e.parts.size]];
    const o = c.best, web = r.w && /^https?:\/\//.test(r.w) ? r.w : null;
    box.innerHTML = `<button class="x" aria-label="Close">×</button><h2>${esc(r.n)}</h2><button class="link save" aria-pressed="${isSaved(r)}">${isSaved(r) ? '★ Saved' : '☆ Save'}</button><p class="where">${STATE[r.s]}${countryOf(r.s) === 'Canada' ? ', Canada' : ''}${ui.home ? ' · ' + away(mi) : ''}${V.place ? ` · ${near(miles(V.place, r))} mi from ${esc(V.place.name)}` : ''}${ik(r)}</p>
      <div class="score"><b>${e.q}</b><p><strong>${word(e.q)}</strong> for ${ui.day === now ? 'today' : nice(ui.day)}.<br>${outlook(i)}</p></div>
      ${mountainSVG(r, e)}
      ${seasonHTML(i)}
      ${reportHTML(r, e, a, i)}
      <dl class="facts"><div><dt>Temperature</dt><dd>${F(e.lo)}° to ${F(e.hi)}°F</dd></div><div><dt>Daytime gusts</dt><dd>${Math.round(e.gust * .621)} mph</dd></div></dl>
      ${daysHTML(i)}
      ${groundHTML(e)}
      <h3>Snow and rain ahead</h3>${forecastSVG(i)}<p class="note">Inches of snow at mid-mountain, with rain at the base below the line in red. Temperatures are daily highs. Click a day to move the map.</p>
      ${factsHTML(r)}
      ${stationsHTML(i)}
      <h3>What makes the score</h3><div class="bars">${P.map(([t, v]) => `<span>${t}</span><i style="--v:${Math.round(v * 100)}%" title="${Math.round(v * 100)} of 100"></i>`).join('')}</div>
      <p class="note">${o ? `Depth checked against ${c.n} nearby station${c.n > 1 ? 's' : ''}. Closest match: ${esc(o.name)}, ${inch(o.cm)}″ on the ground at ${num(o.elev * FT)} ft, ${Math.max(1, Math.round(o.km * .621))} mi away.` : 'No snow station is close enough to check this depth, so it comes from the weather model alone.'}</p>
      <div class="actions"><button class="btn p fly">See the mountain in 3D</button>${web ? `<a class="btn" href="${esc(web)}" target="_blank" rel="noopener noreferrer">Official site</a>` : ''}</div>`;
    box.hidden = false; $('#right').hidden = true; box.scrollTop = y;
    box.querySelector('.x').onclick = () => { ui.sel = null; box.hidden = true; $('#right').hidden = false; route(); draw(); };
    box.querySelectorAll('.day-col').forEach(g => g.onclick = () => setDay(+g.dataset.i));
    box.querySelector('.save').onclick = () => { const k = key(r); ui.saved = isSaved(r) ? ui.saved.filter(x => x !== k) : ui.saved.concat(k); store.set('saved', ui.saved); draw(); };
    box.querySelectorAll('[data-day]').forEach(b => b.onclick = () => setDay(+b.dataset.day));
    box.querySelector('.fly').onclick = () => close3D(i);
    box.querySelector('form').onsubmit = ev => { ev.preventDefault(); const f = ev.target, n = +f.n.value, of = +f.of.value; if (n > of) { f.n.setCustomValidity('More trails open than exist'); f.n.reportValidity(); f.n.oninput = () => f.n.setCustomValidity(''); return; } ui.actual[r.n + r.s] = { n, of, base: f.base.value === '' ? null : +f.base.value, date: D.add(D.start, ui.day) }; store.set('actual', ui.actual); draw(); };
    const u = box.querySelector('.undo'); if (u) u.onclick = () => { delete ui.actual[r.n + r.s]; store.set('actual', ui.actual); draw(); };
  }
  const wide = () => innerWidth > 900;
  const listHidden = () => document.body.classList.contains('nolist');
  /** Hide or bring back the search box and mountain list. The browser remembers the choice. */
  function showList(on, byHand) {
    document.body.classList.toggle('nolist', !on);
    if (byHand) { store.set('list', on); $(on ? '#search' : '#show-list').focus({ preventScroll: true }); }
  }
  const pad = () => ui.mode === 'plain' ? { left: wide() ? 320 : 0, right: 0, top: 40, bottom: 20 } : wide() ? { left: 320, right: ui.sel != null ? 400 : listHidden() ? 20 : 320, top: 40, bottom: 120 } : { left: 0, right: 0, top: 40, bottom: listHidden() && ui.sel == null ? 150 : 300 };
  function select(i, fly) {
    ui.sel = i; $('#detail').scrollTop = 0; document.body.classList.remove('panel'); draw(); route();
    if (fly) SnowMap.fly({ center: RESORTS[i].c, zoom: Math.max(map.getZoom(), 7.2), duration: 1800, padding: pad() }, RESORTS[i].lo);
  }

  // ---------- home ----------
  const circle = (h, mi) => { const o = [], R = mi / 3958.8, a = h.lat * Math.PI / 180, b = h.lon * Math.PI / 180; for (let k = 0; k <= 96; k++) { const t = k / 96 * 2 * Math.PI, la = Math.asin(Math.sin(a) * Math.cos(R) + Math.cos(a) * Math.sin(R) * Math.cos(t)), lo = b + Math.atan2(Math.sin(t) * Math.sin(R) * Math.cos(a), Math.cos(R) - Math.sin(a) * Math.sin(la)); o.push([lo * 180 / Math.PI, la * 180 / Math.PI]); } return o; };
  let pinEl;
  function home() {
    const h = ui.home, near = $('#sort [data-s=near]');
    $('#home-name').textContent = h ? 'Home: ' + h.name : 'Add a home to see distances and drive times.'; $('#reset-home').hidden = !h;
    $('#f-dist').disabled = near.disabled = !h;
    if (!h) { ui.dist = 100; $('#f-dist').value = 100; if (ui.sort === 'near') $('#sort [data-s=best]').click(); if (pinEl) { pinEl.remove(); pinEl = null; } return route(); }
    if (!pinEl) pinEl = new maplibregl.Marker({ element: el('<div class="home-pin" title="Home"><svg viewBox="0 0 26 26" width="26" height="26"><path d="M2 13 13 3l11 10h-3v10h-6v-6h-4v6H5V13z" fill="#8c2f22" stroke="#fbf0d8" stroke-width="1.6" stroke-linejoin="round"/></svg></div>'), anchor: 'bottom' }).setLngLat([ui.home.lon, ui.home.lat]).addTo(map);
    else pinEl.setLngLat([ui.home.lon, ui.home.lat]);
    route();
  }
  function route() {
    const none = { type: 'FeatureCollection', features: [] };
    if (!ui.home || ui.mode === 'plain') { map.getSource('rings').setData(none); map.getSource('ringlab').setData(none); return; }
    const dm = distMax(), R = [100, 250, 500, 1000, 2000], line = (c, w) => ({ type: 'Feature', properties: { w }, geometry: { type: 'LineString', coordinates: c } });
    const f = R.map(m => line(circle(ui.home, m), 0.7)); if (dm !== Infinity) f.push(line(circle(ui.home, dm), 2));
    if (ui.sel != null) f.push(line([[ui.home.lon, ui.home.lat], RESORTS[ui.sel].c], 2));
    map.getSource('rings').setData({ type: 'FeatureCollection', features: f });
    map.getSource('ringlab').setData({ type: 'FeatureCollection', features: R.map(m => ({ type: 'Feature', properties: { t: num(m) + ' miles' }, geometry: { type: 'Point', coordinates: circle(ui.home, m)[80] } })) });
  }
  const HOMES = { US: 'United States', CA: 'Canada', IE: 'Ireland', NL: 'Netherlands', BE: 'Belgium', LU: 'Luxembourg', DK: 'Denmark', PT: 'Portugal', EE: 'Estonia', AL: 'Albania', MD: 'Moldova', MC: 'Monaco', MT: 'Malta', TR: 'Turkey',
    BO: 'Bolivia', BR: 'Brazil', CO: 'Colombia', EC: 'Ecuador', GY: 'Guyana', PE: 'Peru', PY: 'Paraguay', SR: 'Suriname', UY: 'Uruguay', VE: 'Venezuela', FJ: 'Fiji', NC: 'New Caledonia', PG: 'Papua New Guinea' };
  for (const k in STATE) if (/[a-z]/.test(k[0])) HOMES[k.slice(1)] = STATE[k];
  /** Find a town, or a US ZIP code, with Open-Meteo's place search. "Town, ST" and "Town, State" narrow by state, province or country. */
  async function places(text) {
    const [town, ...rest] = text.split(',').map(s => s.trim()), st = rest.join(' ').replace(/\d{5}.*/, '').trim(), zip = (text.match(/\b\d{5}\b/) || [])[0];
    let name = zip || town, want = st;
    if (!zip && !st) { const m = town.match(/^(.+?)\s+([A-Za-z]{2})$/); if (m && (STATE[m[2].toUpperCase()] || MORE[m[2].toUpperCase()])) { name = m[1]; want = m[2]; } }
    const full = (STATE[want.toUpperCase()] || MORE[want.toUpperCase()] || want).toLowerCase();
    const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=100&language=en${zip ? '&countryCode=US' : ''}`);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const all = ((await r.json()).results || []).filter(x => HOMES[x.country_code]); return zip ? all : all.filter(x => !full || fold(x.admin1 || '') === fold(full) || HOMES[x.country_code].toLowerCase() === full || x.country_code.toLowerCase() === full);
  }
  async function findHome(text) {
    const hit = (await places(text))[0];
    return hit ? { name: `${hit.name}, ${/US|CA/.test(hit.country_code) && hit.admin1 || HOMES[hit.country_code]}`, lon: hit.longitude, lat: hit.latitude } : null;
  }
  const MORE = { AL: 'Alabama', AR: 'Arkansas', DC: 'District of Columbia', DE: 'Delaware', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', MO: 'Missouri', MS: 'Mississippi', NE: 'Nebraska', OK: 'Oklahoma', RI: 'Rhode Island', SC: 'South Carolina', TX: 'Texas' };
  function setHome(h) { ui.home = h; store.set('home', h); home(); draw(); }
  let placing = false;
  const hint = t => { const h = $('#hint'); h.hidden = !t; h.textContent = t || ''; };

  // ---------- start ----------
  function reset() { now = D.now; cache.clear(); maxes = {}; bests = null; bare = new Map(); }
  /** Fit a whole country between the panels: middle longitude and latitude, and width in degrees. */
  function country(d, [lng, lat, span]) {
    const p = pad(), w = innerWidth - p.left - p.right - 20;
    SnowMap.fly({ center: [lng, wide() ? lat : lat - 1.1], zoom: Math.max(wide() ? 2.1 : 1.6, Math.log2(w * 360 / (span * 512)) + 0.1), pitch: 48, bearing: 0, duration: d, padding: p }, 500);
  }
  const AREAS = {
    'United States': { 'Whole country': [-96.2, 38.6, 58], Northeast: [-73.4, 43.2, 6, 52, 0], Midwest: [-88.5, 45, 5.5, 50, 0], Rockies: [-107.3, 39.8, 6, 56, 0, 2400], Utah: [-111.3, 41.6, 6, 56, 0, 2000], Tahoe: [-120, 38.7, 6.8, 58, 0, 1500], Northwest: [-120.2, 46, 5.7, 54, 0, 700], Alaska: [-149, 61.2, 5.5, 52, 0] },
    Canada: { 'All of Canada': [-94, 53.5, 84], 'BC coast': [-123.6, 49.6, 6.3, 54, 0, 800], 'BC interior': [-119, 50.1, 6.4, 54, 0, 1200], 'Alberta Rockies': [-115.6, 51.1, 6.6, 56, 0, 1800], Prairies: [-106, 51.8, 4.9, 46, 0, 600], Ontario: [-80.3, 44.9, 6, 50, 0, 200], 'Quebec': [-72.3, 46.3, 6.1, 52, 0, 300], Atlantic: [-61.8, 47, 5.4, 50, 0, 100] },
    Europe: { 'All of Europe': [12, 53.5, 62], 'French Alps': [6.5, 45.3, 6.9, 54, 0, 1700], 'Swiss Alps': [8.3, 46.5, 7, 54, 0, 1700], Austria: [12.2, 47.1, 6.7, 54, 0, 1500], Dolomites: [11.8, 46.45, 7.8, 56, 0, 1900], Pyrenees: [.6, 42.7, 6.9, 54, 0, 1700], Nordics: [14.5, 64, 4.4, 42, 0, 500], 'Eastern Europe': [21, 46.3, 5, 46, 0, 600], Scotland: [-4.1, 56.9, 7.2, 52, 0, 500] },
    'South America': { 'All of South America': [-69, -44, 62], 'Santiago Andes': [-70.25, -33.35, 8.1, 56, 0, 2800], 'Mendoza and Portillo': [-69.95, -33.9, 7, 54, 0, 2800], 'Southern Chile': [-71.8, -38.6, 7, 54, 0, 1200], 'Lake District': [-71.5, -41.1, 7, 54, 0, 1200], Patagonia: [-70.3, -50, 5, 46, 0, 500] },
    Oceania: { 'Australia and NZ': [159, -40.5, 46], 'Australian Alps': [147.5, -36.7, 7.4, 54, 0, 1400], 'Queenstown and Wānaka': [168.85, -44.85, 8.5, 56, 0, 1000], Canterbury: [171.1, -43.4, 7.5, 54, 0, 1000], 'North Island': [174.9, -39.4, 7.6, 54, 0, 800] }
  };
  const go = (p, d) => p.length === 3 ? country(d, p) : SnowMap.fly({ center: [p[0], p[1]], zoom: p[2] - (innerWidth < 1300 ? .35 : 0) - (wide() ? 0 : .9), pitch: p[3], bearing: p[4], padding: pad(), duration: d }, p[5] || 0);

  function close3D(i) {
    const p = pad(), r = RESORTS[i]; if (wide()) p.bottom += 90;
    SnowMap.fly({ center: r.mc, zoom: Mountain3D.zoomFor(r.h, r.c[1], Math.min(innerWidth - p.left - p.right, (innerHeight - p.top - p.bottom) * 1.5)), pitch: 62, bearing: r.b, duration: 3200, padding: p }, r.lo + (r.hi - r.lo) * 0.4);
  }
  /** Jump buttons: first the country, then its regions. */
  function placesUI(area) {
    if (!AREAS[area]) area = 'United States'; const nav = $('#places'), P = AREAS[area]; nav.innerHTML = '';
    const pick = el('<div class="seg areas" role="group" aria-label="Country"></div>');
    for (const k in AREAS) { const b = el(`<button aria-pressed="${k === area}">${k}</button>`); b.onclick = () => { store.set('area', k); placesUI(k); go(Object.values(AREAS[k])[0], 2200); nav.querySelectorAll('.areas button')[Object.keys(AREAS).indexOf(k)].focus({ preventScroll: true }); }; pick.append(b); }
    nav.append(pick);
    for (const k in P) { const b = el(`<button>${k}</button>`); b.onclick = () => go(P[k], 2200); nav.append(b); }
  }
  /** Move the map to the chosen country, state or region. */
  function frame() {
    if (!ui.state) return country(1600, AREAS['United States']['Whole country']);
    fit(RESORTS.filter(r => inState(r, ui.state)).map(r => r.c), .45, 7.4);
  }
  /** Show all these points, with `edge` degrees to spare. */
  function fit(c, edge, maxZoom, ground = 600) {
    const x = c.map(p => p[0]), y = c.map(p => p[1]), p = pad();
    // the map counts padding it already has, so ask only for the difference
    const old = map.getPadding(), more = Object.fromEntries(Object.keys(p).map(k => [k, p[k] - (old[k] || 0)]));
    const cam = map.cameraForBounds([[Math.min(...x) - edge, Math.min(...y) - edge], [Math.max(...x) + edge, Math.max(...y) + edge]], { padding: more, bearing: 0, pitch: 45, maxZoom });
    if (cam && isFinite(cam.zoom) && isFinite(cam.center.lng)) SnowMap.fly({ center: cam.center, zoom: cam.zoom, pitch: 45, bearing: 0, padding: p, duration: 1600 }, ground);
  }

  function tip(ev) {
    const t = $('#tip'), f = ev && map.queryRenderedFeatures([[ev.point.x - 5, ev.point.y - 5], [ev.point.x + 5, ev.point.y + 5]], { layers: ['resort'] })[0];
    map.getCanvas().style.cursor = placing ? 'crosshair' : f ? 'pointer' : '';
    if (!f || placing) { t.hidden = true; return null; }
    const i = f.properties.i, r = RESORTS[i], e = evals[i];
    t.innerHTML = `<b>${esc(r.n)}</b><div>${STATE[r.s]}${ui.home ? ` · ${num(miles(ui.home, r))} mi` : ''}${ik(r)}</div><div>${ui.mode === 'weather' ? `${F(e.lo)}° to ${F(e.baseHi)}°F · rain ${(e.rain[0] / 25.4).toFixed(1)}″ · gusts ${Math.round(e.gust * .621)} mph` : ui.mode === 'woods' ? `Grade ${letter(e.woods.snowy)} · woods ${inch(e.woods.depth)}″ · dirt ${Math.round(e.woods.dirt)}%` : e.closed ? 'Likely closed' : `Score ${e.q} · base ${inch(e.base)}″ · summit ${inch(e.summit)}″`}</div><div>${num(r.hi * FT)} ft, drop ${num(drop(r))} ft</div>`;
    t.hidden = false; const w = t.offsetWidth, h = t.offsetHeight;
    t.style.left = Math.min(innerWidth - w - 12, ev.point.x + 16) + 'px'; t.style.top = Math.max(12, Math.min(innerHeight - h - 12, ev.point.y - h - 12)) + 'px';
    return i;
  }
  const clock = t => new Date(t).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' });

  function has3D() { try { return !!document.createElement('canvas').getContext('webgl2'); } catch (e) { return false; } }
  function trouble(t) { $('#status').textContent = t; document.body.classList.add('panel'); }
  const NO3D = 'This browser has 3D graphics turned off, so the map cannot draw. In Chrome, open Settings, then System, turn on “Use graphics acceleration when available”, and relaunch. In Safari, update to version 15 or later. In Firefox, open Settings, then General, then Performance, turn on “Use hardware acceleration when available”, and restart.';
  /** Terrain is read from image pixels. Firefox’s resistFingerprinting returns false pixels, which leaves the map blank. */
  function scrambled() {
    try {
      const c = document.createElement('canvas'); c.width = c.height = 8; const g = c.getContext('2d'); g.fillStyle = 'rgb(128,40,200)'; g.fillRect(0, 0, 8, 8);
      const d = g.getImageData(0, 0, 8, 8).data; let off = 0; for (let i = 0; i < d.length; i += 4) off += Math.abs(d[i] - 128) + Math.abs(d[i + 1] - 40) + Math.abs(d[i + 2] - 200);
      return off / 64 > 30;
    } catch (e) { return true; }
  }
  const SCRAMBLED = 'A strict privacy setting is hiding image data, so the map cannot draw. In Firefox, open about:config, set privacy.resistFingerprinting to false, then reload.';

  async function start() {
    if (!has3D()) return trouble(NO3D);
    if (scrambled()) return trouble(SCRAMBLED);
    const slow = setTimeout(() => trouble('The map is taking a long time. An ad blocker or privacy extension may be blocking it. Try turning extensions off for this page, or open it in a private window.'), 15000);
    D.onprogress = f => { $('#status').textContent = `Catching up on missed weather, ${Math.round(f * 100)}%. This can take a few minutes.`; };
    D.init();
    if (D.horizon() < D.now) { $('#status').textContent = 'Fetching this week’s weather…'; const r = await D.refresh(); if (!r.weather) { clearTimeout(slow); $('#status').textContent = 'Could not reach the weather service. Check your connection and reload.'; return; } }
    reset(); ui.day = now;
    showList(store.get('list', true));
    const p = Object.values(AREAS[store.get('area', '')] || AREAS['United States'])[0];
    map = await SnowMap.create({ center: [p[0], p[1]], zoom: wide() ? 3.2 : 2, pitch: 20, bearing: 0 });
    clearTimeout(slow); $('#status').textContent = '';
    SnowMap.addPins([...new Set([SNOW, TRAIL, HEAT, DROP, DIRT, GRADE, RAIN, WARM, WIND, ICE].flat().map(rgb))]);
    modesUI(); timeUI(); home(); draw(true); go(p, 1600);
    Mountain3D.onchange = modelKey; Mountain3D.on = store.get('3d', true); Mountain3D.low = store.get('low3d', false); qualityUI($('#f-quality')); $('#f-3d').checked = Mountain3D.on; Mountain3D.start(map);
    $('#f-3d').onchange = e => { store.set('3d', e.target.checked); Mountain3D.enable(e.target.checked); qualityUI($('#f-quality')); };
    placesUI(store.get('area', 'United States'));

    map.on('mousemove', tip); map.on('mouseout', () => { $('#tip').hidden = true; }); map.on('movestart', () => { $('#tip').hidden = true; });
    map.on('click', ev => {
      if (placing) { placing = false; hint(); ui.home = { name: `${ev.lngLat.lat.toFixed(2)}, ${ev.lngLat.lng.toFixed(2)}`, lon: ev.lngLat.lng, lat: ev.lngLat.lat }; return setHome(ui.home); }
      const i = tip(ev); $('#tip').hidden = true; if (i != null) { if (ui.mode === 'plain') close3D(i); else select(i); }
    });
    $('#f-ikon').onchange = e => { ui.ikon = e.target.checked; draw(); }; $('#f-bonus').onchange = e => { ui.bonus = e.target.checked; draw(); }; $('#f-open').onchange = e => { ui.open = e.target.checked; draw(); };
    const has = new Set(RESORTS.map(r => r.s));
    $('#f-state').innerHTML = `<option value="">Everywhere</option><optgroup label="Everything in">${Object.keys(AREAS).map(k => `<option>${k}</option>`).join('')}</optgroup>${Object.keys(AREAS).map(c => `${(g => g.length ? `<optgroup label="${c}: regions">${g.map(k => `<option>${k}</option>`).join('')}</optgroup>` : '')(Object.keys(REGION).filter(k => k !== 'Alaska' && countryOf(REGION[k].split(' ')[0]) === c))}<optgroup label="${c}: ${{ Canada: 'provinces', 'United States': 'states' }[c] || 'countries'}">${Object.keys(STATE).filter(k => has.has(k) && countryOf(k) === c).sort((a, b) => STATE[a] < STATE[b] ? -1 : 1).map(k => `<option value="${k}">${STATE[k]}</option>`).join('')}</optgroup>`).join('')}`;
    $('#f-fair').onchange = e => { ui.fair = e.target.checked; draw(); }; $('#f-saved').onchange = e => { ui.savedOnly = e.target.checked; draw(); };
    $('#f-for').onchange = e => { ui.good = e.target.value; draw(); }; $('#f-drop').oninput = e => { ui.drop = +e.target.value; soon(); };
    $('#f-state').onchange = e => { ui.state = e.target.value; draw(); frame(); };
    $('#f-dist').oninput = e => { ui.dist = +e.target.value; soon(); route(); }; $('#f-min').oninput = e => { ui.min = +e.target.value; soon(); };
    $('#clear').onclick = () => { Object.assign(ui, { ikon: false, open: false, fair: false, savedOnly: false, state: '', good: '', drop: 0, dist: 100, min: 0 }); ['ikon', 'open', 'fair', 'saved'].forEach(k => { $('#f-' + k).checked = false; }); $('#f-state').value = $('#f-for').value = ''; $('#f-drop').value = 0; $('#f-dist').value = 100; $('#f-min').value = 0; route(); draw(); };
    $('#set-home').onclick = () => { placing = true; document.body.classList.remove('panel'); hint('Click the map where home is. Press Esc to cancel.'); };
    $('#reset-home').onclick = () => setHome(null);
    $('#home-form').onsubmit = async e => {
      e.preventDefault(); const text = $('#home-in').value.trim(), say = t => { $('#home-name').textContent = t; }; if (!text) return;
      say('Looking…');
      try { const h = await findHome(text); if (h) { $('#home-in').value = ''; setHome(h); } else say(/^[a-z]\d[a-z]/i.test(text) ? 'Canadian postal codes are not in the search. Try your town, like “Canmore, AB”.' : 'No place found. Try “Town, State”, “Town, Province”, “Town, Country” or a US ZIP code.'); }
      catch (err) { say('The place search could not be reached. Try again, or pick on the map.'); }
    };
    $('#search').oninput = () => V.on ? findVillage() : list(); $('#search').onkeydown = e => { if (e.key !== 'Enter' || !V.on) return; if (V.hits && V.hits.length) setVillage(V.hits[0]); else findVillage(true); };
    document.querySelectorAll('#find button').forEach(b => b.onclick = () => findWhat(b.dataset.f === 'village'));
    document.querySelectorAll('#sort button').forEach(b => b.onclick = () => { ui.sort = b.dataset.s; document.querySelectorAll('#sort button').forEach(x => x.setAttribute('aria-pressed', x === b)); list(); });
    $('#day').oninput = e => setDay(+e.target.value); $('#date').onchange = e => { if (e.target.value) setDay(D.diff(D.start, e.target.value)); }; $('#play').innerHTML = PLAY; $('#play').onclick = play;
    $('#hide-list').onclick = () => showList(false, true); $('#show-list').onclick = () => showList(true, true);
    $('#toggle-left').onclick = () => { const o = document.body.classList.toggle('panel'); $('#toggle-left').setAttribute('aria-expanded', o); };
    addEventListener('keydown', e => { if (e.key !== 'Escape') return; if (placing) { placing = false; hint(); } else if (ui.sel != null) $('#detail .x').click(); });
    window.App = { ui, setMode, setDay, select, draw, value, evals: () => evals, shown: () => shown };

    $('#status').textContent = 'Weather from ' + clock(D.fetched);
    meter(); $('#refresh').hidden = false; $('#refresh').onclick = update;
    document.addEventListener('visibilitychange', () => { if (!document.hidden) meter(); });
  }

  /** Show newly loaded weather, staying on the date being looked at. */
  function redraw() {
    const today = ui.day === now, date = seen; reset();
    ui.day = today ? now : Math.max(0, Math.min(D.horizon(), D.diff(D.start, date)));
    timeUI(); draw(); if (ui.sel != null) detail();
  }
  /** How many presses of Refresh weather are left today. */
  function meter() {
    const b = D.budget(), n = b.presses, pc = Math.round(b.left * 100), m = $('#meter'), s = D.readToday();
    m.hidden = false; $('#refresh').textContent = n ? 'Refresh weather' : 'Refresh snow stations';
    m.innerHTML = `<div class="use" aria-hidden="true"><i style="width:${pc}%"></i></div>
      <p>${n ? `<b>${n} refresh${n > 1 ? 'es' : ''} left today</b> (${pc}%)` : `<b>No weather refreshes left today.</b> More at ${new Date(b.resets).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}. Snow stations can still refresh.`}</p>
      <p>${s ? `${s} snow stations have reported today` : 'No snow stations have reported yet today'}</p>`;
  }
  let stationsAt = 0;
  /** Weather and station readings change only when the button is pressed. Station readings do not use up a refresh. */
  async function update() {
    const say = t => { $('#status').textContent = t; }, b = $('#refresh'), soonAgo = t => Date.now() - t < 10 * 6e4; if (b.disabled) return;
    const weather = !soonAgo(D.fetched) && D.budget().presses > 0;
    if (!weather && soonAgo(stationsAt)) return say('Already up to date. Weather from ' + clock(D.fetched));
    b.disabled = true; b.textContent = 'Refreshing…'; say(weather ? 'Getting the newest weather and station readings…' : 'Getting the newest station readings…');
    try {
      const r = weather ? await D.refresh() : { stations: await D.refreshStations() }; if (r.stations) stationsAt = Date.now(); redraw();
      const st = r.stations ? '' : ' Snow stations could not be reached.';
      say((!weather ? (r.stations ? 'Station readings updated. ' : '') + 'Weather from ' + clock(D.fetched) + '.' : r.weather ? 'Updated ' + clock(D.fetched) + (st && '.') : `Weather service ${r.why === 'limit' ? 'has reached its daily limit' : r.why === 'busy' ? 'is busy' : 'unreachable'}. Showing ${clock(D.fetched)}.`) + st);
    } catch (e) { console.error(e); say('Could not update. Showing ' + clock(D.fetched) + '.'); }
    finally { b.disabled = false; meter(); }
  }
  if (typeof maplibregl === 'undefined') trouble('The map software could not load. Check your connection, or turn off ad blockers for this page, then reload.');
  else start().catch(e => { console.error(e); trouble('The map could not start: ' + String(e.message).slice(0, 160)); });
})();
