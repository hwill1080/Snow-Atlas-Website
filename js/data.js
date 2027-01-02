/* Weather + measured depth. Starts from the bundled snapshot, then refreshes from public APIs. */
(function () {
  'use strict';
  const M = SnowModel, DAY = 864e5, KEY = 'snowatlas-v3', HIST = 24;
  const ymd = d => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  const diff = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);
  const add = (s, n) => new Date(Date.parse(s) + n * DAY).toISOString().slice(0, 10);
  const D = { start: null, days: [], obs: {}, cal: [], now: 0, today: ymd(new Date()), fetched: null, add, diff };

  function use(src) {
    D.start = src.start; D.days = src.days.map(r => r.map(M.unpack)); D.obs = src.obs || {};
    D.past = src.season || null; D.now = diff(D.start, D.today); recalibrate();
  }
  /* Season snowfall. A season runs from October 1, or from April 1 south of the equator. Only recent days are kept, so D.past holds what fell before D.start:
     { from: 'YYYY-10-01', v: [[base, middle, summit] cm for each resort], fix: [number for each resort], south: { from, since } }.
     `since` is later than `from` in the first year, because older weather was not available.
     `fix` scales the total toward the season snowfall NOAA observers measured nearby (1 = no close observer). Checked by hiding
     each station and predicting it from the others: average miss 5.4 in without it, 3.7 in with it. */
  const south = i => i >= 0 && RESORTS[i].c[1] < 0;
  const seasonFrom = (date, i) => { const m = south(i) ? '04' : '10'; return (date.slice(5, 7) >= m ? +date.slice(0, 4) : date.slice(0, 4) - 1) + `-${m}-01`; };
  /** South of the equator ski areas run from about June to October. */
  D.offSeason = date => { const m = +date.slice(5, 7); return m < 6 || m > 10; };
  /** First day counted in the stored part of resort i's season, or null if none is stored for the season starting on `from`. */
  const stored = (i, from) => { const p = D.past; return !p || !p.v[i] ? null : !south(i) ? (p.from === from ? from : null) : p.south && p.south.from === from ? p.south.since : null; };
  /** Snowfall (cm at base, middle, summit) from the start of the season through day k, or null if earlier days are missing. */
  D.season = (i, k) => {
    const t = fallen(i, k), p = D.past, from = seasonFrom(add(D.start, k), i), f = !south(i) && p && p.fix && p.from === from ? p.fix[i] : 1;
    return t && { cm: t.map(x => x * f), checked: f !== 1, from, since: diff(D.start, from) < 0 ? stored(i, from) : from, south: south(i) };
  };
  function fallen(i, k) {
    const from = seasonFrom(add(D.start, k), i), first = diff(D.start, from);
    if (first < 0 && !stored(i, from)) return null;
    const t = first < 0 ? D.past.v[i].slice() : [0, 0, 0];
    for (let j = Math.max(0, first); j <= k; j++) { const d = D.days[i][j]; if (!d) return null; for (let b = 0; b < 3; b++) t[b] += d.s[b]; }
    return t;
  }
  /** The same record as D.past, for a store whose first day is day k. */
  function pastBefore(k) {
    if (k <= 0) return k === 0 ? D.past : null;
    const day = add(D.start, k), v = RESORTS.map((r, i) => seasonFrom(day, i) >= day ? null : fallen(i, k - 1)); if (v.every(x => !x)) return null;      // null: nothing earlier belongs to this season
    const n = RESORTS.findIndex((r, i) => !south(i)), s = RESORTS.findIndex((r, i) => south(i)), from = seasonFrom(day, n), froms = seasonFrom(day, s);
    return { from, v: v.map(x => x && x.map(c => Math.round(c * 10) / 10)), fix: D.past && D.past.from === from ? D.past.fix : undefined, south: { from: froms, since: diff(D.start, froms) < 0 ? stored(s, froms) : froms } };
  }
  function recalibrate() {
    D.cal = RESORTS.map((r, i) => { const c = M.calibrate(r, d => { const k = diff(D.start, d); return k <= D.now ? D.days[i][k] : null; },
      STATIONS.near[i].filter(x => D.obs[x[0]] && STATIONS.s[x[0]]).map(x => {
        const s = STATIONS.s[x[0]], o = D.obs[x[0]];
        return { name: s[1], elev: s[2], km: x[1], date: o[0], cm: o[1] };
      }));
      c.at = c.best ? diff(D.start, c.best.date) : D.now;
      if (south(i)) c.shut = k => D.offSeason(add(D.start, k));
      return c; });
  }
  D.horizon = () => Math.min(...D.days.map(d => d.length)) - 1;

  async function json(url, opt) {
    const r = await fetch(url, opt);
    if (r.status === 429) { const why = await r.text().catch(() => ''); throw new Error(/daily/i.test(why) ? 'limit' : 'busy'); }   // a daily limit will not clear by waiting a minute
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  }

  /* Request meter. Open-Meteo allows 10,000 free requests a day and does not say how many are left, so this browser
     keeps its own count. Each mountain counts once per two weeks of data. Their own limit confirmed this is on the safe side: on
     2027-01-02 about 11,000 by this count went through before they said stop.
     The day turns over at midnight UTC. */
  const LIMIT = 10000, USE = 'snowatlas-use', weigh = (places, days) => places * Math.max(1, days / 14), ONE = Math.round(weigh(RESORTS.length, 19));
  const usedToday = () => { try { const u = JSON.parse(localStorage.getItem(USE)); return u && u.day === new Date().toISOString().slice(0, 10) ? u.n : 0; } catch (e) { return spent; } };
  let spent = 0;
  const spend = n => { spent = Math.min(LIMIT, usedToday() + n); try { localStorage.setItem(USE, JSON.stringify({ day: new Date().toISOString().slice(0, 10), n: spent })); } catch (e) { /* counted for this visit only */ } };
  D.budget = () => {
    const left = Math.max(0, LIMIT - usedToday()), t = new Date();
    return { left: left / LIMIT, presses: Math.floor(left / ONE), resets: Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate() + 1) };
  };

  const sleep = ms => new Promise(r => setTimeout(r, ms));
  /** Open-Meteo allows about 600 location-calls a minute; long gaps need several minutes, so wait and retry. */
  async function patient(url) {
    for (let n = 0; ; n++) try { return await json(url); } catch (e) { if (e.message !== 'busy' || n >= 6) throw e; await sleep(61000); }
  }

  async function weather() {
    // Resume the snowpack from a stored day a little before today; if there is none, rebuild 92 days.
    const resume = Math.min(D.now - 3, D.days[0].length - 2), past = D.now - resume;
    const fresh = !D.days.length || resume < 0 || past > 90, P = fresh ? 92 : past;
    const heavy = P > 12, size = heavy ? 39 : 78, out = new Array(RESORTS.length), jobs = [];
    // mountains that share a pair of weather models go in one request
    const groups = {}; RESORTS.forEach((r, i) => (groups[r.wm || ''] = groups[r.wm || ''] || []).push(i));
    for (const g of Object.values(groups)) for (let i = 0; i < g.length; i += size) jobs.push(g.slice(i, i + size));
    let newStart = null, done = 0;
    const batch = async ids => {
      const b = ids.map(i => RESORTS[i]), wm = b[0].wm;
      const q = f => b.map(f).join(',');
      const j = await patient(`https://api.open-meteo.com/v1/forecast?latitude=${q(r => r.c[1])}&longitude=${q(r => r.c[0])}&elevation=${q(r => Math.round((r.lo + r.hi) / 2))}&hourly=temperature_2m,precipitation,wind_gusts_10m&past_days=${P}&forecast_days=16&timezone=auto&models=${wm || 'best_match'},ecmwf_ifs025`);
      spend(weigh(b.length, P + 16));
      j.forEach((w, k) => {
        const h = w.hourly, t0 = h.time[0].slice(0, 10), n = ids[k], at = diff(D.start, t0);
        const old = fresh ? [] : D.days[n].slice(0, Math.max(0, at));
        const days = M.run(RESORTS[n], M.blend(h, (diff(t0, D.today) + 2) * 24, wm), old.length ? old[old.length - 1].st : null);
        out[n] = old.concat(days); if (fresh) newStart = newStart || t0;
      });
      done++; if (heavy && D.onprogress) D.onprogress(done / jobs.length);
    };
    if (heavy) for (const i of jobs) await batch(i); else await Promise.all(jobs.map(batch));
    if (fresh) { D.past = D.days.length && D.days[0].length ? pastBefore(diff(D.start, newStart)) : null; D.start = newStart; }
    D.days = out;
    D.now = diff(D.start, D.today);
  }

  /* Stations outside the US (type G) come from NOAA's worldwide daily archive: one file a year, over 1 GB, in order of date.
     Browsers may read parts of it, so find where each of the newest days starts, then read the part of the day that holds Canada
     (always within the first megabyte when checked). */
  const ARCHIVE = 'https://noaa-ghcn-pds.s3.amazonaws.com/csv/by_year/', sizes = {};
  async function bytes(year, a, b) { const r = await fetch(ARCHIVE + year + '.csv', { headers: { Range: a < 0 ? `bytes=${a}` : `bytes=${a}-${b}` } }); if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); }
  async function size(year) { const r = await fetch(ARCHIVE + year + '.csv', { method: 'HEAD' }), n = +r.headers.get('content-length'); if (!r.ok || !n) throw new Error('HTTP ' + r.status); return sizes[year] = n; }
  async function archive(got) {
    let year = +D.today.slice(0, 4); try { await size(year); } catch (e) { await size(--year); }          // no file yet on the first days of January
    const row = (await bytes(year, -400)).trim().split('\n').pop().split(','), last = row[1].replace(/(....)(..)(..)/, '$1-$2-$3');
    const days = [0, 1, 2].map(n => add(last, -n)), older = +days[2].slice(0, 4);
    if (older !== year) await size(older);
    await Promise.all(days.map(async day => {
      const y = +day.slice(0, 4), key = day.replace(/-/g, ''); let lo = 0, hi = sizes[y] - 400;
      while (hi - lo > 20000) {                                 // three looks at a time narrows it fourfold
        const q = (hi - lo) / 4, at = [1, 2, 3].map(n => Math.floor(lo + q * n)), ks = await Promise.all(at.map(async x => (await bytes(y, x, x + 200)).split('\n')[1].split(',')[1]));
        const n = ks.filter(k => k < key).length; if (n < 3) hi = at[n]; if (n) lo = at[n - 1];
      }
      for (const l of (await bytes(y, lo, Math.min(sizes[y], lo + 1080000))).split('\n')) {
        const [id, date, el, v, , flag] = l.split(',');
        if (el === 'SNWD' && !flag && date === key && STATIONS.s[id] && l.split(',').length > 6 && (!got[id] || got[id][0] < day)) got[id] = [day, Math.round(v / 10)];
      }
    }));
  }

  async function measured() {
    const ids = Object.keys(STATIONS.s), a = ids.filter(k => STATIONS.s[k][0] === 'A'), s = ids.filter(k => STATIONS.s[k][0] === 'S');
    const from = add(D.today, -5), got = {}, inch = v => Math.round(v * 2.54), jobs = [];
    jobs.push(json('https://data.rcc-acis.org/MultiStnData', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'params=' + encodeURIComponent(JSON.stringify({ sids: a, sdate: from, edate: D.today, elems: 'snwd', meta: 'sids' })) }).then(r => r.data.forEach(x => {
        for (let i = x.data.length - 1; i >= 0; i--) if (x.data[i][0] !== 'M') {
          const id = x.meta.sids.find(k => STATIONS.s[k]); if (id) got[id] = [add(from, i), inch(parseFloat(x.data[i][0]) || 0)]; break;
        }
      })));
    for (let i = 0; i < s.length; i += 120) jobs.push(json(`https://wcc.sc.egov.usda.gov/awdbRestApi/services/v1/data?stationTriplets=${s.slice(i, i + 120).join(',')}&elements=SNWD&duration=DAILY&beginDate=${from}&endDate=${D.today}`).then(r => r.forEach(x => {
      const v = ((x.data[0] || {}).values || []).filter(z => z.value != null).pop(); if (v) got[x.stationTriplet] = [v.date.slice(0, 10), inch(v.value)];
    })));
    if (ids.some(k => STATIONS.s[k][0] === 'G')) jobs.push(archive(got));
    const res = await Promise.allSettled(jobs);
    if (res.every(r => r.status === 'rejected')) throw new Error('stations');
    // keep only recent readings
    const keep = {}; for (const k in D.obs) if (diff(D.obs[k][0], D.today) <= 6) keep[k] = D.obs[k];
    D.obs = Object.assign(keep, got);
  }

  /** Everything needed to redraw the site later, in the snapshot's format. */
  D.dump = () => { const cut = Math.max(0, D.now - HIST); return { start: add(D.start, cut), at: D.fetched, days: D.days.map(d => d.slice(cut).map(M.pack)), obs: D.obs, season: pastBefore(cut) }; };
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(D.dump())); } catch (e) { /* storage full or blocked: live data still works */ }
  }

  D.init = function () {
    let c = null; try { c = JSON.parse(localStorage.getItem(KEY)); } catch (e) { }
    if (c && c.days && c.days.length === RESORTS.length && c.at >= (SNAPSHOT.at || 0)) { use(c); D.fetched = c.at; } else { use(SNAPSHOT); D.fetched = SNAPSHOT.at; }
  };
  /** A page left open past midnight moves on to the new day. */
  D.tick = () => { const t = ymd(new Date()); if (t === D.today) return false; D.today = t; D.now = diff(D.start, t); return true; };
  /** Snow stations near resort i, closest first: last reading, and what each should read on later days. */
  D.stations = i => STATIONS.near[i].filter(x => STATIONS.s[x[0]] && D.obs[x[0]]).sort((a, b) => a[1] - b[1]).map(([id, km]) => {
    const [type, name, elev] = STATIONS.s[id], [date, cm] = D.obs[id], from = diff(D.start, date);
    return { name, elev, km, date, cm, from, on: k => k <= from || from < 0 || !D.days[i][k] ? null : M.stationAhead(RESORTS[i], D.days[i], type, elev, from, k, cm) };
  });
  D.readToday = () => Object.values(D.obs).filter(o => o[0] === D.today).length;
  /** Station readings alone. These come from NOAA and USDA, so they use none of the day's weather requests. */
  D.refreshStations = async function () {
    D.tick(); try { await measured(); } catch (e) { return false; }
    recalibrate(); save(); return true;
  };
  D.refresh = async function () {
    D.tick();
    const [w, m] = await Promise.allSettled([weather(), measured()]);
    recalibrate();
    if (w.status === 'rejected' && w.reason.message === 'limit') spend(LIMIT);
    if (w.status === 'fulfilled') { D.fetched = Date.now(); save(); }
    return { weather: w.status === 'fulfilled', stations: m.status === 'fulfilled', why: w.reason && w.reason.message };
  };
  window.SnowData = D;
})();
