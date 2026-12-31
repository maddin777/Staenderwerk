/* Prüfungen für Gebäude, Schichten und Fundamente: node test-aufbau.js */
require('./engine.js');
const E = globalThis.Engine, assert = require('assert'), crypto = require('crypto');
let n = 0; const test = (name, f) => { f(); n++; console.log('ok  ' + name); };
const copy = m => JSON.parse(JSON.stringify(m));

/* ---------- Alte Dateien ----------
   Die Prüfsummen stammen aus dem Rechenkern vor dem Reiter „Gebäude“ (Commit 94f5ca0). Sie dürfen sich
   nicht ändern: Dateien von damals müssen dieselben Hölzer und dieselbe Bodenplatte ergeben. */
function oldFiles() {
  const out = {}, old = (rules, more) => { const m = { ...copy(E.example()), ...more }; delete m.bau; Object.assign(m.rules, rules); return copy(m); };
  for (const p in E.PRESETS) for (const roofType of ['sattel', 'walm', 'pult', 'flach', 'none']) out[`${p} ${roofType}`] = old({ ...E.PRESETS[p], preset: p, roofType, pitch: roofType === 'pult' ? 10 : 35 });
  out['eigene Pfette und Pfosten'] = old({}, { beams: [{ id: 'b1', x1: 0, y1: 2000, x2: 10000, y2: 2000, w: 80, h: 200 }], posts: [{ id: 's1', x: 2000, y: 2000, w: 100, d: 100 }, { id: 's2', x: 8000, y: 5000, w: 120, d: 100 }] });
  out['geglättet, eigene Werte'] = old({ cut: 10, height: 2750, extDepth: 200, slab: 250 });
  const first = old({}); delete first.rules.roofType; first.rules.roofOn = false; delete first.beams; delete first.posts; out['erste Fassung ohne Dach'] = first;
  return out;
}
function print(m) {
  const d = E.derive(m), r = v => Math.round(v * 10) / 10 + 0;
  const list = d.pieces.map(p => JSON.stringify([p.role, p.sec, r(p.len), p.wall, p.box ? p.box.map(r) : null, p.roof ? [...p.roof.c.map(r), ...p.roof.dir.map(v => Math.round(v * 1e4) / 1e4 + 0), ...p.roof.size.map(r)] : null])).sort();
  return `${list.length} ${crypto.createHash('sha256').update(list.join('\n') + JSON.stringify([d.slabRects.map(q => q.map(r)), r(d.q.slabVol * 1000)])).digest('hex').slice(0, 16)}`;
}
if (process.argv[2] === 'pruefsummen') { for (const [k, m] of Object.entries(oldFiles())) console.log(`  '${k}': '${print(E.sanitize(m))}',`); process.exit(0); }
const BEFORE = {
  'de sattel': '384 ca7ab678b06f5e40',
  'de walm': '393 868ad361848a589f',
  'de pult': '386 c48c756b021ed24e',
  'de flach': '365 38096804f82f10ab',
  'de none': '328 a91f9228b78a62c8',
  'nord sattel': '384 38f27d0a94c6b6f1',
  'nord walm': '395 bbfcc6e4dad59c2b',
  'nord pult': '386 c880ff629df8c992',
  'nord flach': '374 f804fafcb4155669',
  'nord none': '352 a8b8d69c71d35fa5',
  'us sattel': '558 9143f26a85081798',
  'us walm': '543 d7d94cdc18286bce',
  'us pult': '503 58579ab5742238b7',
  'us flach': '473 f0739894dd9b5ec2',
  'us none': '419 344957566462087b',
  'eigene Pfette und Pfosten': '389 4396db1e551057bf',
  'geglättet, eigene Werte': '400 ae0d3db0466e8abe',
  'erste Fassung ohne Dach': '328 a91f9228b78a62c8',
};
test('Alte Dateien ergeben dieselben Hölzer und behalten ihre Bodenplatte', () => {
  const files = oldFiles(); assert.deepStrictEqual(Object.keys(files), Object.keys(BEFORE));
  for (const [k, m] of Object.entries(files)) {
    const s = E.sanitize(m); assert.strictEqual(print(s), BEFORE[k], k);
    assert.deepStrictEqual(s.bau, { art: '', land: '', fundament: 'platte' }, k);
    for (const art in E.ARTEN) { const d = { ...s, bau: { ...s.bau, art } }; assert.strictEqual(E.bauOf(d).fundament, 'platte', `${k} als ${art}`); }
  }
});

/* ---------- Gebäude ---------- */
const chosen = { art: 'garage', land: 'AT', fundament: 'streifen' };
test('Gebäudeart, Land und Fundament: alle Werte aus dem Vertrag sind wählbar', () => {
  assert.deepStrictEqual(Object.values(E.ARTEN).map(a => a.name), ['Gartenhaus / Schuppen', 'Garage', 'Werkstatt', 'Stall / Lager', 'Ferienhaus', 'Wohnhaus', 'Anbau']);
  assert.deepStrictEqual(Object.keys(E.LAENDER), ['DE', 'AT', 'CH', 'FR', 'LU', 'BE', 'NL', 'DK', 'PL', 'CZ']);
  assert.deepStrictEqual(Object.keys(E.FUNDAMENTE), ['platte', 'streifen', 'punkt']);
  for (const a of Object.values(E.ARTEN)) assert(a.fundament in E.FUNDAMENTE, a.name);
});
test('Gebäudeart setzt den Startwert, eine eigene Wahl bleibt', () => {
  const eff = bau => E.bauOf({ ...E.example(), bau: { art: '', land: '', fundament: '', ...bau } }).fundament;
  assert.strictEqual(eff({}), 'platte'); assert.strictEqual(eff({ art: 'garten' }), 'punkt'); assert.strictEqual(eff({ art: 'stall' }), 'streifen');
  for (const art in E.ARTEN) for (const fundament in E.FUNDAMENTE) assert.strictEqual(eff({ art, fundament }), fundament);
});
test('Gebäudeart, Land und Fundament ändern bisher kein Holz, der Hinweis zur Bodenplatte stimmt', () => {
  const base = print(E.example());
  for (const art of ['', ...Object.keys(E.ARTEN)]) for (const land of ['', 'DE', 'CZ']) for (const fundament of ['', ...Object.keys(E.FUNDAMENTE)]) {
    const m = { ...E.example(), bau: { art, land, fundament } }, d = E.derive(m); assert.strictEqual(print(m), base);
    assert.strictEqual(d.issues.some(i => /rechnen vorerst weiter mit einer Bodenplatte/.test(i.text)), d.bau.fundament !== 'platte');
  }
});
test('Speichern und Öffnen erhält jede Kombination', () => {
  for (const art of ['', ...Object.keys(E.ARTEN)]) for (const land of ['', ...Object.keys(E.LAENDER)]) for (const fundament of ['', ...Object.keys(E.FUNDAMENTE)]) {
    const m = { ...E.example(), bau: { art, land, fundament } }, s = E.sanitize(copy(m)); assert.deepStrictEqual(s.bau, m.bau); assert.deepStrictEqual(E.sanitize(copy(s)), s);
  }
});
test('Unbekannte Werte in der Datei werden zu „nicht gewählt“', () => {
  const s = bau => E.sanitize({ ...copy(E.example()), bau }).bau, none = { art: '', land: '', fundament: '' };
  for (const bad of ['constructor', '__proto__', '<b>', 5, null, {}, ['garage']]) assert.deepStrictEqual(s({ art: bad, land: bad, fundament: bad, fremd: 1 }), none);
  assert.deepStrictEqual(s({ art: 'garage' }), { ...none, art: 'garage' });
  for (const bad of ['garage', 7, null]) assert.deepStrictEqual(s(bad), { ...none, fundament: 'platte' });   // kein lesbarer Eintrag: wie eine alte Datei
});
test('„Neu“ leert Zeichnung und Gebäude, behält die Regeln', () => {
  const m = { ...E.example(), bau: { ...chosen } }, b = E.blank(m.rules);
  assert.deepStrictEqual(b.bau, { art: '', land: '', fundament: '' }); assert.strictEqual(b.rules, m.rules); assert.deepStrictEqual([b.segs, b.ops, b.beams, b.posts], [[], [], [], []]);
  assert.deepStrictEqual(Object.keys(E.sanitize(copy(m))).sort(), Object.keys(b).sort(), 'jedes Feld der Datei muss auch „Neu“ kennen');
  b.bau.art = 'garage'; assert.strictEqual(E.blank(m.rules).bau.art, '');
});
test('Wand verschieben und Optimieren behalten die Gebäudewahl', () => {
  const m = { ...E.example(), bau: { ...chosen } }; assert.deepStrictEqual(E.moveLine(m, 'v', 6000, 0, 7000, 6200).bau, chosen); assert.deepStrictEqual(E.optimize(m, 1).model.bau, chosen);
});
console.log(`\n${n} Prüfungen bestanden`);
