// The desk: charts, instruments, the forecast pad and the debrief.
{
const $ = id => document.getElementById(id);
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const ARRIVE = .67, DEADLINE = 10;
const INK = '#12262b', RED = '#d8321f', BLUE = '#1c4fa8';
const RAIN = ['Dry', 'Light, under 2 mm', 'Moderate, 2 to 10 mm', 'Heavy, 10 mm or more'], RAIN_EASY = ['Dry', 'A few showers', 'A good soaking'];
const BIN_NAMES = ['Late morning (10 to 12)', 'Early afternoon (12 to 3)', 'Late afternoon (3 to 6)', 'Tonight (after 6)'], BIN_MID = [11, 13.5, 16.5, 20];
const POINTS16 = ['north', 'north-north-east', 'north-east', 'east-north-east', 'east', 'east-south-east', 'south-east', 'south-south-east', 'south', 'south-south-west', 'south-west', 'west-south-west', 'west', 'west-north-west', 'north-west', 'north-north-west'];
const compass = d => POINTS16[Math.round(d / 45) * 2 % 16];
const wrap = t => (t % 24 + 24) % 24;
const hhmm = t => { const m = Math.round(wrap(t) * 60), h = Math.floor(m / 60) % 24; return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`; };
const h24 = v => { const t = v === 24 ? 24 : wrap(v); return String(Math.floor(t)).padStart(2, '0') + String(Math.round(t % 1 * 60)).padStart(2, '0'); };
const cap = s => s[0].toUpperCase() + s.slice(1), town = s => s.toLowerCase().replace(/\b\w/g, q => q.toUpperCase()).replace('Mt ', 'Mount ').replace('Is', s.endsWith(' IS') ? 'Island' : 'Is').replace('Prom', 'Promontory');

let S = { screen: 'title' }, day = null, picture = null, anim = 0;
const view = () => day.box[S.zoom ? 1 : 0];
const turns = () => day.city.turn === 'rain';   // northern cities are asked when the rain starts, southern ones when the cool change arrives
const thing = () => turns() ? 'rain' : 'change';
const easy = () => S.mode === 'easy';
const arrived = () => day.hours.filter(b => S.now >= b + ARRIVE - .001);
const latest = () => Math.max(...arrived());

// ---------- Career, kept in this browser only ----------
const career = (() => { let c = { trust: 60, shifts: 0, played: [], city: 'mel', level: 'any' }; try { c = { ...c, ...JSON.parse(localStorage.getItem('coolchange1') || '{}') }; } catch {} return c; })();
const saveCareer = () => { try { localStorage.setItem('coolchange1', JSON.stringify(career)); } catch {} };

// ---------- Map drawing ----------
function fit(cv, ratio) {
  const w = cv.clientWidth || 300, h = Math.round(w / ratio), d = Math.min(2, devicePixelRatio || 1);
  if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); }
  const c = cv.getContext('2d'); c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, w, h); return [c, w, h];
}
const project = (v, w, h) => (lon, lat) => [(lon - v[0]) / (v[1] - v[0]) * w, (v[3] - lat) / (v[3] - v[2]) * h];
const unproject = (v, w, h) => (x, y) => [v[0] + x / w * (v[1] - v[0]), v[3] - y / h * (v[3] - v[2])];
function trace(c, pts, P) { pts.forEach((q, i) => { const [x, y] = P(q[0], q[1]); i ? c.lineTo(x, y) : c.moveTo(x, y); }); }

function baseMap(c, w, h, view) {
  const P = project(view, w, h);
  c.fillStyle = '#d5eaee'; c.fillRect(0, 0, w, h);
  c.beginPath(); for (const l of MAP.land) { trace(c, l, P); c.closePath(); } c.fillStyle = '#fff'; c.fill();
  c.lineWidth = .7; c.strokeStyle = '#c3d8db'; c.beginPath();
  for (let lo = 105; lo <= 165; lo += 5) { const [x] = P(lo, 0); c.moveTo(x, 0); c.lineTo(x, h); }
  for (let la = -50; la <= 0; la += 5) { const [, y] = P(0, la); c.moveTo(0, y); c.lineTo(w, y); } c.stroke();
  c.strokeStyle = '#4b8790'; c.lineWidth = 1.2; c.beginPath(); for (const l of MAP.coast) trace(c, l, P); c.stroke();
  c.setLineDash([5, 4]); c.lineWidth = .8; c.beginPath(); for (const l of MAP.border) trace(c, l, P); c.stroke(); c.setLineDash([]);
  return P;
}
function halo(c, s, x, y, col = INK, wide = 3) { c.lineWidth = wide; c.strokeStyle = '#ffffffe0'; c.lineJoin = 'round'; c.strokeText(s, x, y); c.fillStyle = col; c.fillText(s, x, y); }

// Cold front: teeth on the side it is moving towards (east).
function frontLine(c, pts, P, o = {}) {
  const q = pts.map(a => P(a[0], a[1])); if (q.length < 2) return;
  if (q[0][1] > q[q.length - 1][1]) q.reverse();
  c.strokeStyle = c.fillStyle = o.col || BLUE; c.globalAlpha = o.alpha || 1; c.lineWidth = o.thin ? 1.6 : 3; c.lineJoin = 'round';
  c.setLineDash(o.dash ? [7, 6] : []); c.beginPath(); q.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.stroke(); c.setLineDash([]);
  if (!o.thin) { let run = 0; for (let i = 1; i < q.length; i++) { const [ax, ay] = q[i - 1], [bx, by] = q[i], L = Math.hypot(bx - ax, by - ay); if (!L) continue;
    const ux = (bx - ax) / L, uy = (by - ay) / L; let at = 26 - run;
    while (at <= L) { const x = ax + ux * at, y = ay + uy * at; c.beginPath(); c.moveTo(x - ux * 7, y - uy * 7); c.lineTo(x + ux * 7, y + uy * 7); c.lineTo(x + uy * 11, y - ux * 11); c.fill(); at += 34; }
    run = L - (at - 34); } }
  if (o.label) { const [x, y] = q[Math.min(1, q.length - 1)], w = c.canvas.clientWidth; c.font = '600 13px "Barlow Semi Condensed",sans-serif'; c.textAlign = 'center'; halo(c, o.label, Math.max(24, Math.min(w - 30, x)), Math.max(16, y + 12), o.col || BLUE); }
  c.globalAlpha = 1;
}
const visible = (r, zoomed, w) => zoomed || w > 560 || r.rank === 1;
// Blue marks what the player is looking for: cool southerly winds, or rain in the northern cities.
const isCool = r => turns() ? r.raining : r.dir >= 135 && r.dir <= 280 && r.T < 31 && r.kt > 2;
function easyPlot(c, r, P, zoomed, w) {
  if (r.missing) return;
  const [x, y] = P(r.lon, r.lat); if (x < -5 || y < -5 || x > w + 5) return;
  const cool = isCool(r), col = cool ? BLUE : RED, a = (r.dir + 180) * Math.PI / 180, L = 13 + Math.min(r.kt, 35) * .45, ux = Math.sin(a), uy = -Math.cos(a);
  c.strokeStyle = c.fillStyle = col; c.lineWidth = 3;
  if (r.kt < 2) { c.beginPath(); c.arc(x, y, 4, 0, 7); c.fill(); } else {
  c.beginPath(); c.moveTo(x - ux * L * .5, y - uy * L * .5); c.lineTo(x + ux * L * .5, y + uy * L * .5); c.stroke();
  c.beginPath(); c.moveTo(x + ux * (L * .5 + 8), y + uy * (L * .5 + 8)); c.lineTo(x + ux * L * .4 - uy * 6, y + uy * L * .4 + ux * 6); c.lineTo(x + ux * L * .4 + uy * 6, y + uy * L * .4 - ux * 6); c.fill(); }
  c.font = '800 15px "Barlow Semi Condensed",sans-serif'; c.textAlign = 'left'; halo(c, Math.round(r.T) + '°', x + 12, y - 5, col);
  if (zoomed || r.name === day.reports[S.chart][0].name || w > 620 && r.rank === 1) { c.font = '600 13px "Barlow Semi Condensed",sans-serif'; halo(c, town(r.name), x + 12, y + 10); }
}
// Station model with southern hemisphere barbs: feathers on the low-pressure side.
function truePlot(c, r, P, zoomed, w) {
  const [x, y] = P(r.lon, r.lat); if (x < -5 || y < -5 || x > w + 5 || r.missing) return;
  const R = 5, a = r.dir * Math.PI / 180, ux = Math.sin(a), uy = -Math.cos(a), px = uy, py = -ux, L = 27;
  c.strokeStyle = c.fillStyle = INK; c.lineWidth = 1.3;
  let k = Math.round(r.kt / 5) * 5;
  if (k) { c.beginPath(); c.moveTo(x + ux * R, y + uy * R); c.lineTo(x + ux * L, y + uy * L); let at = L; if (k === 5) at -= 5;
    while (k >= 10) { c.moveTo(x + ux * at, y + uy * at); c.lineTo(x + ux * (at + 3) + px * 10, y + uy * (at + 3) + py * 10); at -= 4.5; k -= 10; }
    if (k) { c.moveTo(x + ux * at, y + uy * at); c.lineTo(x + ux * (at + 1.5) + px * 5, y + uy * (at + 1.5) + py * 5); } c.stroke(); }
  c.beginPath(); c.arc(x, y, R, 0, 7); c.fillStyle = '#fff'; c.fill(); c.stroke();
  if (r.oktas === null) { c.font = '600 9px sans-serif'; c.textAlign = 'center'; c.fillStyle = INK; c.fillText('?', x, y + 3); }
  if (r.oktas) { c.beginPath(); c.moveTo(x, y); c.arc(x, y, R, -Math.PI / 2, -Math.PI / 2 + r.oktas / 8 * Math.PI * 2); c.fillStyle = INK; c.fill(); }
  c.font = '600 13px "Barlow Semi Condensed",sans-serif';
  c.textAlign = 'right'; halo(c, Math.round(r.T), x - 8, y - 4, RED); if (r.Td !== null) halo(c, Math.round(r.Td), x - 8, y + 14, '#1b6b46');
  c.textAlign = 'left'; if (r.p !== null) halo(c, String(Math.round(r.p * 10) % 1000).padStart(3, '0'), x + 8, y - 4);
  if ((zoomed || w > 620) && r.dp !== null) { const d = Math.round(r.dp * 10); halo(c, (d > 0 ? '+' : '') + d, x + 8, y + 14, '#51676c'); }
  if (r.raining) { c.fillStyle = '#1b6b46'; c.beginPath(); c.arc(x - 13, y + 1, 2.2, 0, 7); c.fill(); }
}
function isobars(c, w, h, view, t, col = '#7a9aa0') {
  const U = unproject(view, w, h), nx = 54, ny = 42, g = [], at = (i, j) => g[j * (nx + 1) + i], dx = w / nx, dy = h / ny;
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const [lo, la] = U(i * dx, j * dy); g.push(day.pressure(lo, la, t)); }
  c.font = '600 13px "Barlow Semi Condensed",sans-serif'; c.textAlign = 'center';
  for (let v = 960; v <= 1048; v += 4) { let label = null; c.beginPath(); c.strokeStyle = col; c.lineWidth = 1.2;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = at(i, j), b = at(i + 1, j), d = at(i + 1, j + 1), e = at(i, j + 1), p = [];
      const cut = (p1, p2, x1, y1, x2, y2) => { if (p1 < v !== p2 < v) { const f = (v - p1) / (p2 - p1); p.push([(x1 + (x2 - x1) * f) * dx, (y1 + (y2 - y1) * f) * dy]); } };
      cut(a, b, i, j, i + 1, j); cut(b, d, i + 1, j, i + 1, j + 1); cut(e, d, i, j + 1, i + 1, j + 1); cut(a, e, i, j, i, j + 1);
      for (let k = 0; k + 1 < p.length; k += 2) { c.moveTo(...p[k]); c.lineTo(...p[k + 1]); if (p[k][1] > h - 40 && p[k][1] < h - 14 && p[k][0] > 20 && p[k][0] < w - 20 || !label && j > 3 && i > 3 && i < nx - 4) label = p[k]; } }
    c.stroke(); if (label) halo(c, v, label[0], label[1] + 4, '#4f7178', 5); }
}
// ---------- Fronts the player has drawn ----------
const lonAt = (pts, lat) => { for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]]; if ((a[1] - lat) * (b[1] - lat) <= 0 && a[1] !== b[1]) return a[0] + (b[0] - a[0]) * (lat - a[1]) / (b[1] - a[1]); } return null; };
const drawnAt = t => ((S.marks[t] || []).filter(m => m.k === 'front').pop() || {}).pts;
const label = t => (t < 0 ? 'Yesterday ' : '') + (t === 0 ? 'Midnight' : hhmm(t).replace(':00', ''));
function movement() {
  const have = [...day.past, ...day.hours].filter(t => t <= latest() && drawnAt(t)); if (have.length < 2) return null;
  const b = have.pop(), a = have.pop(), d = [];
  for (let la = -47; la <= -20; la += .5) { const p = lonAt(drawnAt(a), la), q = lonAt(drawnAt(b), la); if (p !== null && q !== null) d.push(q - p); }
  return d.length ? { from: a, to: b, rate: d.reduce((x, y) => x + y) / d.length / (b - a), pts: drawnAt(b) } : null;
}

function drawChart(live) {
  const cv = $('chart'), [c, w, h] = fit(cv, 1.28), P = baseMap(c, w, h, view()), t = S.chart;
  if (easy()) isobars(c, w, h, view(), t, '#b4cace');
  for (const o of [...day.past, ...day.hours]) if (o < t && drawnAt(o)) frontLine(c, drawnAt(o), P, { thin: 1, dash: 1, col: '#51676c', label: label(o) });
  for (const r of day.reports[t]) if (visible(r, S.zoom, w)) (easy() ? easyPlot : truePlot)(c, r, P, S.zoom, w);
  const home = day.reports[t][0], [mx, my] = P(home.lon, home.lat); c.strokeStyle = INK; c.lineWidth = 2; c.strokeRect(mx - 9, my - 9, 18, 18);
  if (!easy() || home.missing) { c.font = '600 13px "Barlow Semi Condensed",sans-serif'; c.textAlign = 'center'; halo(c, day.city.name, mx, my + 30); }
  for (const m of [...(S.marks[t] || []), ...(live ? [live] : [])]) {
    if (m.k === 'front') frontLine(c, m.pts, P);
    else { c.strokeStyle = INK; c.lineWidth = 1.8; c.beginPath(); trace(c, m.pts, P); c.stroke(); c.font = '800 14px "Barlow Semi Condensed",sans-serif'; c.textAlign = 'center'; const [x, y] = P(...m.pts[Math.floor(m.pts.length / 2)]); halo(c, m.v, x, y + 5, INK, 5); }
  }
  const mv = S.ahead && easy() && movement();
  if (mv) frontLine(c, mv.pts.map(([a, b]) => [a + mv.rate * S.ahead, b]), P, { col: RED, label: hhmm(mv.to + S.ahead) });
  if (S.ruler) { const [a, b] = S.ruler, [x1, y1] = P(...a), [x2, y2] = P(...b), km = distance(a, b);
    c.strokeStyle = c.fillStyle = RED; c.lineWidth = 2; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); for (const [x, y] of [[x1, y1], [x2, y2]]) { c.beginPath(); c.arc(x, y, 4, 0, 7); c.fill(); }
    c.font = '800 16px "Barlow Semi Condensed",sans-serif'; c.textAlign = 'center'; halo(c, `${Math.round(km)} km / ${Math.round(km / 1.852)} nm`, Math.max(60, Math.min(w - 60, (x1 + x2) / 2)), Math.max(20, (y1 + y2) / 2 - 10), RED, 5); }
}

// ---------- Drawing with a pointer ----------
{
  const cv = $('chart'); let live = null, from = null;
  const where = e => { const b = cv.getBoundingClientRect(); return unproject(view(), b.width, b.height)(e.clientX - b.left, e.clientY - b.top); };
  cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); const p = where(e); if (S.tool === 'ruler') { from = p; S.ruler = [p, p]; } else { S.ruler = null; live = { k: S.tool, v: S.iso, pts: [p] }; } });
  cv.addEventListener('pointermove', e => { const p = where(e); if (from) { S.ruler = [from, p]; drawChart(); } else if (live) { const q = live.pts[live.pts.length - 1]; if (Math.hypot(p[0] - q[0], p[1] - q[1]) > .1) live.pts.push(p); drawChart(live); } });
  const end = () => { if (live && live.pts.length > 4) {
      let p = live.pts; for (let n = 0; n < 2; n++) p = p.map((q, i) => i && i < p.length - 1 ? [(p[i - 1][0] + 2 * q[0] + p[i + 1][0]) / 4, (p[i - 1][1] + 2 * q[1] + p[i + 1][1]) / 4] : q);
      const list = S.marks[S.chart] ||= []; if (live.k === 'front') S.marks[S.chart] = list.filter(m => m.k !== 'front');
      S.marks[S.chart].push({ ...live, pts: p.map(q => q.map(v => Math.round(v * 100) / 100)) }); S.ahead = 0; }
    live = from = null; renderDesk(); };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
}

// ---------- Bev ----------
function coach() {
  const b = latest(), f = drawnAt(b), name = '<b>Bev:</b> ', last = b === day.hours[2];
  if (S.chart < 0) return name + `This is yesterday at ${hhmm(S.chart)}. ${easy() ? 'Compare it with today and see what has moved.' : 'Draw any front here too if you want a longer run of positions to measure from.'}`;
  if (!easy()) {
    if (b === day.hours[0]) return name + `Morning. ${day.reports[b].filter(r => r.missing).length ? 'Not every station has reported.' : 'Everyone has reported.'} These readings are as they came in, so check any that disagree with their neighbours.`;
    return name + (last ? 'That is the last bulletin. The forecast has to be out by ten.' : 'The six o\'clock reports are in, and the computer guidance has come over the printer. Do not lean on it too hard.');
  }
  if (S.chart !== b) return name + `You are looking at an old chart. Pick the ${label(b)} one to see the newest reports.`;
  if (turns()) {
    if (!S.seen.satellite) return name + `Up here the big question is rain. Blue arrows mark places where it is raining now. Open the satellite picture: bright white patches are tall cloud. Are any heading for ${day.city.name}?`;
  } else {
    if (!f && !S.seen.balloon) return name + 'The arrows show which way the wind is blowing. Blue is cooler air from the south, red is everything else. If blue is pushing up against red to the west, draw a line between them. If you cannot see that, there may be no change today, so open the balloon instead.';
    if (f && !movement() && !last) return name + 'Good. Draw the change again when the next reports come in, and we can work out how fast it is moving.';
    if (movement() && !S.usedAhead) return name + `Now use the slider under the chart to push the change forward. When does it reach the ${day.city.name} square?`;
  }
  if (!S.seen.balloon) return name + 'Next, open the balloon to see how hot today could get.';
  if (!S.seen.log) return name + `Now open Yesterday. ${day.city.name} often gets a day a lot like the last one, unless something new is arriving. Look for what has changed.`;
  if (!S.seen.satellite) return name + 'Have a look at the satellite picture. Bright white cloud is tall and often brings rain. Dark means clear skies.';
  return name + (last ? 'Time to fill in the forecast. It is due at ten.' : 'You can fill in the forecast now for an early bonus, or wait for newer reports to be surer. The phone is handy too.');
}

// ---------- Desk objects ----------
const ART = {
  printer: '<path d="M22 4h36v20H22z" fill="#fff"/><path d="M27 9h26M27 14h20" stroke="#8aa" stroke-width="2"/><path d="M8 22h64l4 26H4z" fill="#c8d3d2"/><path d="M8 22h64l1 7H7z" fill="#8fa3a5"/><path d="M15 35h50M13 41h54" stroke="#33474c" stroke-width="4" stroke-dasharray="4 3"/>',
  satellite: '<path d="M12 3h56v46H12z" fill="#fff"/><path d="M16 7h48v32H16z" fill="#15191a"/><path d="M34 7q14 8 6 18t2 14h10q-8-10 0-16t0-16z" fill="#d6dcdc"/><path d="M18 30q6-8 12-2t-4 8z" fill="#8d9797"/>',
  radar: '<path d="M8 3h64v46H8z" fill="#93a5a7"/><circle cx="36" cy="26" r="19" fill="#092a1c"/><circle cx="36" cy="26" r="11" fill="none" stroke="#3fae6d"/><path d="M36 26L48 12" stroke="#8df0b2" stroke-width="2"/><path d="M24 20q5-4 7 1t-5 6z" fill="#8df0b2"/><circle cx="64" cy="14" r="4" fill="#33474c"/><circle cx="64" cy="27" r="4" fill="#33474c"/><circle cx="64" cy="40" r="4" fill="#d8321f"/>',
  balloon: '<ellipse cx="40" cy="18" rx="16" ry="17" fill="#fff" stroke="#8fa3a5" stroke-width="1.5"/><path d="M48 5q8 14-4 29 12-4 12-16 0-8-8-13z" fill="#c3d5d8"/><path d="M40 35v7" stroke="#8fa3a5" stroke-width="2"/><path d="M34 42h12v8H34z" fill="#d8321f"/>',
  phone: '<path d="M16 24h48l8 25H8z" fill="#d8321f"/><path d="M6 14q34-20 68 0v10H58v-7H22v7H6z" fill="#ef4c36"/><circle cx="40" cy="35" r="10" fill="#fff"/><circle cx="40" cy="35" r="4" fill="#d8321f"/>',
  log: '<path d="M10 8q15-6 30 1v40q-15-7-30-1z" fill="#fff" stroke="#8fa3a5"/><path d="M70 8q-15-6-30 1v40q15-7 30-1z" fill="#e3ecee" stroke="#8fa3a5"/><path d="M15 17q10-3 20 0M15 25q10-3 20 0M15 33q10-3 20 0" stroke="#8aa" stroke-width="2" fill="none"/><path d="M45 36l6-13 6 5 8-12" stroke="#d8321f" stroke-width="3" fill="none"/>',
  handbook: '<path d="M14 5h46q6 0 6 6v38H20q-6 0-6-6z" fill="#1c4fa8"/><path d="M20 43h46v6H20q-4 0-4-3t4-3z" fill="#fff"/><path d="M25 13h30v10H25z" fill="#fff"/>',
  pad: '<path d="M20 4h44v46H20z" fill="#fff" stroke="#8fa3a5" stroke-width="1.5"/><path d="M20 4h44v8H20z" fill="#d8321f"/><path d="M26 20h30M26 28h30M26 36h20" stroke="#8aa" stroke-width="2.5"/><path d="M50 44l18-24 6 4-18 24-8 3z" fill="#1c4fa8"/>',
};
const THINGS = [['log', 'Yesterday'], ['printer', 'Reports'], ['satellite', 'Satellite'], ['radar', 'Radar'], ['balloon', 'Balloon'], ['phone', 'Phone'], ['handbook', 'Handbook'], ['pad', 'Forecast']];
// The reporting stations were not staffed, so the office rang the local police. Airports have
// instruments and trained staff, so they give exact readings. Each row is one hour, from 9 pm.
const STATES = { VIC: 'Victoria', NSW: 'New South Wales', QLD: 'Queensland', SA: 'South Australia', WA: 'Western Australia', TAS: 'Tasmania', NT: 'Northern Territory' };
const phoneList = () => [['Airports', day.ph.a.map(q => q[0] + ' Airport')], ...Object.keys(STATES).map(k => ['Police: ' + STATES[k], day.ph.t.filter(q => q[1] === k).map(q => q[0])])].filter(q => q[1].length);
const turnOf = (a, b) => Math.abs((a - b + 540) % 360 - 180);
// The latest hour when the wind swung round and it cooled, if there was one.
function swung(rows, now) {
  for (let i = now; i >= 1; i--) { const a = rows[i - 1], b = rows[i], c = rows[Math.min(now, i + 1)]; if (turnOf(a[3], b[3]) + turnOf(b[3], c[3]) > 55 && a[0] - Math.min(b[0], c[0]) >= 2 && c[4] >= 5) return i - 3; } return null;
}
function airportCall(name) {
  const rows = day.ph.a.find(q => q[0] + ' Airport' === name)[1], i = clamp(Math.round(S.now + 3), 1, rows.length - 1), [T, Td, p, dir, kt, okt, mm] = rows[i], dp = p - rows[i - 1][2], at = swung(rows, i);
  const out = [`${name}. Wind ${kt < 2 ? 'calm' : `${String(Math.round(dir / 10) * 10 || 360).padStart(3, '0')} degrees, ${kt} knots`}. Temperature ${Math.round(T)}, dew point ${Math.round(Td)}.`];
  out.push(`Pressure ${Math.round(p)}, ${Math.abs(dp) < .2 ? 'steady' : `${dp > 0 ? 'rising' : 'falling'}${Math.abs(dp) > 1 ? ' quickly' : ''}`} over the last hour.`);
  if (at !== null) out.push(`We logged a wind change at about ${hhmm(at)}.`);
  out.push(mm > 1.5 ? 'Steady rain.' : mm > .2 ? 'Light rain.' : okt > 5 ? 'Mostly cloudy, no rain.' : okt > 2 ? 'Some cloud, no rain.' : 'Sky clear.');
  return out.join(' ');
}
const HELLOS = ['Senior constable speaking.', 'You are the first call this shift.', 'Weather bureau again? Hang on, I will stick my head out the door.', 'Righto, I am just looking out the front window.', 'Quiet shift here. What do you need?', 'I was out on patrol not ten minutes ago.', 'Wait there, I will go out to the car park and look.'];
const CALLS = 5;
// Officers are not trained observers: rough temperatures, eight wind directions, no barometer.
function phoneCall(name) {
  const n = day.ph.t.findIndex(q => q[0] === name), rows = day.ph.t[n][2], i = clamp(Math.round(S.now + 3), 1, rows.length - 1), [T, , , dir, kt, okt, mm] = rows[i], w = { T, kt, rate: mm, cloud: okt / 8 }, from = compass(dir), at = swung(rows, i), wet = rows.slice(Math.max(0, i - 6), i).some(q => q[6] > .3);
  const out = [`${name} police. ${HELLOS[n % HELLOS.length]}`];
  out.push(`${w.T < 8 ? 'Freezing' : w.T < 17 ? 'Cool' : w.T < 23 ? 'Mild' : w.T < 30 ? 'Warm' : 'Hot'} out there, somewhere around ${Math.round(w.T / 2) * 2} degrees.`);
  out.push(w.kt < 3 ? 'There is no wind to speak of.' : w.kt < 11 ? `Just a light breeze from the ${from}.` : w.kt < 17 ? `A steady wind from the ${from}, enough to blow the litter about.` : w.kt < 28 ? `It is windy, from the ${from}. The trees are really moving.` : `It is blowing hard from the ${from}. There are branches down.`);
  if (at !== null) out.push(`The wind swung round and it cooled right off at about ${hhmm(at)}.`);
  else out.push('Nothing much has changed since I came on shift.');
  out.push(w.rate > 1.5 ? 'It is raining steadily.' : w.rate > .15 ? 'There is a bit of rain about.' : wet ? 'It rained earlier, but it has stopped.' : w.cloud > .6 ? 'It is clouded over, but dry.' : S.now < 5.5 ? 'I can see plenty of stars.' : 'The sky is mostly clear.');
  return out.join(' ');
}
const sg = v => (v < 0 ? 1 : 0) + String(Math.abs(Math.round(v * 10))).padStart(3, '0');
const sl = (v, n) => v === null ? '/'.repeat(n) : null;
function synop(r) {
  if (r.missing) return r.name.padEnd(15) + 'NIL=';
  const ww = r.ww >= 4 ? ` 7${String(r.ww).padStart(2, '0')}//` : '', a = r.dp > .15 ? 2 : r.dp < -.15 ? 7 : 4;
  return `${r.name.padEnd(15)}/${ww ? 1 : 2}/// ${r.oktas ?? '/'}${r.kt ? String(r.dir ? Math.round(r.dir / 10) : 36).padStart(2, '0') : '00'}${String(r.kt).padStart(2, '0')} 1${sg(r.T)} 2${sl(r.Td, 4) || sg(r.Td)} 4${sl(r.p, 4) || String(Math.round(r.p * 10) % 10000).padStart(4, '0')} 5${sl(r.dp, 4) || a + String(Math.abs(Math.round(r.dp * 10))).padStart(3, '0')}${ww}=`;
}
const utc = t => '//' + String(wrap(t - day.city.tz)).padStart(2, '0');
const WEATHER = ww => ww === null || ww < 4 ? '' : ww < 10 ? 'haze or dust' : ww < 20 ? (ww === 17 ? 'thunder' : 'mist') : ww < 30 ? 'rain earlier' : ww < 40 ? 'dust storm' : ww < 50 ? 'fog' : ww < 60 ? 'drizzle' : ww < 70 ? 'rain' : ww < 80 ? 'snow' : ww < 95 ? (ww === 85 || ww === 86 ? 'snow showers' : 'showers') : 'thunderstorm';
const dash = (v, f) => v === null ? '-' : f(v);
const plainRow = r => r.missing ? r.name.padEnd(15) + 'no report' : `${r.name.padEnd(15)}${String(Math.round(r.T)).padStart(3)}  ${dash(r.Td, v => String(Math.round(v))).padStart(3)}  ${r.kt ? String(r.dir || 360).padStart(3, '0') : '000'}/${String(r.kt).padStart(2, '0')}  ${dash(r.p, v => v.toFixed(1)).padStart(6)}  ${dash(r.dp, v => (v > 0 ? '+' : '') + v.toFixed(1)).padStart(4)}  ${dash(r.oktas, v => v + '/8').padEnd(3)}  ${WEATHER(r.ww)}`;
const easyRow = r => r.missing ? r.name.padEnd(15) + 'no report' : `${r.name.padEnd(15)}${String(Math.round(r.T)).padStart(2)} deg  ${(r.kt < 2 ? 'calm' : compass(r.dir) + ' wind').padEnd(16)}${WEATHER(r.ww) || (r.oktas === null ? '' : r.oktas > 5 ? 'cloudy' : r.oktas > 2 ? 'some cloud' : 'clear')}`;

const sky = q => q.rate > .3 ? 'Raining' : q.oktas > 5 ? 'Cloudy' : q.oktas > 2 ? 'Some cloud' : 'Clear';
const deg = v => Math.round(v) + '°';
const table = (heads, rows) => `<div class="scroll"><table><tr>${heads.map(h => `<th>${h}</th>`).join('')}</tr>${rows.map(q => `<tr>${q.map(v => `<td>${v}</td>`).join('')}</tr>`).join('')}</table></div>`;
const roll = (b, pre = '') => (easy() ? `REPORTS AT ${hhmm(b).toUpperCase()}\n` : S.plain ? `${pre}${h24(b)} LOCAL\nSTATION         TT   TD  WIND    PRESS   3HR  CLD  WX\n` : `AAXX ${utc(b)}4\n`) + day.reports[b].map(easy() ? easyRow : S.plain ? plainRow : synop).join('\n');
const PANELS = {
  log() {
    const o = day.off, m = [-15, -12, -9, -6, -3, 0].map(t => day.hourly(t)), when = q => q.t ? hhmm(q.t) : 'Midnight', city = day.city.name;
    const region = table(['Place', ...day.past.map(t => label(t).replace('Yesterday ', '')), 'Rain'], day.reports[day.past[1]].map((q, i) => { const v = day.past.map(t => day.reports[t][i]); return [town(q.name), ...v.map(z => z.missing ? '-' : deg(z.T)), v.some(z => z.raining) ? 'Yes' : 'No']; }));
    if (easy()) return `<h2>Yesterday's weather</h2><p>${city} reached</p><p class="big">${Math.round(o.ymax)}°</p><p>${(o.yrain || 0) < .2 ? 'No rain in the latest daily gauge reading.' : `${o.yrain} mm of rain in the latest daily gauge reading.`}</p>
      ${table([city, 'Temp', 'Wind from', 'Sky'], m.map(q => [when(q), deg(q.T), q.kt < 2 ? 'Calm' : cap(compass(q.dir)), sky(q)]))}
      <h3>Around the region yesterday</h3>${region}<p class="small">The buttons under the chart show yesterday's maps.</p>`;
    return `<h2>Yesterday's log</h2><div class="row">${[['mel', city], ['all', 'All stations'], ['tel', 'Reports']].map(([k, n]) => `<button data-log="${k}" aria-pressed="${(S.logTab || 'mel') === k}">${n}</button>`).join('')}</div>` + (S.logTab === 'all'
      ? region + '<p class="small">Temperatures at the three reporting times. Rain means it was raining at one of them.</p>'
      : S.logTab === 'tel' ? `<div class="row"><button data-plain="0" aria-pressed="${!S.plain}">Coded</button><button data-plain="1" aria-pressed="${!!S.plain}">Decoded</button></div><pre class="roll" tabindex="0">${[...day.past].reverse().map(b => roll(b, 'YESTERDAY ')).join('\n\n')}</pre>`
      : table(['Time', 'T', 'Td', 'Wind', 'hPa', 'Cloud'], m.map(q => [q.t ? h24(q.t) : '0000', q.T.toFixed(1), q.Td.toFixed(1), `${String(Math.round(q.dir / 10) * 10 || 360).padStart(3, '0')}/${String(Math.round(q.kt)).padStart(2, '0')}`, q.p.toFixed(1), q.oktas + '/8'])) + `<p>Maximum ${o.ymax}, minimum ${o.ymin ?? 'not recorded'}. Latest daily gauge reading, ${o.yrain ?? 0} mm.</p>`);
  },
  printer() {
    let text = '';
    for (const b of arrived().reverse()) {
      if (b === day.hours[1] && !easy()) { const g = day.guidance; text += `COMPUTER GUIDANCE  ${day.city.name.toUpperCase()}  VALID TODAY\nMAX ${g.max}  ${turns() ? 'RAIN ONSET' : 'CHANGE'} ${g.change ? 'NEAR ' + h24(g.change) : 'NOT BEFORE 2400'}\nRAIN ${['NIL', 'BELOW 2MM', '2 TO 10MM', 'OVER 10MM'][g.rain]}\n\n`; }
      text += roll(b) + '\n\n';
    }
    return `<h2>Teleprinter</h2>${easy() ? '' : `<div class="row"><button data-plain="0" aria-pressed="${!S.plain}">Coded</button><button data-plain="1" aria-pressed="${!!S.plain}">Decoded</button></div>`}<pre class="roll" tabindex="0">${text}</pre><p class="small">These are the real reports from the day. They reach you about 40 minutes after they are taken.${easy() ? '' : ' Winds in knots. Slashes mean not available.'}</p>`;
  },
  satellite() {
    const have = day.sat.map((q, i) => [q, i]).filter(([q]) => q.h <= latest()); if (S.pic === undefined || S.pic === null || !have.some(q => q[1] === S.pic)) S.pic = have[have.length - 1]?.[1] ?? null;
    if (!have.length) return '<h2>Satellite picture</h2><p>The picture did not come through this morning. No usable image survives for this time, so you will have to manage without it.</p>';
    return `<h2>Satellite picture</h2><div class="row">${have.map(([q, i]) => `<button data-pic="${i}" aria-pressed="${i === S.pic}">${label(q.t)}</button>`).join('')}</div><canvas id="pic"></canvas><p>A real infrared picture. White is high cold cloud. Dark is warm ground or sea. The box marks ${day.city.name}.</p>`;
  },
  radar: () => `<h2>Radar</h2><canvas id="scope"></canvas><p>The outer ring is 250 km from ${day.city.name}. Bright patches are rain.</p><p class="small">I could not find radar pictures from the 1980s, so this screen is redrawn from a modern analysis of the day's rain. It is coarse and can miss small storms.</p>`,
  balloon() {
    const s = day.sounding, t850 = s[3].T, city = day.city;
    return `<h2>Balloon from 9 pm</h2><canvas id="ascent"></canvas>` + (easy()
      ? `<p>The balloon measured <b>${Math.round(t850)}°</b> about 1,500 metres up. Air warms by roughly ${city.add} degrees on its way down to ${city.name}, so on a dry, sunny day it could reach about</p><p class="big">${Math.round(t850 + city.add)}°</p><p>Cloud, rain or a wind off the sea will keep it cooler than that.</p>`
      : `<div class="scroll"><table><tr><th>hPa</th><th>T</th><th>Td</th><th>Wind</th></tr>${s.map(q => `<tr><td>${q.p}</td><td>${q.T.toFixed(1)}</td><td>${q.Td.toFixed(1)}</td><td>${String(q.dir).padStart(3, '0')}/${q.kt}</td></tr>`).join('')}</table></div><p class="small">Seven hours old by the time you start. Rebuilt from a modern analysis of the upper air, not the original flight record.</p>`);
  },
  phone() {
    const left = CALLS - S.calls.length;
    return `<h2>Phone</h2><p>The reporting stations are not staffed. Airports can read you their instruments. Police in the towns can look outside and tell you what they see.</p><p>${left ? `You have time for ${left} more ${left === 1 ? 'call' : 'calls'} this shift. Each takes ten minutes, and tells you what is happening right now.` : 'No time for more calls this shift.'}</p>${[...S.calls].reverse().map(q => `<div class="said"><b>${q.who}, ${hhmm(q.at)}</b><p>${q.text}</p></div>`).join('')}${phoneList().map(([area, list]) => `<h3>${area}</h3><div class="row">${list.map(p => `<button data-call="${p}" ${!left || S.now + 1 / 6 > DEADLINE + .001 ? 'disabled' : ''}>${p.replace(' Airport', '')}</button>`).join('')}</div>`).join('')}`;
  },
  handbook: () => (easy() ? `<h2>Handbook</h2><ul>
    ${turns() ? '<li><b>Rain.</b> In the wet season, storms often build in the afternoon heat. In the dry season it can stay fine for weeks.</li>' : '<li><b>Before a change</b> the wind is usually off the land, hot in summer and dry.</li><li><b>After it</b> the wind swings to the south and it can cool quickly.</li><li><b>Timing.</b> Draw the change on two charts, then push it on at the same speed.</li>'}
    <li><b>Yesterday.</b> Many days are close to the one before. The skill is spotting when today will be different.</li><li><b>Cloud.</b> Bright white on the satellite picture often means rain. Check whether towns underneath are wet.</li>
    <li><b>Fire warning.</b> Give one when it will be very hot, dry and windy, usually 38° or more with a strong wind off the land.</li><li><b>Wind warning.</b> Give one when winds will reach 25 knots. Look for towns where the trees are really moving, and isobars packed close together.</li><li><b>Phone calls.</b> Ring places the weather is coming from, to learn what has happened since the last chart.</li><li><b>False alarms</b> cost you a little. Missed warnings cost you a lot.</li></ul>`
    : `<h2>Handbook</h2><ul><li><b>Maximum.</b> With deep mixing, add about ${day.city.add} to the 850 hPa temperature. In winter, under cloud or in onshore wind, expect well short of that.</li>
    ${turns() ? '<li><b>Rain onset.</b> The first rain at the main observing station after 10 am. A wet day can still start dry.</li>' : `<li><b>The change.</b> Scored as the first time after 10 am that the wind at the main observing station swings into the southerly quarter and stays there. A strong sea breeze can count. If the wind is already southerly by mid morning, there is no change left to forecast.</li><li><b>Timing.</b> Measure movement between charts with the dividers. Changes can speed up or slow down.</li>`}
    <li><b>Rain.</b> The official gauge for the 24 hours from 9 am today to 9 am tomorrow.</li><li><b>Wind.</b> Strong wind warning from 25 knots, gale warning from 34, for the peak mean wind at the city or close by, 10 am to midnight.</li><li><b>Fire weather.</b> Warn when the index is likely to reach 50.</li><li><b>Phone calls.</b> Airports give exact readings. Police cover more towns, but treat their temperatures as rough.</li></ul>
    <h3>Fire danger meter</h3><p>Today's drought factor is <b>${day.drought}</b>.</p><div class="grid2">${[['mT', 'Temperature °C', S.meter[0]], ['mD', 'Dew point °C', S.meter[1]], ['mV', 'Wind, knots', S.meter[2]]].map(([i, l, v]) => `<label class="small" for="${i}">${l}<input id="${i}" type="number" value="${v}"></label>`).join('')}</div><p id="meter"></p>`) + `
    <h3>What is real</h3><p class="small">Every day in this game happened. Station reports are from NOAA's Integrated Surface Database, official maximums and rain from GHCN-Daily (Bureau of Meteorology stations), and satellite pictures from NOAA's GridSat-B1 archive. Easy-mode isobars, the balloon, radar, phone calls and the hours between reports come from the ERA5 reanalysis, adjusted to nearby reports. The computer guidance is invented, and the drought factor is estimated from daily rain and temperature.</p>`,
  pad() {
    const f = S.fc, warn = `<label class="choice"><input type="checkbox" id="f-fire" ${f.fire ? 'checked' : ''}>Fire weather warning</label>`;
    const body = easy() ? `
      <label class="lab" for="f-max">Hottest temperature: <output id="maxout">${f.max}°</output></label><input id="f-max" type="range" min="5" max="47" value="${f.max}">
      <fieldset><legend>${turns() ? `When will it next rain in ${day.city.name}, from 10 am on?` : `When will a cool change reach ${day.city.name}?`}</legend><div class="row">${[...BIN_NAMES, turns() ? 'No rain today' : 'No change today'].map((n, i) => `<label class="choice"><input type="radio" name="chg" id="chg${i}" value="${i}" ${f.changeBin === i ? 'checked' : ''}>${n}</label>`).join('')}</div></fieldset>
      <fieldset><legend>Rain by 9 am tomorrow</legend><div class="row">${RAIN_EASY.map((n, i) => `<label class="choice"><input type="radio" name="rain" id="rain${i}" value="${i}" ${f.rain === i ? 'checked' : ''}>${n}</label>`).join('')}</div></fieldset>
      <fieldset><legend>Warnings</legend><div class="row">${warn}<label class="choice"><input type="checkbox" id="f-boat" ${f.wind ? 'checked' : ''}>Strong wind warning</label></div></fieldset>`
      : `<div class="grid2"><label for="f-max"><span class="lab">Maximum °C</span><input id="f-max" type="number" min="0" max="50" value="${f.max}"></label>
      <label for="f-chg"><span class="lab">${turns() ? 'Rain begins' : 'Change arrives'}</span><select id="f-chg"><option value="">Choose</option>${Array.from({ length: 28 }, (_, i) => 10 + i / 2).map(t => `<option value="${t}" ${f.change === t ? 'selected' : ''}>${h24(t)}</option>`).join('')}<option value="none" ${f.change === null ? 'selected' : ''}>Not before midnight</option></select></label>
      <label for="f-rain"><span class="lab">Rain to 9 am tomorrow</span><select id="f-rain">${RAIN.map((n, i) => `<option value="${i}" ${f.rain === i ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <label for="f-eve"><span class="lab">Temperature at 9 pm</span><input id="f-eve" type="number" min="-5" max="45" value="${f.evening}"></label>
      <label for="f-mar"><span class="lab">Wind warning</span><select id="f-mar">${['None', 'Strong wind', 'Gale'].map((n, i) => `<option value="${i}" ${f.wind === i ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div><div class="row">${warn}</div>`;
    return `<h2>Today's forecast</h2>${body}<p class="words" id="words"></p><button class="key" id="issue">Issue forecast</button><p class="small" id="bonus"></p>`;
  },
};
const ready = () => S.fc.change !== undefined;
function wording(f) {
  const city = day.city.name.toUpperCase();
  if (f.change === undefined) return `${city}. Choose a time for the ${thing()} to finish the forecast.`;
  const heat = f.max >= 38 ? 'Very hot' : f.max >= 32 ? 'Hot' : f.max >= 26 ? 'Warm' : f.max >= 19 ? 'Mild' : f.max >= 13 ? 'Cool' : 'Cold';
  const at = f.change < 12 ? 'late this morning' : f.change < 15 ? 'in the early afternoon' : f.change < 18 ? 'late this afternoon' : 'this evening', near = easy() ? '' : ', near ' + hhmm(f.change);
  const when = turns() ? (f.change === null ? '' : ` Rain developing ${at}${near}.`) : f.change === null ? ' No change expected before midnight.' : ` A cooler southerly change ${at}${near}.`;
  const rain = [' Dry.', easy() ? ' A few showers.' : ' Light rain.', ' Rain at times.', ' Heavy rain at times.'][f.rain];
  return `${city}. ${heat}.${when}${rain} Maximum ${f.max}.${f.fire ? ' FIRE WEATHER WARNING CURRENT.' : ''}${f.wind ? (f.wind === 2 ? ' GALE WARNING CURRENT.' : ' STRONG WIND WARNING CURRENT.') : ''}`;
}
const bonusNow = () => S.now < 6 ? 5 : S.now < 9 ? 2 : 0;

function satellitePicture() {
  if (!$('pic')) return;
  const [g, w, h] = fit($('pic'), 1.28), Q = project(day.box[0], w, h), shot = day.sat[S.pic];
  g.fillStyle = '#111'; g.fillRect(0, 0, w, h); if (picture?.complete && picture.naturalWidth) g.drawImage(picture, 0, 360 * S.pic, 460, 360, 0, 0, w, h);
  g.strokeStyle = '#ffffffb0'; g.lineWidth = 1; g.setLineDash([1.5, 3]); g.beginPath(); for (const l of MAP.coast) trace(g, l, Q); g.stroke(); g.setLineDash([]);
  g.fillStyle = '#000'; g.fillRect(0, h - 22, w, 22); g.fillStyle = '#fff'; g.font = '14px "Courier Prime",monospace'; g.textAlign = 'left'; g.fillText(`INFRARED  ${h24(shot.t)} LOCAL${shot.t < 0 ? '  YESTERDAY' : ''}`, 8, h - 7);
  const home = day.st[0], [mx, my] = Q(home.lo, home.la); g.strokeStyle = '#ffc64a'; g.lineWidth = 2; g.strokeRect(mx - 6, my - 6, 12, 12);
}
function radarScope() {
  const [c, w, h] = fit($('scope'), 1.15), R = Math.min(w, h) / 2 - 8, cx = w / 2, cy = h / 2, t = latest(), km = 250, g = day.rad[t], home = day.st[0], kx = 111.2 * Math.cos(home.la * Math.PI / 180), k = R / km, X = lo => cx + (lo - home.lo) * kx * k, Y = la => cy - (la - home.la) * 111.2 * k;
  c.fillStyle = '#22383c'; c.fillRect(0, 0, w, h); c.save(); c.beginPath(); c.arc(cx, cy, R, 0, 7); c.fillStyle = '#062116'; c.fill(); c.clip();
  const s = 4, get = (j, i) => g.d[clamp(j, 0, g.nj - 1) * g.ni + clamp(i, 0, g.ni - 1)] / 10;
  for (let y = -R; y < R; y += s) for (let x = -R; x < R; x += s) { if (x * x + y * y > R * R) continue;
    const fi = (home.lo + x / k / kx - g.lo) * 4, fj = (g.la - home.la + y / k / 111.2) * 4, i = Math.floor(fi), j = Math.floor(fj), a = fi - i, b = fj - j, v = (get(j, i) * (1 - a) + get(j, i + 1) * a) * (1 - b) + (get(j + 1, i) * (1 - a) + get(j + 1, i + 1) * a) * b;
    if (v > .25) { c.fillStyle = v > 3 ? '#e6ffe9' : v > 1 ? '#7be39f' : '#2d8f57'; c.fillRect(cx + x, cy + y, s - 1, s - 1); } }
  c.strokeStyle = '#5da77b'; c.lineWidth = 1; c.beginPath(); for (const l of MAP.coast) l.forEach(([lo, la], i) => i ? c.lineTo(X(lo), Y(la)) : c.moveTo(X(lo), Y(la))); c.stroke();
  c.strokeStyle = '#357a55'; for (const q of [.2, .4, .6, .8, 1]) { c.beginPath(); c.arc(cx, cy, R * q, 0, 7); c.stroke(); } c.beginPath(); c.moveTo(cx - R, cy); c.lineTo(cx + R, cy); c.moveTo(cx, cy - R); c.lineTo(cx, cy + R); c.stroke();
  c.fillStyle = '#c9ffd9'; c.font = '14px "Courier Prime",monospace'; c.textAlign = 'left'; c.fillText(h24(t + .5), cx + 6, cy + R - 10); c.restore();
}
function ascent() {
  const [c, w, h] = fit($('ascent'), easy() ? 1.5 : 1.15), lo = -60, hi = 50, L = 46, B = h - 28, X = t => L + (t - lo) / (hi - lo) * (w - L - 10), Y = p => 14 + (Math.log(p) - Math.log(290)) / (Math.log(1000) - Math.log(290)) * (B - 18);
  c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.font = '600 13px "Barlow Semi Condensed",sans-serif'; c.lineWidth = 1;
  for (let t = -60; t <= 40; t += 20) { c.strokeStyle = '#d3e0e2'; c.beginPath(); c.moveTo(X(t), 10); c.lineTo(X(t), B); c.stroke(); c.fillStyle = INK; c.textAlign = 'center'; c.fillText(t + '°', X(t), h - 8); }
  for (const p of [1000, 850, 700, 500, 300]) { c.strokeStyle = p === 850 ? RED : '#d3e0e2'; c.beginPath(); c.moveTo(L, Y(p)); c.lineTo(w - 10, Y(p)); c.stroke(); c.fillStyle = INK; c.textAlign = 'right'; c.fillText(easy() ? { 1000: 'Ground', 850: '1.5 km', 700: '3 km', 500: '5.6 km', 300: '9 km' }[p] : p, L - 5, Y(p) + 4); }
  for (const [key, col, dash] of [['T', RED, []], ['Td', '#1b6b46', [6, 4]]]) { c.strokeStyle = col; c.lineWidth = 2.6; c.setLineDash(dash); c.beginPath(); day.sounding.forEach((q, i) => { const x = Math.max(L, X(q[key])), y = Y(q.p); i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.stroke(); } c.setLineDash([]);
  const e = day.sounding[6]; c.textAlign = 'left'; halo(c, 'Temperature', X(e.T) + 8, Y(e.p), RED); c.textAlign = 'right'; halo(c, easy() ? 'Moisture' : 'Dew point', Math.max(L + 66, X(e.Td) - 8), Y(e.p), '#1b6b46');
  const q = day.sounding[3]; c.fillStyle = RED; c.beginPath(); c.arc(X(q.T), Y(850), 5, 0, 7); c.fill();
}

// ---------- Rendering ----------
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const stars = n => `<span class="stars" role="img" aria-label="Difficulty ${n} out of 5">${'★'.repeat(n)}<i>${'★'.repeat(5 - n)}</i></span> Difficulty, points ×${FACTOR[n]}`;
const pressed = b => `aria-pressed="${!!b}"`;
function renderPanel() {
  const top = document.querySelector('.roll')?.scrollTop || 0;
  $('panel').innerHTML = PANELS[S.panel]();
  const r = document.querySelector('.roll'); if (r) r.scrollTop = top;
  ({ satellite: satellitePicture, radar: radarScope, balloon: ascent, handbook: meter, pad: padNote })[S.panel]?.();
}
function meter() {
  if (!$('mT')) return; const [T, D, V] = S.meter = ['mT', 'mD', 'mV'].map(i => +$(i).value), h = humidity(T, D), f = fireIndex(T, h, V * 1.852, day.drought);
  $('meter').innerHTML = `Humidity ${Math.round(h)}%. Index <span class="big">${Math.round(f)}</span> ${f >= 50 ? 'Extreme' : f >= 24 ? 'Very high' : f >= 12 ? 'High' : f >= 5 ? 'Moderate' : 'Low'}`;
}
function padNote() { $('words').textContent = wording(S.fc); $('issue').disabled = !ready(); $('bonus').textContent = bonusNow() ? `Issue now for an early bonus of ${bonusNow()} points.` : 'No early bonus after 9 am.'; }
function renderDesk() {
  $('clock').textContent = hhmm(S.now); $('date').textContent = `${day.city.name}, ${MONTHS[+day.date.slice(4, 6) - 1]}`;
  const next = day.hours.find(b => S.now < b + ARRIVE - .001), mins = Math.round((DEADLINE - S.now) * 60);
  $('due').textContent = `Forecast due in ${Math.floor(mins / 60) ? Math.floor(mins / 60) + ' h ' : ''}${mins % 60} min. Shift ${S.id.toUpperCase()}, ${S.mode}.`;
  $('stars').innerHTML = stars(day.star);
  $('wait').disabled = !next; $('wait').textContent = next ? `Wait for ${hhmm(next)} reports` : 'All reports are in';
  $('coach').innerHTML = coach();
  $('times').innerHTML = day.hours.map(b => `<button data-chart="${b}" ${pressed(S.chart === b)} ${!arrived().includes(b) ? 'disabled' : ''}>${label(b)}</button>`).join('') + `<button data-zoom ${pressed(S.zoom)}>Close-up</button>`;
  $('before').innerHTML = '<span>Yesterday</span>' + day.past.map(b => `<button data-chart="${b}" ${pressed(S.chart === b)}>${hhmm(b).replace(':00', '')}</button>`).join('');
  $('tools').innerHTML = `<button data-tool="front" ${pressed(S.tool === 'front')}>Draw ${turns() ? 'line' : 'change'}</button>` + (easy() ? '' : `<button data-tool="iso" ${pressed(S.tool === 'iso')}>Draw isobar</button><button data-iso="-4" aria-label="Lower isobar value">&minus;</button><output>${S.iso} hPa</output><button data-iso="4" aria-label="Higher isobar value">+</button><button data-tool="ruler" ${pressed(S.tool === 'ruler')}>Dividers</button>`) + `<button data-undo ${(S.marks[S.chart] || []).length ? '' : 'disabled'}>Undo</button>`;
  const mv = easy() && movement();
  if (mv && S.chart === mv.to && mv.to > 0) { if (!$('ahead')) $('slide').innerHTML = '<label for="ahead"><span>Push your line forward: <output id="aheadout"></output></span><input id="ahead" type="range" min="0" max="24" step="0.5"></label>'; $('ahead').value = S.ahead; $('aheadout').textContent = hhmm(mv.to + S.ahead) + (mv.to + S.ahead >= 24 ? ' tomorrow' : ''); }
  else $('slide').innerHTML = '';
  $('things').innerHTML = THINGS.map(([k, n]) => `<button data-thing="${k}" ${pressed(S.panel === k)} class="${k === 'pad' ? 'issue ' : ''}${['printer', 'satellite', 'radar'].includes(k) && (S.seen[k] || 0) < latest() ? 'new' : ''}"><svg viewBox="0 0 80 52" aria-hidden="true">${ART[k]}</svg>${n}</button>`).join('');
  drawChart();
}
function show(name) { S.screen = name; for (const i of ['title', 'desk', 'result']) $(i).hidden = i !== name; cancelAnimationFrame(anim); }
function open(k) { S.panel = k; S.seen[k] = latest(); renderDesk(); renderPanel(); }
function advance(to) { const before = latest(); S.now = Math.min(DEADLINE, to); if (latest() !== before) { S.pic = null; S.chart = latest(); S.ahead = 0; S.usedAhead = false; S.ruler = null; if (S.panel !== 'phone' && S.panel !== 'pad') S.seen[S.panel] = latest(); } }
async function load(id) {
  const got = await fetch(`days/${id}.json`); if (!got.ok) throw new Error(id);
  const raw = await got.json(); picture = new Image(); picture.onload = () => { if (S.screen === 'desk' && S.panel === 'satellite') satellitePicture(); }; if (raw.sat.length) picture.src = `days/${id}.jpg`; return raw;
}
async function start(mode, id) {
  $('status').textContent = 'Getting the overnight reports...';
  try { day = makeDay(await load(id), mode); } catch { $('status').textContent = 'The reports did not come through. Check your connection and try again.'; show('title'); return; }
  $('status').textContent = '';
  S = { screen: 'desk', mode, id, now: 3.75, chart: day.hours[0], marks: {}, tool: 'front', iso: 1012, zoom: false, calls: [], panel: 'printer', seen: { printer: day.hours[0] + .1 }, ahead: 0, meter: [35, 8, 20], fc: { max: Math.round(day.off.ymax), change: undefined, changeBin: -1, rain: 0, evening: Math.round(day.hourly(-3).T), fire: false, wind: 0 } };
  show('desk'); renderDesk(); renderPanel(); scrollTo(0, 0);
}
// ---------- Choosing a shift ----------
// Days not yet played come first, and a well-known event turns up about one time in four while any are left.
function pick() {
  const pool = DAYS.filter(q => q[0].startsWith(career.city) && LEVELS[career.level][1].includes(q[1])), fresh = pool.filter(q => !career.played.includes(q[0])), from = fresh.length ? fresh : pool;
  const known = from.filter(q => q[2]), plain = from.filter(q => !q[2]), side = known.length && (!plain.length || Math.random() < .27) ? known : plain;
  return side[Math.floor(Math.random() * side.length)][0];
}
function renderTitle() {
  $('cities').innerHTML = Object.entries(CITIES).map(([k, c]) => { const [swing] = SWING[k]; return `<button data-city="${k}" ${pressed(career.city === k)}><b>${c.name}</b><span class="swing"><i style="width:${Math.round(swing / 3.2 * 100)}%"></i></span><span>${swing < 2 ? 'Low' : swing < 2.7 ? 'Medium' : 'High'} difficulty</span></button>`; }).join('');
  $('levels').innerHTML = Object.entries(LEVELS).map(([k, [n, on]]) => { const have = DAYS.some(q => q[0].startsWith(career.city) && on.includes(q[1])); return `<button data-level="${k}" ${pressed(career.level === k)} ${have ? '' : 'disabled'}>${n}</button>`; }).join('');
}
$('title').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || b.disabled) return;
  if (b.dataset.city) { career.city = b.dataset.city; if (!DAYS.some(q => q[0].startsWith(career.city) && LEVELS[career.level][1].includes(q[1]))) career.level = 'any'; saveCareer(); renderTitle(); }
  else if (b.dataset.level) { career.level = b.dataset.level; saveCareer(); renderTitle(); } });
const chosen = () => { const v = $('seed').value.toLowerCase().replace(/[^a-z0-9]/g, ''); if (!v) return pick(); if (DAYS.some(q => q[0] === v)) return v; $('status').textContent = 'There is no shift with that code. Try one like MEL05.'; return null; };
const go = mode => { const id = chosen(); if (id) start(mode, id); };
$('go-easy').onclick = () => go('easy'); $('go-serious').onclick = () => go('serious');
const home = () => { $('seed').value = ''; renderTitle(); show('title'); scrollTo(0, 0); };
$('quit').onclick = home;
$('wait').onclick = () => { advance(day.hours.find(b => S.now < b + ARRIVE - .001) + ARRIVE); renderDesk(); renderPanel(); };
$('desk').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.disabled) return; const d = b.dataset;
  if (d.chart) { S.chart = +d.chart; S.ruler = null; S.ahead = 0; renderDesk(); }
  else if ('zoom' in d) { S.zoom = !S.zoom; renderDesk(); }
  else if (d.tool) { S.tool = d.tool; S.ruler = null; renderDesk(); }
  else if (d.iso) { S.iso = clamp(S.iso + +d.iso, 960, 1048); S.tool = 'iso'; renderDesk(); }
  else if ('undo' in d) { S.marks[S.chart].pop(); S.ahead = 0; renderDesk(); }
  else if (d.thing) { open(d.thing); if (innerWidth <= 860) $('panel').scrollIntoView({ block: 'nearest', behavior: still ? 'auto' : 'smooth' }); }
  else if (d.pic) { S.pic = +d.pic; renderPanel(); }
  else if (d.log) { S.logTab = d.log; renderPanel(); }
  else if (d.plain) { S.plain = +d.plain; renderPanel(); }
  else if (d.call) { advance(S.now + 1 / 6); S.calls.push({ who: d.call + (/ Airport$/.test(d.call) ? '' : ' police'), at: S.now, text: (/ Airport$/.test(d.call) ? airportCall : phoneCall)(d.call) }); renderDesk(); renderPanel(); $('panel').scrollIntoView({ block: 'nearest', behavior: still ? 'auto' : 'smooth' }); }
  else if (b.id === 'issue') issue();
});
$('slide').addEventListener('input', e => { S.ahead = +e.target.value; S.usedAhead = true; $('aheadout').textContent = hhmm(latest() + S.ahead) + (latest() + S.ahead >= 24 ? ' tomorrow' : ''); $('coach').innerHTML = coach(); drawChart(); });
$('panel').addEventListener('input', e => {
  const i = e.target.id, v = e.target.value, f = S.fc;
  if (/^m[TDV]$/.test(i)) return meter();
  if (i === 'f-max') { f.max = +v; if ($('maxout')) $('maxout').textContent = v + '°'; }
  else if (/^chg/.test(i)) { f.changeBin = +v; f.change = +v === 4 ? null : BIN_MID[+v]; }
  else if (/^rain/.test(i) || i === 'f-rain') f.rain = +v;
  else if (i === 'f-chg') f.change = v === '' ? undefined : v === 'none' ? null : +v;
  else if (i === 'f-eve') f.evening = +v; else if (i === 'f-mar') f.wind = +v; else if (i === 'f-fire') f.fire = e.target.checked; else if (i === 'f-boat') f.wind = e.target.checked ? 1 : 0;
  padNote();
});

// ---------- The day plays out ----------
function issue() {
  const mark = scoreForecast(day, S.fc), t = day.truth, fire = t.fire >= 50, blow = windClass(t.wind) > 0, k = FACTOR[day.star]; S.bonus = bonusNow(); S.total = Math.round(mark.total * k) + S.bonus;
  const missed = (fire && !S.fc.fire) + (blow && !S.fc.wind), wolf = (!fire && S.fc.fire) + (!blow && S.fc.wind > 0);
  S.trustWas = career.trust; career.trust = Math.round(clamp(career.trust + (mark.total * (1 + (k - 1) / 2) - 55) / 5 - 7 * missed - 3 * wolf, 0, 100)); career.shifts++; if (!career.played.includes(S.id)) career.played.push(S.id); saveCareer(); S.trust = career.trust;
  S.issued = S.now; showResult(true);
}
const dateOf = s => new Date(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8));
const longDate = d => `${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
function story() {
  const t = day.truth, o = day.off, out = [], dT = t.max - o.ymax, c = day.city.name;
  out.push(Math.abs(dT) < 1.5 ? `${c} reached ${t.max}°, much the same as the day before.` : `${c} reached ${t.max}°, which was ${Math.abs(dT).toFixed(1)} degrees ${dT > 0 ? 'hotter' : 'cooler'} than the day before.`);
  if (!turns()) { if (t.change !== null) { const a = day.hourly(Math.max(9, t.change - 1)).T, b = day.hourly(Math.min(24, t.change + 2)).T; out.push(`The wind swung to the south at about ${hhmm(t.change)}${a - b >= 3 ? `, and the temperature fell ${Math.round(a - b)} degrees in three hours` : ', without much of a drop in temperature'}.`); } else out.push('No fresh southerly change came through between 10 am and midnight.'); }
  else out.push(t.change !== null ? `Rain began at about ${hhmm(t.change)}.` : t.rain >= .2 ? 'No rain was reported before midnight, but some fell overnight.' : 'It stayed dry.');
  out.push(t.rain < .2 ? 'The gauge stayed dry to 9 am the next day.' : `The official gauge collected ${t.rain} mm by 9 am the next day.`);
  out.push(t.wind >= 25 ? `Winds reached ${t.wind} knots, enough for a warning.` : `The strongest wind was about ${t.wind} knots.`);
  const high = day.sounding[3].T + day.city.add; if (high - t.max > 5) out.push(`The balloon hinted at ${Math.round(high)}°. Cloud, cool air or a wind off the sea kept it down.`);
  const iso = Object.entries(S.marks).flatMap(([b, l]) => l.filter(m => m.k === 'iso').flatMap(m => m.pts.map(q => Math.abs(day.pressure(...q, +b) - m.v)))); if (iso.length) out.push(`Your isobars were within ${(iso.reduce((x, y) => x + y) / iso.length).toFixed(1)} hPa of the modern analysis on average.`);
  return out;
}
function showResult(play) {
  const f = S.fc, t = day.truth, mark = scoreForecast(day, f), base = scoreForecast(day, persistence(day)).total, gui = scoreForecast(day, day.guidance).total, blow = windClass(t.wind), fire = t.fire >= 50, event = EVENTS[day.code + day.date], date = dateOf(day.date), after = new Date(date); after.setDate(after.getDate() + 1);
  const when = v => v === null ? 'None by midnight' : hhmm(v), rn = easy() ? v => RAIN_EASY[Math.min(2, v)] : v => RAIN[v];
  const said = { max: f.max + '°', change: easy() ? (f.change === null ? 'Not today' : BIN_NAMES[f.changeBin]) : when(f.change), rain: rn(f.rain), evening: f.evening + '°', fire: f.fire ? 'Warned' : 'None', wind: ['None', easy() ? 'Warned' : 'Strong wind', 'Gale'][f.wind] };
  const was = { max: t.max + '°', change: when(t.change), rain: `${t.rain} mm`, evening: Math.round(t.evening) + '°', fire: easy() ? (fire ? 'Needed' : 'Not needed') : `Index ${Math.round(t.fire)}`, wind: easy() ? (blow ? 'Needed' : 'Not needed') : `${t.wind} knots` };
  const names = { max: 'Maximum', change: turns() ? 'Rain began' : 'Change', rain: 'Rain', evening: '9 pm', fire: 'Fire warning', wind: 'Wind warning' };
  const tot = mark.total, c = day.city.name, k = FACTOR[day.star], dt = f.change !== null && t.change !== null ? Math.abs(f.change - t.change) : 99;
  const head = fire && !f.fire ? 'No fire warning on a day that needed one' : t.rain >= 25 && f.rain < 2 ? `Heavy rain catches ${c} out` : f.change === null && t.change !== null ? (turns() ? `Surprise rain catches ${c} out` : `Surprise change catches ${c} out`) : f.change !== null && t.change === null ? (turns() ? 'Umbrellas out, but no rain by midnight' : `${c} waits for a change that never came`) : tot >= 85 ? 'Forecaster calls it to a tee' : dt < 1.5 && tot > 60 ? `${turns() ? 'Rain' : 'Change'} arrives right on cue` : tot >= 60 ? 'Weather bureau mostly right' : tot >= 40 ? 'Forecast only half the story' : 'Weather bureau red-faced';
  const bars = [['You', tot, 1], ['Same as yesterday', base], ...(easy() ? [] : [['Computer', gui]])];
  show('result');
  $('result').innerHTML = `<section class="reveal"><p>The day you were forecasting was</p><h1>${longDate(date)}</h1>${event ? `<h2>${event.name}</h2>` : `<p>in ${c}</p>`}</section>
    <div>${event ? `<section class="sheet"><h2>What happened that day</h2>${event.story.map(p => `<p>${p}</p>`).join('')}<p class="small">Sources: ${event.links.map(([n, u]) => `<a href="${u}" target="_blank" rel="noopener">${n}</a>`).join(', ')}</p></section>` : ''}
    <section class="sheet"><div class="news"><span>The Southern Courier</span><span>${after.getDate()} ${MONTHS[after.getMonth()]} ${after.getFullYear()}</span></div><h2 class="headline">${head}</h2><p>The forecast, issued at ${hhmm(S.issued)}: ${wording(f)}</p>
    <canvas id="replay" aria-label="Replay of the day's weather map"></canvas><canvas id="graph" aria-label="Temperature through the day"></canvas><div class="row"><button id="again">Replay the day</button></div></section></div>
    <div><section class="sheet"><p class="score">${S.total}<small> points</small></p><p>${tot} out of 100${k > 1 ? `, times ${k} for a difficulty of ${day.star} out of 5` : ''}${S.bonus ? `, plus ${S.bonus} for issuing early` : ''}.</p><div class="vs">${bars.map(([n, v, me]) => `<span>${n}</span><i class="${me ? 'me' : ''}" style="width:${Math.max(2, v)}%"></i><b>${v}</b>`).join('')}</div>
    <p>${tot > base ? `You beat a "same as yesterday" guess by ${tot - base}.` : tot === base ? 'A "same as yesterday" guess would have done just as well.' : 'Guessing "same as yesterday" would have scored more today.'}${easy() ? '' : tot > gui ? ' You also beat the computer.' : ' The computer did at least as well.'}</p>
    <table class="marks"><tr><th></th><th>You said</th><th>It was</th><th>Points</th></tr>${mark.rows.map(q => `<tr><th>${names[q.key]}</th><td>${said[q.key]}</td><td>${was[q.key]}</td><td>${q.got} / ${q.of}</td></tr>`).join('')}</table></section>
    <section class="sheet"><h2>What the weather did</h2><p>${story().join(' ')}</p><p>Public trust in you is ${S.trust} out of 100, ${S.trust > S.trustWas ? 'up from' : S.trust < S.trustWas ? 'down from' : 'still'} ${S.trustWas}.</p><div class="row"><button class="key" id="next">Next shift</button><button id="retry">Try this day again</button><button id="home">Change city or mode</button></div><p class="small">This was shift ${S.id.toUpperCase()} in ${S.mode} mode. Give a friend that code and they can forecast the same day. The maximum and rain are the official figures. The replay and graph use the main observing station, so they can differ by a few degrees.</p></section></div>`;
  $('next').onclick = () => start(S.mode, pick()); $('retry').onclick = () => start(S.mode, S.id); $('home').onclick = home;
  $('again').onclick = () => run(); play && !still ? run() : frame(24); scrollTo(0, 0);
}
let shown = 24;
function run() { cancelAnimationFrame(anim); const t0 = performance.now(); const go = n => { const t = Math.min(24, 9 + Math.max(0, n - t0) / 9000 * 15); frame(t); if (t < 24) anim = requestAnimationFrame(go); }; anim = requestAnimationFrame(go); }
// The newest real report from each station at this moment of the replay.
const reportAt = (i, t) => { for (const h of [24, 21, 18, 15, 12, 9]) if (h <= t + .01 && t - h < 4 && day.reports[h] && !day.reports[h][i].missing) return day.reports[h][i]; return null; };
function frame(t) {
  shown = t; if (!$('replay')) return;
  { const v = day.box[0], [c, w, h] = fit($('replay'), 1.28), P = baseMap(c, w, h, v); isobars(c, w, h, v, t, '#a9c1c5');
    day.st.forEach((s, i) => { if (s.k === 1 || w > 480) { const q = reportAt(i, t); if (q) easyPlot(c, q, P, false, w); } });
    const [x, y] = P(day.st[0].lo, day.st[0].la); c.strokeStyle = INK; c.lineWidth = 2; c.strokeRect(x - 9, y - 9, 18, 18);
    c.font = '800 24px "Barlow Semi Condensed",sans-serif'; c.textAlign = 'left'; halo(c, hhmm(t), 12, h - 14, INK, 5); }
  { const Ts = day.cityh.slice(15).map(q => q[0]), [c, w, h] = fit($('graph'), 2.7), X = q => 34 + q / 24 * (w - 44), hi = Math.max(day.truth.max, S.fc.max, ...Ts) + 3, lo = Math.min(...Ts, S.fc.max) - 2, Y = v => h - 24 - (v - lo) / (hi - lo) * (h - 36);
    c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.font = '600 13px "Barlow Semi Condensed",sans-serif'; c.lineWidth = 1;
    for (let v = Math.ceil(lo / 5) * 5; v <= hi; v += hi - lo > 22 ? 10 : 5) { c.strokeStyle = '#d3e0e2'; c.beginPath(); c.moveTo(34, Y(v)); c.lineTo(w - 10, Y(v)); c.stroke(); c.fillStyle = INK; c.textAlign = 'right'; c.fillText(v + '°', 29, Y(v) + 4); }
    c.textAlign = 'center'; for (const q of [0, 6, 12, 18]) c.fillText(['Midnight', '6 am', 'Noon', '6 pm'][q / 6], Math.max(56, X(q)), h - 6);
    c.setLineDash([5, 4]); c.strokeStyle = BLUE; c.lineWidth = 1.6; c.beginPath(); c.moveTo(34, Y(S.fc.max)); c.lineTo(w - 10, Y(S.fc.max));
    if (S.fc.change !== null && !easy()) { c.moveTo(X(S.fc.change), 8); c.lineTo(X(S.fc.change), h - 24); } c.stroke(); c.setLineDash([]);
    if (S.fc.change !== null && easy()) { const [a, b] = EASY_BINS[S.fc.changeBin]; c.fillStyle = '#1c4fa822'; c.fillRect(X(a), 8, X(Math.min(24, b)) - X(a), h - 32); }
    c.textAlign = 'left'; halo(c, 'Your forecast', 40, Y(S.fc.max) - 5, BLUE);
    c.strokeStyle = RED; c.lineWidth = 2.6; c.beginPath(); for (let q = 0; q <= t + .001; q += .25) q ? c.lineTo(X(q), Y(day.hourly(q).T)) : c.moveTo(X(q), Y(day.hourly(q).T)); c.stroke(); }
}
let wide = innerWidth;
addEventListener('resize', () => { if (innerWidth === wide) return; wide = innerWidth; redraw(); });
function redraw() { if (S.screen === 'desk') { renderDesk(); renderPanel(); } else if (S.screen === 'result') frame(shown); }
document.fonts?.ready.then(redraw);

// Keep a shift going when a new version of the page loads.
const hot = window.claude?.hot;
hot?.snapshot(() => ({ ...S, noChange: S.fc?.change === null }));
const boot = async d => {
  if (!d?.mode || !d.fc || !d.id) return; try { day = makeDay(await load(d.id), d.mode); } catch { return; }
  S = d; S.fc.change = d.noChange ? null : S.fc.change ?? undefined;
  if (S.screen === 'result') showResult(false); else if (S.screen === 'desk') { show('desk'); renderDesk(); renderPanel(); }
};
renderTitle();
hot?.ready ? hot.ready(boot) : boot(hot?.data);
}
