'use strict';
const FAST = false;
const DV_URL = 'wss://api.derivws.com/trading/v1/options/ws/public';
const WS_URL = 'wss://api.hyperliquid.xyz/ws', INFO = 'https://api.hyperliquid.xyz/info';
const MARKETS = [
  { id: 'xyz:GOLD', dv: 'frxXAUUSD', lt: 92, name: 'Altın', sub: 'ons, dolar', d: 2 }, { id: 'xyz:XYZ100', dv: 'OTC_NDX', lt: 181, name: 'Nasdaq', sub: 'ABD teknoloji endeksi', d: 1 },
  { id: 'xyz:SP500', dv: 'OTC_SPC', lt: 180, name: 'S&P 500', sub: 'ABD borsa endeksi', d: 2 }, { id: 'BTC', dv: 'cryBTCUSD', lt: 1, name: 'Bitcoin', sub: 'dolar', d: 1 },
  { id: 'xyz:SILVER', dv: 'frxXAGUSD', lt: 93, name: 'Gümüş', sub: 'ons, dolar', d: 3 }, { id: 'xyz:CL', lt: 145, name: 'Petrol', sub: 'varil, dolar', d: 3 },
  { id: 'xyz:EUR', dv: 'frxEURUSD', lt: 96, name: 'Euro/dolar', sub: 'parite', d: 5 }, { id: 'xyz:NVDA', lt: 110, name: 'Nvidia', sub: 'hisse, dolar', d: 2 },
  { id: 'xyz:TSLA', lt: 112, name: 'Tesla', sub: 'hisse, dolar', d: 2 }, { id: 'xyz:AAPL', lt: 113, name: 'Apple', sub: 'hisse, dolar', d: 2 }];
const IV = [[0, FAST ? 'Tick' : 'Canlı'], [1, '1 sn'], [5, '5 sn'], [15, '15 sn'], [60, '1 dk'], [300, '5 dk'], [900, '15 dk'], [3600, '1 sa']];
const NEWS = { press: 'Fed basın toplantısı', fomc: 'Fed faiz kararı', nfp: 'ABD istihdam verisi', cpi: 'ABD enflasyonu (TÜFE)', pce: 'ABD enflasyonu (PCE) ve büyüme', ppi: 'ABD üretici fiyatları (ÜFE)', retail: 'ABD perakende satışları' };
const MIN = 60000, HOUR = 3600000, DAY = 86400000, SESSION = 1380;

const $ = id => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const num = (v, d) => v.toLocaleString('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d });
const usd = v => num(v, v < 10 && Math.abs(v - Math.round(v)) > .04 ? 1 : 0) + ' $';
const clock = (t, s) => new Date(t).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', ...(s ? { second: '2-digit' } : {}) });
const pct = p => '%' + Math.round(p * 100);
const at = t => (t - now() < DAY ? 'saat ' : new Date(t).toLocaleDateString('tr-TR', { weekday: 'long' }) + ' ') + clock(t);

const store = {};
const of = id => store[id] || (store[id] = { ticks: [], sec: [], hist: {}, mid: null, day: null });
let cur = MARKETS[0], ws = null, skew = null, wait = 1000, lastMsg = 0, pickedAt = Date.now(), ltAt = 0;
const now = () => Date.now() + (skew || 0);

async function ask(body) {
  const r = await fetch(INFO, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(r.status);
  return r.json();
}
const NAME = { 60: '1m', 300: '5m', 900: '15m', 3600: '1h' };
async function history_(id, iv, again) {
  const s = of(id);
  if (s.hist[iv] && !again || s['busy' + iv]) return;
  s['busy' + iv] = true;
  try {
    const n = iv === 3600 ? 2400 : 600, end = Date.now(), m = MARKETS.find(x => x.id === id); let l = null;
    if (m.dv) {
      const c = (await dvTry({ ticks_history: m.dv, style: 'candles', granularity: iv, count: 5000, start: Math.floor(end / 1000) - n * iv, end: 'latest' }).catch(() => ({}))).candles || [];
      if (c.length > 50 && end - c[c.length - 1].epoch * 1000 < 2 * iv * 1000 + MIN) l = c.slice(1).map(x => ({ t: x.epoch * 1000, o: +x.open, h: +x.high, l: +x.low, c: +x.close }));
    }
    s.hist[iv] = l || (await ask({ type: 'candleSnapshot', req: { coin: id, interval: NAME[iv], startTime: end - n * iv * 1000, endTime: end } })).map(x => ({ t: x.t, o: +x.o, h: +x.h, l: +x.l, c: +x.c }));
    dirty = true;
    s['busy' + iv] = false;
    if (id === MARKETS[0].id && iv === 3600) { dayEstimate(); cards(); }
  } catch (e) { setTimeout(() => { s['busy' + iv] = false; history_(id, iv, again); }, 4000); }
}
function bar(list, t, p, iv) {
  const k = Math.floor(t / iv) * iv, b = list[list.length - 1];
  if (b && b.t >= k) { b.h = Math.max(b.h, p); b.l = Math.min(b.l, p); b.c = p; return; }
  const o = b && k - b.t < 20 * iv ? b.c : p;
  list.push({ t: k, o, h: Math.max(o, p), l: Math.min(o, p), c: p });
}
function tick(id, t, p) {
  const s = of(id), last = s.ticks[s.ticks.length - 1];
  s.mid = p;
  if (last && last.p === p) return;
  s.ticks.push({ t, p });
  if (s.ticks.length > 40000) s.ticks.splice(0, 5000);
  bar(s.sec, t, p, 1000);
  if (s.sec.length > 30000) s.sec.splice(0, 5000);
  for (const iv in s.hist) bar(s.hist[iv], t, p, iv * 1000);
  if (id === seen().id) { dirty = true; moved(last ? p - last.p : 0); }
}
function prefill(id, list) {
  if (!list.length) return;
  const s = of(id), had = s.ticks, a = list[0].t, z = list[list.length - 1].t;
  s.ticks = []; s.sec = [];
  for (const x of [...had.filter(x => x.t < a), ...list, ...had.filter(x => x.t > z)]) {
    const last = s.ticks[s.ticks.length - 1];
    if (last && last.p === x.p) continue;
    s.ticks.push(x); bar(s.sec, x.t, x.p, 1000);
  }
  s.mid = s.ticks[s.ticks.length - 1].p;
  dirty = true;
}
let dv = null, dvAt = 0, dvWait = 1000, dvNo = 0, dvOpen = 0;
const calls = new Map();
function dvAsk(q) {
  return new Promise((ok, no) => {
    const id = ++dvNo; calls.set(id, { ok, no, q });
    if (dv && dv.readyState === 1) dv.send(JSON.stringify({ ...q, req_id: id }));
    setTimeout(() => { if (calls.delete(id)) no(new Error('no answer')); }, 12000);
  });
}
async function dvTry(q) {
  for (let k = 0; ; k++) {
    try { return await dvAsk(q); } catch (e) {
      if (k > 3) throw e;
      await new Promise(r => setTimeout(r, 400 * 2 ** k));
      if (q.subscribe) await dvAsk({ forget_all: 'ticks' }).catch(() => 0);
    }
  }
}
function connectDv() {
  dv = new WebSocket(DV_URL);
  dv.onopen = () => { dvWait = 1000; for (const [id, c] of calls) dv.send(JSON.stringify({ ...c.q, req_id: id })); if (dvOpen++) seconds(cur); };
  dv.onmessage = e => {
    const m = JSON.parse(e.data), c = calls.get(m.req_id);
    if (m.msg_type === 'tick' && m.tick) {
      if (m.tick.symbol !== cur.dv || !of(cur.id).dv) return;
      const p = +m.tick.quote; dvAt = Date.now();
      
      { lastMsg = dvAt; tick(cur.id, m.tick.epoch * 1000, p); }
      return;
    }
    if (c) { calls.delete(m.req_id); m.error ? c.no(new Error(m.error.code)) : c.ok(m); }
  };
  dv.onclose = () => { setTimeout(connectDv, dvWait); dvWait = Math.min(dvWait * 2, 15000); };
  dv.onerror = () => dv.close();
}
const asTicks = h => h.times.map((t, i) => ({ t: t * 1000, p: +h.prices[i] }));
async function seconds(m) {
  const s = of(m.id);
  if (!m.dv) s.dv = false;
  else try {
    dvAsk({ forget_all: 'ticks' }).catch(() => 0);
    const l = asTicks((await dvTry({ ticks_history: m.dv, style: 'ticks', count: 2000, end: 'latest', subscribe: 1 })).history);
    s.dv = l.length > 0 && now() - l[l.length - 1].t < 20000;
    if (s.dv) { s.early = null; prefill(m.id, l); }
  } catch (e) { s.dv = s.dv || false; }
  if (!s.dv && s.early) { prefill(m.id, s.early); s.early = null; }
}
async function older() {
  const s = of(cur.id);
  if (!s.dv || s.more || rp || s.ticks.length > 20000) return;
  s.more = true;
  try { prefill(cur.id, asTicks((await dvTry({ ticks_history: cur.dv, style: 'ticks', count: 2000, end: String(Math.floor(s.ticks[0].t / 1000) - 1) })).history)); } catch (e) {  }
  s.more = false;
}
const quiet = () => { const s = of(cur.id); return cur.dv && s.dv === undefined && Date.now() - pickedAt < 8000 ? false : Date.now() - Math.max(FAST ? ltAt : 0, s.dv ? dvAt : 0, pickedAt - 3000) > 6000; };
function connect() {
  ws = new WebSocket(WS_URL);
  ws.onopen = () => { wait = 1000; for (const m of MARKETS) sub('activeAssetCtx', m.id); sub('bbo', cur.id); };
  ws.onmessage = e => {
    lastMsg = Date.now();
    const m = JSON.parse(e.data), d = m.data;
    if (m.channel === 'bbo' && d.bbo[0] && d.bbo[1]) {
      const g = d.time - Date.now();
      skew = skew === null ? g : Math.max(skew - .02, g);
      if (d.coin !== cur.id || quiet()) tick(d.coin, d.time, (+d.bbo[0].px + +d.bbo[1].px) / 2);
    } else if (m.channel === 'activeAssetCtx') {
      const s = of(d.coin); s.day = +d.ctx.prevDayPx;
      if (d.coin !== cur.id || !s.ticks.length) s.mid = +(d.ctx.midPx || d.ctx.markPx);
      chip(d.coin);
    }
  };
  ws.onclose = () => { status(); setTimeout(connect, wait); wait = Math.min(wait * 2, 15000); };
  ws.onerror = () => ws.close();
}

const send = x => ws && ws.readyState === 1 && ws.send(JSON.stringify(x));
const sub = (type, coin, on = true) => send({ method: on ? 'subscribe' : 'unsubscribe', subscription: { type, coin } });
const feed = on => { sub('bbo', cur.id, on);  };
setInterval(() => send({ method: 'ping' }), 30000);
let away = 0;
function renew() {
  for (const x of [dv, ws]) if (x) { x.onopen = x.onclose = x.onmessage = x.onerror = null; x.close(); }
  connectDv(); connect();
  history_(MARKETS[0].id, 3600, true); history_(cur.id, 60, true); if (view.iv > 60) history_(cur.id, view.iv, true);
}
document.addEventListener('visibilitychange', () => { dirty = true; if (document.hidden) away = Date.now(); else if (away && Date.now() - away > 15000) renew(); });
addEventListener('pageshow', e => { if (e.persisted) renew(); });
addEventListener('online', renew);

const nyF = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' });
const offs = new Map();
function nyOff(t) {
  const k = Math.floor(t / HOUR);
  if (!offs.has(k)) { const p = {}; for (const x of nyF.formatToParts(k * HOUR)) p[x.type] = +x.value; offs.set(k, Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - k * HOUR); }
  return offs.get(k);
}
function session(t) {
  const s = t + nyOff(t) + 6 * HOUR, day = Math.floor(s / DAY), min = Math.floor((s - day * DAY) / MIN), wd = new Date(s).getUTCDay(), x = MODEL.short[day], end = x ? x[0] : SESSION;
  return { day, min, end, kind: x && x[1], open: wd > 0 && wd < 6 && min < end, start: t - (s - day * DAY) };
}
let est = null, dayHi = null, dayLo = null, dayId = null;
function dayEstimate() {
  const h = of(MARKETS[0].id).hist[3600], days = new Map();
  if (!h) return;
  for (const b of h) {
    const s = session(b.t + 1);
    if (!s.open) continue;
    const d = days.get(s.day) || { hi: -Infinity, lo: Infinity, o: b.o, n: 0 };
    d.hi = Math.max(d.hi, b.h); d.lo = Math.min(d.lo, b.l); d.n++; days.set(s.day, d);
  }
  const today = session(now()), list = [...days].filter(x => x[0] < today.day && x[1].n >= 20).sort((a, b) => b[0] - a[0]).slice(0, 60);
  let a = 0, w = 0;
  list.forEach(([, d], i) => { const k = MODEL.decay ** i; a += k * (d.hi - d.lo) / d.o * 1e4; w += k; });
  est = w ? a / w : null;
  const d = days.get(today.day);
  dayId = today.day; dayHi = d ? d.hi : null; dayLo = d ? d.lo : null;
}
const cum = MODEL.base.reduce((a, x) => (a.push(a[a.length - 1] + x / 1e6), a), [0]);
const cumAt = m => { const k = Math.min(MODEL.base.length, Math.floor(m / 15)); return cum[k] + (k < MODEL.base.length ? (m / 15 - k) * MODEL.base[k] / 1e6 : 0); };
const pathAt = m => { const x = Math.max(0, Math.min(30, m)), k = Math.floor(x); return MODEL.path[k] + (k < 30 ? (x - k) * (MODEL.path[k + 1] - MODEL.path[k]) : 0); };
const look = (x, xs, ys) => { if (x >= xs[xs.length - 1]) return ys[ys.length - 1]; let i = 1; while (xs[i] < x) i++; return ys[i - 1] + (x - xs[i - 1]) / (xs[i] - xs[i - 1]) * (ys[i] - ys[i - 1]); };
function windowOf(len) {
  let t = now(), s = session(t), shut = false;
  if (!s.open) { shut = true; do { t = s.start + DAY + 2 * HOUR; s = session(t); } while (!s.open); t = s.start; s = { ...s, min: 0 }; }
  const m1 = (t - s.start) / MIN, m2 = Math.min(s.end, len ? m1 + len : s.end);
  const ev = MODEL.dates.filter(d => { const x = (d[0] * 1000 - s.start) / MIN; return x > m1 - 30 && x < m2; }).map(d => ({ kind: d[1], t: d[0] * 1000, m: (d[0] * 1000 - s.start) / MIN }));
  return { m1, m2, ev, shut, kind: s.kind, from: s.start + m1 * MIN, to: s.start + m2 * MIN };
}
function spread(w, news = true) {
  let v = cumAt(w.m2) - cumAt(w.m1);
  if (news) for (const e of w.ev) v += MODEL.add[e.kind] * (pathAt(w.m2 - e.m) - pathAt(w.m1 - e.m));
  return Math.sqrt(Math.max(v, 1e-9)) * (w.kind ? MODEL.short_facts[w.kind].f : 1) * est / 1e4 * of(MARKETS[0].id).mid;
}
const isBig = w => w.ev.some(e => MODEL.big.includes(e.kind) && e.m >= w.m1);
const chance = (dist, w, news = true) => { const b = news && isBig(w); return look(dist / spread(w, news), b ? MODEL.zn : MODEL.z, b ? MODEL.pn : MODEL.p); };
function distanceFor(p, w) { let a = 0, b = spread(w) * 3; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; chance(m, w) > p ? a = m : b = m; } return b; }

const cv = $('cv'), cx = cv.getContext('2d');
const view = { iv: 0, bw: 7, off: 0, lo: null, hi: null, cross: null };
let CW = 0, CH = 0, dirty = true, plotW = 0, plotH = 0, css = {};
function theme() { const c = getComputedStyle(document.documentElement), g = n => c.getPropertyValue(n).trim(); css = { up: g('--up'), down: g('--down'), grid: g('--grid'), muted: g('--muted'), fg: g('--fg'), stop: g('--stop-bg'), accent: g('--accent'), card: g('--card'), font: g('--font') }; dirty = true; }
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', theme);
new ResizeObserver(() => { const r = $('ch').getBoundingClientRect(), k = devicePixelRatio || 1; CW = r.width; CH = r.height; cv.width = Math.round(CW * k); cv.height = Math.round(CH * k); cx.setTransform(k, 0, 0, k, 0, 0); view.lo = null; dirty = true; }).observe($('ch'));
const nice = x => { const e = 10 ** Math.floor(Math.log10(x)), f = x / e; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * e; };
const STEPS = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 14400, 28800, 86400, 172800, 604800, 1209600];
const tz = t => -new Date(t).getTimezoneOffset() * MIN;
let yOf = () => 0, pOf = () => 0;

function series() {
  const s = of(seen().id), iv = view.iv;
  if (iv === 0) return s.ticks;
  if (iv >= 60 && !rp) return s.hist[iv] || [];
  if (iv === 1) return s.sec;
  const out = [];
  for (const b of s.sec) { const k = Math.floor(b.t / (iv * 1000)) * iv * 1000, l = out[out.length - 1]; if (l && l.t === k) { l.h = Math.max(l.h, b.h); l.l = Math.min(l.l, b.l); l.c = b.c; } else out.push({ t: k, o: b.o, h: b.h, l: b.l, c: b.c }); }
  return out;
}
function draw() {
  const s = of(seen().id), iv = view.iv * 1000, all = series(), d = seen().d, sp = rp ? rp.stop : cur === MARKETS[0] ? stop : null;
  cx.clearRect(0, 0, CW, CH);
  cx.font = '12px ' + css.font; cx.textBaseline = 'middle';
  if (s.mid === null) return;
  const gut = Math.ceil(cx.measureText(num(s.mid, d)).width) + 18;
  plotW = CW - gut; plotH = CH - 24;
  const pad = 10, end = iv ? Math.max(Math.floor((rp ? rp.t : now()) / iv) * iv, all.length ? all[all.length - 1].t : 0) : 0;
  const n = Math.ceil((plotW - pad) / view.bw) + 2;
  let xOf, vis, first;
  if (!iv) {
    first = Math.max(0, all.length - n - Math.round(view.off)); vis = all.slice(first, all.length - Math.floor(view.off) || undefined);
    xOf = i => plotW - pad - (all.length - 1 - view.off - (first + i)) * view.bw;
  } else {
    const t1 = end - (n + view.off) * iv, t2 = end - (view.off - 1) * iv;
    vis = all.filter(b => b.t >= t1 && b.t <= t2);
    xOf = i => plotW - pad - ((end - vis[i].t) / iv - view.off) * view.bw - view.bw / 2;
  }
  const xT = t => plotW - pad - ((end - t) / iv - view.off) * view.bw - view.bw / 2;
  const ghost = iv && iv < MIN && s.hist[60] ? s.hist[60].filter(b => b.t + MIN < (s.sec[0] ? s.sec[0].t : end) && b.t + MIN > end - (n + view.off) * iv) : [];
  let lo = Infinity, hi = -Infinity;
  for (const b of vis) { lo = Math.min(lo, iv ? b.l : b.p); hi = Math.max(hi, iv ? b.h : b.p); }
  for (const g of ghost) { lo = Math.min(lo, g.c); hi = Math.max(hi, g.c); }
  if (!isFinite(lo)) { lo = hi = s.mid; }
  if (view.off < 1) { lo = Math.min(lo, s.mid); hi = Math.max(hi, s.mid); }
  const least = s.mid * (iv && iv >= MIN ? 6e-4 : 1.6e-4), mid = (lo + hi) / 2, span = Math.max((hi - lo) * 1.22, least);
  const tl = mid - span / 2, th = mid + span / 2;
  if (view.lo === null || calm) { view.lo = tl; view.hi = th; }
  else { view.lo += (tl - view.lo) * .22; view.hi += (th - view.hi) * .22; if (Math.abs(tl - view.lo) + Math.abs(th - view.hi) > span * .004) dirty = true; else { view.lo = tl; view.hi = th; } }
  const A = view.lo, B = view.hi;
  yOf = p => plotH - (p - A) / (B - A) * plotH; pOf = y => A + (plotH - y) / plotH * (B - A);
  const st = nice((B - A) / Math.max(3, plotH / 62)), dd = Math.min(d, Math.max(0, -Math.floor(Math.log10(st) + 1e-9)));
  cx.strokeStyle = css.grid; cx.lineWidth = 1; cx.fillStyle = css.muted; cx.textAlign = 'left'; cx.beginPath();
  const yl = yOf(s.mid);
  for (let p = Math.ceil(A / st) * st; p < B; p += st) { const y = Math.round(yOf(p)) + .5; if (y < 8 || y > plotH - 4) continue; cx.moveTo(0, y); cx.lineTo(plotW, y); if (Math.abs(y - yl) > 16) cx.fillText(num(p, dd), plotW + 8, y); }
  cx.stroke();
  cx.textAlign = 'center';
  if (iv) {
    const step = (STEPS.find(x => x * 1000 / iv * view.bw >= 74) || 1209600) * 1000, z = tz(end);
    for (let t = Math.floor((end + z) / step) * step - z; ; t -= step) { const x = xT(t); if (x < 18) break; if (x < plotW - 12) cx.fillText(step >= DAY ? new Date(t).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' }) : clock(t, step < MIN), x, CH - 11); }
  } else {
    let lx = 1e9;
    for (let i = vis.length - 1; i >= 0; i--) { const x = xOf(i); if (x < 30) break; if (lx - x < 96 || x > plotW - 26) continue; cx.fillText(clock(vis[i].t, true), x, CH - 11); lx = x; }
  }
  cx.save(); cx.beginPath(); cx.rect(0, 0, plotW, plotH); cx.clip();
  if (ghost.length) {
    cx.strokeStyle = css.muted; cx.globalAlpha = .55; cx.lineWidth = 1.5; cx.beginPath();
    ghost.forEach((g, i) => { const x = xT(g.t + MIN), y = yOf(g.c); i ? cx.lineTo(x, y) : cx.moveTo(x, y); });
    if (s.sec[0]) cx.lineTo(xT(s.sec[0].t), yOf(s.sec[0].o));
    cx.stroke(); cx.globalAlpha = 1;
  }
  if (!iv) {
    const path = () => { cx.beginPath(); vis.forEach((b, i) => { const x = xOf(i), y = yOf(b.p); if (!i) cx.moveTo(x, y); else { cx.lineTo(x, yOf(vis[i - 1].p)); cx.lineTo(x, y); } }); cx.lineTo(plotW, yOf(vis[vis.length - 1].p)); };
    if (vis.length > 1) {
      path(); cx.lineTo(plotW, plotH); cx.lineTo(xOf(0), plotH); cx.closePath(); cx.fillStyle = css.accent; cx.globalAlpha = .1; cx.fill(); cx.globalAlpha = 1;
      path(); cx.strokeStyle = css.accent; cx.lineWidth = 2; cx.lineJoin = 'round'; cx.stroke();
    }
  } else {
    const w = Math.max(1, Math.min(view.bw * .72, 14)); let prev = null;
    vis.forEach((b, i) => {
      const x = xOf(i);
      if (prev && b.t - prev.t > iv && b.t - prev.t < 120 * iv) { cx.fillStyle = css.muted; cx.globalAlpha = .5; const y = yOf(prev.c); for (let t = prev.t + iv; t < b.t; t += iv) cx.fillRect(xT(t) - w / 2, y - .5, w, 1); cx.globalAlpha = 1; }
      cx.fillStyle = b.c >= b.o ? css.up : css.down;
      const y1 = yOf(Math.max(b.o, b.c)), y2 = yOf(Math.min(b.o, b.c));
      cx.fillRect(x - .5, yOf(b.h), 1, Math.max(1, yOf(b.l) - yOf(b.h))); cx.fillRect(x - w / 2, y1, w, Math.max(1, y2 - y1)); prev = b;
    });
    if (sp) for (const e of LINES) { const t = e[0] * 1000; if (t > end || t < end - (n + view.off) * iv) continue; const x = xT(t) - view.bw / 2; cx.strokeStyle = css.muted; cx.setLineDash([2, 4]); cx.beginPath(); cx.moveTo(x, 22); cx.lineTo(x, plotH - (rp ? 18 : 0)); cx.stroke(); cx.setLineDash([]); if (rp) { cx.fillStyle = css.muted; cx.textAlign = 'center'; cx.fillText('haber', x, plotH - 9); } }
  }
  const last = all[all.length - 1], up = last ? (iv ? last.c >= last.o : dir >= 0) : true, y = Math.round(yOf(s.mid)) + .5;
  cx.strokeStyle = up ? css.up : css.down; cx.lineWidth = 1; cx.setLineDash([3, 3]); cx.beginPath(); cx.moveTo(0, y); cx.lineTo(plotW, y); cx.stroke(); cx.setLineDash([]);
  const stopY = sp ? yOf(sp.price) : null;
  if (sp && stopY > 0 && stopY < plotH) { cx.strokeStyle = css.stop; cx.lineWidth = 1.5; cx.setLineDash([7, 5]); cx.beginPath(); cx.moveTo(0, stopY); cx.lineTo(plotW, stopY); cx.stroke(); cx.setLineDash([]); }
  let tip = '';
  if (view.cross && vis.length) {
    let k = 0, best = 1e9; vis.forEach((b, i) => { const q = Math.abs(xOf(i) - view.cross.x); if (q < best) { best = q; k = i; } });
    const b = vis[k], x = Math.round(xOf(k)) + .5; cx.strokeStyle = css.muted; cx.lineWidth = 1; cx.beginPath(); cx.moveTo(x, 0); cx.lineTo(x, plotH); cx.stroke();
    tip = iv ? `${iv >= HOUR ? new Date(b.t).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' }) + ' ' : ''}${clock(b.t, iv < MIN)}  A ${num(b.o, d)}  Y ${num(b.h, d)}  D ${num(b.l, d)}  K ${num(b.c, d)}` : `${clock(b.t, true)}  ${num(b.p, d)}`;
  } else if (rp) { const x = Math.floor((rp.t - rp.m.t) / 1000); tip = x < 0 ? `Habere ${-x} saniye var` : `Haberden ${long(x)} sonra`; }
  else if (ghost.length > 1 && !s.dv) tip = 'Gri çizgi: sayfayı açmadan önceki dakikalar';
  else if (!iv && all.length < 25) tip = 'Tick grafiği sayfayı açınca başlar';
  cx.restore();
  $('tip').textContent = tip;
  cx.fillStyle = up ? css.up : css.down; cx.beginPath(); cx[cx.roundRect ? 'roundRect' : 'rect'](plotW + 1, Math.max(0, Math.min(plotH - 22, y - 11)), gut - 1, 22, 5); cx.fill();
  cx.fillStyle = '#fff'; cx.textAlign = 'left'; cx.font = '600 12px ' + css.font; if (css.up === '#35c777') cx.fillStyle = '#000';
  cx.fillText(num(s.mid, d), plotW + 8, Math.max(11, Math.min(plotH - 11, y)) + .5);
  const tag = $('tag');
  tag.hidden = !(sp && est); let under = false;
  if (!tag.hidden) {
    const inside = stopY > 16 && stopY < plotH - 16, ty = Math.max(16, Math.min(plotH - 16, stopY));
    under = ty < 42; tag.style.top = ty + 'px'; tag.style.right = gut + 'px'; tag.style.borderRadius = '8px';
    const t = 'Stop ' + (inside ? '' : stopY > plotH / 2 ? '↓ ' : '↑ ') + num(sp.price, 1) + (rp ? (sp.hit === null ? '' : ` · ${sp.hit}. saniyede vuruldu`) : sp.hit ? ' vuruldu' : ' · ' + pct(shown));
    if (tag.textContent !== t) tag.textContent = t;
  }
  $('tip').style.top = under ? '34px' : '';
  $('back').hidden = !rp && view.off < 3; $('spd').hidden = !rp;
}
let dir = 0, frames = 0;
function loop() { if (rp && !document.hidden) { const t = performance.now(); run(Math.min(120, t - rp.at)); rp.at = t; dirty = true; } if (dirty && !document.hidden && CW) { dirty = false; draw(); } requestAnimationFrame(loop); }
setInterval(() => { if (view.iv && view.iv < 60) dirty = true; }, 250);

const touch = new Map(); let pinch = null, moved_ = 0;
const maxOff = () => { const s = of(seen().id), iv = view.iv; return Math.max(0, !iv ? s.ticks.length - 20 : iv < 60 || rp ? (s.sec.length ? (s.sec[s.sec.length - 1].t - s.sec[0].t) / iv / 1000 - 10 : 0) : (s.hist[iv] || []).length - 20); };
const slide = dx => { view.off = Math.max(0, Math.min(maxOff(), view.off + dx)); dirty = true; if (view.iv < 60 && view.off + plotW / view.bw * 2 > maxOff()) older(); };
cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); touch.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved_ = 0; if (touch.size === 2) { const [a, b] = [...touch.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), bw: view.bw }; } });
cv.addEventListener('pointermove', e => {
  const r = cv.getBoundingClientRect(), t = touch.get(e.pointerId);
  if (!t) { if (e.pointerType === 'mouse') { view.cross = { x: e.clientX - r.left }; dirty = true; } return; }
  const dx = e.clientX - t.x; t.x = e.clientX; t.y = e.clientY;
  if (touch.size === 2 && pinch) { const [a, b] = [...touch.values()]; zoom(pinch.bw * Math.hypot(a.x - b.x, a.y - b.y) / Math.max(20, pinch.d)); return; }
  moved_ += Math.abs(dx); if (moved_ > 4) { view.cross = null; slide(dx / view.bw); }
});
const lift = e => { if (touch.delete(e.pointerId) && moved_ <= 4 && e.type === 'pointerup' && !pinch) { view.cross = view.cross && e.pointerType !== 'mouse' ? null : { x: e.clientX - cv.getBoundingClientRect().left }; dirty = true; } if (touch.size < 2) pinch = touch.size ? pinch : null; };
cv.addEventListener('pointerup', lift); cv.addEventListener('pointercancel', lift);
cv.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') { view.cross = null; dirty = true; } });
cv.addEventListener('wheel', e => { if (!e.ctrlKey && Math.abs(e.deltaY) < Math.abs(e.deltaX)) { slide(-e.deltaX / view.bw); e.preventDefault(); } else if (e.ctrlKey) { zoom(view.bw * Math.exp(-e.deltaY / 200)); e.preventDefault(); } }, { passive: false });
const zoom = bw => { view.bw = Math.max(1.5, Math.min(40, bw)); view.cross = null; dirty = true; };
$('back').onclick = () => { if (rp) leave(); view.off = 0; dirty = true; };
const tag = $('tag');
tag.addEventListener('pointerdown', e => { if (rp) return; tag.setPointerCapture(e.pointerId); e.preventDefault(); });
tag.addEventListener('pointermove', e => { if (!tag.hasPointerCapture(e.pointerId)) return; const p = pOf(e.clientY - $('ch').getBoundingClientRect().top), m = of(MARKETS[0].id).mid; setStop(p, p < m ? 1 : -1); });

let rp = null, kept = 0, mKey = '';
const RP = { id: 'replay', d: 2 }, seen = () => rp ? RP : cur, moments = [], LINES = [...MODEL.past, ...MODEL.dates];
const long = x => x < 60 ? x + ' saniye' : Math.floor(x / 60) + ' dakika' + (x % 60 ? ' ' + x % 60 + ' saniye' : '');
async function loadMoments() {
  const seenT = new Set(), past = LINES.filter(d => ['nfp', 'cpi', 'fomc', 'pce'].includes(d[1]) && d[0] * 1000 < now() - 16 * MIN && !seenT.has(d[0]) && seenT.add(d[0])).slice(-5).reverse();
  for (const [t, kind] of past) {
    if (moments.some(m => m.t === t * 1000)) continue;
    try {
      const list = asTicks((await dvTry({ ticks_history: MARKETS[0].dv, style: 'ticks', count: 2000, start: t - 60, end: String(t + 900) })).history), b = list.filter(x => x.t < t * 1000);
      if (b.length && list.length > 300) { moments.push({ t: t * 1000, kind, list, p0: b[b.length - 1].p }); moments.sort((x, y) => y.t - x.t); momentsCard(); }
    } catch (e) {  }
  }
}
const lasted = (m, d, side) => { const x = m.list.find(q => q.t >= m.t && (m.p0 - q.p) * side >= d); return x ? (x.t - m.t) / 1000 : null; };
function momentsCard() {
  if (!stop || !moments.length) return;
  const d = Math.round(Math.abs(gold() - stop.price) * 2) / 2, key = [d, stop.side, moments.length].join();
  if (key === mKey) return;
  mKey = key; $('mom').hidden = false;
  const h = moments.map(m => lasted(m, d, stop.side)), hit = h.filter(x => x !== null).length, what = `${stop.side > 0 ? 'Alışta' : 'Satışta'} ${num(d, d % 1 ? 1 : 0)} $ uzaktaki stop`;
  text('mt', `${what}, son ${moments.length} büyük haberin ${hit ? hit + ' tanesinde vuruldu' : 'hiçbirinde vurulmadı'}.`);
  $('ml').innerHTML = moments.map((m, i) => {
    let v = 0; for (const x of m.list) if (x.t <= m.t + 10000) v = x.p - m.p0;
    return `<div class="mo"><div><b>${NEWS[m.kind]}</b><p class="s">${new Date(m.t).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })}, ${clock(m.t)}. İlk 10 saniyede ${Math.abs(v) < 1 ? 'yerinde kaldı' : `${num(Math.abs(v), 0)} $ ${v < 0 ? 'düştü' : 'yükseldi'}`}.</p><p${h[i] === null ? ' class="up"' : ''}>${h[i] === null ? 'Stop 15 dakika dayandı' : h[i] < 1 ? 'Stop aynı saniyede vuruldu' : `Stop ${long(h[i])} sonra vuruldu`}</p></div><button data-i="${i}" aria-label="${NEWS[m.kind]} anını izle">İzle</button></div>`;
  }).join('');
}
$('ml').onclick = e => { const b = e.target.closest('button'); if (b) play(moments[+b.dataset.i]); };
function play(m) {
  delete store.replay;
  const side = stop.side, dist = Math.round(Math.abs(gold() - stop.price) * 2) / 2;
  if (!rp) kept = view.iv;
  rp = { m, i: 0, t: m.t - 12000, at: performance.now(), speed: rp ? rp.speed : 3, stop: { price: m.p0 - side * dist, side, hit: null } };
  text('nm', `Altın, ${new Date(m.t).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })} ${clock(m.t)} tekrarı`); $('chg').textContent = ''; speed();
  run(0); interval(1); head(); scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' });
}
function run(ms) {
  const l = rp.m.list, s = rp.stop;
  rp.t = Math.min(rp.t + ms * rp.speed, l[l.length - 1].t + 500);
  while (rp.i < l.length && l[rp.i].t <= rp.t) { const x = l[rp.i++]; tick('replay', x.t, x.p); if (s.hit === null && x.t >= rp.m.t && (x.p - s.price) * s.side <= 0) s.hit = (x.t - rp.m.t) / 1000; }
}
function speed() { text('spd', rp.speed === 1 ? 'Gerçek hız' : rp.speed + ' kat hızlı'); }
$('spd').onclick = () => { rp.speed = rp.speed === 1 ? 3 : rp.speed === 3 ? 10 : 1; speed(); };
function leave() { rp = null; text('nm', `${cur.name}, ${cur.sub}`); $('chg').textContent = ''; interval(kept); head(); }

let stop = null, len = 0, shown = 0;
const gold = () => of(MARKETS[0].id).mid;
function setStop(price, side) { const m = gold(); stop = { price: side > 0 ? Math.min(price, m - .3) : Math.max(price, m + .3), side, hit: 0, dist: 0 }; dirty = true; cards(); }
function setDist(d, side = stop.side) { stop = { price: gold() - side * d, side, hit: 0, dist: d }; dirty = true; cards(); }
const toR = d => 100 * Math.log(Math.max(1, d)) / Math.log(300), fromR = v => 300 ** (v / 100);
$('rg').oninput = e => { const d = fromR(+e.target.value); setDist(d < 20 ? Math.round(d * 2) / 2 : Math.round(d)); };
const nudge = k => { const d = Math.abs(gold() - stop.price), st = d < 10.01 && (k < 0 || d < 9.99) ? 1 : d < 50.01 && (k < 0 || d < 49.99) ? 5 : 10; setDist(Math.max(1, k > 0 ? Math.floor(d / st + .02) * st + st : Math.ceil(d / st - .02) * st - st)); };
$('less').onclick = () => nudge(-1); $('more').onclick = () => nudge(1);
for (const b of $('side').children) b.onclick = () => setDist(Math.abs(gold() - stop.price), +b.dataset.v);
for (const b of $('hor').children) b.onclick = () => { len = +b.dataset.v; cards(); };
const text = (id, t) => { const e = $(id); if (e.textContent !== t) e.textContent = t; };

function cards() {
  const g = gold();
  if (g === null || est === null) return;
  if (!stop) stop = { price: g - 10, side: 1, hit: 0, dist: 10 };
  if (stop.dist) stop.price = g - stop.side * stop.dist;
  const s = session(now());
  if (s.day !== dayId) dayEstimate();
  if (s.open) { dayHi = Math.max(dayHi ?? g, g); dayLo = Math.min(dayLo ?? g, g); }
  if (!stop.dist && !stop.hit && (g - stop.price) * stop.side <= 0) stop.hit = now();
  for (const b of $('side').children) b.setAttribute('aria-pressed', +b.dataset.v === stop.side);
  for (const b of $('hor').children) b.setAttribute('aria-pressed', +b.dataset.v === len);
  const w = windowOf(len), dist = Math.abs(g - stop.price), p = chance(dist, w);
  $('dv').innerHTML = `${num(dist, 1)} $ uzakta<small>${stop.dist ? 'şimdi açarsan stop ' + num(stop.price, 1) : 'stop ' + num(stop.price, 1) + ' seviyesinde sabit'}</small>`;
  if (document.activeElement !== $('rg')) $('rg').value = toR(dist);
  if (stop.hit) {
    shown = 1; text('pc', 'Vuruldu'); text('pt', ''); $('pb').style.width = '100%';
    text('p1', `Fiyat stopuna saat ${clock(stop.hit, true)} değdi.`); text('p2', ''); text('safe', 'Stopu 10 $ uzağa yeniden kur'); $('safe').hidden = false; $('safe').onclick = () => setDist(10);
  } else {
    shown = p; dirty = true;
    text('pc', p < .01 ? '%1 altı' : pct(p)); text('pt', `ihtimalle ${at(w.to)} olmadan vurulur`); $('pb').style.width = Math.max(1, p * 100) + '%';
    text('p1', p >= .095 ? `Böyle 10 stoptan yaklaşık ${Math.round(p * 10)} tanesi vuruldu.` : `Böyle 100 stoptan yaklaşık ${Math.max(1, Math.round(p * 100))} tanesi vuruldu.`);
    const e = w.ev.find(x => x.m >= w.m1), q = e ? chance(dist, w, false) : p;
    text('p2', `0,01 lotta kaybın ${num(dist, 0)} $ olur.` + (w.shut ? ` Altın piyasası şu an kapalı, hesap ${at(w.from)} açılışından başlar.` : '') + (e ? ` Bu sürede haber var: ${NEWS[e.kind]}, ${clock(e.t)}.` + (p - q >= .015 ? ` Haber olmasa ihtimal ${pct(q)} olurdu.` : '') : ''));
    const goal = p > .26 ? .25 : p > .11 ? .1 : 0, far = goal ? Math.ceil(distanceFor(goal, w)) : 0;
    $('safe').hidden = !goal; if (goal) { text('safe', `Stopu ${far} $ uzağa al, 10 stoptan ${goal === .25 ? '7-8' : '9'} tanesi dayansın`); $('safe').onclick = () => setDist(far); }
  }
  momentsCard();
  const a = windowOf(0), r = a.kind ? MODEL.short_facts[a.kind].ratio : MODEL.ratio, usual = est * r[2] / 1e4 * g, lo = est * r[0] / 1e4 * g, hi = est * r[4] / 1e4 * g, so = dayHi !== null ? dayHi - dayLo : 0;
  $('dn').innerHTML = `${num(usual, 0)} $ <small>civarı</small>`; $('db').style.width = Math.min(100, so / usual * 100) + '%';
  text('dl', dayLo !== null ? 'en düşük ' + num(dayLo, 1) : ''); text('dh', dayHi !== null ? 'en yüksek ' + num(dayHi, 1) : '');
  text('dt', (s.open ? `Şu ana kadar ${num(so, 0)} $ oynadı. ` : `Altın piyasası şu an kapalı, açılış ${at(a.from)}. Grafik bu sırada 7/24 açık bir kripto borsasının fiyatını gösterir. `)
    + (a.kind ? `${a.kind === 'half' ? 'Yarım gün' : 'ABD\'de tatil günü'}, kapanış ${at(a.to)}. Böyle ` : '') + `10 günün 8'inde ${num(lo, 0)} ile ${num(hi, 0)} $ arasında kaldı.`);
}
function newsCard() {
  if (est === null || gold() === null) return;
  const t = now(), up = MODEL.dates.filter(d => d[0] * 1000 > t - 5 * MIN), first = up[0], big = up.find(d => MODEL.big.includes(d[1]) && d !== first);
  const left = x => { const m = Math.max(0, Math.round((x - t) / MIN)); return m < 60 ? m + ' dk' : m < 2880 ? Math.floor(m / 60) + ' sa ' + (m % 60) + ' dk' : Math.round(m / 1440) + ' gün'; };
  const when = x => new Date(x).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', weekday: 'long' }) + ', ' + clock(x);
  const one = d => {
    const f = MODEL.facts[d[1]], size = f.size * est / 1e4 * gold();
    const way = f.first_minute === undefined ? 'Yönünü önceden söyleyen bir ölçü bulamadık.' : f.first_minute >= 65 ? `Beklenenden yüksek gelince altın ilk dakikada 100'de ${f.first_minute} düştü, düşük gelince yükseldi. Bir dakika sonra girmek ise ortalamada kazandırmadı.` : `Yönü belli değil: beklentiyi şaşırtınca bile ilk dakika yazı tura gibiydi (100'de ${f.first_minute}).`;
    return `<div class="ev"><b>${NEWS[d[1]]}</b><span>${left(d[0] * 1000)}</span></div><p class="s">${when(d[0] * 1000)}</p><p>İlk 15 dakikada altın genelde <b>${num(size, 0)} $</b> oynar, habersiz bir 15 dakikanın ${num(f.times, 1)} katı.</p><p>${way}</p>`;
  };
  $('nw').innerHTML = (first ? one(first) : '') + (big ? '<div class="next">' + one(big) + '</div>' : '');
}
function report() {
  text('k1', `${(MODEL.tested).toLocaleString('tr-TR')} deneme yaptık. Her yılı yalnız önceki yılların fiyatlarıyla hesapladık, sonra gerçekte ne olduğuna baktık.`);
  $('kb').innerHTML = [0, 2, 4, 6, 8].map(i => MODEL.report[i]).map(r => `<tr><td>%${Math.round(r[0])} vurulur</td><td>%${Math.round(r[1])}</td></tr>`).join('');
  const st = MODEL.stops[10]; text('k2', `2020-2026, altın. Son 250 günde New York saatiyle 09:00'da 10 $ uzağa konan stop, alışta 100'de ${st[0]}, satışta 100'de ${st[1]} gün bitmeden vuruldu.`);
}

let blink = 0;
function moved(x) { dir = x || dir; if (!x) return; const e = $('px'); e.classList.toggle('up', x > 0); e.classList.toggle('down', x < 0); clearTimeout(blink); blink = setTimeout(() => e.classList.remove('up', 'down'), 350); }
function head() {
  const q = seen(), s = of(q.id); if (s.mid === null) return;
  const from = rp ? rp.t < rp.m.t ? 0 : rp.m.p0 : s.day;
  text('px', num(s.mid, q.d));
  if (from) { const c = s.mid - from; $('chg').innerHTML = `<span class="${c < 0 ? 'down' : 'up'}">${c < 0 ? '▼' : '▲'} ${num(Math.abs(c), Math.min(q.d, 4))} (%${num(Math.abs(c / from * 100), 2)})</span><small>${rp ? 'haberden beri' : 'son 24 saat'}</small>`; }
}
function chip(id) {
  const m = MARKETS.find(x => x.id === id), s = of(id), e = document.querySelector(`[data-m="${id}"] em`);
  if (!e || s.mid === null || !s.day) return;
  const c = (s.mid / s.day - 1) * 100; e.textContent = (c < 0 ? '−%' : '+%') + num(Math.abs(c), 2); e.className = c < 0 ? 'down' : 'up'; e.parentNode.title = num(s.mid, m.d);
}
function status() {
  const on = ws && ws.readyState === 1 && Date.now() - lastMsg < 8000, a = of(cur.id).ticks, t = now(); let n = 0;
  for (let i = a.length - 1; i >= 0 && a[i].t > t - 10000; i--) n++;
  $('live').classList.toggle('on', on); $('live').lastElementChild.textContent = rp ? 'tekrar, ' + clock(rp.t, true) : cur === MARKETS[0] && !session(t).open ? 'piyasa kapalı' : on ? (n >= 15 ? `canlı, saniyede ${Math.round(n / 10)} fiyat` : 'canlı') : 'bağlanıyor';
}
function pick(m) {
  if (rp) leave();
  if (m !== cur) { feed(false); cur = m; pickedAt = ltAt = Date.now(); view.lo = null; view.off = 0; view.cross = null; feed(true); }
  document.querySelectorAll('.mk').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === m.id));
  text('nm', `${m.name}, ${m.sub}`); $('px').textContent = '…'; $('chg').textContent = ''; for (const x of ['stop', 'day', 'news', 'card']) $(x).hidden = m !== MARKETS[0];
  $('mom').hidden = m !== MARKETS[0] || !moments.length;
  seconds(m);
  history_(m.id, 60); if (view.iv > 60) history_(m.id, view.iv); head(); dirty = true;
}
function interval(iv) { view.iv = iv; view.off = 0; view.lo = null; view.cross = null; view.bw = iv === 0 ? 5 : 7; document.querySelectorAll('.iv button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.v === iv)); if (iv > 60 && !rp) history_(cur.id, iv); dirty = true; }
$('mks').innerHTML = MARKETS.map(m => `<button class="mk" data-m="${m.id}"><span>${m.name}</span><em>…</em></button>`).join('');
$('ivs').innerHTML = IV.map(([v, n]) => `<button data-v="${v}">${n}</button>`).join('');
const near = b => b.scrollIntoView({ block: 'nearest', inline: 'center', behavior: calm ? 'auto' : 'smooth' });
$('mks').onclick = e => { const b = e.target.closest('.mk'); if (b) { pick(MARKETS.find(m => m.id === b.dataset.m)); near(b); } };
$('ivs').onclick = e => { const b = e.target.closest('button'); if (b) { interval(+b.dataset.v); near(b); } };
theme(); report(); pick(cur); interval(0); history_(MARKETS[0].id, 3600); connectDv(); connect();  loop(); setTimeout(loadMoments, 1200); setInterval(loadMoments, 5 * MIN);
setInterval(() => { head(); cards(); status(); }, 250); setInterval(newsCard, 5000); setTimeout(newsCard, 1500); setTimeout(newsCard, 3000);
