// The weather itself. The day is generated first and in full; the desk only ever
// shows late, partial readings taken from it. No drawing or page code lives here.
//
// Space: x = km east of Melbourne, y = km north. Time: hours, Eastern Standard Time.
const KX = 87.9, KY = 111.2, LON0 = 144.97, LAT0 = -37.81;
const toKm = (lon, lat) => [(lon - LON0) * KX, (lat - LAT0) * KY];

// sea: 1 = exposed coast or ocean, 0 = deep inland
const STATIONS = [
  ['MELBOURNE', 144.97, -37.81, .25, 1], ['CAPE OTWAY', 143.51, -38.86, 1, 1], ['MT GAMBIER', 140.78, -37.75, .4, 1],
  ['ADELAIDE', 138.53, -34.95, .4, 1], ['CEDUNA', 133.70, -32.13, .5, 1], ['MILDURA', 142.08, -34.24, 0, 1],
  ['HOBART', 147.50, -42.83, .6, 1], ['SYDNEY', 151.17, -33.94, .7, 1], ['EAST SALE', 147.13, -38.11, .5, 1],
  ['EUCLA', 128.88, -31.68, .7, 1], ['WOOMERA', 136.81, -31.16, 0, 1], ['KING ISLAND', 143.88, -39.88, 1, 1],
  ['HAMILTON', 142.06, -37.65, .2, 2], ['NHILL', 141.64, -36.33, .05, 2], ['ROBE', 139.76, -37.16, .9, 2],
  ['NEPTUNE IS', 136.12, -35.34, 1, 2], ['BROKEN HILL', 141.47, -31.98, 0, 2], ['WAGGA', 147.46, -35.16, .05, 2],
  ['COBAR', 145.83, -31.49, 0, 2], ['CANBERRA', 149.20, -35.31, .1, 2], ['WILSONS PROM', 146.42, -39.13, 1, 2],
  ['LAUNCESTON', 147.20, -41.55, .4, 2], ['CAPE SORELL', 145.17, -42.20, 1, 2], ['FORREST', 128.11, -30.84, .1, 2],
].map(([name, lon, lat, sea, rank]) => ({ name, lon, lat, sea, rank }));
const MELB = STATIONS[0];
const PAST = [-15, -9, -3];   // yesterday's 9 am, 3 pm and 9 pm charts

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

function rng(seed) {
  let a = (seed * 2654435761) >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function makeNoise(seed) {
  const h = (i, j) => { let n = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(seed, 1274126177); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  const v = (x, y) => { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), w = b * b * (3 - 2 * b);
    return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - w) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * w; };
  return (x, y, oct = 3) => { let s = 0, a = .5, n = 0; for (let k = 0; k < oct; k++) { s += a * v(x, y); n += a; x = x * 2.03 + 17; y = y * 2.03 + 5; a *= .5; } return s / n; };
}
const humidity = (T, Td) => { const e = t => Math.exp(17.27 * t / (t + 237.3)); return clamp(100 * e(Td) / e(T), 2, 100); };
// McArthur Mark 5 forest fire danger index (Noble et al. 1980 equations). V in km/h.
const fireIndex = (T, RH, V, D) => 2 * Math.exp(-.45 + .987 * Math.log(D) - .0345 * RH + .0338 * T + .0234 * V);

function makeDay(seed, mode) {
  const r = rng(seed), serious = mode === 'serious', noise = makeNoise(seed % 9973 + 1);
  const range = (a, b) => a + (b - a) * r();
  const day = { seed, mode };
  const kind = r();
  day.passage = kind < .22 ? range(11, 14) : kind < .62 ? range(14, 18) : kind < .84 ? range(18, 22.5) : range(26.5, 33);
  const c0 = range(38, 64), accel = range(-1, 1) * (serious ? .9 : .1);
  const tilt = range(-.7, -.3), bend = range(-.00012, .0001);
  const heat = range(27, 41.5);                       // what a full day of sun and northerly would reach
  const strength = clamp(range(.55, 1) + (heat - 27) * .02, .55, 1.3);
  const wet = Math.pow(r(), 1.5);
  const post = range(17.5, 21.5) + (kind >= .84 ? 1 : 0);
  const trough = serious && r() < .4 ? { gap: range(170, 280), drop: range(1.5, 3.5) } : null;
  const warming = range(0, 2.6);
  day.drought = Math.round(range(6, 10));
  day.date = 3 + Math.floor(r() * 25); day.year = 1982 + Math.floor(r() * 6);
  day.trough = trough; day.wet = wet; day.heat = heat; day.warming = warming;
  // Yesterday had its own ceiling, usually lower: the hot air builds as the northerly sets in.
  const build = -1 + 8 * rng(seed + 501)(), heatAt = t => heat - build * (1 - smooth(-6, 6, t));

  // Distance run by the front, steady overnight, then speeding up or slowing down after 6 am.
  const run = t => { const u = Math.max(0, t - 6); return c0 * (t + accel * u * u / (24 + u)); };
  const X = t => run(t) - run(day.passage);
  const lineX = (y, t) => X(t) + tilt * y + bend * y * y;
  const norm = 1 / Math.hypot(1, tilt);
  const ahead = (x, y, t) => (x - lineX(y, t)) * norm;   // km ahead (east) of the front; negative once it has gone through
  const passesAt = (x, y) => { let a = -90, b = 120; for (let i = 0; i < 28; i++) { const m = (a + b) / 2; ahead(x, y, m) > 0 ? a = m : b = m; } return a; };

  const pressure = (x, y, t) => {
    const f = X(t), d = ahead(x, y, t), g = (cx, cy, rx, ry) => Math.exp(-(((x - cx) / rx) ** 2) - (((y - cy) / ry) ** 2));
    const south = 1 - .45 * smooth(150, 800, y);
    let p = 1010 + .009 * clamp(y, -900, 450) + 12 * g(f * .75 + 1500, 0, 900, 800) + 14 * g(f - 1700, -150, 1000, 800)
      - 26 * strength * g(f - 150, -1500, 1100, 750) - 3.5 * g(-1000, 1000, 900, 500)
      - 7 * strength * south * Math.exp(-Math.abs(d) / 260);
    if (trough) p -= 1.1 * south * Math.exp(-Math.abs(d - trough.gap) / 150);
    return p + .5 * Math.sin((t - 4) * Math.PI / 6);      // the twice-daily tide in the barometer
  };
  const wind = (x, y, t, sea) => {
    const h = 6, gx = (pressure(x + h, y, t) - pressure(x - h, y, t)) / (2 * h), gy = (pressure(x, y + h, t) - pressure(x, y - h, t)) / (2 * h);
    const lat = LAT0 + y / KY, f = 2 * 7.292e-5 * Math.sin(lat * Math.PI / 180), k = .1 / (1.18 * f);
    let u = -k * gy, v = k * gx;
    const sun = clamp(Math.sin(((t % 24 + 24) % 24 - 6) * Math.PI / 13), 0, 1), drag = .36 + .2 * sea + .13 * sun * (1 - sea);
    const turn = (28 - 14 * sea) * Math.PI / 180;          // friction backs the flow towards low pressure: clockwise here
    [u, v] = [u * Math.cos(turn) + v * Math.sin(turn), -u * Math.sin(turn) + v * Math.cos(turn)];
    const sp = Math.hypot(u, v) * 1.944, kt = 46 * Math.tanh(sp * drag / 46);
    return { dir: (Math.atan2(-u, -v) * 180 / Math.PI + 360) % 360, kt };
  };
  // Cloud band in coordinates that travel with the front, so pictures and radar agree with the ground.
  const cloud = (x, y, t) => {
    const f = X(t), d = ahead(x, y, t), n = noise((x - f) / 190 + 40, y / 190 + 40, 4), fine = noise((x - f) / 42 + 90, y / 42 + 90, 3);
    const north = 1 - smooth(100 + 350 * wet, 500 + 700 * wet, y);
    let c = (.35 + .75 * wet) * Math.exp(-(((d + 50 + 70 * wet) / (60 + 120 * wet)) ** 2)) * (.45 + 1.1 * n) * north;
    c += .55 * smooth(.56, .74, fine) * smooth(-120, -420, d) * smooth(250, -250, y);                          // speckled cold-air cumulus
    const ld = Math.hypot(x - f + 150, (y + 1300)) / 700; c += .8 * Math.exp(-((ld - .5) ** 2) * 9) * n * 1.3;   // swirl round the low
    c += (.12 + .4 * wet) * smooth(.52, .8, noise((x - f * .7) / 420 + y / 900, y / 90 + 7, 3)) * smooth(-50, 350, d);        // high cloud streaming ahead
    return clamp(c, 0, 1);
  };
  const rainRate = (x, y, t) => {
    if (wet < .3) return 0;
    const d = ahead(x, y, t), n = noise((x - X(t)) / 60 + 11, y / 60 + 31, 3);
    return 9 * (wet - .22) * smooth(.36, .7, n) * Math.exp(-(((d + 45) / (45 + 55 * wet)) ** 2)) * (1 - smooth(200, 500 + 500 * wet, y));
  };
  const sunCurve = h => { h = (h % 24 + 24) % 24; return h < 5 ? .154 * (5 - h) / 5 : h < 15 ? Math.sin((h - 5) / 10 * Math.PI / 2) ** 1.25 : .12 + .88 * Math.exp(-(((h - 15) / 5) ** 2)); };
  const weather = (x, y, t, sea) => {
    const tp = passesAt(x, y), since = t - tp, s = sunCurve(t), cl = cloud(x, y, t), w = wind(x, y, t, sea);
    const inland = (1 - sea), latWarm = clamp(y / 100, -6, 7) * .8;
    const hot = heatAt(t), top = hot + latWarm + (sea > .8 ? -6 : 0) + (sea < .1 ? 1 : 0) - 2 * wet, bottom = 13 + (hot - 27) * .55 + latWarm * .5 + sea * 1.5;
    const warmAt = q => bottom + (top - bottom) * q * (sea > .8 ? .7 : 1);
    const cool = post - 5 + latWarm * .7 + (4.5 + 4 * inland * inland) * s + Math.max(0, inland - .3) * 3 + clamp(since / 24, 0, 2);
    let T, Td = 7 + wet * 7 - (heat - 27) * .3 + sea * 4 + 1.5 * (1 - s);
    if (since < 0) {
      T = warmAt(s);
      if (trough) { const into = trough.gap - ahead(x, y, t); if (into > 0) T -= trough.drop * smooth(0, 60, into) * (.3 + .7 * s); }
    } else {
      const k = Math.exp(-since / (.55 + 1.3 * inland * inland));
      T = cool + Math.max(0, warmAt(sunCurve(tp)) - cool) * k; Td = Td * k + (9 + 2 * sea) * (1 - k);
    }
    const rate = rainRate(x, y, t);
    if (rate > .2) { T -= Math.min(2, rate * .5); Td += 2; }
    return { T, Td: Math.min(Td, T - .4), p: pressure(x, y, t), ...w, cloud: cl, rate, since };
  };
  Object.assign(day, { X, lineX, ahead, passesAt, pressure, wind, cloud, rainRate, weather });

  // What Melbourne actually gets from the 10 am deadline to midnight.
  const [mx, my] = toKm(MELB.lon, MELB.lat), trace = [];
  for (let t = 0; t <= 24.001; t += .25) trace.push({ t, ...weather(mx, my, t, MELB.sea) });
  day.trace = trace;
  const later = trace.filter(q => q.t >= 10);
  let bay = 0; for (const q of later) bay = Math.max(bay, wind(mx - 20, my - 45, q.t, 1).kt * (q.since > 0 && q.since < 3 ? 1.2 : 1));
  day.truth = {
    max: Math.max(...trace.filter(q => q.t >= 6).map(q => q.T)),
    change: day.passage < 24 ? day.passage : null,
    rain: later.reduce((s, q) => s + q.rate * .25, 0),
    evening: trace[80].T,
    fire: Math.max(...later.map(q => fireIndex(q.T, humidity(q.T, q.Td), q.kt * 1.852, day.drought))),
    bay,
  };
  r();                                                // spare draw: keeps older shift numbers on the same weather

  // Night shift's midnight front, handed over on the chart.
  const slip = serious ? range(-45, 45) : range(-8, 8);
  day.handover = []; for (let y = -650; y <= 650; y += 50) day.handover.push([(lineX(y, 0) + slip) / KX + LON0, y / KY + LAT0]);

  // Observations: rounded, sometimes missing, sometimes wrong.
  const ships = [['SHIP VJDK', -900 + range(-120, 120), -220 + range(-60, 60)], ['SHIP GRWT', -480 + range(-90, 90), -330 + range(-60, 60)]]
    .map(([name, x, y]) => ({ name, lon: x / KX + LON0, lat: y / KY + LAT0, sea: 1, rank: 2 }));
  const all = [...STATIONS, ...ships];
  const bad = serious ? all[4 + Math.floor(r() * 18)].name : null, badBy = (r() < .5 ? -1 : 1) * (3.5 + r() * 3);
  day.badBarometer = bad;
  day.reports = {};
  const report = (t, jit) => day.reports[t] = all.map(s => {
    const [x, y] = toKm(s.lon, s.lat), w = weather(x, y, t, s.sea), n = () => (jit() - .5) * (serious ? 1 : .3), miss = jit();
    const err = s.name === bad ? badBy : 0;
    let rain = 0; for (let h = 0; h < 3; h += .5) rain += rainRate(x, y, t - h) * .5;
    return { ...s, x, y, t, T: w.T + n(), Td: Math.min(w.Td + n(), w.T - .3), p: w.p + n() * .5 + err, dp: w.p - pressure(x, y, t - 3),
      dir: (Math.round((w.dir + n() * 14) / 10) * 10 + 360) % 360, kt: Math.max(0, Math.round(w.kt + n() * 3)), oktas: Math.round(clamp(w.cloud * 9, 0, 8)), raining: w.rate > .15, rain,
      missing: serious && s.rank > 1 && miss < .1 };
  });
  const today = rng(seed + 77), before = rng(seed + 78);
  for (const t of [3, 6, 9]) report(t, today);
  for (const t of PAST) report(t, before);

  // Yesterday's log: extremes and rain at each station, and Melbourne every three hours.
  day.log = STATIONS.map(s => {
    const [x, y] = toKm(s.lon, s.lat), T = []; let rain = 0;
    for (let t = -21; t <= 0; t += .5) T.push(weather(x, y, t, s.sea).T);
    for (let t = -15; t < 3; t += .5) rain += rainRate(x, y, t) * .5;
    const at = passesAt(x, y), gone = at > -18 && at < 2.5;
    return { ...s, max: Math.max(...T), min: Math.min(...T), rain, passed: gone ? at : null, before: gone ? weather(x, y, at - .1, s.sea).T : null, after: gone ? weather(x, y, Math.min(3, at + 3), s.sea).T : null };
  });
  day.yesterday = Math.round(day.log[0].max);
  day.melbourne = [-18, -15, -12, -9, -6, -3, 0].map(t => ({ t, ...weather(mx, my, t, MELB.sea) }));

  // 9 pm balloon from Laverton: a dry mixed layer over a night-time inversion.
  const t850 = heat - 15.3 - warming, mid = 8 + wet * 8 - (heat - 27) * .25;
  day.sounding = [[1000, null], [950, null], [900, t850 + 4.6], [850, t850], [800, t850 - 4.6], [700, t850 - 13.5], [600, t850 - 23], [500, t850 - 32], [400, t850 - 44], [300, t850 - 59]]
    .map(([p, T], i) => { if (T === null) T = p === 1000 ? 14 + (heat - 27) * .55 : t850 + 6.3; const dep = i < 6 ? 20 - wet * 16 : 24 - wet * 12, low = mid - [0, .9, 1.9, 2.9, 4][i];   // moisture is well mixed up to 800 hPa
      return { p, T: Math.round(T * 10) / 10, Td: Math.round((i < 5 ? Math.min(low, T - 1) : T - dep) * 10) / 10, dir: Math.round((340 - i * 7) / 5) * 5, kt: Math.round(10 + strength * (8 + i * 6)) }; });

  // The mainframe's opinion: useful, and wrong in a different way each day.
  const g = day.passage + range(-3.8, 3.8), gm = Math.round(day.truth.max + range(-3.5, 3.5));
  day.guidance = { max: gm, change: g >= 24 ? null : clamp(Math.round(g / 3) * 3, 12, 21), rain: clamp(rainClass(day.truth.rain) + (r() < .35 ? 1 : 0), 0, 3), evening: Math.round(day.truth.evening + range(-3, 3)), fire: gm >= 37, marine: strength > 1 ? 1 : 0 };
  return day;
}

const rainClass = mm => mm < .2 ? 0 : mm < 2 ? 1 : mm < 10 ? 2 : 3;
const marineClass = kt => kt >= 34 ? 2 : kt >= 25 ? 1 : 0;
const EASY_BINS = [[10, 12], [12, 15], [15, 18], [18, 24]];

// One marking scheme for everybody: the player, "same as yesterday" and the computer.
function scoreForecast(day, f) {
  const tr = day.truth, easy = day.mode === 'easy', rows = [];
  const add = (key, got, of) => rows.push({ key, got: Math.round(got), of });
  const free = easy ? 1.5 : .8, span = easy ? 7 : 5, te = Math.abs(f.max - tr.max);
  add('max', (easy ? 30 : 25) * clamp(1 - Math.max(0, te - free) / span, 0, 1), easy ? 30 : 25);
  let c, of = easy ? 35 : 30;
  if (f.change === null || tr.change === null) c = f.change === tr.change ? 1 : 0;
  else if (easy) { const [a, b] = EASY_BINS.find(([, e]) => f.change < e) || EASY_BINS[3]; c = clamp(1 - Math.max(0, a - tr.change, tr.change - b) / 4, 0, 1); if (c < 1) c *= .7; }
  else c = clamp(1 - Math.max(0, Math.abs(f.change - tr.change) - .5) / 4, 0, 1);
  add('change', of * c, of);
  // Easy mode only asks dry, showers or a soaking; both upper classes count as a soaking.
  const k = v => easy ? Math.min(2, v) : v;
  add('rain', [15, 7, 0, 0][Math.abs(k(f.rain) - k(rainClass(tr.rain)))], 15);
  if (!easy) add('evening', 10 * clamp(1 - Math.max(0, Math.abs(f.evening - tr.evening) - 1) / 5, 0, 1), 10);
  const fire = tr.fire >= 50, warn = (said, was) => said === was ? 10 : said ? 3 : 0;
  add('fire', warn(f.fire, fire), 10);
  const m = marineClass(tr.bay);
  add('marine', easy ? warn(f.marine > 0, m > 0) : f.marine === m ? 10 : f.marine > m ? 3 : f.marine > 0 ? 4 : 0, 10);
  return { rows, total: rows.reduce((s, q) => s + q.got, 0) };
}
const persistence = day => ({ max: day.yesterday, change: null, rain: 0, evening: Math.round(day.yesterday - 6), fire: false, marine: 0 });

if (typeof module !== 'undefined') module.exports = { makeDay, scoreForecast, persistence, rainClass, marineClass, STATIONS, toKm, humidity, fireIndex };
