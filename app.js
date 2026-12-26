// The desk: charts, instruments, the forecast pad and the debrief.
{
const $ = id => document.getElementById(id);
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const WHOLE = [127, 153.5, -44.5, -28], VIC = [138.4, 149.6, -41.4, -34.5];
const BULLETINS = [3, 6, 9], ARRIVE = .67, DEADLINE = 10;
const INK = '#12262b', RED = '#d8321f', BLUE = '#1c4fa8';
const RAIN = ['Dry', 'Light, under 2 mm', 'Moderate, 2 to 10 mm', 'Heavy, over 10 mm'], RAIN_EASY = ['Dry', 'A few showers', 'A good soaking'];
const BIN_NAMES = ['Late morning (10 to 12)', 'Early afternoon (12 to 3)', 'Late afternoon (3 to 6)', 'Tonight (after 6)'], BIN_MID = [11, 13.5, 16.5, 20];
const POINTS16 = ['north', 'north-north-east', 'north-east', 'east-north-east', 'east', 'east-south-east', 'south-east', 'south-south-east', 'south', 'south-south-west', 'south-west', 'west-south-west', 'west', 'west-north-west', 'north-west', 'north-north-west'];
const compass = d => POINTS16[Math.round(d / 45) * 2 % 16];
const wrap = t => (t % 24 + 24) % 24;
const hhmm = t => { const m = Math.round(wrap(t) * 60), h = Math.floor(m / 60) % 24; return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`; };
const h24 = v => { const t = v === 24 ? 24 : wrap(v); return String(Math.floor(t)).padStart(2, '0') + String(Math.round(t % 1 * 60)).padStart(2, '0'); };
const cap = s => s[0].toUpperCase() + s.slice(1), town = s => s.toLowerCase().replace(/\b\w/g, q => q.toUpperCase()).replace('Mt ', 'Mount ').replace('Is', s.endsWith(' IS') ? 'Island' : 'Is').replace('Prom', 'Promontory');

let S = { screen: 'title' }, day = null, anim = 0;
const easy = () => S.mode === 'easy';
const arrived = () => BULLETINS.filter(b => S.now >= b + ARRIVE - .001);
const latest = () => Math.max(...arrived());

// ---------- Career, kept in this browser only ----------
const career = (() => { let c = { trust: 60, shifts: 0 }; try { c = { ...c, ...JSON.parse(localStorage.getItem('coolchange1') || '{}') }; } catch {} return c; })();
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
  for (let lo = 125; lo <= 155; lo += 5) { const [x] = P(lo, 0); c.moveTo(x, 0); c.lineTo(x, h); }
  for (let la = -45; la <= -25; la += 5) { const [, y] = P(0, la); c.moveTo(0, y); c.lineTo(w, y); } c.stroke();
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
const visible = (r, view, w) => view === VIC || w > 560 || r.rank === 1;
const isCool = r => r.dir >= 135 && r.dir <= 280 && r.T < 31;   // a hot sea breeze is not the change
function easyPlot(c, r, P, view, w) {
  const [x, y] = P(r.lon, r.lat); if (x < -5 || y < -5 || x > w + 5) return;
  const cool = isCool(r), col = cool ? BLUE : RED, a = (r.dir + 180) * Math.PI / 180, L = 13 + Math.min(r.kt, 35) * .45, ux = Math.sin(a), uy = -Math.cos(a);
  c.strokeStyle = c.fillStyle = col; c.lineWidth = 3; c.beginPath(); c.moveTo(x - ux * L * .5, y - uy * L * .5); c.lineTo(x + ux * L * .5, y + uy * L * .5); c.stroke();
  c.beginPath(); c.moveTo(x + ux * (L * .5 + 8), y + uy * (L * .5 + 8)); c.lineTo(x + ux * L * .4 - uy * 6, y + uy * L * .4 + ux * 6); c.lineTo(x + ux * L * .4 + uy * 6, y + uy * L * .4 - ux * 6); c.fill();
  c.font = '800 15px "Barlow Semi Condensed",sans-serif'; c.textAlign = 'left'; halo(c, Math.round(r.T) + '°', x + 12, y - 5, col);
  if (view === VIC || r.name === 'MELBOURNE' || w > 620 && r.rank === 1) { c.font = '600 13px "Barlow Semi Condensed",sans-serif'; halo(c, town(r.name), x + 12, y + 10); }
}
// Station model with southern hemisphere barbs: feathers on the low-pressure side.
function truePlot(c, r, P, view, w) {
  const [x, y] = P(r.lon, r.lat); if (x < -5 || y < -5 || x > w + 5 || r.missing) return;
  const R = 5, a = r.dir * Math.PI / 180, ux = Math.sin(a), uy = -Math.cos(a), px = uy, py = -ux, L = 27;
  c.strokeStyle = c.fillStyle = INK; c.lineWidth = 1.3;
  let k = Math.round(r.kt / 5) * 5;
  if (k) { c.beginPath(); c.moveTo(x + ux * R, y + uy * R); c.lineTo(x + ux * L, y + uy * L); let at = L; if (k === 5) at -= 5;
    while (k >= 10) { c.moveTo(x + ux * at, y + uy * at); c.lineTo(x + ux * (at + 3) + px * 10, y + uy * (at + 3) + py * 10); at -= 4.5; k -= 10; }
    if (k) { c.moveTo(x + ux * at, y + uy * at); c.lineTo(x + ux * (at + 1.5) + px * 5, y + uy * (at + 1.5) + py * 5); } c.stroke(); }
  c.beginPath(); c.arc(x, y, R, 0, 7); c.fillStyle = '#fff'; c.fill(); c.stroke();
  if (r.oktas) { c.beginPath(); c.moveTo(x, y); c.arc(x, y, R, -Math.PI / 2, -Math.PI / 2 + r.oktas / 8 * Math.PI * 2); c.fillStyle = INK; c.fill(); }
  c.font = '600 13px "Barlow Semi Condensed",sans-serif';
  c.textAlign = 'right'; halo(c, Math.round(r.T), x - 8, y - 4, RED); halo(c, Math.round(r.Td), x - 8, y + 14, '#1b6b46');
  c.textAlign = 'left'; halo(c, String(Math.round(r.p * 10) % 1000).padStart(3, '0'), x + 8, y - 4);
  if (view === VIC || w > 620) { const d = Math.round(r.dp * 10); halo(c, (d > 0 ? '+' : '') + d, x + 8, y + 14, '#51676c'); }
  if (r.raining) { c.fillStyle = '#1b6b46'; c.beginPath(); c.arc(x - 13, y + 1, 2.2, 0, 7); c.fill(); }
}
function isobars(c, w, h, view, t, col = '#7a9aa0') {
  const U = unproject(view, w, h), nx = 54, ny = 42, g = [], at = (i, j) => g[j * (nx + 1) + i], dx = w / nx, dy = h / ny;
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const [lo, la] = U(i * dx, j * dy), [x, y] = toKm(lo, la); g.push(day.pressure(x, y, t)); }
  c.font = '600 13px "Barlow Semi Condensed",sans-serif'; c.textAlign = 'center';
  for (let v = 976; v <= 1044; v += 4) { let label = null; c.beginPath(); c.strokeStyle = col; c.lineWidth = 1.2;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = at(i, j), b = at(i + 1, j), d = at(i + 1, j + 1), e = at(i, j + 1), p = [];
      const cut = (p1, p2, x1, y1, x2, y2) => { if (p1 < v !== p2 < v) { const f = (v - p1) / (p2 - p1); p.push([(x1 + (x2 - x1) * f) * dx, (y1 + (y2 - y1) * f) * dy]); } };
      cut(a, b, i, j, i + 1, j); cut(b, d, i + 1, j, i + 1, j + 1); cut(e, d, i, j + 1, i + 1, j + 1); cut(a, e, i, j, i, j + 1);
      for (let k = 0; k + 1 < p.length; k += 2) { c.moveTo(...p[k]); c.lineTo(...p[k + 1]); if (p[k][1] > h - 40 && p[k][1] < h - 14 && p[k][0] > 20 && p[k][0] < w - 20 || !label && j > 3 && i > 3 && i < nx - 4) label = p[k]; } }
    c.stroke(); if (label) halo(c, v, label[0], label[1] + 4, '#4f7178', 5); }
}
const trueFront = (t, view) => { const o = []; for (let y = -900; y <= 900; y += 60) { const la = y / 111.2 - 37.81; if (la > view[2] - 1 && la < view[3] + 1) o.push([day.lineX(y, t) / 87.9 + 144.97, la]); } return o; };

// ---------- Fronts the player has drawn ----------
const lonAt = (pts, lat) => { for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]]; if ((a[1] - lat) * (b[1] - lat) <= 0 && a[1] !== b[1]) return a[0] + (b[0] - a[0]) * (lat - a[1]) / (b[1] - a[1]); } return null; };
const drawnAt = t => t === 0 ? day.handover : ((S.marks[t] || []).filter(m => m.k === 'front').pop() || {}).pts;
function movement() {
  const have = [0, 3, 6, 9].filter(t => t <= latest() && drawnAt(t)); if (have.length < 2) return null;
  const b = have.pop(), a = have.pop(), d = [];
  for (let la = -43; la <= -31; la += .5) { const p = lonAt(drawnAt(a), la), q = lonAt(drawnAt(b), la); if (p !== null && q !== null) d.push(q - p); }
  return d.length ? { from: a, to: b, rate: d.reduce((x, y) => x + y) / d.length / (b - a), pts: drawnAt(b) } : null;
}

function drawChart(live) {
  const cv = $('chart'), [c, w, h] = fit(cv, 1.28), view = S.zoom ? VIC : WHOLE, P = baseMap(c, w, h, view), t = S.chart;
  if (easy() && t) isobars(c, w, h, view, t, '#b4cace');
  for (const o of [...PAST, 0, 3, 6, 9]) if (o < t && drawnAt(o)) frontLine(c, drawnAt(o), P, { thin: 1, dash: 1, col: '#51676c', label: o ? (o < 0 ? 'Yesterday ' : '') + hhmm(o).replace(':00', '') : 'Midnight' });
  if (t === 0) frontLine(c, day.handover, P, { label: 'Midnight' });
  if (t) for (const r of day.reports[t]) if (visible(r, view, w)) (easy() ? easyPlot : truePlot)(c, r, P, view, w);
  const [mx, my] = P(144.97, -37.81); c.strokeStyle = INK; c.lineWidth = 2; c.strokeRect(mx - 9, my - 9, 18, 18);
  if (!easy() || !t) { c.font = '600 13px "Barlow Semi Condensed",sans-serif'; c.textAlign = 'center'; halo(c, 'Melbourne', mx, my + 30); }
  for (const m of [...(S.marks[t] || []), ...(live ? [live] : [])]) {
    if (m.k === 'front') frontLine(c, m.pts, P);
    else { c.strokeStyle = INK; c.lineWidth = 1.8; c.beginPath(); trace(c, m.pts, P); c.stroke(); c.font = '800 14px "Barlow Semi Condensed",sans-serif'; c.textAlign = 'center'; const [x, y] = P(...m.pts[Math.floor(m.pts.length / 2)]); halo(c, m.v, x, y + 5, INK, 5); }
  }
  const mv = S.ahead && easy() && movement();
  if (mv) frontLine(c, mv.pts.map(([a, b]) => [a + mv.rate * S.ahead, b]), P, { col: RED, label: hhmm(mv.to + S.ahead) });
  if (S.ruler) { const [a, b] = S.ruler, [x1, y1] = P(...a), [x2, y2] = P(...b), [ax, ay] = toKm(...a), [bx, by] = toKm(...b), km = Math.hypot(bx - ax, by - ay);
    c.strokeStyle = c.fillStyle = RED; c.lineWidth = 2; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); for (const [x, y] of [[x1, y1], [x2, y2]]) { c.beginPath(); c.arc(x, y, 4, 0, 7); c.fill(); }
    c.font = '800 16px "Barlow Semi Condensed",sans-serif'; c.textAlign = 'center'; halo(c, `${Math.round(km)} km / ${Math.round(km / 1.852)} nm`, Math.max(60, Math.min(w - 60, (x1 + x2) / 2)), Math.max(20, (y1 + y2) / 2 - 10), RED, 5); }
}

// ---------- Drawing with a pointer ----------
{
  const cv = $('chart'); let live = null, from = null;
  const where = e => { const b = cv.getBoundingClientRect(); return unproject(S.zoom ? VIC : WHOLE, b.width, b.height)(e.clientX - b.left, e.clientY - b.top); };
  cv.addEventListener('pointerdown', e => { if (S.chart === 0 && S.tool !== 'ruler') return; cv.setPointerCapture(e.pointerId); const p = where(e); if (S.tool === 'ruler') { from = p; S.ruler = [p, p]; } else { S.ruler = null; live = { k: S.tool, v: S.iso, pts: [p] }; } });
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
  const b = latest(), f = drawnAt(b), name = '<b>Bev:</b> ';
  if (S.chart < 0) return name + `This is yesterday at ${hhmm(S.chart)}. ${easy() ? 'Compare it with today and see how the hot and cool air have moved.' : 'Draw the front here too if you want a longer run of positions to measure from.'}`;
  if (!easy()) {
    if (S.now < 4) return name + `Morning. The midnight front is on the chart, dashed. ${day.reports[3].filter(r => r.missing).length ? 'A few stations have not reported.' : 'Everyone has reported.'} Check any barometer that disagrees with its neighbours before you draw to it.`;
    return name + (b === 9 ? 'That is the last bulletin. The forecast has to be out by ten.' : b === 6 ? 'The six o\'clock reports are in, and the computer guidance has come over the printer. It has a habit of getting the timing wrong.' : 'You can ring airports and police stations, or wait for the six o\'clock reports.');
  }
  if (S.chart !== b) return name + `You are looking at an old chart. Pick the ${hhmm(b)} one to see the newest reports.`;
  if (!f) return name + (b === 3 ? 'The arrows show which way the wind is blowing. Red is the hot northerly, blue is the cool air. Draw a line from top to bottom between them. That line is the cool change. The dashed one is where it was at midnight.' : `New reports are in. Draw the change again on the ${hhmm(b)} chart, between the red arrows and the blue ones.`);
  const wrong = day.reports[b].find(r => { const lo = lonAt(f, r.lat); return lo !== null && Math.abs(r.lon - lo) > .5 && r.lon > 130 && (isCool(r) !== (r.lon < lo)) && Math.abs(r.lat + 37) < 5; });
  if (wrong) return name + `Close. Look at ${town(wrong.name)}: its arrow is on the wrong side of your line. Draw it again and I will rub out the old one.`;
  if (!movement()) return name + 'Make the line a bit longer, so it passes level with Melbourne.';
  if (!S.usedAhead) return name + 'Good line. Now use the slider under the chart to push the change forward. When does it reach the Melbourne square?';
  if (!S.seen.balloon) return name + 'That is your timing. Next, open the balloon to see how hot today could get.';
  if (!S.seen.log) return name + 'Now open Yesterday. If the change has already passed a town, you can see what it did there: how far it cooled, and whether it rained. Expect something similar here.';
  if (!S.seen.satellite) return name + 'Have a look at the satellite picture. Thick bright cloud along the change means rain. Thin or broken cloud means it may come through dry.';
  return name + (b < 9 ? 'You can fill in the forecast now for an early bonus, or wait for newer reports to be surer.' : 'Time to fill in the forecast. It is due at ten.');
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
// The reporting stations were not staffed, so the office rang the local police.
// [town, longitude, latitude, exposure to the sea 0 to 1]
const POLICE = [
  ['South Australia', [['Ceduna', 133.67, -32.13, .5], ['Port Lincoln', 135.86, -34.73, .8], ['Port Augusta', 137.77, -32.49, .1], ['Adelaide', 138.60, -34.93, .4], ['Murray Bridge', 139.27, -35.12, .2], ['Naracoorte', 140.74, -36.96, .1], ['Mount Gambier', 140.78, -37.83, .4]]],
  ['Western Victoria', [['Portland', 141.60, -38.34, .9], ['Warrnambool', 142.48, -38.38, .8], ['Hamilton', 142.02, -37.74, .2], ['Horsham', 142.20, -36.71, .05], ['Ararat', 142.93, -37.28, .1], ['Colac', 143.59, -38.34, .4], ['Ballarat', 143.86, -37.56, .1], ['Geelong', 144.36, -38.15, .5]]],
  ['Northern Victoria and New South Wales', [['Mildura', 142.16, -34.19, 0], ['Swan Hill', 143.55, -35.34, 0], ['Bendigo', 144.28, -36.76, .05], ['Shepparton', 145.40, -36.38, .05], ['Wangaratta', 146.31, -36.36, .05], ['Albury', 146.92, -36.08, .05], ['Broken Hill', 141.47, -31.96, 0]]],
  ['Gippsland and Tasmania', [['Traralgon', 146.54, -38.20, .3], ['Sale', 147.07, -38.11, .5], ['Bairnsdale', 147.61, -37.83, .4], ['Burnie', 145.91, -41.05, .8], ['Launceston', 147.14, -41.44, .4], ['Hobart', 147.33, -42.88, .6]]],
];
// Airports have instruments and trained staff, so they give exact readings.
const AIRPORTS = [['Adelaide Airport', 138.53, -34.95, .4], ['Whyalla Airport', 137.52, -33.06, .3], ['Mount Gambier Airport', 140.78, -37.75, .4], ['Mildura Airport', 142.08, -34.24, 0], ['Broken Hill Airport', 141.47, -32.00, 0], ['Avalon Airport', 144.47, -38.03, .5], ['Tullamarine Airport', 144.84, -37.67, .15],
  ['Albury Airport', 146.95, -36.07, .05], ['Wagga Airport', 147.46, -35.16, .05], ['Canberra Airport', 149.20, -35.31, .1], ['Sydney Airport', 151.17, -33.94, .7], ['Launceston Airport', 147.20, -41.55, .4], ['Hobart Airport', 147.50, -42.83, .6]];
function airportCall(name) {
  const [, lon, lat, sea] = AIRPORTS.find(q => q[0] === name), [x, y] = toKm(lon, lat), w = day.weather(x, y, S.now, sea), was = day.pressure(x, y, S.now - 1), dp = w.p - was, passed = S.now - w.since;
  const out = [`${name}. Wind ${w.kt < 2 ? 'calm' : `${String(Math.round(w.dir / 10) * 10 || 360).padStart(3, '0')} degrees, ${Math.round(w.kt)} knots`}. Temperature ${Math.round(w.T)}, dew point ${Math.round(w.Td)}.`];
  out.push(`Pressure ${Math.round(w.p)}, ${Math.abs(dp) < .15 ? 'steady' : `${dp > 0 ? 'rising' : 'falling'}${Math.abs(dp) > .9 ? ' quickly' : ''}`} over the last hour.`);
  if (w.since > 0 && passed > -.5) out.push(`We logged a wind change at ${hhmm(Math.round(passed * 12) / 12)}.`);
  out.push(w.rate > 1.5 ? 'Steady rain.' : w.rate > .15 ? 'Light rain.' : w.cloud > .6 ? 'Mostly cloudy, no rain.' : w.cloud > .3 ? 'Some cloud, no rain.' : 'Sky clear.');
  return out.join(' ');
}
const HELLOS = ['Senior constable speaking.', 'You are the first call this shift.', 'Weather bureau again? Hang on, I will stick my head out the door.', 'Righto, I am just looking out the front window.', 'Quiet shift here. What do you need?', 'I was out on patrol not ten minutes ago.', 'Wait there, I will go out to the car park and look.'];
const CALLS = 5;
// Officers are not trained observers: rough temperatures, eight wind directions, no barometer.
function phoneCall(name) {
  const [, lon, lat, sea] = POLICE.flatMap(q => q[1]).find(q => q[0] === name), n = POLICE.flatMap(q => q[1]).findIndex(q => q[0] === name);
  const [x, y] = toKm(lon, lat), w = day.weather(x, y, S.now, sea), past = w.since, from = compass(w.dir), out = [`${name} police. ${HELLOS[n % HELLOS.length]}`];
  out.push(`${w.T < 17 ? 'Cool' : w.T < 23 ? 'Mild' : w.T < 30 ? 'Warm' : 'Hot'} out there, somewhere around ${Math.round(w.T / 2) * 2} degrees.`);
  out.push(w.kt < 3 ? 'There is no wind to speak of.' : w.kt < 11 ? `Just a light breeze from the ${from}.` : w.kt < 17 ? `A steady wind from the ${from}, enough to blow the litter about.` : w.kt < 28 ? `It is windy, from the ${from}. The trees are really moving.` : `It is blowing hard from the ${from}. There are branches down.`);
  if (S.now - past < -.5) out.push('It has been like this since well before midnight.');
  else if (past > 0) out.push(`The wind swung round and it cooled right off at about ${hhmm(Math.round((S.now - past) * 2) / 2)}.`);
  else if (day.trough && day.trough.gap - day.ahead(x, y, S.now) > 0) out.push('The wind did shift a bit earlier on, but it has not really cooled down.');
  else if (past > -1.5) out.push(S.now > 5.5 ? 'There is a dark line of cloud low in the west.' : 'It feels like something is coming. I cannot see much in the dark.');
  else out.push('Nothing has changed since I came on shift.');
  out.push(w.rate > 1.5 ? 'It is raining steadily.' : w.rate > .15 ? 'There is a bit of rain about.' : w.cloud > .5 ? 'It is clouded over, but dry.' : S.now < 5.5 ? 'I can see plenty of stars.' : 'The sky is mostly clear.');
  return out.join(' ');
}
const sg = v => (v < 0 ? 1 : 0) + String(Math.abs(Math.round(v * 10))).padStart(3, '0');
function synop(r) {
  if (r.missing) return r.name.padEnd(13) + 'NIL=';
  const ww = r.raining ? (r.rain > 3 ? ' 763//' : ' 761//') : '', a = r.dp > .15 ? 2 : r.dp < -.15 ? 7 : 4;
  return `${r.name.padEnd(13)}${r.raining ? '41' : '32'}/70 ${r.oktas}${String(r.dir ? r.dir / 10 : 36).padStart(2, '0')}${String(r.kt).padStart(2, '0')} 1${sg(r.T)} 2${sg(r.Td)} 4${String(Math.round(r.p * 10) % 10000).padStart(4, '0')} 5${a}${String(Math.abs(Math.round(r.dp * 10))).padStart(3, '0')}${ww}=`;
}
const utc = t => String(day.date - 1 + Math.floor((t + 14) / 24)).padStart(2, '0') + String(wrap(t + 14)).padStart(2, '0');
const plainRow = r => r.missing ? r.name.padEnd(13) + 'no report' : `${r.name.padEnd(13)}${String(Math.round(r.T)).padStart(3)}  ${String(Math.round(r.Td)).padStart(3)}  ${String(r.dir).padStart(3, '0')}/${String(r.kt).padStart(2, '0')}  ${r.p.toFixed(1).padStart(6)}  ${(r.dp > 0 ? '+' : '') + r.dp.toFixed(1)}  ${r.oktas}/8${r.raining ? '  rain' : ''}`;
const easyRow = r => `${r.name.padEnd(13)}${String(Math.round(r.T)).padStart(2)} deg  ${(compass(r.dir) + ' wind').padEnd(16)}${r.raining ? 'raining' : r.oktas > 5 ? 'cloudy' : r.oktas > 2 ? 'some cloud' : 'clear'}`;

const sky = q => q.rate > .15 ? 'Raining' : q.cloud > .6 ? 'Cloudy' : q.cloud > .3 ? 'Some cloud' : 'Clear';
const deg = v => Math.round(v) + '°';
const table = (heads, rows) => `<div class="scroll"><table><tr>${heads.map(h => `<th>${h}</th>`).join('')}</tr>${rows.map(q => `<tr>${q.map(v => `<td>${v}</td>`).join('')}</tr>`).join('')}</table></div>`;
const PANELS = {
  log() {
    const m = day.melbourne, gone = day.log.filter(q => q.passed !== null).sort((a, b) => a.passed - b.passed), mm = v => v < .1 ? 'Nil' : v.toFixed(1);
    if (easy()) return `<h2>Yesterday's weather</h2><p>Melbourne reached</p><p class="big">${day.yesterday}°</p>
      ${table(['Melbourne', 'Temp', 'Wind from', 'Sky'], m.filter(q => q.t > -18).map(q => [q.t ? hhmm(q.t) : 'Midnight', deg(q.T), cap(compass(q.dir)), sky(q)]))}
      <h3>Where the change has already been</h3>${gone.length ? table(['Town', 'Arrived', 'Before', 'After', 'Rain'], gone.map(q => [town(q.name), hhmm(Math.round(q.passed * 4) / 4), deg(q.before), deg(q.after), q.rain < .2 ? 'None' : q.rain < 2 ? 'A little' : 'Yes'])) : '<p>It has not reached any of our towns yet.</p>'}
      <h3>Hottest yesterday</h3>${table(['Town', 'Top'], day.log.filter(q => q.rank === 1).map(q => [town(q.name), deg(q.max)]))}<p class="small">The buttons under the chart show yesterday's maps.</p>`;
    return `<h2>Yesterday's log</h2><div class="row">${[['mel', 'Melbourne'], ['all', 'All stations'], ['tel', 'Reports']].map(([k, n]) => `<button data-log="${k}" aria-pressed="${(S.logTab || 'mel') === k}">${n}</button>`).join('')}</div>` + (S.logTab === 'all'
      ? table(['Station', 'Max', 'Min', 'Rain'], day.log.map(q => [town(q.name), q.max.toFixed(1), q.min.toFixed(1), mm(q.rain)])) + '<p class="small">Temperatures for yesterday, 3 am to midnight. Rain in mm from 9 am yesterday to 3 am today.</p>'
      : S.logTab === 'tel' ? `<div class="row"><button data-plain="0" aria-pressed="${!S.plain}">Coded</button><button data-plain="1" aria-pressed="${!!S.plain}">Decoded</button></div><pre class="roll" tabindex="0">${[...PAST].reverse().map(b => (S.plain ? `YESTERDAY ${h24(b)} EST\nSTATION       TT   TD  WIND    PRESS   3HR  CLD\n` : `AAXX ${utc(b)}4\n`) + day.reports[b].map(S.plain ? plainRow : synop).join('\n')).join('\n\n')}</pre>`
      : table(['EST', 'T', 'Td', 'Wind', 'hPa', 'Cloud'], m.map(q => [q.t ? h24(q.t) : '0000', q.T.toFixed(1), q.Td.toFixed(1), `${String(Math.round(q.dir / 10) * 10 || 360).padStart(3, '0')}/${String(Math.round(q.kt)).padStart(2, '0')}`, q.p.toFixed(1), Math.round(clamp(q.cloud * 9, 0, 8)) + '/8'])) + `<p>Maximum ${day.log[0].max.toFixed(1)}, minimum ${day.log[0].min.toFixed(1)}, rain ${mm(day.log[0].rain).toLowerCase()}${day.log[0].rain < .1 ? '' : ' mm'}.</p>`);
  },
  printer() {
    let roll = '';
    for (const b of arrived().reverse()) {
      if (b === 6 && !easy()) { const g = day.guidance; roll += `COMPUTER GUIDANCE  MELBOURNE  VALID TODAY\nMAX ${g.max}  CHANGE ${g.change ? 'NEAR ' + h24(g.change) : 'NOT BEFORE 2400'}\nRAIN ${['NIL', 'BELOW 2MM', '2 TO 10MM', 'OVER 10MM'][g.rain]}\n\n`; }
      roll += easy() ? `REPORTS AT ${hhmm(b).toUpperCase()}\n` : S.plain ? `${h24(b)} EST\nSTATION       TT   TD  WIND    PRESS   3HR  CLD\n` : `AAXX ${utc(b)}4\n`;
      roll += day.reports[b].map(easy() ? easyRow : S.plain ? plainRow : synop).join('\n') + '\n\n';
    }
    return `<h2>Teleprinter</h2>${easy() ? '' : `<div class="row"><button data-plain="0" aria-pressed="${!S.plain}">Coded</button><button data-plain="1" aria-pressed="${!!S.plain}">Decoded</button></div>`}<pre class="roll" tabindex="0">${roll}</pre><p class="small">Reports reach you about 40 minutes after they are taken.${easy() ? '' : ' Winds in knots. Times are Eastern Standard.'}</p>`;
  },
  satellite: () => `<h2>Satellite picture</h2><canvas id="pic"></canvas><p>Infrared, taken at ${hhmm(latest() - .5)}. White is high cold cloud, dark is warm ground or sea. The dotted grid is every five degrees.</p>`,
  radar: () => `<h2>Radar, Laverton</h2><canvas id="scope"></canvas><p>Sweep at ${hhmm(latest() + .5)}. The outer ring is 250 km from Melbourne. Bright patches are rain.</p>`,
  balloon() {
    const s = day.sounding, t850 = s[3].T;
    return `<h2>Balloon from 9 pm</h2><canvas id="ascent"></canvas>` + (easy()
      ? `<p>The balloon measured <b>${Math.round(t850)}°</b> about 1,500 metres up. Air warms by roughly 15 degrees on its way down to the ground, so with sun all day Melbourne could reach about</p><p class="big">${Math.round(t850 + 15 + 1.3)}°</p><p>If the change arrives before mid afternoon, the day never gets that far.</p>`
      : `<div class="scroll"><table><tr><th>hPa</th><th>T</th><th>Td</th><th>Wind</th></tr>${s.map(q => `<tr><td>${q.p}</td><td>${q.T.toFixed(1)}</td><td>${q.Td.toFixed(1)}</td><td>${String(q.dir).padStart(3, '0')}/${q.kt}</td></tr>`).join('')}</table></div><p class="small">Flight from Laverton, seven hours old. Allow for warming aloft ahead of the change.</p>`);
  },
  phone() {
    const left = CALLS - S.calls.length;
    return `<h2>Phone</h2><p>The reporting stations are not staffed. Airports can read you their instruments. Police in the towns can look outside and tell you what they see.</p><p>${left ? `You have time for ${left} more ${left === 1 ? 'call' : 'calls'} this shift. Each takes ten minutes, and tells you what is happening right now.` : 'No time for more calls this shift.'}</p>${[...S.calls].reverse().map(q => `<div class="said"><b>${q.who}, ${hhmm(q.at)}</b><p>${q.text}</p></div>`).join('')}${[['Airports', AIRPORTS], ...POLICE.map(([a, l]) => ['Police: ' + a, l])].map(([area, list]) => `<h3>${area}</h3><div class="row">${list.map(p => `<button data-call="${p[0]}" ${!left || S.now + 1 / 6 > DEADLINE + .001 ? 'disabled' : ''}>${p[0].replace(' Airport', '')}</button>`).join('')}</div>`).join('')}`;
  },
  handbook: () => easy() ? `<h2>Handbook</h2><ul>
    <li><b>Before the change</b> the wind is from the north, hot and dry off the inland.</li><li><b>After the change</b> it swings to the south-west and the temperature can fall ten degrees or more in an hour.</li>
    <li><b>Timing.</b> See how far the change moved between two charts, then push it on at the same speed.</li><li><b>Yesterday.</b> Weather here mostly comes from the west. Towns the change crossed yesterday show what it may do in Melbourne today.</li><li><b>Rain.</b> Thick bright cloud on the satellite picture usually means rain. Check whether towns behind the change are wet.</li>
    <li><b>Fire warning.</b> Give one when it will be very hot, dry and windy, usually 38° or more with a strong northerly.</li><li><b>Boat warning.</b> Give one when winds on the bay will be strong. A hot, windy day with a sharp change usually qualifies.</li><li><b>Phone calls.</b> Ring airports and police stations to the west to find out how far the change has come since the last chart.</li><li><b>False alarms</b> cost you a little. Missed warnings cost you a lot.</li></ul>`
    : `<h2>Handbook</h2><ul><li><b>Maximum.</b> With full mixing, add about 15 to the 850 hPa temperature, then allow for warming since the flight, cloud, and an early change.</li>
    <li><b>Timing.</b> Measure the front's movement between charts with the dividers. Changes can speed up or slow down through the day, so weight the latest movement.</li>
    <li><b>Yesterday.</b> Use the 24-hour pressure change, yesterday's maxima upstream, and the rain and cooling at stations the front has crossed.</li>
    <li><b>False changes.</b> A trough can run ahead of the front. The wind shifts a little and it cools a little, but the pressure keeps falling. You are forecasting the main change, with the pressure rise behind it.</li>
    <li><b>Phone calls.</b> Airports give exact readings, including pressure, so they can expose a faulty barometer nearby. Police cover more towns, but treat their temperatures as rough.</li>
    <li><b>Marine.</b> Strong wind warning from 25 knots, gale warning from 34, for the peak mean wind on Port Phillip before midnight.</li><li><b>Fire weather.</b> Warn when the index is likely to reach 50.</li></ul>
    <h3>Fire danger meter</h3><p>Today's drought factor is <b>${day.drought}</b>.</p><div class="grid2">${[['mT', 'Temperature °C', S.meter[0]], ['mD', 'Dew point °C', S.meter[1]], ['mV', 'Wind, knots', S.meter[2]]].map(([i, l, v]) => `<label class="small" for="${i}">${l}<input id="${i}" type="number" value="${v}"></label>`).join('')}</div><p id="meter"></p>
    <h3>For testers</h3><p class="small">The atmosphere is a simplified moving model, not archived weather. Pressure falls out of highs, a southern low and the frontal trough. Winds are taken from the pressure gradient with friction. Fire danger uses the McArthur Mark 5 equations. Teleprinter lines carry station names in place of index numbers.</p>`,
  pad() {
    const f = S.fc, warn = `<label class="choice"><input type="checkbox" id="f-fire" ${f.fire ? 'checked' : ''}>Fire weather warning</label>`;
    const body = easy() ? `
      <label class="lab" for="f-max">Hottest temperature: <output id="maxout">${f.max}°</output></label><input id="f-max" type="range" min="18" max="45" value="${f.max}">
      <fieldset><legend>When will the cool change reach Melbourne?</legend><div class="row">${[...BIN_NAMES, 'Not today'].map((n, i) => `<label class="choice"><input type="radio" name="chg" id="chg${i}" value="${i}" ${f.changeBin === i ? 'checked' : ''}>${n}</label>`).join('')}</div></fieldset>
      <fieldset><legend>Rain after 10 am</legend><div class="row">${RAIN_EASY.map((n, i) => `<label class="choice"><input type="radio" name="rain" id="rain${i}" value="${i}" ${f.rain === i ? 'checked' : ''}>${n}</label>`).join('')}</div></fieldset>
      <fieldset><legend>Warnings</legend><div class="row">${warn}<label class="choice"><input type="checkbox" id="f-boat" ${f.marine ? 'checked' : ''}>Boat warning</label></div></fieldset>`
      : `<div class="grid2"><label for="f-max"><span class="lab">Maximum °C</span><input id="f-max" type="number" min="10" max="50" value="${f.max}"></label>
      <label for="f-chg"><span class="lab">Change arrives</span><select id="f-chg"><option value="">Choose</option>${Array.from({ length: 28 }, (_, i) => 10 + i / 2).map(t => `<option value="${t}" ${f.change === t ? 'selected' : ''}>${h24(t)}</option>`).join('')}<option value="none" ${f.change === null ? 'selected' : ''}>Not before midnight</option></select></label>
      <label for="f-rain"><span class="lab">Rain, 10 am to midnight</span><select id="f-rain">${RAIN.map((n, i) => `<option value="${i}" ${f.rain === i ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <label for="f-eve"><span class="lab">Temperature at 8 pm</span><input id="f-eve" type="number" min="5" max="45" value="${f.evening}"></label>
      <label for="f-mar"><span class="lab">Port Phillip</span><select id="f-mar">${['No warning', 'Strong wind warning', 'Gale warning'].map((n, i) => `<option value="${i}" ${f.marine === i ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div><div class="row">${warn}</div>`;
    return `<h2>Today's forecast</h2>${body}<p class="words" id="words"></p><button class="key" id="issue">Issue forecast</button><p class="small" id="bonus"></p>`;
  },
};
const ready = () => S.fc.change !== undefined;
function wording(f) {
  if (f.change === undefined) return 'MELBOURNE. Choose a time for the change to finish the forecast.';
  const heat = f.max >= 38 ? 'Very hot' : f.max >= 32 ? 'Hot' : f.max >= 26 ? 'Warm' : 'Mild';
  const when = f.change === null ? ' No change expected before midnight.' : ` A cooler south-westerly change ${f.change < 12 ? 'late this morning' : f.change < 15 ? 'in the early afternoon' : f.change < 18 ? 'late this afternoon' : 'this evening'}${easy() ? '' : ', near ' + hhmm(f.change)}.`;
  const rain = [' Dry.', easy() ? ' A few showers.' : ' Light rain.', easy() ? ' Rain at times.' : ' Rain at times.', ' Heavy rain at times.'][f.rain];
  return `MELBOURNE. ${heat}${f.max >= 26 ? ' with northerly winds' : ''}.${when}${rain} Maximum ${f.max}.${f.fire ? ' FIRE WEATHER WARNING CURRENT.' : ''}${f.marine ? (easy() ? ' BOAT WARNING FOR THE BAY.' : f.marine === 2 ? ' GALE WARNING, PORT PHILLIP.' : ' STRONG WIND WARNING, PORT PHILLIP.') : ''}`;
}
const bonusNow = () => S.now < 6 ? 5 : S.now < 9 ? 2 : 0;

function satellitePicture() {
  const [, w, h] = fit($('pic'), 1.2), W = 280, H = 233, o = document.createElement('canvas'); o.width = W; o.height = H; const c = o.getContext('2d'), view = [124, 154, -47, -26.5], P = project(view, W, H), U = unproject(view, W, H), t = latest() - .5;
  c.fillStyle = '#2b2b2b'; c.fillRect(0, 0, W, H); c.fillStyle = '#161616'; c.beginPath(); for (const l of MAP.land) { trace(c, l, P); c.closePath(); } c.fill();
  const im = c.getImageData(0, 0, W, H), d = im.data, r = rng(day.seed + latest());
  for (let j = 0; j < H; j++) { const bar = (r() - .5) * 9; for (let i = 0; i < W; i++) { const [lo, la] = U(i, j), [x, y] = toKm(lo, la), k = (j * W + i) * 4, v = d[k] + (238 - d[k]) * Math.pow(day.cloud(x, y, t), .85) + bar + (r() - .5) * 16; d[k] = d[k + 1] = d[k + 2] = v; } }
  c.putImageData(im, 0, 0);
  const g = $('pic').getContext('2d'); g.imageSmoothingEnabled = true; g.drawImage(o, 0, 0, w, h);
  const Q = project(view, w, h); g.strokeStyle = '#fffc'; g.lineWidth = 1; g.setLineDash([1.5, 3]); g.beginPath(); for (const l of MAP.coast) trace(g, l, Q); g.stroke();
  g.strokeStyle = '#fff7'; g.setLineDash([1, 5]); g.beginPath(); for (let q = 125; q < 155; q += 5) { const [x] = Q(q, 0); g.moveTo(x, 0); g.lineTo(x, h); } for (let q = -45; q < -26; q += 5) { const [, y] = Q(0, q); g.moveTo(0, y); g.lineTo(w, y); } g.stroke(); g.setLineDash([]);
  g.fillStyle = '#000'; g.fillRect(0, h - 22, w, 22); g.fillStyle = '#fff'; g.font = '14px "Courier Prime",monospace'; g.textAlign = 'left'; g.fillText(`GMS IR  ${h24(t)} EST  ${String(day.date).padStart(2, '0')} JAN ${day.year}`, 8, h - 7);
  const [mx, my] = Q(144.97, -37.81); g.strokeStyle = '#ffc64a'; g.lineWidth = 2; g.strokeRect(mx - 5, my - 5, 10, 10);
}
function radarScope() {
  const [c, w, h] = fit($('scope'), 1.15), R = Math.min(w, h) / 2 - 8, cx = w / 2, cy = h / 2, t = latest() + .5, km = 250;
  c.fillStyle = '#22383c'; c.fillRect(0, 0, w, h); c.save(); c.beginPath(); c.arc(cx, cy, R, 0, 7); c.fillStyle = '#062116'; c.fill(); c.clip();
  const s = 5; for (let y = -R; y < R; y += s) for (let x = -R; x < R; x += s) { if (x * x + y * y > R * R) continue; const v = day.rainRate(x / R * km, -y / R * km, t); if (v > .15) { c.fillStyle = v > 3 ? '#e6ffe9' : v > 1 ? '#7be39f' : '#2d8f57'; c.fillRect(cx + x, cy + y, s - 1, s - 1); } }
  const k = R / km; c.strokeStyle = '#5da77b'; c.lineWidth = 1; c.beginPath(); for (const l of MAP.coast) l.forEach(([lo, la], i) => { const [x, y] = toKm(lo, la); i ? c.lineTo(cx + x * k, cy - y * k) : c.moveTo(cx + x * k, cy - y * k); }); c.stroke();
  c.strokeStyle = '#357a55'; for (const q of [.2, .4, .6, .8, 1]) { c.beginPath(); c.arc(cx, cy, R * q, 0, 7); c.stroke(); } c.beginPath(); c.moveTo(cx - R, cy); c.lineTo(cx + R, cy); c.moveTo(cx, cy - R); c.lineTo(cx, cy + R); c.stroke();
  c.fillStyle = '#c9ffd9'; c.font = '14px "Courier Prime",monospace'; c.textAlign = 'left'; c.fillText(h24(t) + ' EST', cx + 6, cy + R - 10); c.restore();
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
  $('clock').textContent = hhmm(S.now); $('date').textContent = `${day.date} January ${day.year}`;
  const next = BULLETINS.find(b => S.now < b + ARRIVE - .001), mins = Math.round((DEADLINE - S.now) * 60);
  $('due').textContent = `Forecast due in ${Math.floor(mins / 60) ? Math.floor(mins / 60) + ' h ' : ''}${mins % 60} min. Shift ${S.seed}, ${S.mode}.`;
  $('wait').disabled = !next; $('wait').textContent = next ? `Wait for ${hhmm(next)} reports` : 'All reports are in';
  $('coach').innerHTML = coach();
  $('times').innerHTML = [0, ...BULLETINS].map(b => `<button data-chart="${b}" ${pressed(S.chart === b)} ${b && !arrived().includes(b) ? 'disabled' : ''}>${b ? hhmm(b).replace(':00', '') : 'Midnight'}</button>`).join('') + `<button data-zoom ${pressed(S.zoom)}>Victoria close-up</button>`;
  $('before').innerHTML = '<span>Yesterday</span>' + PAST.map(b => `<button data-chart="${b}" ${pressed(S.chart === b)}>${hhmm(b).replace(':00', '')}</button>`).join('');
  $('tools').innerHTML = `<button data-tool="front" ${pressed(S.tool === 'front')}>Draw change</button>` + (easy() ? '' : `<button data-tool="iso" ${pressed(S.tool === 'iso')}>Draw isobar</button><button data-iso="-4" aria-label="Lower isobar value">&minus;</button><output>${S.iso} hPa</output><button data-iso="4" aria-label="Higher isobar value">+</button><button data-tool="ruler" ${pressed(S.tool === 'ruler')}>Dividers</button>`) + `<button data-undo ${(S.marks[S.chart] || []).length ? '' : 'disabled'}>Undo</button>`;
  const mv = easy() && movement();
  if (mv && S.chart === mv.to) { if (!$('ahead')) $('slide').innerHTML = '<label for="ahead"><span>Push the change forward: <output id="aheadout"></output></span><input id="ahead" type="range" min="0" max="24" step="0.5"></label>'; $('ahead').value = S.ahead; $('aheadout').textContent = hhmm(mv.to + S.ahead) + (mv.to + S.ahead >= 24 ? ' tomorrow' : ''); }
  else $('slide').innerHTML = '';
  $('things').innerHTML = THINGS.map(([k, n]) => `<button data-thing="${k}" ${pressed(S.panel === k)} class="${k === 'pad' ? 'issue ' : ''}${['printer', 'satellite', 'radar'].includes(k) && (S.seen[k] || 0) < latest() ? 'new' : ''}"><svg viewBox="0 0 80 52" aria-hidden="true">${ART[k]}</svg>${n}</button>`).join('');
  drawChart();
}
function show(name) { S.screen = name; for (const i of ['title', 'desk', 'result']) $(i).hidden = i !== name; cancelAnimationFrame(anim); }
function open(k) { S.panel = k; S.seen[k] = latest(); renderDesk(); renderPanel(); }
function advance(to) { const before = latest(); S.now = Math.min(DEADLINE, to); if (latest() !== before) { S.chart = latest(); S.ahead = 0; S.usedAhead = false; S.ruler = null; if (S.panel !== 'phone' && S.panel !== 'pad') S.seen[S.panel] = latest(); } }
function start(mode, seed) {
  S = { screen: 'desk', mode, seed, now: 3.75, chart: 3, marks: {}, tool: 'front', iso: 1008, zoom: false, calls: [], panel: 'printer', seen: { printer: 3 }, ahead: 0, meter: [35, 8, 20], fc: { max: 28, change: undefined, changeBin: -1, rain: 0, evening: 22, fire: false, marine: 0 } };
  day = makeDay(seed, mode); show('desk'); renderDesk(); renderPanel(); scrollTo(0, 0);
}

$('go-easy').onclick = () => start('easy', seedIn()); $('go-serious').onclick = () => start('serious', seedIn());
const seedIn = () => parseInt($('seed').value, 10) || 1 + Math.floor(Math.random() * 99999);
$('quit').onclick = () => { $('seed').value = ''; show('title'); };
$('wait').onclick = () => { advance(BULLETINS.find(b => S.now < b + ARRIVE - .001) + ARRIVE); renderDesk(); renderPanel(); };
$('desk').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.disabled) return; const d = b.dataset;
  if (d.chart) { S.chart = +d.chart; S.ruler = null; S.ahead = 0; renderDesk(); }
  else if ('zoom' in d) { S.zoom = !S.zoom; renderDesk(); }
  else if (d.tool) { S.tool = d.tool; S.ruler = null; renderDesk(); }
  else if (d.iso) { S.iso = clamp(S.iso + +d.iso, 976, 1044); S.tool = 'iso'; renderDesk(); }
  else if ('undo' in d) { S.marks[S.chart].pop(); S.ahead = 0; renderDesk(); }
  else if (d.thing) { open(d.thing); if (innerWidth <= 860) $('panel').scrollIntoView({ block: 'nearest', behavior: still ? 'auto' : 'smooth' }); }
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
  else if (i === 'f-eve') f.evening = +v; else if (i === 'f-mar') f.marine = +v; else if (i === 'f-fire') f.fire = e.target.checked; else if (i === 'f-boat') f.marine = e.target.checked ? 1 : 0;
  padNote();
});

// ---------- The day plays out ----------
function issue() {
  const mark = scoreForecast(day, S.fc), t = day.truth, fire = t.fire >= 50, sea = marineClass(t.bay) > 0; S.bonus = bonusNow(); S.total = mark.total + S.bonus; S.lead = S.bonus;
  const missed = (fire && !S.fc.fire) + (sea && !S.fc.marine), wolf = (!fire && S.fc.fire) + (!sea && S.fc.marine > 0);
  S.trustWas = career.trust; career.trust = Math.round(clamp(career.trust + (mark.total - 55) / 5 - 7 * missed - 3 * wolf, 0, 100)); career.shifts++; saveCareer(); S.trust = career.trust;
  S.issued = S.now; showResult(true);
}
function chartFeedback() {
  const out = [];
  for (const b of [...PAST, ...BULLETINS]) { const f = (S.marks[b] || []).find(m => m.k === 'front'); if (!f) continue; const e = []; for (let la = -42; la <= -33; la += .5) { const lo = lonAt(f.pts, la); if (lo !== null) e.push(Math.abs(toKm(lo, la)[0] - day.lineX(toKm(lo, la)[1], b))); } if (e.length) out.push(`${b < 0 ? 'On yesterday\'s chart, your' : 'Your'} ${hhmm(b)} front was ${Math.round(e.reduce((x, y) => x + y) / e.length / 5) * 5} km out on average.`); }
  const iso = Object.entries(S.marks).flatMap(([b, l]) => l.filter(m => m.k === 'iso').flatMap(m => m.pts.map(q => Math.abs(day.pressure(...toKm(...q), +b) - m.v)))); if (iso.length) out.push(`Your isobars were within ${(iso.reduce((x, y) => x + y) / iso.length).toFixed(1)} hPa on average.`);
  return out;
}
function story() {
  const t = day.truth, p = day.passage, out = [];
  const early = (day.X(6) - day.X(3)) / 3, late = (day.X(Math.min(p, 22)) - day.X(Math.min(p, 22) - 2)) / 2;
  if (p < 24) { const r = late / early; out.push(r > 1.15 ? `The change sped up through the day, from about ${Math.round(early)} to ${Math.round(late)} km/h. Steady movement from the early charts would have made you late.` : r < .87 ? `The change slowed through the day, from about ${Math.round(early)} to ${Math.round(late)} km/h. Steady movement from the early charts would have made you early.` : `The change moved steadily at about ${Math.round(late)} km/h, so its movement on the early charts was a good guide.`); }
  else out.push('The change was too far west to arrive before midnight, and it stayed that way.');
  if (p < 15) out.push('It arrived before the hottest part of the day, which cut the maximum short.');
  if (day.trough) out.push('A weaker trough ran ahead of the main front. Its small wind shift was a decoy: the pressure kept falling behind it.');
  if (day.badBarometer) out.push(`The barometer at ${town(day.badBarometer)} was reading wrong all morning.`);
  return [...out, ...chartFeedback()];
}
function showResult(play) {
  const f = S.fc, t = day.truth, mark = scoreForecast(day, f), base = scoreForecast(day, persistence(day)).total, gui = scoreForecast(day, day.guidance).total, sea = marineClass(t.bay), fire = t.fire >= 50;
  const when = v => v === null ? 'None by midnight' : hhmm(v), rn = easy() ? v => RAIN_EASY[Math.min(2, v)] : v => RAIN[v];
  const said = { max: f.max + '°', change: easy() ? (f.change === null ? 'Not today' : BIN_NAMES[f.changeBin]) : when(f.change), rain: rn(f.rain), evening: f.evening + '°', fire: f.fire ? 'Warned' : 'None', marine: ['None', easy() ? 'Warned' : 'Strong wind', 'Gale'][f.marine] };
  const was = { max: Math.round(t.max) + '°', change: when(t.change), rain: rn(rainClass(t.rain)) + (easy() ? '' : ` (${t.rain.toFixed(1)} mm)`), evening: Math.round(t.evening) + '°', fire: easy() ? (fire ? 'Needed' : 'Not needed') : `Index ${Math.round(t.fire)}`, marine: easy() ? (sea ? 'Needed' : 'Not needed') : `${Math.round(t.bay)} knots` };
  const names = { max: 'Maximum', change: 'Change', rain: 'Rain', evening: '8 pm', fire: 'Fire warning', marine: easy() ? 'Boat warning' : 'Marine warning' };
  const tot = mark.total, dt = f.change !== null && t.change !== null ? Math.abs(f.change - t.change) : 9;
  const head = fire && !f.fire ? 'No fire warning on a day that needed one' : f.change === null && t.change !== null ? 'Surprise change catches Melbourne out' : f.change !== null && t.change === null ? 'City waits all day for a change that never came' : tot >= 85 ? 'Forecaster calls it to a tee' : dt < 1 && tot > 60 ? 'Change arrives right on cue' : tot >= 60 ? 'Bureau mostly right on the change' : tot >= 40 ? 'Forecast only half the story' : 'Weather bureau red-faced';
  const bars = [['You', tot, 1], ['Same as yesterday', base], ...(easy() ? [] : [['Computer', gui]])];
  show('result');
  $('result').innerHTML = `<div><section class="sheet"><div class="news"><span>The Southern Courier</span><span>${day.date + 1} January ${day.year}</span></div><h1>${head}</h1><p>The forecast, issued at ${hhmm(S.issued)}: ${wording(f)}</p>
    <canvas id="replay" aria-label="Replay of the day's weather map"></canvas><canvas id="graph" aria-label="Melbourne's temperature through the day"></canvas><div class="row"><button id="again">Replay the day</button></div></section></div>
    <div><section class="sheet"><p class="score">${S.total}<small> points</small></p>${S.bonus ? `<p>${tot} out of 100, plus ${S.bonus} for issuing early.</p>` : `<p>Out of 100.</p>`}<div class="vs">${bars.map(([n, v, me]) => `<span>${n}</span><i class="${me ? 'me' : ''}" style="width:${Math.max(2, v)}%"></i><b>${v}</b>`).join('')}</div>
    <p>${tot > base ? `You beat a "same as yesterday" guess by ${tot - base}.` : tot === base ? 'A "same as yesterday" guess would have done just as well.' : 'Guessing "same as yesterday" would have scored more today.'}${easy() ? '' : tot > gui ? ' You also beat the computer.' : ' The computer did at least as well.'}</p>
    <table class="marks"><tr><th></th><th>You said</th><th>It was</th><th>Points</th></tr>${mark.rows.map(r => `<tr><th>${names[r.key]}</th><td>${said[r.key]}</td><td>${was[r.key]}</td><td>${r.got} / ${r.of}</td></tr>`).join('')}</table></section>
    <section class="sheet"><h2>What Bev says</h2><p>${story().join(' ')}</p><p>Public trust is ${S.trust} out of 100, ${S.trust > S.trustWas ? 'up from' : S.trust < S.trustWas ? 'down from' : 'still'} ${S.trustWas}.</p><div class="row"><button class="key" id="next">Next shift</button><button id="retry">Try this day again</button><button id="home">Change mode</button></div><p class="small">This was shift ${S.seed} in ${S.mode} mode. Use that number to play or share the same day.</p></section></div>`;
  $('next').onclick = () => start(S.mode, 1 + Math.floor(Math.random() * 99999)); $('retry').onclick = () => start(S.mode, S.seed); $('home').onclick = () => { $('seed').value = ''; show('title'); };
  $('again').onclick = () => run(); play && !still ? run() : frame(24); scrollTo(0, 0);
}
let shown = 24;
function run() { cancelAnimationFrame(anim); const t0 = performance.now(); const go = n => { const t = Math.min(24, 9 + (n - t0) / 9000 * 15); frame(t); if (t < 24) anim = requestAnimationFrame(go); }; anim = requestAnimationFrame(go); }
function frame(t) {
  shown = t; if (!$('replay')) return;
  { const [c, w, h] = fit($('replay'), 1.45), view = [131, 152.5, -43.5, -31.7], P = baseMap(c, w, h, view); isobars(c, w, h, view, t, '#a9c1c5'); frontLine(c, trueFront(t, view), P);
    for (const s of STATIONS) if (s.rank === 1 || w > 480) { const [x, y] = toKm(s.lon, s.lat), q = day.weather(x, y, t, s.sea); easyPlot(c, { ...s, ...q }, P, view, w); }
    c.font = '800 24px "Barlow Semi Condensed",sans-serif'; c.textAlign = 'left'; halo(c, hhmm(t), 12, h - 14, INK, 5); }
  { const [c, w, h] = fit($('graph'), 2.7), X = q => 34 + q / 24 * (w - 44), hi = Math.max(day.truth.max, S.fc.max) + 3, lo = 10, Y = v => h - 24 - (v - lo) / (hi - lo) * (h - 36);
    c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.font = '600 13px "Barlow Semi Condensed",sans-serif'; c.lineWidth = 1;
    for (let v = 10; v <= hi; v += 10) { c.strokeStyle = '#d3e0e2'; c.beginPath(); c.moveTo(34, Y(v)); c.lineTo(w - 10, Y(v)); c.stroke(); c.fillStyle = INK; c.textAlign = 'right'; c.fillText(v + '°', 29, Y(v) + 4); }
    c.textAlign = 'center'; for (const q of [0, 6, 12, 18]) c.fillText(['Midnight', '6 am', 'Noon', '6 pm'][q / 6], Math.max(56, X(q)), h - 6);
    c.setLineDash([5, 4]); c.strokeStyle = BLUE; c.lineWidth = 1.6; c.beginPath(); c.moveTo(34, Y(S.fc.max)); c.lineTo(w - 10, Y(S.fc.max));
    if (S.fc.change !== null && !easy()) { c.moveTo(X(S.fc.change), 8); c.lineTo(X(S.fc.change), h - 24); } c.stroke(); c.setLineDash([]);
    if (S.fc.change !== null && easy()) { const [a, b] = EASY_BINS[S.fc.changeBin]; c.fillStyle = '#1c4fa822'; c.fillRect(X(a), 8, X(b) - X(a), h - 32); }
    c.textAlign = 'left'; halo(c, 'Your forecast', 40, Y(S.fc.max) - 5, BLUE);
    c.strokeStyle = RED; c.lineWidth = 2.6; c.beginPath(); day.trace.filter(q => q.t <= t).forEach((q, i) => i ? c.lineTo(X(q.t), Y(q.T)) : c.moveTo(X(q.t), Y(q.T))); c.stroke(); }
}
let wide = innerWidth;
addEventListener('resize', () => { if (innerWidth === wide) return; wide = innerWidth; redraw(); });
function redraw() { if (S.screen === 'desk') { renderDesk(); renderPanel(); } else if (S.screen === 'result') frame(shown); }
document.fonts?.ready.then(redraw);

// Keep a shift going when a new version of the page loads.
const hot = window.claude?.hot;
hot?.snapshot(() => ({ ...S, noChange: S.fc?.change === null }));
const boot = d => { if (!d?.mode || !d.fc) return; S = d; S.fc.change = d.noChange ? null : S.fc.change ?? undefined; day = makeDay(S.seed, S.mode); if (S.screen === 'result') showResult(false); else if (S.screen === 'desk') { show('desk'); renderDesk(); renderPanel(); } };
hot?.ready ? hot.ready(boot) : boot(hot?.data);
}
