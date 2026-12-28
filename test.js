/* Prüfungen für den Rechenkern: node test.js */
require('./engine.js');
const E = globalThis.Engine, assert = require('assert');
// `node test.js 2/4` rechnet nur jede vierte Prüfung ab der zweiten, so lassen sich Teile gleichzeitig starten
const [part, parts] = (process.argv[2] || '1/1').split('/').map(Number);
let n = 0, seen = 0; const test = (name, f) => { if (seen++ % parts !== part - 1) return; f(); n++; console.log('ok  ' + name); };
const near = (a, b, t = 0.2) => assert(Math.abs(a - b) <= t, `${a} statt ${b}`);
const mk = (segs, ops = [], rules = {}, preset = 'de') => ({ name: 'T', segs: E.normalize(segs), ops, rules: { ...E.PRESETS[preset], roofType: 'none', preset, ...rules } });
const win = (id, o, x, y, w, h, sill) => ({ id, kind: 'window', o, x, y, w, h, sill });

// Rasterlinien außerhalb der Öffnungsrahmen, die auf keinem Stiel liegen, mit der Breite der Lücke
function open_(d, m) {
  const out = new Map(), { t, cc } = m.rules;
  for (const w of d.walls) if (w.pieces.length) for (let k = 1; k * cc < w.len; k++) {
    const g = k * cc, st = w.pieces.filter(p => p.role === 'Stiel');
    if (w.good.some(o => Math.abs(E.opPos(o) - w.a0 - g) < o.w / 2 + 2 * t) || st.some(p => p.s0 <= g + 0.1 && p.s1 >= g - 0.1)) continue;
    out.set(w.id + ' ' + g, Math.min(...st.filter(p => p.s0 > g).map(p => p.s0)) - Math.max(...st.filter(p => p.s1 < g).map(p => p.s1)));
  }
  return out;
}
function sound(m) {
  const d = E.derive(m), b = d.pieces.filter(p => p.box);
  for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) {
    const p = b[i].box, q = b[j].box;
    if ([0, 1, 2].every(k => Math.min(p[k + 3], q[k + 3]) - Math.max(p[k], q[k]) > 0.11))
      assert.fail(`Überschneidung ${b[i].wall} ${b[i].role} ${p.map(Math.round)} / ${b[j].wall} ${b[j].role} ${q.map(Math.round)}`);
  }
  for (const w of d.walls) for (const p of w.pieces) {
    assert(p.s0 >= -0.1 && p.s1 <= w.len + 0.1 && p.z0 >= -0.1 && p.z1 <= m.rules.height + 0.1 && p.d1 <= w.depth + 0.1, `${p.role} ragt aus ${w.id}`);
    assert(p.len > 0 && p.s1 > p.s0 && p.z1 > p.z0, 'leeres Teil ' + p.role);
    const e = [p.s1 - p.s0, p.z1 - p.z0, p.d1 - p.d0].sort((a, c) => a - c), f = [...p.sec, p.len].sort((a, c) => a - c);
    e.forEach((v, i) => near(v, f[i], 0.15));   // gezeichnetes Holz = Holz in der Liste
  }
  // Jede Rasterlinie (Plattenfuge) außerhalb der Öffnungsrahmen liegt auf einem durchgehenden Stiel.
  // Einzige Ausnahme: Die Lücke zwischen den Nachbarn ist schmaler als ein Holz.
  // Geglättet darf keine Rasterlinie frei werden, die ohne Glätten auf Holz liegt.
  const free0 = open_(m.rules.cut ? E.derive({ ...m, rules: { ...m.rules, cut: 0 } }) : d, m);
  for (const [k, gap] of free0) assert(gap < m.rules.t, `Rasterlinie ${k} ohne Stiel, Lücke ${gap}`);
  if (m.rules.cut) for (const [k, gap] of open_(d, m)) assert(free0.has(k), `Rasterlinie ${k} erst durch Glätten ohne Stiel, Lücke ${gap}`);
  const all = d.pieces.reduce((a, p) => a + p.len, 0);
  near(d.cuts.reduce((a, g) => a + g.n * g.len, 0), all, 1);
  near(d.buy.net + d.buy.tooLong.reduce((a, p) => a + p.len, 0), all, 1);
  near(d.buy.bought, d.buy.net + d.buy.kerf + d.buy.waste, 1);
  for (const q of d.buy.bars) assert(q.waste >= -0.1 && q.used <= q.stock + 0.1);
  assert.strictEqual(d.buy.bars.reduce((a, q) => a + q.cuts.length, 0) + d.buy.tooLong.length, d.pieces.length);
  return d;
}

test('Maße aus dem Video: Stiel 2608,2 / Sturzstiel 2241 / Brüstung 1828,8', () => {
  const d = sound(mk([{ x1: 0, y1: 0, x2: 6000, y2: 0 }], [win('a', 'h', 3000, 0, 1828.8, 1524, 762)], { t: 45, extDepth: 140, cc: 406.4, height: 2743.2 }));
  const len = r => [...new Set(d.pieces.filter(p => p.role === r).map(p => p.len))];
  assert.deepStrictEqual(len('Stiel'), [2608.2]); assert.deepStrictEqual(len('Sturzstiel'), [2241]); assert.deepStrictEqual(len('Brüstungsriegel'), [1828.8]);
});
test('Einfacher Raum: 4 Wände, Ecken ohne Überschneidung', () => {
  const d = sound(mk(E.roomSegs(0, 0, 5000, 4000)));
  assert.strictEqual(d.walls.length, 4); assert(d.walls.every(w => w.cls === 'ext'));
  near(d.walls.find(w => w.o === 'h').len, 5160); near(d.walls.find(w => w.o === 'v').len, 3840);
  near(d.rooms[0].area, 4.84 * 3.84, 0.001); near(d.q.slabArea, 5.16 * 4.16, 0.001);
});
test('Zwei Räume teilen sich genau eine Innenwand', () => {
  const d = sound(mk([...E.roomSegs(0, 0, 4000, 4000), ...E.roomSegs(4000, 0, 7000, 4000)]));
  assert.strictEqual(d.rooms.length, 2); assert.strictEqual(d.walls.filter(w => w.cls === 'int').length, 1); assert.strictEqual(d.walls.length, 5);
});
test('Versetzte Räume, L-Form, Kreuzung', () => {
  sound(mk([...E.roomSegs(0, 0, 4000, 4000), ...E.roomSegs(4000, 1500, 8000, 6000)]));
  sound(mk([...E.roomSegs(0, 0, 8000, 4000), ...E.roomSegs(0, 4000, 4000, 8000)]));
  const d = sound(mk([...E.roomSegs(0, 0, 8000, 8000), { x1: 4000, y1: 0, x2: 4000, y2: 8000 }, { x1: 0, y1: 4000, x2: 8000, y2: 4000 }]));
  assert.strictEqual(d.rooms.length, 4);
});
test('Zu dicht liegende Wände werden gemeldet', () => {
  assert(E.derive(mk([...E.roomSegs(0, 0, 4000, 4000), ...E.roomSegs(4100, 0, 8000, 4000)])).issues.some(i => /ineinander/.test(i.text)));
});
test('Tür unterbricht die Schwelle', () => {
  const m = mk(E.roomSegs(0, 0, 5000, 4000), [{ id: 'd', kind: 'door', o: 'h', x: 2500, y: 0, w: 1000, h: 2100, sill: 0 }]), d = sound(m);
  const w = d.walls.find(w => w.good.length);
  assert.strictEqual(w.pieces.filter(p => p.role === 'Schwelle').length, 2);
  assert(!w.pieces.some(p => p.s0 < 3000 - w.a0 - 1 && p.s1 > 2000 - w.a0 + 1 && p.z0 < 2100 - 1));
});
test('Unmögliche Öffnungen werden gemeldet, nicht gebaut', () => {
  const d = sound(mk(E.roomSegs(0, 0, 5000, 4000), [win('a', 'h', 300, 0, 1000, 1000, 900), win('b', 'h', 2500, 0, 1000, 1700, 900), win('c', 'h', 2500, 999, 900, 900, 900)]));
  assert.strictEqual(d.issues.length, 3); assert(!d.pieces.some(p => p.role === 'Sturz'));
});
test('Lange Wand: Rähm gestoßen und Stöße versetzt', () => {
  const d = sound(mk([{ x1: 0, y1: 0, x2: 14000, y2: 0 }]));
  const j = z => d.pieces.filter(p => p.role === 'Rähm' && p.z0 === z).map(p => p.s1).filter(s => s < 13999);
  const a = j(2480), b = j(2540); assert(a.length && b.length); for (const x of a) for (const y of b) assert(Math.abs(x - y) > 600, `${a} / ${b}`);
});
test('Wand verschieben nimmt Nachbarn und Fenster mit', () => {
  const m = E.example(), k = E.moveLine(m, 'v', 10000, 0, 7000, 11000), d = sound(k);
  near(Math.max(...k.segs.map(s => s.x2)), 11000); assert.strictEqual(d.issues.length, 0); assert.strictEqual(d.rooms.length, 4);
});
test('Beispielhaus in allen Vorgaben fehlerfrei', () => {
  for (const p in E.PRESETS) {
    const m = E.example(); m.rules = { ...E.PRESETS[p], preset: p }; const d = sound(m);
    console.log(`    ${p}: ${d.pieces.length} Teile, ${d.walls.length} Wände, Verschnitt ${(d.buy.waste / d.buy.bought * 100).toFixed(1)} %`, d.issues.map(i => i.text));
    assert.strictEqual(d.walls.flatMap(w => w.good).length, 11);
  }
});
test('Zufallsgrundrisse: 300 Häuser ohne Überschneidung', () => {
  let s = 7; const rnd = (a, b) => { s = (s * 16807) % 2147483647; return a + Math.floor(s / 2147483647 * (b - a + 1)); };
  for (let i = 0; i < 300; i++) {
    let segs = [];
    for (let k = rnd(1, 4); k--;) { const x = rnd(0, 12) * 500, y = rnd(0, 12) * 500; segs.push(...E.roomSegs(x, y, x + rnd(3, 14) * 500, y + rnd(3, 14) * 500)); }
    const p = ['de', 'nord', 'us'][i % 3], m = mk(segs, [], {}, p), d0 = E.derive(m);
    d0.walls.forEach((w, j) => { const c = rnd(w.n0, w.n1), door = j % 2; m.ops.push({ id: 'o' + j, kind: door ? 'door' : 'window', o: w.o, x: w.o === 'h' ? c : w.c, y: w.o === 'h' ? w.c : c, w: rnd(4, 24) * 100, h: door ? 2000 : rnd(4, 12) * 100, sill: door ? 0 : 900 }); });
    sound(m);
  }
});
test('Zufallsgrundrisse mit Schnittmaß 1, 5 und 10 mm bleiben überschneidungsfrei', () => {
  let s = 11; const rnd = (a, b) => { s = (s * 16807) % 2147483647; return a + Math.floor(s / 2147483647 * (b - a + 1)); };
  for (let i = 0; i < 200; i++) {
    let segs = []; for (let k = rnd(1, 3); k--;) { const x = rnd(0, 16) * 370, y = rnd(0, 16) * 370; segs.push(...E.roomSegs(x, y, x + rnd(4, 20) * 370, y + rnd(4, 20) * 370)); }
    const m = mk(segs, [], { cut: [1, 5, 10][i % 3] }, ['de', 'nord', 'us'][(i / 3 | 0) % 3]);
    E.derive(m).walls.forEach((w, j) => { const c = rnd(w.n0, w.n1); m.ops.push({ id: 'o' + j, kind: j % 2 ? 'door' : 'window', o: w.o, x: w.o === 'h' ? c : w.c, y: w.o === 'h' ? w.c : c, w: rnd(4, 24) * 100, h: j % 2 ? 2000 : 900, sill: j % 2 ? 0 : 900 }); });
    sound(m);
  }
});
// Eckpunkte eines Dachholzes in Weltkoordinaten
const corners = p => { const { c, dir, ang, size: [l, w, h] } = p.roof, C = Math.cos(ang), S = Math.sin(ang), o = [];
  for (const i of [-1, 1]) for (const j of [-1, 1]) for (const k of [-1, 1]) o.push([c[0] + dir[0] * (C * l * i - S * h * k) / 2 - dir[1] * w * j / 2, c[1] + dir[1] * (C * l * i - S * h * k) / 2 + dir[0] * w * j / 2, c[2] + (S * l * i + C * h * k) / 2]); return o; };
test('Dachformen: Sparren liegen in der Dachfläche und auf der Wand auf', () => {
  for (const roofType of ['sattel', 'walm', 'pult', 'flach']) for (const o of [{}, { ridgeDir: 'y' }, { eave: 'N' }, { eave: 'O' }, { eave: 'W' }]) for (const cut of [0, 1, 10]) for (const size of [[10000, 7000], [6000, 9000], [7000, 7000], [14000, 13000]]) {
    const m = mk(E.roomSegs(0, 0, ...size), [], { roofType, pitch: roofType === 'pult' ? 10 : 35, cut, ...o }), d = sound(m), R = m.rules, F = d.foot, tan = Math.tan(roofType === 'flach' ? 0 : R.pitch * Math.PI / 180);
    const rs = d.pieces.filter(p => p.roof), X = F[2] - F[0], Y = F[3] - F[1]; assert(rs.length > 10);
    const low = (x, y) => { const e = { N: y - F[1], S: F[3] - y, W: x - F[0], O: F[2] - x };   // Unterkante der Dachfläche
      if (roofType === 'pult') return R.height + e[R.eave] * tan; if (roofType === 'flach') return R.height;
      if (roofType === 'walm') return R.height + Math.min(...Object.values(e)) * tan;
      const ax = R.ridgeDir === 'auto' ? X >= Y : R.ridgeDir === 'x'; return R.height + (ax ? Math.min(e.N, e.S) : Math.min(e.W, e.O)) * tan; };
    const up = R.rafterH / Math.cos(roofType === 'flach' ? 0 : R.pitch * Math.PI / 180);
    for (const p of rs) {
      assert(p.len > 0 && p.roof.c.every(Number.isFinite), roofType + ' ' + p.role);
      if (['Sparren', 'Schifter', 'Dachbalken'].includes(p.role)) { const [x, y, z] = p.roof.c; near(z, low(x, y) + up / 2, 1); assert(p.len >= p.roof.size[0] - 0.2); }
      // Nichts ragt oben aus der Dachfläche (First und Grat: höchstens Kantenbreite)
      for (const [x, y, z] of corners(p)) assert(z <= low(x, y) + up + (/Sparren|Schifter|Dachbalken/.test(p.role) ? 1 : R.t), `${roofType} ${p.role} ragt ${Math.round(z - low(x, y) - up)} mm heraus`);
      if (cut && ['Sparren', 'Schifter', 'Dachbalken', 'Gratsparren', 'Kehlbalken'].includes(p.role)) near(p.len % cut === 0 ? 0 : 1, 0);
    }
    assert(d.roofInfo.overhang >= 0 && Math.abs(d.roofInfo.overhang - R.overhang) <= cut + 0.1);
  }
});
test('Gestoßene Sparren liegen auf jeder Dachseite auf einer Mittelpfette', () => {
  for (const roofType of ['sattel', 'walm', 'pult', 'flach']) for (const cut of [0, 1, 10]) for (const size of [[10000, 7000], [7000, 10000]]) {
    const m = mk(E.roomSegs(0, 0, ...size), [], { roofType, cut, pitch: roofType === 'pult' ? 10 : 35, stock: [3000] }), d = E.derive(m), R = m.rules;
    const at = p => p.roof, purl = d.pieces.filter(p => p.role === 'Mittelpfette').map(at), rs = d.pieces.filter(p => /^(Sparren|Dachbalken)$/.test(p.role)).map(at);
    assert(purl.length); let joints = 0;
    for (const p of rs) {   // oberes Ende, an dem ein weiteres Stück derselben Flucht anschließt
      const e = [0, 1].map(k => p.c[k] + p.dir[k] * Math.cos(p.ang) * p.size[0] / 2), z = p.c[2] + Math.sin(p.ang) * p.size[0] / 2;
      if (!rs.some(q => q !== p && q.dir[0] === p.dir[0] && q.dir[1] === p.dir[1] && [0, 1].every(k => Math.abs(q.c[k] - q.dir[k] * Math.cos(q.ang) * q.size[0] / 2 - e[k]) < 1) && Math.abs(q.c[2] - Math.sin(q.ang) * q.size[0] / 2 - z) < 1)) continue;
      joints++;
      const f = [0, 1].map(k => e[k] + p.dir[k] * Math.sin(p.ang) * R.rafterH / 2);   // Unterkante am Stoß
      assert(d.walls.some(w => { const r = E.wallRect(w); return roofType === 'flach' && f[0] > r[0] && f[0] < r[2] && f[1] > r[1] && f[1] < r[3]; }) || purl.some(q => Math.abs((f[0] - q.c[0]) * q.dir[0] + (f[1] - q.c[1]) * q.dir[1]) <= q.size[0] / 2 + 1 && Math.abs((f[0] - q.c[0]) * q.dir[1] - (f[1] - q.c[1]) * q.dir[0]) <= R.t / 2 + 1), `${roofType}: Stoß bei ${f.map(Math.round)} ohne Pfette`);
    }
    assert(joints > 0);
  }
});
test('Optimierung: weniger krumme Längen, kleine Änderungen, Öffnungen nie kleiner', () => {
  for (const p in E.PRESETS) for (const roofType in E.ROOFS) for (const step of [1, 5, 10]) {
    const m = E.example(); m.rules = { ...E.PRESETS[p], preset: p, roofType, pitch: roofType === 'pult' ? 10 : 35 };
    const t0 = Date.now(), r = E.optimize(m, step), d = sound(r.model), ms = Date.now() - t0;
    if (roofType === 'sattel' || (p === 'de' && step === 1)) console.log(`    ${p} ${roofType} auf ${step} mm: ${r.before} → ${r.after} von ${r.n}, Positionen ${r.posBefore} → ${r.posAfter}, ${ms} ms; Rest: ${r.left.join(', ')}`);
    assert(r.after <= r.before); assert.strictEqual(d.walls.flatMap(w => w.good).length, 11); assert(Math.abs(r.model.rules.height - m.rules.height) <= step + 0.1);
    for (const o of m.ops) { const n = r.model.ops.find(q => q.id === o.id); assert(n.w >= o.w && n.h >= o.h && n.w - o.w <= step + 0.1 && n.h - o.h <= step + 0.1); assert(Math.hypot(n.x - o.x, n.y - o.y) <= 4 * step + 1, `${p} ${step}: ${n.x - o.x} ${n.y - o.y}`); }
  }
});
test('Türanschlag: Richtung, Band und DIN-Seite, auch nach Speichern', () => {
  const w = { o: 'h', c: 0, depth: 100 }, v = { ...w, o: 'v' }, p = (o, hinge, side) => ({ o, x: o === 'h' ? 1000 : 0, y: o === 'h' ? 0 : 1000, w: 900, hinge, side });
  assert.deepStrictEqual(E.doorLeaf(w, p('h', 0, 0)).tip, [550, -950]); assert.deepStrictEqual(E.doorLeaf(v, p('v', 1, 1)).tip, [950, 1450]);
  // Tür geht nach Süden auf: Blick nach Norden, Westen ist links
  assert.strictEqual(E.doorLeaf(w, p('h', 0, 1)).din, 'links'); assert.strictEqual(E.doorLeaf(w, p('h', 1, 1)).din, 'rechts'); assert.strictEqual(E.doorLeaf(w, p('h', 0, 0)).din, 'rechts');
  // geht nach Osten auf: Blick nach Westen, Süden ist links
  assert.strictEqual(E.doorLeaf(v, p('v', 1, 1)).din, 'links'); assert.strictEqual(E.doorLeaf(v, p('v', 0, 0)).din, 'links');
  const m = E.example(); Object.assign(m.ops[0], { hinge: 1, side: 1 }); const n = E.sanitize(JSON.parse(JSON.stringify(m))).ops[0]; assert(n.hinge === 1 && n.side === 1);
});
const flat = p => p.box || (() => { const { c, dir, size } = p.roof, e = [0, 1].map(k => Math.abs(dir[k]) * size[0] / 2 + Math.abs(dir[1 - k]) * size[1] / 2); return [c[0] - e[0], c[1] - e[1], c[2] - size[2] / 2, c[0] + e[0], c[1] + e[1], c[2] + size[2] / 2]; })();
// Unterkante der Sparren an der Stelle (x, y), aus den gezeichneten Sparren gemessen
const soffit = (d, m, x, y) => Math.min(...d.pieces.filter(p => /^(Sparren|Schifter|Dachbalken)$/.test(p.role)).map(p => {
  const { c, dir, ang, size } = p.roof, u = (x - c[0]) * dir[0] + (y - c[1]) * dir[1], v = Math.abs((x - c[0]) * dir[1] - (y - c[1]) * dir[0]);
  return v > m.rules.roofCC || Math.abs(u) > size[0] / 2 * Math.cos(ang) + size[2] ? Infinity : c[2] + u * Math.tan(ang) - size[2] / 2 / Math.cos(ang);
}));
const beam = (id, x1, y1, x2, y2, w = 80, h = 200) => ({ id, x1, y1, x2, y2, w, h }), post = (id, x, y, w = 100, d = 100) => ({ id, x, y, w, d });
test('Eigene Pfette berührt die Sparren, Pfosten reicht genau bis darunter', () => {
  const cases = [['sattel', 'x', 'S'], ['sattel', 'y', 'S'], ['walm', 'auto', 'S'], ['pult', 'auto', 'S'], ['pult', 'auto', 'N'], ['pult', 'auto', 'W'], ['pult', 'auto', 'O'], ['flach', 'auto', 'S']];
  for (const [roofType, ridgeDir, eave] of cases) for (const cut of [0, 1, 10]) for (const o of ['h', 'v']) {
    const along = roofType === 'sattel' ? ridgeDir === 'x' : roofType === 'pult' ? /[SN]/.test(eave) : true;
    if ((o === 'h') !== along) continue;
    const m = mk(E.roomSegs(0, 0, 10000, 7000), [], { roofType, ridgeDir, eave, cut, pitch: roofType === 'pult' ? 10 : 35 });
    m.beams = [o === 'h' ? beam('b1', 3000, 2000, 7000, 2000) : beam('b1', 2000, 2500, 2000, 4500)];
    m.posts = o === 'h' ? [post('s1', 3500, 2000), post('s2', 6500, 2000)] : [post('s1', 2000, 2600), post('s2', 2000, 4400)];
    const d = sound(m), b = flat(d.beams[0].pieces[0]), P = d.pieces.filter(p => p.role === 'Pfosten');
    const low = Math.min(...[[b[0], b[1]], [b[3], b[1]], [b[0], b[4]], [b[3], b[4]]].map(q => soffit(d, m, ...q)));
    assert(b[5] - low > -0.2 && b[5] - low <= cut + 0.2, `${roofType} ${ridgeDir} ${eave} cut ${cut}: Pfette ${b[5]}, Sparren ${low}`);
    assert.strictEqual(P.length, 2); for (const p of P) { near(p.box[5], b[2], 0.05); near(p.box[2], 0, 0); if (cut) near(p.len / cut, Math.round(p.len / cut), 1e-6); }
    assert(!d.issues.some(i => /Auflager|Pfosten S/.test(i.text)), JSON.stringify(d.issues));
  }
});
test('Eigene Pfette ersetzt die automatische, sonst bleibt sie', () => {
  for (const roofType of ['sattel', 'pult', 'flach']) for (const cut of [0, 10]) {
    const m = mk(E.roomSegs(0, 0, 9000, 7000), [], { roofType, cut, pitch: roofType === 'pult' ? 10 : 35, stock: roofType === 'sattel' ? [3500] : [4300] });
    const auto = d => d.pieces.filter(p => p.role === 'Mittelpfette').length, stuecke = d => Math.max(...d.pieces.filter(p => /^(Sparren|Dachbalken)$/.test(p.role)).map(p => p.len));
    assert(auto(E.derive(m)) > 0);
    m.beams = roofType === 'sattel' ? [beam('b1', 0, 1800, 9000, 1800), beam('b2', 0, 5200, 9000, 5200)] : [beam('b1', 0, 3500, 9000, 3500)];
    let d = sound(m); assert.strictEqual(auto(d), 0, roofType); assert(stuecke(d) <= m.rules.stock[0] + 0.1);
    m.beams = m.beams.map(b => ({ ...b, x1: 3000 })); d = E.derive(m); assert(auto(d) > 0);   // zu kurz: nicht alle Sparren getroffen
  }
});
test('Pfosten unter der automatischen Mittelpfette: Hinweis verschwindet, Teilung über dem Pfosten', () => {
  const m = mk(E.roomSegs(0, 0, 9000, 7000), [], { roofType: 'sattel', stock: [3500], cut: 1 }), hint = d => d.issues.some(i => /automatischen Mittelpfette/.test(i.text));
  let d = E.derive(m); assert(hint(d)); const ys = [...new Set(d.autos.filter(a => a.role === 'Mittelpfette').map(a => (a.box[1] + a.box[4]) / 2))]; assert.strictEqual(ys.length, 2);
  m.posts = ys.flatMap((y, i) => [300, 3000, 6000, 8700].map((x, k) => post('s' + (i * 4 + k + 1), x, y)));
  d = sound(m); assert(!hint(d), JSON.stringify(d.issues)); assert(d.pieces.filter(p => p.role === 'Pfosten').every(p => Number.isInteger(p.len)));
  const ends = d.autos.filter(a => a.role === 'Mittelpfette').map(a => a.box[3]); assert(ends.some(x => Math.abs(x - 3000) <= 1));
});
test('Pfosten auf einer Wand, in der Wand und ohne Pfette; Unterzug endet an Wänden', () => {
  const segs = [...E.roomSegs(0, 0, 9000, 7000), { x1: 4500, y1: 0, x2: 4500, y2: 7000 }];
  const m = mk(segs, [], { roofType: 'sattel', pitch: 35 }); m.beams = [beam('b1', 0, 2000, 9000, 2000)]; m.posts = [post('s1', 4500, 2000), post('s2', 4570, 5000), post('s3', 2000, 5000), post('s4', 4500, 5000)];
  let d = sound(m); const P = d.pieces.filter(p => p.role === 'Pfosten'); assert.deepStrictEqual(P.map(p => p.own), ['s1', 's3']); near(P[0].box[2], m.rules.height, 0); near(P[1].len, m.rules.height, 0);
  for (const r of [/S2 steckt teilweise/, /S4: Wand ohne Pfette/, /S3 liegt keine Pfette/]) assert(d.issues.some(i => r.test(i.text)), String(r));
  for (const y of [2000, 5000]) assert(d.walls.find(w => w.o === 'v' && Math.abs(w.c - 4500) < 1).pieces.some(p => p.role === 'Stiel' && p.box[1] <= y && p.box[4] >= y), 'Stiel unter dem Pfosten');
  const o = E.derive({ ...m, ops: [win('f', 'v', 4500, 2000, 1000, 1000, 900)] }); assert(o.issues.some(i => /S1 .*über einer Öffnung/.test(i.text)));
  m.rules.roofType = 'flach'; m.posts = []; d = sound(m); const u = d.pieces.filter(p => p.role === 'Unterzug'); assert.strictEqual(u.length, 2); assert(!d.issues.some(i => /P1.*Auflager/.test(i.text)));
});
test('Zufällige Pfetten und Pfosten: keine Überschneidung mit Wandhölzern, Speichern erhält alles', () => {
  let s = 7; const rnd = (a, b) => a + (s = s * 16807 % 2147483647) % (b - a + 1);
  for (let i = 0; i < 250; i++) {
    const m = E.example(); Object.assign(m.rules, { roofType: ['none', 'sattel', 'walm', 'pult', 'flach'][i % 5], cut: [0, 1, 10][i % 3], pitch: i % 5 === 3 ? 10 : 35 });
    m.beams = Array.from({ length: 3 }, (_, k) => { const h = rnd(0, 1), a = rnd(0, 40) * 100, b = a + rnd(5, 60) * 100, c = rnd(0, 70) * 100; return h ? beam('b' + k, a, c, b, c, 38.1, 285.8) : beam('b' + k, c, a, c, b); });
    m.posts = Array.from({ length: 5 }, (_, k) => post('s' + k, rnd(0, 100) * 100, rnd(0, 70) * 100));
    let d; try { d = sound(m); } catch (e) { if (!/^Überschneidung Innen .* Innen /.test(e.message)) throw e; d = E.derive(m); assert(d.issues.some(q => /ineinander/.test(q.text))); }
    const c = E.sanitize(JSON.parse(JSON.stringify(m))); assert.strictEqual(c.beams.length, 3); assert.strictEqual(c.posts.length, 5);
    assert.deepStrictEqual(E.derive(c).pieces.map(p => [p.role, p.sec, p.len]), d.pieces.map(p => [p.role, p.sec, p.len]));
  }
  const old = E.sanitize(JSON.parse(JSON.stringify(E.example()))); assert(!old.beams.length && !old.posts.length);
});
test('Datei der ersten Fassung ohne Dach bleibt ohne Dach', () => {
  const m = JSON.parse(JSON.stringify(E.example())); delete m.rules.roofType; m.rules.roofOn = false; assert.strictEqual(E.sanitize(m).rules.roofType, 'none'); delete m.rules.roofOn; assert.strictEqual(E.sanitize(m).rules.roofType, 'sattel');
});
test('Datei prüfen: Unsinn wird abgelehnt', () => {
  assert.throws(() => E.sanitize({})); assert.throws(() => E.sanitize({ segs: [{ x1: '<b>' }], ops: [] }));
  const m = E.example(); assert.deepStrictEqual(E.derive(E.sanitize(JSON.parse(JSON.stringify(m)))).pieces.length, E.derive(m).pieces.length);
});
test('Staenderwerk.html ist auf dem Stand der Quelldateien', () => {
  assert.strictEqual(require('fs').readFileSync(__dirname + '/Staenderwerk.html', 'utf8'), require('./build.js').html(), 'bitte node build.js ausführen');
});
console.log(`\n${n} Prüfungen bestanden`);
