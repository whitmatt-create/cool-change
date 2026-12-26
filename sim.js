// A real day of 1980s weather, loaded from days/, and the marking of forecasts against it.
// Hours are local standard time counted from midnight at the start of the forecast day; yesterday is negative.
const CITIES = {
  mel: { name: 'Melbourne', tz: 10, turn: 'south', add: 15 }, syd: { name: 'Sydney', tz: 10, turn: 'south', add: 15 },
  bri: { name: 'Brisbane', tz: 10, turn: 'rain', add: 14 }, per: { name: 'Perth', tz: 8, turn: 'south', add: 15 },
  ade: { name: 'Adelaide', tz: 10, turn: 'south', add: 15 }, hob: { name: 'Hobart', tz: 10, turn: 'south', add: 14 },
  dar: { name: 'Darwin', tz: 10, turn: 'rain', add: 13 }, can: { name: 'Canberra', tz: 10, turn: 'south', add: 10 },
};
const FACTOR = [0, 1, 1.15, 1.3, 1.45, 1.6];
const LEVELS = { any: ['Any weather', [1, 2, 3, 4, 5]], calm: ['Settled', [1, 2]], mid: ['Changeable', [3]], wild: ['Wild', [4, 5]] };

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function rng(seed) {
  let a = (seed * 2654435761) >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const humidity = (T, Td) => { const e = t => Math.exp(17.27 * t / (t + 237.3)); return clamp(100 * e(Td) / e(T), 2, 100); };
// McArthur Mark 5 forest fire danger index (Noble et al. 1980 equations). V in km/h.
const fireIndex = (T, RH, V, D) => 2 * Math.exp(-.45 + .987 * Math.log(D) - .0345 * RH + .0338 * T + .0234 * V);
const distance = (a, b) => Math.hypot((a[1] - b[1]) * 111.2, (a[0] - b[0]) * 111.2 * Math.cos((a[1] + b[1]) * Math.PI / 360));

const rainClass = mm => mm < .2 ? 0 : mm < 2 ? 1 : mm < 10 ? 2 : 3;
const windClass = kt => kt >= 34 ? 2 : kt >= 25 ? 1 : 0;
const EASY_BINS = [[10, 12], [12, 15], [15, 18], [18, 24.01]];
const report = (s, v, t) => v ? { ...s, t, T: v[0], Td: v[1], p: v[2], dir: v[3], kt: v[4], oktas: v[5], dp: v[6], ww: v[7], raining: v[7] !== null && v[7] >= 50 } : { ...s, t, missing: true };

function makeDay(raw, mode) {
  const city = CITIES[raw.city], day = { ...raw, mode, city, code: raw.city, drought: raw.df };
  const stations = raw.st.map(s => ({ name: s.n, lon: s.lo, lat: s.la, rank: s.k }));
  day.past = raw.charts.slice(0, 3); day.hours = raw.charts.slice(3);
  day.reports = {}; for (const h in raw.rp) day.reports[h] = raw.rp[h].map((v, i) => report(stations[i], v, +h));
  day.hourly = t => { const i = clamp(Math.floor(t + 15), 0, raw.cityh.length - 2), f = clamp(t + 15 - i, 0, 1), a = raw.cityh[i], b = raw.cityh[i + 1], mix = k => a[k] + (b[k] - a[k]) * f; const n = f < .5 ? a : b; return { t, T: mix(0), Td: mix(1), p: mix(2), dir: n[3], kt: mix(4), oktas: n[5], rate: n[6] }; };
  // Sea-level pressure on a one-degree grid, every three hours.
  const m = raw.msl, bytes = Uint8Array.from(atob(m.d), c => c.charCodeAt(0)), grid = new Int16Array(bytes.buffer), at = (k, j, i) => grid[(k * m.nj + j) * m.ni + i] / 10 + 900;
  day.pressure = (lon, lat, t) => {
    const T = clamp((t - m.t0) / m.dt, 0, m.nt - 1.001), k = Math.floor(T), y = clamp(m.la - lat, 0, m.nj - 1.001), x = clamp(lon - m.lo, 0, m.ni - 1.001), j = Math.floor(y), i = Math.floor(x), g = y - j, f = x - i;
    const flat = q => (at(q, j, i) * (1 - f) + at(q, j, i + 1) * f) * (1 - g) + (at(q, j + 1, i) * (1 - f) + at(q, j + 1, i + 1) * f) * g;
    return flat(k) * (1 - T + k) + flat(k + 1) * (T - k);
  };
  day.sounding = raw.snd.map(([p, T, Td, dir, kt]) => ({ p, T, Td, dir, kt }));
  // The mainframe's opinion is invented: about right, and wrong in a different way each day.
  const r = rng([...raw.id].reduce((a, c) => a * 31 + c.charCodeAt(0), 7)), tr = raw.truth, w = (a, b) => a + (b - a) * r(), max = Math.round(tr.max + w(-3.5, 3.5));
  let change = tr.change === null ? (r() < .25 ? 21 : null) : tr.change + w(-3.8, 3.8); if (change !== null) change = change >= 23.5 ? null : clamp(Math.round(change / 3) * 3, 12, 21);
  day.guidance = { max, change, rain: tr.rain > 60 ? 1 : clamp(rainClass(tr.rain) + (r() < .25 ? 1 : r() < .2 ? -1 : 0), 0, 3), evening: Math.round(tr.evening + w(-3, 3)), fire: max >= 38 && raw.df > 7, wind: tr.wind > 29 ? 1 : 0 };
  return day;
}

// One marking scheme for everybody: the player, "same as yesterday" and the computer.
function scoreForecast(day, f) {
  const tr = day.truth, easy = day.mode === 'easy', rows = [];
  const add = (key, got, of) => rows.push({ key, got: Math.round(got), of });
  const free = easy ? 1.5 : 1, span = easy ? 7 : 5, te = Math.abs(f.max - tr.max);
  add('max', (easy ? 30 : 25) * clamp(1 - Math.max(0, te - free) / span, 0, 1), easy ? 30 : 25);
  let c; const of = easy ? 35 : 30;
  if (f.change === null || tr.change === null) { const late = Math.max(f.change || 0, tr.change || 0); c = f.change === tr.change ? 1 : late >= 22 ? .4 : 0; }
  else if (easy) { const [a, b] = EASY_BINS.find(([, e]) => f.change < e) || EASY_BINS[3]; c = clamp(1 - Math.max(0, a - tr.change, tr.change - b) / 4, 0, 1); if (c < 1) c *= .8; }
  else c = clamp(1 - Math.max(0, Math.abs(f.change - tr.change) - 1) / 4, 0, 1);
  add('change', of * c, of);
  const k = v => easy ? Math.min(2, v) : v;   // easy mode only asks dry, showers or a soaking
  add('rain', [15, 7, 0, 0][Math.abs(k(f.rain) - k(rainClass(tr.rain)))], 15);
  if (!easy) add('evening', 10 * clamp(1 - Math.max(0, Math.abs(f.evening - tr.evening) - 1) / 5, 0, 1), 10);
  const fire = tr.fire >= 50, warn = (said, was) => said === was ? 10 : said ? 3 : 0;
  add('fire', warn(f.fire, fire), 10);
  const m = windClass(tr.wind);
  add('wind', easy ? warn(f.wind > 0, m > 0) : f.wind === m ? 10 : f.wind > m ? 3 : f.wind > 0 ? 4 : 0, 10);
  return { rows, total: rows.reduce((s, q) => s + q.got, 0) };
}
const persistence = day => { const t = day.hourly(-3); return { max: Math.round(day.off.ymax), change: null, rain: rainClass(day.off.yrain || 0), evening: Math.round(t.T), fire: false, wind: 0 }; };

if (typeof module !== 'undefined') module.exports = { makeDay, scoreForecast, persistence, CITIES, FACTOR };
