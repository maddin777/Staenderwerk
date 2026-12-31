/* Prüfungen für Gebäude, Schichten, Fundamente, Böden und Platten: node test-aufbau.js, in Teilen parallel: node test-aufbau.js 1/4 */
require('./engine.js'); require('./laender.js'); require('./aufbau.js');
const E = globalThis.Engine, L = globalThis.Laender, A = globalThis.Aufbau, assert = require('assert'), crypto = require('crypto');
const [part, parts] = (process.argv[2] || '1/1').split('/').map(Number); let n = 0, nr = 0;
const streng = (...a) => new Function(...a.slice(0, -1), `'use strict';\n${a[a.length - 1]}`);   // Teile der Seite laufen wie dort im strengen Modus, sonst fällt eine nie deklarierte Variable nicht auf
const test = (name, f) => { if (nr++ % parts !== part - 1) return; const p = f(), gut = () => { n++; console.log('ok  ' + name); }; if (p) offene.push(p.then(gut)); else gut(); }, offene = [];   // offene: Tests, die auf etwas warten
const copy = m => JSON.parse(JSON.stringify(m));

/* ---------- Alte Dateien ----------
   Die Prüfsummen stammen aus dem Rechenkern vor dem Reiter „Gebäude“ (Commit 94f5ca0). Sie dürfen sich
   nicht ändern: Dateien von damals müssen dieselben Hölzer und dieselbe Bodenplatte ergeben. */
function oldFiles() {
  const out = {}, old = (rules, more) => { const m = { ...copy(E.example()), ...more }; delete m.bau; delete m.aufbau; delete m.grund; delete m.balken; Object.assign(m.rules, rules); return copy(m); };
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
test('Gebäudeart, Land und Fundament ändern kein Holz, keinen Grundriss und keine Hüllfläche', () => {
  const base = print(E.example()), huelle = E.derive(E.example()).flaechen;
  for (const art of ['', ...Object.keys(E.ARTEN)]) for (const land of ['', 'DE', 'CZ']) for (const fundament of ['', ...Object.keys(E.FUNDAMENTE)]) {
    const m = { ...E.example(), bau: { art, land, fundament } }, d = E.derive(m); assert.strictEqual(print({ ...m, balken: { boden: 'ohne' } }), base);
    const ohneBoden = d.pieces.filter(p => p.wall !== 'Boden'); assert.strictEqual(ohneBoden.length, 384); assert.strictEqual(d.pieces.length > 384, d.bau.fundament === 'punkt');
    assert.deepStrictEqual(d.flaechen, huelle); assert.strictEqual(d.fundament.art, d.bau.fundament); assert.strictEqual(d.fundament.platte.length > 0, d.bau.fundament !== 'punkt');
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
/* ---------- Länderwerte ----------
   ABSCHRIFT ist ein zweites Mal aus den Quellen übertragen, nicht aus laender.js erzeugt. Wer einen Wert ändert,
   liest die Quelle neu und ändert beide Stellen. „-“ = keine Anforderung laut Quelle. */
const fs = require('fs'), THEMEN = ['u', 'offen', 'frost', 'holz', 'platte'], LISTEN = ['u', 'frost', 'holz', 'platte'];
const NH = 'nicht hinterlegt', entries = () => Object.entries(L.WERTE).flatMap(([land, w]) => LISTEN.flatMap(t => w[t] === NH ? [] : w[t].map(e => [`${land} ${t}: ${e.fuer}`, t, e, land])));
const KVH = '60: 100 120 140 160 180 200 220 240 | 80: 120 160 180 200 220 240 | 100: 100 160 200 240 | 120: 120 160 200 240 | 140: 140', OSB = '1250x2500 1250x2800 1250x3000 | 12 15 18';
const ABSCHRIFT = {   // u: Geltung (Anfang), Art, Wand, Dach, Boden auf Erdreich, Boden über Außenluft
  DE: { u: ['Neubau bis 50 m² Nutzfläche, beheizt auf mindestens 19 °C = max .24 .24 .3 .24', 'Neubau bis 50 m² Nutzfläche, kein Wohngebäude, beheizt auf 12 bis unter 19 °C = max .35 .35 - .35', 'Neubau über 50 m² Nutzfläche, Wohngebäude = ref .28 .2 .35 .28'], offen: /Nichtwohngebäude über 50 m²/, frost: NH, holz: [KVH], platte: [OSB] },
  AT: { u: ['Neubau, Wohn- und Nichtwohngebäude, beheizt = max .35 .2 .4 .2'], offen: /^$/, frost: NH, holz: NH, platte: NH },
  CH: { u: ['Neubau im Kanton Zug, Einzelbauteilnachweis, gegen außen oder bis 2 m im Erdreich = max .17 .17 .17 .17'], offen: /andere[rn]? Kanton/, frost: NH, holz: NH, platte: NH },
  FR: { u: NH, offen: /^$/, frost: ['Größenordnung: gemäßigte Lage bis Gebirge = 500 900'], holz: ['45: ?'], platte: NH },
  LU: { u: ['Neubau, Wohngebäude = max .28 .22 .36 .28', 'Anbau an ein Wohngebäude bis 80 m² ohne Nachweis für das ganze Gebäude = max .13 .11 .17 .13'], offen: /Nichtwohngebäude/, frost: NH, holz: NH, platte: NH },
  BE: { u: ['Flandern: Neubau, beheizt = max .24 .24 .24 .24'], offen: /Wallonien und Brüssel/, frost: NH, holz: NH, platte: NH },
  NL: { u: ['Neubau, beheizt, Mittelwert je Bauteilart = rc 4.7 6.3 3.7 6.3'], offen: /^$/, frost: NH, holz: NH, platte: NH },
  DK: { u: ['Neubau, allgemeine Mindestanforderung = max .3 .2 .2 .2', 'Anbau, beheizt über 15 °C = max .15 .12 .1 .1', 'Anbau, beheizt auf 5 bis 15 °C = max .25 .15 .15 .15', 'Ferienhaus (sommerhus) = max .25 .15 .15 .15'], offen: /^$/, frost: ['unter beheizten Gebäuden = 900 900', 'unter frei stehenden Fundamenten = 1200 1200'], holz: NH, platte: NH },
  PL: { u: ['alle Gebäude, beheizt auf mindestens 16 °C = max .2 .15 .3 .15', 'alle Gebäude, beheizt auf 8 bis unter 16 °C = max .45 .3 1.2 .3', 'alle Gebäude, beheizt auf unter 8 °C = max .9 .7 1.5 .7'], offen: /^$/, frost: ['je nach Zone I bis IV: 0,8 / 1,0 / 1,2 / 1,4 m = 800 1400'], holz: NH, platte: NH },
  CZ: { u: ['Neubau, auf übliche Raumtemperatur beheizt = max .3 .24 .45 .24'], offen: /^$/, frost: ['üblicher Mindestwert = 800 800'], holz: NH, platte: NH }
};
const HERKUNFT = {   // erlaubte Fundstellen je Land und Thema; neue Quellen hier bewusst ergänzen
  'DE u': ['www.gesetze-im-internet.de'], 'DE holz': ['www.holzbau-deutschland.de'], 'DE platte': ['www.sonaearauco.com'], 'AT u': ['www.oib.or.at'], 'CH u': ['bgs.zg.ch'], 'FR frost': ['qualiteconstruction.com'], 'FR holz': ['franceboisforet.fr'],
  'LU u': ['data.legilux.public.lu'], 'BE u': ['www.vlaanderen.be'], 'NL u': ['www.iplo.nl'], 'DK u': ['bygningsreglementet.dk'], 'DK frost': ['www.bygningsreglementet.dk'], 'PL u': ['api.sejm.gov.pl'], 'PL frost': ['inzynierbudownictwa.pl'], 'CZ u': ['defektybudov.vstecb.cz'], 'CZ frost': ['geotechnika.fsv.cvut.cz']
};
test('Länderwerte: alle Werte, ihre Geltung und jedes „nicht hinterlegt“ stimmen mit der zweiten Abschrift überein', () => {
  assert.strictEqual(L.NICHT, NH); assert.deepStrictEqual(Object.keys(L.WERTE), Object.keys(E.LAENDER)); assert.deepStrictEqual(Object.keys(ABSCHRIFT), Object.keys(E.LAENDER));
  const s = v => v === null ? '-' : String(v).replace(/^0\./, '.'), text = {
    u: e => `${e.fuer} = ${[e.art, s(e.wand), s(e.dach), s(e.boden), s(e.luft)].join(' ')}`, frost: e => `${e.fuer} = ${e.von} ${e.bis}`,
    holz: e => Object.entries(e.querschnitte).map(([b, h]) => `${b}: ${h === null ? '?' : h.join(' ')}`).join(' | '), platte: e => `${e.formate.map(f => f.join('x')).join(' ')} | ${e.dicken.join(' ')}`
  };
  for (const [land, w] of Object.entries(L.WERTE)) {
    assert.deepStrictEqual(Object.keys(w), THEMEN, land); assert(typeof w.offen === 'string' && ABSCHRIFT[land].offen.test(w.offen), `${land} offen: ${w.offen}`);
    for (const t of LISTEN) assert.deepStrictEqual(w[t] === NH ? NH : w[t].map(text[t]), ABSCHRIFT[land][t], `${land} ${t}`);
  }
});
test('Länderwerte: jeder Wert hat Geltung, Quelle, Adresse und Stand', () => {
  const list = entries(); assert.strictEqual(list.length, 25);
  for (const [k, t, e, land] of list) {
    for (const f of ['fuer', 'quelle', 'stand', 'url', 'hinweis']) assert.strictEqual(typeof e[f], 'string', `${k}: ${f}`);
    assert(e.fuer.length > 3 && e.quelle.length > 5, k); assert(/\b20[12]\d\b/.test(e.stand), `${k}: Stand ohne Jahr`); assert(!/erfahrung|schätz|vermut|circa|undefined|null|NaN/i.test([e.fuer, e.quelle, e.stand, e.hinweis].join(' ')), k);
    assert(/^https?:$/.test(new URL(e.url).protocol) && (HERKUNFT[`${land} ${t}`] || []).includes(new URL(e.url).hostname), `${k}: ${e.url}`);
  }
  const all = (land, t, ...parts) => L.WERTE[land][t].forEach(e => parts.forEach(p => assert(e.hinweis.includes(p), `${land} ${t} ${e.fuer}: ${p}`)));
  all('DE', 'platte', 'einzelnen Herstellers'); all('CH', 'u', 'Wärmebrücken', '0,25'); all('LU', 'u', 'Urfassung'); all('NL', 'u', '2,6', 'noch nicht beschlossen'); all('AT', 'u', '24 %', 'Bundesland'); all('PL', 'u', 'Kriechraum'); all('DK', 'frost', 'Üblicher Wert'); all('PL', 'frost', 'nicht die Norm selbst'); all('CZ', 'u', 'nicht die Norm selbst'); all('CZ', 'frost', 'nicht die Norm selbst');
  assert(L.WERTE.LU.u[0].hinweis.includes('mal 0,8') && L.WERTE.DE.u.slice(0, 2).every(e => e.hinweis.includes('Vereinfachter Nachweis')));   // eigener und gemeinsamer Hinweis
});
test('Länderwerte: U-Wert, Rechenwert und Rc sind unverwechselbar benannt', () => {
  assert.deepStrictEqual(L.ARTEN, { max: { name: 'Höchstwert', einheit: 'U in W/m²K' }, ref: { name: 'Rechenwert des Vergleichsgebäudes, keine Grenze je Bauteil', einheit: 'U in W/m²K' }, rc: { name: 'Mindestwert', einheit: 'Rc in m²K/W' } });
});
test('Anzeige der Länderwerte: richtige Spalten, Lücken und Hinweise sichtbar', () => {
  const src = fs.readFileSync(__dirname + '/app.js', 'utf8').replace(/\r\n/g, '\n'), line = k => { const m = src.match(new RegExp(`^  const ${k} = .*$`, 'm')); assert(m, k); return m[0]; };
  const fn = src.match(/^  function landHTML\(land\) \{[\s\S]*?^  \}$/m); assert(fn, 'landHTML');
  const landHTML = streng('E', 'Laender', `${['esc', 'num', 'mm', 'table'].map(line).join('\n')}\n${fn[0]}\nreturn landHTML;`)(E, L);
  const plain = h => h.replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim(), cells = h => [...h.matchAll(/<tr>(.*?)<\/tr>/gs)].map(r => [...r[1].matchAll(/<t[hd][^>]*>(.*?)<\/t[hd]>/gs)].map(c => plain(c[1])));
  const de = v => v === null ? 'keine Anforderung' : v.toFixed(2).replace('.', ','), meter = v => (v / 1000).toFixed(1).replace('.', ',') + ' m';
  for (const [land, w] of Object.entries(L.WERTE)) {
    const h = landHTML(land), all = plain(h), [a, b] = h.split('<h3>Frosttiefe, Holz und Platten</h3>'); assert(all.includes(`Werte für ${E.LAENDER[land]}`) && !/undefined|NaN|\bnull\b|\[object/.test(all), land);
    if (w.u === NH) assert(plain(a).endsWith(`Wärmeschutz ${NH}`), land);
    else {
      const [head, ...rows] = cells(a); assert.deepStrictEqual(head, ['Gilt für', 'Außenwand', 'Dach', 'Boden auf Erdreich', 'Boden über Außenluft', 'Bedeutung', 'Quelle und Stand']);
      assert.deepStrictEqual(rows, w.u.map(e => [`${e.fuer} ${e.hinweis}`.trim(), de(e.wand), de(e.dach), de(e.boden), de(e.luft), `${L.ARTEN[e.art].name} ${L.ARTEN[e.art].einheit}`, `${e.quelle} ${e.stand}`]), land);
      assert.strictEqual(plain(a).includes(`${NH} für: ${w.offen}.`), !!w.offen, land);
    }
    const rows = cells(b).slice(1); let i = 0;
    for (const [t, name] of [['frost', 'Frostfreie Gründung'], ['holz', 'Übliche Holzmaße, mm'], ['platte', 'Übliche Plattenmaße, mm']]) {
      if (w[t] === NH) { assert.deepStrictEqual(rows[i++], [name, NH, ''], `${land} ${t}`); continue; }
      for (const e of w[t]) {
        const r = rows[i++], tief = t === 'frost' ? (e.von === e.bis ? meter(e.von) : `${meter(e.von)} bis ${meter(e.bis)}`) : ''; assert.strictEqual(r[0], name); assert(r[1].startsWith(tief + (tief && ' ')) && r[1].endsWith(`${e.fuer} ${e.hinweis}`.trim()), `${land} ${t}: ${r[1]}`); assert.strictEqual(r[2], `${e.quelle} ${e.stand}`);
        if (t === 'holz') for (const [m, hs] of Object.entries(e.querschnitte)) assert(r[1].includes(hs ? `${m} × ${hs.join(', ')}` : `${m} breit`), `${land} ${m}`);
        if (t === 'platte') { for (const [x, y] of e.formate) assert(r[1].includes(`${x.toLocaleString('de-DE')} × ${y.toLocaleString('de-DE')}`)); assert(r[1].includes(`Dicke ${e.dicken.join(', ')} `)); }
      }
    }
    assert.strictEqual(i, rows.length, land);
  }
});
test('Länderwerte verändern keine Berechnung', () => {
  const ref = E.derive(E.example());
  for (const land of ['', ...Object.keys(E.LAENDER)]) { const d = E.derive({ ...E.example(), bau: { art: '', land, fundament: '' } }); assert.deepStrictEqual([d.pieces, d.q, d.issues], [ref.pieces, ref.q, ref.issues], land); }
});
/* ---------- Schichten ----------
   Die Handrechnungen unten benutzen nur Maße aus der Zeichnung, nie Funktionen aus engine.js oder aufbau.js. */
const near = (a, b, eps, what) => assert(Math.abs(a - b) <= eps, `${what}: ${a} statt ${b}`), leer = { wand: {}, dach: {}, boden: {}, platte: {}, decke: {}, innenwand: {} };
const haus = (x, y, rules = {}, more = {}) => ({ ...E.blank({ ...copy(E.PRESETS.de), preset: 'de', ...rules }), segs: E.addSegs([], E.roomSegs(0, 0, x, y)), ...more });
const fenster = [{ id: 'o1', kind: 'window', o: 'h', x: 2500, y: 4000, w: 1200, h: 1200, sill: 900 }];
const teil = (m, t) => A.rechne(m, E.derive(m), t), texte = r => r.hinweise.map(h => `${h.stufe}: ${h.text}`).join('\n');

test('U-Wert: Beispiel der Universität Kassel (Bauphysik 22/2000, Holz und Dämmstoff nebeneinander)', () => {
  const s = (f, lam) => ({ f, R: [0.0125 / 0.21, 0.016 / 0.13, 0.140 / lam, 0.035 / 0.093, 0.020 / 0.87] }), r = A.uWert([s(0.1, 0.13), s(0.9, 0.04)], 0.13, 0.04);
  near(r.oben, 3.75, 0.006, 'oberer Grenzwert'); near(r.unten, 3.61, 0.006, 'unterer Grenzwert'); near(r.RT, 3.68, 0.006, 'RT'); near(r.U, 0.272, 0.0005, 'U'); near(r.rc, r.RT - 0.17, 1e-9, 'Rc'); assert(r.gueltig);
});
test('U-Wert: Beispiel von Lignum (Steildach mit Holz in vier Ebenen, sechs Abschnitte)', () => {
  const h = 0.13, d = 0.036, s = (f, a, b, c, e) => ({ f: f / 0.4095, R: [0.015 / h, 0.05 / a, 0.18 / b, 0.12 / c, 0.12 / e, 0.08] });
  const r = A.uWert([s(0.0036, h, h, h, h), s(0.0036, d, h, h, d), s(0.0354, h, h, d, h), s(0.0354, d, h, d, d), s(0.0306, d, d, h, d), s(0.3009, d, d, d, d)], 1 / 7.7, 1 / 25);
  near(r.oben, 11.458, 0.01, 'oberer Grenzwert'); 
  // Die Quelle rundet das mittlere λ je Schicht auf drei Stellen (0,045 und 0,054). Damit ergibt sich genau ihr unterer Grenzwert, ungerundet 10,172
  const q = A.uWert([{ f: 1, R: [0.015 / h, 0.05 / 0.045, 0.18 / 0.054, 0.12 / 0.045, 0.12 / 0.045, 0.08] }], 1 / 7.7, 1 / 25); near(q.unten, 10.143, 0.001, 'unterer Grenzwert der Quelle'); near(2 / (r.oben + q.unten), 0.093, 0.0005, 'U der Quelle');
  near(r.unten, 10.172, 0.001, 'unterer Grenzwert ungerundet'); near(r.U, 2 / (r.oben + q.unten), 0.0002, 'U');
  // Grenze 1,5: oben 0,526 / unten 0,368 = 1,43 gilt noch, oben 0,431 / unten 0,270 = 1,60 nicht mehr
  assert.deepStrictEqual([0.1, 0.05].map(R => A.uWert([{ f: 0.5, R: [R] }, { f: 0.5, R: [10] }], 0.13, 0.04).gueltig), [true, false]);
});
test('Flächen und Holzanteil eines Raums 5 × 4 m mit Fenster, von Hand gezählt', () => {
  const m = haus(5000, 4000, {}, { ops: fenster }), d = E.derive(m), F = d.flaechen.wand;   // Wandtiefe 160, Höhe 2600
  near(F.aussen, 2 * (5.16 + 4.16) * 2.6 - 1.44, 1e-9, 'außen'); near(F.innen, 2 * (4.84 + 3.84) * 2.6 - 1.44, 1e-9, 'innen'); near(F.gefach, 2 * (5.16 + 3.84) * 2.6 - 1.44, 1e-9, 'Ständerwerk'); near(F.oeffnung, 1.44, 1e-9, 'Öffnung');
  // kurze Wand, 3840 lang: Schwelle und 2 Rähme, 2 Endstiele, 6 Rasterstiele (625 bis 3750), dazwischen 3360 mm Querriegel
  const w = d.walls.find(q => q.len === 3840), sicht = w.pieces.filter(p => p.d0 === 0).reduce((a, p) => a + (p.s1 - p.s0) * (p.z1 - p.z0), 0) / 1e6;
  near(sicht, 3 * 3.84 * 0.06 + 8 * 2.42 * 0.06 + 3.36 * 0.06, 1e-9, 'Holz der kurzen Wand');
  near(F.gefach - F.holz, d.q.insul, 1e-9, 'Dämmfläche'); near(F.gefach, d.q.extNet, 1e-9, 'Beplankung');
});
test('Flächen: Öffnungen, L-Form, Innenwände und freie Wände', () => {
  const L_ = { ...haus(6000, 4000), segs: E.addSegs(E.roomSegs(0, 0, 6000, 4000), E.roomSegs(0, 4000, 3000, 7000)) }, F = E.derive(L_).flaechen, umfang = 2 * (6.16 + 7.16);
  near(F.wand.aussen, umfang * 2.6, 1e-9, 'L-Form außen'); assert.strictEqual(F.dach, null);
  // Raumseiten an Außenwänden: oben 5,84, rechts 3,84, links 3,87 (bis zur Innenwand, 100 tief), unten rechts 3,00 und der Absatz
  // von 0,03 zwischen Außenwand (halbe Tiefe 80) und Innenwand (halbe Tiefe 50); Anbau links 2,87, unten 2,84, rechts 2,87
  near(F.wand.innen, (5.84 + 3.84 + 3.87 + 3 + 0.03 + 2.87 + 2.84 + 2.87) * 2.6, 1e-9, 'L-Form innen');
  const ref = E.derive(haus(6000, 4000)).flaechen.wand, frei = { ...haus(6000, 4000) }; frei.segs = E.addSegs(frei.segs, [{ x1: 9000, y1: 0, x2: 9000, y2: 3000 }]); const G = E.derive(frei).flaechen.wand;
  near(G.frei, 3, 1e-9, 'freie Wand'); for (const k of ['aussen', 'innen', 'gefach', 'holz']) near(G[k], ref[k], 1e-9, k); assert(/3 m Außenwand grenzen an keinen Raum/.test(texte(teil(frei, 'wand'))));
  const teilung = haus(6000, 4000); teilung.segs = E.addSegs(teilung.segs, [{ x1: 3000, y1: 0, x2: 3000, y2: 4000 }]); const T = E.derive(teilung).flaechen.wand;
  near(T.aussen, ref.aussen, 1e-9, 'außen mit Innenwand'); near(T.innenwand, 2 * 3.84 * 2.6, 1e-9, 'Innenwand beidseitig'); near(ref.innen - T.innen, 2 * 0.1 * 2.6, 1e-9, 'Anschluss der Innenwand');
});
test('Dachflächen je Dachform gegen die geschlossene Formel, auch geglättet', () => {
  for (const [roofType, pitch] of [['sattel', 35], ['walm', 30], ['pult', 10], ['flach', 20]]) for (const cut of [0, 10]) {
    const d = E.derive(haus(8000, 5000, { roofType, pitch, cut })), F = d.flaechen.dach, ov = d.roofInfo.overhang / 1000, a = roofType === 'flach' ? 0 : pitch * Math.PI / 180, k = 1 / Math.cos(a), name = `${roofType} ${cut}`, S = 5.16, W = 8.16;
    near(F.deck, (roofType === 'walm' ? W + 2 * ov : W) * (S + 2 * ov) * k, 1e-6, name + ' Deckfläche'); near(F.gefach, W * S * k, 1e-6, name + ' über dem Haus'); near(F.innen, (W - 0.32) * (S - 0.32) * k, 1e-6, name + ' innen');
    near(F.giebel, roofType === 'sattel' ? S * S / 2 * Math.tan(a) : roofType === 'pult' ? (S + W) * S * Math.tan(a) : 0, 1e-6, name + ' Giebel');
    // 14 Lagen: 13 im Raster 625 und eine am Ende von 8160. Über der Mittelpfette gestoßene Sparren sind zwei Teile, aber eine Lage
    if (roofType !== 'walm') near(F.holz, 14 * 0.06 * (S + 2 * ov - (roofType === 'sattel' ? 0.06 : 0)) * k, 1e-6, name + ' Holz');
    else assert(F.holz / F.deck > 0.09 && F.holz / F.deck < 0.2, name);
  }
  assert(/kein Dach gewählt/.test(teil(haus(8000, 5000, { roofType: 'none' }), 'dach').leer)); for (const t of ['wand', 'dach']) assert(/keinen geschlossenen Raum/.test(teil(E.blank(E.PRESETS.de), t).leer));
});
test('U-Wert, Gewicht und Hinterlüftung einer ganzen Wand, von Hand nachgerechnet', () => {
  const m = haus(5000, 4000, {}, { ops: fenster }), d = E.derive(m), r = A.rechne(m, d, 'wand'), f = r.f, F = d.flaechen.wand; near(f, F.holz / F.gefach, 1e-12, 'Holzanteil');
  // Startaufbau: 12,5 Gipskarton, 15 OSB, Dampfbremse, 160 Glaswolle, 40 Holzfaserplatte; Fassade hinterlüftet, also außen 0,13 statt 0,04
  const hand = rest => 2 / (1 / (f / (rest + 1.23076923) + (1 - f) / (rest + 4)) + rest + 1 / (f / 1.23076923 + (1 - f) / 4)), fest = 0.05 + 0.11538462 + 0.76923077; near(r.U, hand(0.13 + fest + 0.13), 1e-6, 'U');
  near(r.liste.reduce((a, e) => a + (e.kg || 0), 0), F.innen * (8.5 + 9.75) + (F.gefach - F.holz) * 6.4 + F.aussen * (10.8 + 8.4), 1e-6, 'Schichten'); near(r.gewicht.summe - r.gewicht.schichten, d.walls.flatMap(w => w.pieces).reduce((a, p) => a + p.sec[0] * p.sec[1] * p.len, 0) / 1e9 * 420, 1e-6, 'Holz');
  const mit = (platz, e, t = 'wand', q = m) => teil({ ...q, aufbau: { ...leer, [t]: { [platz]: e } } }, t); near(mit('fassade', { stoff: 'holzdirekt', d: 20 }).U, hand(0.13 + fest + 0.15384615 + 0.04), 1e-6, 'ohne Hinterlüftung zählt die Fassade');
  assert(mit('gefach', { stoff: 'glaswolle', lam: 0.032 }).U < r.U); assert.strictEqual(mit('gefach', { stoff: 'steinwolle' }).gewicht.fehlt[0], 'Steinwolle'); assert(/Ohne Gewicht: Steinwolle/.test(texte(mit('gefach', { stoff: 'steinwolle' }))));
  const st = depth => mit('gefach', { stoff: 'steinwolle', rho: 30 }, 'wand', { ...m, rules: { ...m.rules, extDepth: depth } }).liste.find(e => e.platz === 'gefach').mass; near(st(160), 4.8, 1e-9, 'Rohdichte'); near(st(300), 9, 1e-9, 'Gewicht folgt der Wandtiefe');
  const stumm = mit('innen', { stoff: 'gipskarton', sd: 10, kg: 99 }); near(stumm.U, r.U, 1e-12, 'unpassende Felder'); near(stumm.gewicht.summe, r.gewicht.summe, 1e-9, 'unpassende Felder'); assert(/nicht zu Gipskartonplatte passen, zählen nicht \(sd, kg\)/.test(texte(stumm)));
});
test('U-Wert eines ganzen Dachs und leere Gefache, von Hand nachgerechnet', () => {
  const m = haus(8000, 5000, { roofType: 'sattel', pitch: 35 }), hand = (f, rest, holz, feld) => 2 / (1 / (f / (rest + holz) + (1 - f) / (rest + feld)) + rest + 1 / (f / holz + (1 - f) / feld)), mit = (t, a) => teil({ ...m, aufbau: { ...leer, [t]: a } }, t);
  // Holzanteil: 14 Lagen zu 60 mm auf 8160, je Seite endet der Sparren 30 mm vor der Firstmitte. 200 mm Holz 1,53846, Glaswolle 5; hinterlüftet, also innen und außen 0,10
  const f = 14 * 0.06 * 6.1 / (8.16 * 6.16), r = teil(m, 'dach'); near(r.f, f, 1e-9, 'Holzanteil Dach'); near(r.U, hand(f, 0.1 + 0.05 + 0.76923077 + 0.1, 1.53846154, 5), 1e-6, 'U Dach'); assert(/Wandflächen über dem Rähm \(Giebel, rund 9,32 m²\)/.test(texte(r)));
  // leeres Gefach: mit Innenbekleidung steht darin Luft (Dach 0,16, Wand 0,18), ohne ist es offen und zählt nicht
  near(mit('dach', { gefach: { stoff: 'ohne' } }).U, hand(f, 0.1 + 0.05 + 0.76923077 + 0.1, 1.53846154, 0.16), 1e-6, 'leeres Gefach Dach'); const w = mit('wand', { gefach: { stoff: 'ohne' } }); near(w.U, hand(w.f, 0.13 + 0.05 + 0.11538462 + 0.76923077 + 0.13, 1.23076923, 0.18), 1e-6, 'leeres Gefach Wand');
  near(mit('dach', { gefach: { stoff: 'ohne' }, innen: { stoff: 'ohne' }, folie: { stoff: 'ohne' } }).U, 1 / (0.2 + 0.76923077), 1e-6, 'offenes Gefach'); assert(/ruhende Luftschicht mit 0,18/.test(texte(w)));
  // hinter der hinterlüfteten Fassade strömt Außenluft durchs leere Gefach: keine ruhende Luft, kein Holz
  const zug = mit('wand', { gefach: { stoff: 'ohne' }, platteAussen: { stoff: 'ohne' } }); near(zug.U, 1 / (0.13 + 0.05 + 0.11538462 + 0.13), 1e-6, 'durchströmtes Gefach'); assert(!/ruhende Luft/.test(texte(zug)));
  // unsinnige Maße aus einer Datei ergeben nie einen U-Wert
  for (const [t, rules] of [['dach', { rafterH: -100 }], ['dach', { rafterH: 0 }], ['wand', { extDepth: 0 }], ['wand', { t: 0 }]]) { const x = haus(8000, 5000, rules), y = teil(x, t); assert(/^Nicht berechenbar/.test(y.leer) && y.U === undefined, JSON.stringify(rules)); }
  assert(/Ohne λ und deshalb im U-Wert weggelassen: Bitumenbahn/.test(texte(mit('dach', { deckung: { stoff: 'bitumen' } })))); assert(!/Ohne λ/.test(texte(r)));
});
test('Feuchte: Grenzen, ungünstige µ-Werte und unbekannte Stoffe', () => {
  const s = (sd, name = 'x') => ({ sd, m: { name } }), p = (mu, d, name = 'x') => ({ mu, d, m: { name } }), st = (i, a) => A.feuchte(i, a).stufe;
  assert.deepStrictEqual([st([s(2)], [s(0.3)]), st([s(1.99)], [s(0.3)]), st([s(1.99)], [s(0.05)]), st([s(50)], [s(0.31)]), st([s(2)], []), st([], [])], ['passt', 'innen', 'innen', 'nachweis', 'passt', 'innen']);
  const f = A.feuchte([p([30, 50], 15)], [p([2, 5], 60)]); near(f.innen, 0.45, 1e-9, 'innen kleiner µ'); near(f.aussen, 0.3, 1e-9, 'außen großer µ');
  assert.deepStrictEqual([st([p(null, 15)], []), st([s(2), p(null, 15)], []), st([s(2)], [p(null, 15)]), st([s(2)], [p(null, 15), s(1)])], ['offen', 'passt', 'offen', 'nachweis']);
  const m = haus(5000, 4000), h = (t, a, rules) => texte(teil({ ...m, rules: { ...m.rules, ...rules }, aufbau: { ...leer, [t]: a } }, t));
  assert(/gut: Feuchte: sd innen 2,5 m, außen 0,2 m/.test(h('wand', {}))); assert(/warn: Feuchte: sd innen 0,5 m.*mindestens 2 m/.test(h('wand', { folie: { stoff: 'ohne' } }))); assert(/warn: Feuchte.*Nachweis durch eine Fachperson/.test(h('wand', { platteAussen: { stoff: 'osb' } })));
  assert(/nicht zu beurteilen, für Zementgebundene Platte/.test(h('wand', { platteAussen: { stoff: 'zementplatte' } }))); assert(/info: Feuchte nicht beurteilt/.test(h('wand', { gefach: { stoff: 'ohne' } }))); assert(/2 m nur angenommen/.test(h('wand', {})) && !/nur angenommen/.test(h('wand', { folie: { stoff: 'dampfbremse', sd: 2 } })));
  const auf = { gefach: { stoff: 'ohne' }, folie: { stoff: 'ohne' }, platteAussen: { stoff: 'holzfaserplatte', d: 200 } }; assert(/warn: Gedämmtes Flachdach/.test(h('dach', auf, { roofType: 'flach' }))); assert(!/Gedämmtes Flachdach/.test(h('dach', { ...auf, platteAussen: { stoff: 'schalung' } }, { roofType: 'flach' })));
  assert(/Putz braucht/.test(h('wand', { platteAussen: { stoff: 'osb' }, fassade: { stoff: 'putz' } })) && !/Putz braucht/.test(h('wand', { fassade: { stoff: 'putz' } }))); assert(/Dachziegel passen nicht/.test(h('dach', { deckung: { stoff: 'ziegel' } }, { roofType: 'flach' }))); assert(/Bitumenbahn braucht/.test(h('dach', { deckung: { stoff: 'bitumen' }, platteAussen: { stoff: 'ohne' } })));
  assert(/warn: Holz und Gefach unterscheiden sich/.test(texte(teil({ ...haus(5000, 4000, { t: 120, extDepth: 400, cc: 200 }), aufbau: { ...leer, wand: { gefach: { stoff: 'ohne' }, platteAussen: { stoff: 'holzfaserplatte', d: 20 }, platteInnen: { stoff: 'ohne' } } } }, 'wand')))); assert(/warn: .*Flachdach ohne Hinterlüftung/.test(h('dach', {}, { roofType: 'flach' })));
  assert(/winddichte Schicht/.test(h('wand', { platteAussen: { stoff: 'ohne' } }))); assert(/dem Wetter ausgesetzt/.test(h('wand', { fassade: { stoff: 'ohne' } }))); assert(/keine Eindeckung/.test(h('dach', { deckung: { stoff: 'ohne' } })));
});
test('Startwerte folgen der Gebäudeart, eigene Schichten und „ohne“ bleiben, die Dämmdicke folgt dem Holz', () => {
  const own = { wand: { gefach: { stoff: 'hanf', lam: 0.041 }, innen: { stoff: 'ohne' } }, dach: { deckung: { stoff: 'blech', kg: 6 } } }, stoffe = (m, t) => Object.fromEntries(A.schichten(m, t).map(e => [e.platz, e.stoff]));
  for (const art of ['', ...Object.keys(E.ARTEN)]) for (const roofType of Object.keys(E.ROOFS)) {
    const m = haus(5000, 4000, { roofType }, { bau: { art, land: '', fundament: '' } }), kalt = ['garten', 'garage', 'stall'].includes(art);
    for (const t of ['wand', 'dach']) { const s = stoffe(m, t); assert.deepStrictEqual(Object.keys(s), E.PLAETZE[t]); assert.strictEqual(s.gefach, kalt ? 'ohne' : 'glaswolle', art); for (const [p, x] of Object.entries(s)) assert(x === 'ohne' || A.WAHL[p].includes(x), `${art} ${p}`); }
    const o = { ...m, aufbau: copy(own) }, w = A.schichten(o, 'wand'), g = w.find(e => e.platz === 'gefach'); assert.deepStrictEqual([g.stoff, g.lam, g.d, w[0].stoff], ['hanf', 0.041, 160, 'ohne']); assert.strictEqual(A.schichten(o, 'dach').find(e => e.platz === 'deckung').mass, 6);
    assert.deepStrictEqual(o.aufbau, own, 'Rechnen verändert das Modell nicht');
  }
  const d = r => ['wand', 'dach'].map(t => A.schichten(haus(5000, 4000, r), t).find(e => e.platz === 'gefach').d); assert.deepStrictEqual([d({}), d({ extDepth: 200, rafterH: 240 })], [[160, 200], [200, 240]]);
  const fremd = teil(haus(5000, 4000, {}, { aufbau: { wand: { innen: { stoff: 'lehm' } }, dach: {} } }), 'wand'); assert(/„lehm“ aus der Datei ist unbekannt/.test(texte(fremd))); assert.strictEqual(fremd.liste[0].stoff, 'gipskarton');
});
test('Schichten: Speichern, Öffnen, „Neu“ und kaputte Dateien', () => {
  const voll = {}; for (const t in E.PLAETZE) { voll[t] = {}; for (const p of E.PLAETZE[t]) voll[t][p] = { stoff: A.WAHL[p][0], d: 33.5, lam: 0.04, sd: 0, kg: 7, rho: 50 }; }
  const lies = (aufbau, w = []) => E.sanitize({ ...copy(E.example()), aufbau }, w).aufbau, verlust = aufbau => { const w = []; lies(aufbau, w); return w; }, m = { ...E.example(), aufbau: voll }; assert.deepStrictEqual(lies(copy(voll)), voll); assert.deepStrictEqual(E.sanitize(copy(E.sanitize(copy(m)))), E.sanitize(copy(m)));
  assert.deepStrictEqual(E.blank(m.rules).aufbau, leer); assert.deepStrictEqual(E.example().aufbau, leer); const b = E.blank(m.rules); b.aufbau.wand.innen = { stoff: 'osb' }; assert.deepStrictEqual(E.blank(m.rules).aufbau, leer);
  for (const bad of [undefined, null, 5, 'x', [], { wand: 7 }, { wand: { innen: 'osb' } }, { wand: { innen: { stoff: '<b>' } } }, { wand: { innen: { d: 12 } } }, { wand: { keller: { stoff: 'osb' } } }, JSON.parse('{"__proto__":{"wand":{"innen":{"stoff":"osb"}}}}')]) { assert.deepStrictEqual(lies(bad), leer, JSON.stringify(bad)); assert.strictEqual(verlust(bad).length, bad === undefined ? 0 : 1, JSON.stringify(bad)); }
  assert.deepStrictEqual(lies({ wand: { innen: { stoff: 'osb', d: 0, lam: '0,1', sd: -1, kg: 1e9, x: 1 }, folie: { stoff: 'ohne', sd: 3 } } }), { ...leer, wand: { innen: { stoff: 'osb' }, folie: { stoff: 'ohne' } } });
  // Was nicht übernommen wird, muss benannt sein
  assert.deepStrictEqual(verlust(copy(voll)), []); assert.deepStrictEqual(verlust({ wand: { folie: { stoff: 'dampfbremse', sd: '0,5' }, innen: { stoff: 'stroh-ballen' }, keller: { stoff: 'osb' } }, constructor: {} }), ['wand, folie: sd = 0,5', 'wand, innen: Baustoff stroh-ballen', 'wand, keller', 'Bauteil constructor']);
  for (const [k, f] of Object.entries(oldFiles())) { const w = []; assert.deepStrictEqual(E.sanitize(f, w).aufbau, leer, k); assert.deepStrictEqual(w, [], k); }
  assert.deepStrictEqual(E.moveLine(m, 'v', 6000, 0, 7000, 6200).aufbau, voll); assert.deepStrictEqual(E.optimize(m, 1).model.aufbau, voll); assert.strictEqual(print(m), print(E.example())); assert.deepStrictEqual(E.derive(m).q, E.derive(E.example()).q);
});
test('Vergleich mit den Länderwerten: Höchstwert, Vergleichswert und Rc zählen in die richtige Richtung', () => {
  const v = (erg, land, i) => A.vergleich({ teil: 'wand', ...erg }, L.WERTE[land].u)[i]; assert.deepStrictEqual([v({ U: 0.24 }, 'DE', 0).ok, v({ U: 0.2401 }, 'DE', 0).ok, v({ U: 0.28 }, 'DE', 2).ok, v({ U: 0.2, rc: 4.7 }, 'NL', 0).ok, v({ U: 0.2, rc: 4.69 }, 'NL', 0).ok], [true, false, true, true, false]);
  assert.strictEqual(v({ U: 0.2, rc: 4.8 }, 'NL', 0).ist, 4.8); assert.strictEqual(A.vergleich({ teil: 'dach', U: 0.2 }, [{ art: 'max', dach: null }])[0].ok, null);
});

/* Zweite Abschrift aller Baustoffwerte aus den Quellen: λ | Rohdichte kg/m³ oder kN/m³ | µ. „-“ = in keiner gelesenen Quelle. */
const STOFFWERTE = {
  gipskarton: '0.25 rigips | 680 rigips | 4 10 rigips', profilholz: '0.13 trd | 420 kvh | 40 40 kvh', dielen: '0.13 trd | 420 kvh | 40 40 kvh', eps: '0.04 eps | 30 eps | 20 100 eps', osb: '0.13 trd | 650 trd | 30 50 mu', sperrholz: '0.13 trd | 5kN ec1 | -', spanplatte: '0.18 trd | 8kN ec1 | -',
  glaswolle: '0.04 glaswolle | 40 glaswolle | 1 2 glaswolle', steinwolle: '0.045 steinwolle | - | 1 2 steinwolle', zellulose: '0.04 zellulose | 60 zellulose | 1 2 zellulose', holzfasermatte: '0.052 holzfaser | 55 holzfaser | 1 3 holzfaser', hanf: '0.048 hanf | 90 hanf | 1 2 hanf',
  holzfaserplatte: '0.052 holzfaser | 270 holzfaser | 2 5 holzfaser', zementplatte: '0.23 trd | 12kN ec1 | -', schalung: '0.13 trd | 420 kvh | 40 40 kvh', holzluft: '0.13 trd | 420 kvh | 40 40 kvh', holzdirekt: '0.13 trd | 420 kvh | 40 40 kvh', zementluft: '0.23 trd | 12kN ec1 | -', putz: '1.2 trd | 1600 trd | 15 35 mu', bitumen: '- | - | 20000 20000 mu'
};
test('Baustoffwerte stimmen mit der zweiten Abschrift überein, jeder hat Quelle, Adresse und Stand', () => {
  const S = A.STOFFE, s = (p, kn) => p === null ? '-' : `${Array.isArray(p[0]) ? p[0].join(' ') : kn && ['ec1'].includes(p[1]) ? Math.round(p[0] * 9.81) / 1000 + 'kN' : p[0]} ${p[1]}`;
  const rest = Object.keys(S).filter(k => !(k in STOFFWERTE)); assert.deepStrictEqual(rest, ['dampfbremse', 'ziegel', 'blech']); near(S.ziegel.kg[0] * 9.81, 550, 1e-6, 'Ziegel'); assert.deepStrictEqual([S.ziegel.kg[1], S.blech.kg, S.dampfbremse.sd], ['ziegel', null, 2]);
  for (const [k, t] of Object.entries(STOFFWERTE)) assert.strictEqual([s(S[k].lam), s(S[k].rho, true), s(S[k].mu)].join(' | '), t, k);
  const hosts = ['document.environnement.brussels', 'www.ghz-cham.de', 'application.wiley-vch.de', 'rigips.de', 'www.baunetzwissen.de']; for (const [k, q] of Object.entries(A.QUELLEN)) { assert(hosts.includes(new URL(q.url).hostname) && q.name.length > 10 && (/20\d\d/.test(q.stand) || q.stand === 'Seite ohne Datum'), k); }
  const used = new Set(Object.values(S).flatMap(m => [m.lam, m.rho, m.mu, m.kg]).filter(Boolean).map(p => p[1])); for (const u of used) assert(A.QUELLEN[u], u); for (const p in A.WAHL) for (const x of A.WAHL[p]) assert(S[x], x);
});
test('Anzeige der Schichten: vollständig für jede Gebäudeart, Dachform und jedes Land', () => {
  const src = fs.readFileSync(__dirname + '/app.js', 'utf8').replace(/\r\n/g, '\n'), line = k => src.match(new RegExp(`^  const ${k} = .*$`, 'm'))[0], fn = k => src.match(new RegExp(`^  function ${k}\\([\\s\\S]*?^  \\}$`, 'm'))[0];
  const bau = streng('E', 'Laender', 'Aufbau', 'model', 'D', `${['esc', 'num', 'mm', 'table'].map(line).join('\n')}\n${fn('schichtHTML')}\n${fn('stoffHTML')}\nreturn t => t ? schichtHTML(t) : stoffHTML();`), plain = h => h.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
  for (const art of ['', 'garten', 'wohnen']) for (const roofType of Object.keys(E.ROOFS)) for (const land of ['', ...Object.keys(E.LAENDER)]) {
    const m = haus(5000, 4000, { roofType }, { bau: { art, land, fundament: '' } }), show = bau(E, L, A, m, E.derive(m));
    for (const t of ['wand', 'dach']) { const h = show(t), p = plain(h); assert(!/keine Anforderung (W|m²K)/.test(p), land); assert(!/undefined|NaN|\[object|\bnull\b/.test(h) && !/U-Wert -|<b>-/.test(h), `${art} ${roofType} ${land} ${t}`); if (t === 'dach' && roofType === 'none') continue; for (const pl of E.PLAETZE[t]) assert(h.includes(`id="s-${t}-${pl}-stoff"`), pl); if (land && L.WERTE[land].u !== NH) for (const e of L.WERTE[land].u) assert(p.includes(e.fuer), land); if (land === 'FR') assert(p.includes(NH)); }
  }
  const m = haus(5000, 4000, {}, { bau: { art: '', land: 'NL', fundament: '' } }), show = bau(E, L, A, m, E.derive(m)); assert(/Rc mindestens 4,70 m²K\/W Rc \d,\d\d m²K\/W nicht erfüllt/.test(plain(show('wand')))); assert(/Orientierung, kein Nachweis/.test(show()) && show().includes('nicht hinterlegt') && !/undefined|NaN/.test(show()));
  const zeig = (wand, land = 'DE') => plain(bau(E, L, A, { ...m, bau: { ...m.bau, land }, aufbau: { ...leer, wand } }, E.derive(m))('wand'));
  const luecke = zeig({ gefach: { stoff: 'steinwolle' } }); assert(/kg\/m³ [\d,]+ m² fehlt/.test(luecke) && /über [\d.]+ kg Gewicht, davon/.test(luecke)); assert(!/fehlt|über [\d.]+ kg/.test(zeig({})));
  const schlecht = zeig({ gefach: { stoff: 'ohne' } }), gut = zeig({ platteAussen: { stoff: 'holzfaserplatte', d: 200 } }); assert(/0,28 W\/m²K U \d,\d\d W\/m²K schlechter als der Vergleichswert/.test(schlecht) && !/ erfüllt/.test(schlecht.replace(/nicht erfüllt/g, ''))); assert(/mindestens so gut wie der Vergleichswert/.test(gut) && !/nicht erfüllt/.test(gut)); assert(/sd 2 m Annahme ohne Quelle/.test(plain(show())));
  m.aufbau = { ...leer, wand: { innen: { stoff: 'x<img>' } } }; assert(!bau(E, L, A, m, E.derive(m))('wand').includes('<img>'));
});
test('Eingabe der Schichten: Bereich, Komma und Punkt, Baustoff wird festgehalten', () => {
  const src = fs.readFileSync(__dirname + '/app.js', 'utf8').replace(/\r\n/g, '\n'), line = k => src.match(new RegExp(`^  const ${k} = .*$`, 'm'))[0], handler = src.match(/^  \$\('v-bau'\)\.addEventListener\('change', e => \{   \/\/ Schichten[\s\S]*?^  \}\);$/m)[0];
  const gib = (model, s, k, value) => { let neu = null, meldung = ''; const run = streng('E', 'Aufbau', 'model', 'set', 'flash', 'drawBau', 'aufruf', `${['num', 'mm', 'parse'].map(line).join('\n')}\nconst $ = () => ({ focus() {}, addEventListener: (n, f) => f(aufruf) });\n${handler}`); run(E, A, model, q => { neu = q; }, t => { meldung = t; }, () => {}, { target: { dataset: { s, k }, id: 'x', value } }); return { a: neu && neu.aufbau, meldung }; };
  const m = haus(5000, 4000), alt = copy(m), ok = (s, k, v, soll) => { const g = gib(m, s, k, v), [t, p] = s.split('.'); assert.deepStrictEqual(g.a, { ...leer, [t]: { [p]: soll } }, `${s} ${k} ${v}`); assert.strictEqual(g.meldung, ''); }, nein = (s, k, v) => { const g = gib(m, s, k, v); assert(g.a === null && /Erlaubt sind/.test(g.meldung), `${k} ${v}`); };
  ok('wand.folie', 'sd', '0.500', { stoff: 'dampfbremse', sd: 0.5 }); ok('wand.folie', 'sd', '2.000', { stoff: 'dampfbremse', sd: 2 }); ok('wand.folie', 'sd', '1.500,5', { stoff: 'dampfbremse', sd: 1500.5 }); ok('wand.gefach', 'lam', '0,035', { stoff: 'glaswolle', lam: 0.035 }); ok('wand.innen', 'd', '18', { stoff: 'gipskarton', d: 18 }); ok('dach.deckung', 'stoff', 'blech', { stoff: 'blech' }); ok('dach.deckung', 'stoff', 'ohne', { stoff: 'ohne' }); ok('wand.innen', 'd', '', { stoff: 'gipskarton' });
  for (const [k, v] of [['sd', '-1'], ['sd', '2001'], ['lam', '0'], ['lam', 'x'], ['d', '0.500'], ['d', '900']]) nein('wand.folie', k, v);
  const n = { ...m, aufbau: { ...leer, wand: { gefach: { stoff: 'hanf', lam: 0.04 } } } }; assert.deepStrictEqual(gib(n, 'wand.gefach', 'stoff', 'zellulose').a.wand, { gefach: { stoff: 'zellulose' } }); assert.deepStrictEqual(gib(n, 'wand.gefach', 'stoff', '').a.wand, {}); assert.deepStrictEqual(gib(n, 'wand.gefach', 'lam', '').a.wand, { gefach: { stoff: 'hanf' } }); assert.deepStrictEqual(m, alt);
});
/* ---------- Fundamente ---------- */
const mitArt = (m, fundament, grund = {}, boden = 'ohne') => ({ ...m, bau: { art: '', land: '', fundament }, grund, balken: { boden } }),   // Fundament allein, ohne Holzboden
  gr = (m, zeilen) => { const D = E.derive(m); return { D, F: D.fundament, g: A.gruendung(m, D, zeilen), text: D.fundament.issues.map(i => i.text).join('\n') }; };
const im = (r, x, y) => x > r[0] - 1e-6 && x < r[2] + 1e-6 && y > r[1] - 1e-6 && y < r[3] + 1e-6;
test('Fundamentmengen eines Hauses 6 × 4 m, von Hand gerechnet', () => {   // Achsmaße, Außenkante 6,16 × 4,16; Platte 0,2; Startwerte: Streifen 0,4 breit, 0,8 tief, Kies 0,2
  const m = haus(6000, 4000), p = gr(mitArt(m, 'platte')).g; near(p.beton, 6.16 * 4.16 * 0.2, 1e-9, 'Platte'); near(p.kies, 6.16 * 4.16 * 0.2, 1e-9, 'Kies'); near(p.aushub, 6.16 * 4.16 * 0.2, 1e-9, 'Aushub'); assert.strictEqual(p.gruendung, 0);
  const s = gr(mitArt(m, 'streifen')).g; near(s.gruendung, 2 * 0.4 * (6 + 4) * 0.8, 1e-9, 'Streifen'); near(s.beton, 6.16 * 4.16 * 0.2 + 6.4, 1e-9, 'Beton'); near(s.kies, 5.6 * 3.6 * 0.2, 1e-9, 'Kies zwischen den Streifen'); near(s.aushub, 6.4 + 5.6 * 3.6 * 0.2, 1e-9, 'Aushub');
  near(gr(mitArt(m, 'streifen', { kies: 1000, tiefe: 500 })).g.aushub, 6.4 * 0.625 + 5.6 * 3.6 + (6.16 * 4.16 - 5.6 * 3.6) * 0.5, 1e-9, 'Kies tiefer als die Streifen');
  // Punkte im Abstand bis 1,5 m: lange Seite 5, kurze 4, die vier Ecken zählen einmal
  const q = gr(mitArt(m, 'punkt')); assert.strictEqual(q.F.fuesse.length, 14); near(q.g.beton, 14 * 0.16 * 1, 1e-9, 'Punkte'); near(q.g.aushub, 14 * 0.16 * 0.8, 1e-9, 'Aushub Punkte'); assert.deepStrictEqual([q.g.platte, q.g.kies], [0, 0]);
  assert.strictEqual(gr(mitArt(m, 'punkt', { abstand: 2000 })).F.fuesse.length, 10); near(gr(mitArt(m, 'punkt', { seite: 1500 })).g.aushub, ((7.5 * 5.5) - (4.5 * 2.5)) * 0.8, 1e-9, 'überlappende Punkte zählen einmal');
});
test('Fundamente: L-Form, Pfosten am Streifen, freie Wand und Kreuzung zählen nichts doppelt', () => {
  const l = { ...haus(6000, 4000), segs: E.addSegs(E.roomSegs(0, 0, 6000, 4000), E.roomSegs(0, 4000, 3000, 7000)) }, st = (m, g) => gr(mitArt(m, 'streifen', g)); near(st(l).g.gruendung, 0.4 * 26 * 0.8, 1e-9, 'L-Form: Breite mal Umfang der Achse');
  const post = (x, y) => ({ ...l, posts: [{ id: 's1', x, y, w: 100, d: 100 }] }); near(st(post(4500, 2000)).g.gruendung, 0.4 * 26 * 0.8 + 0.128, 1e-9, 'Pfosten im Raum'); near(st(post(300, 2000)).g.gruendung, 0.4 * 26 * 0.8 + 0.3 * 0.4 * 0.8, 1e-9, 'Pfostenfuß überlappt den Streifen');
  near(st(post(5000, 6000)).g.gruendung, 0.4 * 26 * 0.8 + 0.128 + 0.1 * 0.1 * 0.2, 1e-9, 'Pfosten im Freien mit Sockel bis zum Boden des Hauses');
  const f = haus(6000, 4000); f.segs = E.addSegs(f.segs, [{ x1: 6000, y1: 2000, x2: 8000, y2: 2000 }]); near(st(f).g.gruendung, 6.4 + 2 * 0.4 * 0.8 + 1.92 * 0.16 * 0.2, 1e-9, 'freie Wand mit Sockel bis zur Schwelle');
  const k = { ...haus(6000, 4000), segs: E.addSegs([{ x1: 0, y1: 0, x2: 4000, y2: 0 }], [{ x1: 2000, y1: -2000, x2: 2000, y2: 2000 }]) }, x = gr(mitArt(k, 'streifen')); near(x.g.aushub, (2 * 4.4 * 0.4 - 0.16) * 0.8, 1e-9, 'Kreuzung');
  assert.strictEqual(gr(mitArt(k, 'punkt', { abstand: 2000 })).F.fuesse.length, 5);
  // eine Innenwand bei 3500 teilt die lange Seite dort, ein Pfosten auf einer Wand bekommt keinen eigenen Fuß
  const t = haus(6000, 4000); t.segs = E.addSegs(t.segs, [{ x1: 3500, y1: 0, x2: 3500, y2: 4000 }]); const reihe = q => q.F.fuesse.filter(e => e.y === 0).map(e => Math.round(e.x)); assert.deepStrictEqual(reihe(gr(mitArt(t, 'punkt'))), [0, 1167, 2333, 3500, 4750, 6000]);
  const auf = { ...haus(6000, 4000, { roofType: 'sattel', pitch: 35 }), posts: [{ id: 's1', x: 0, y: 2000, w: 100, d: 100 }] }, oben = gr(mitArt(auf, 'streifen')); assert(oben.D.posts[0].on && oben.D.posts[0].box); assert.strictEqual(oben.F.fuesse.length, 0, 'Pfosten auf der Wand');
  near(A.inhalt([[[0, 0, 1000, 1000], 0, 1000], [[500, 0, 1500, 1000], 500, 2000]], [[[0, 0, 500, 500], 0, 100]]), 1 + 1.5 - 0.25 - 0.025, 1e-12, 'Kisten verschiedener Höhe');
});
test('Jede Außenwand und jeder Pfosten am Boden hat ein Fundament, sonst steht ein Hinweis (Zufallshäuser)', () => {
  let seed = 7; const rnd = (a, b, s = 100) => { seed = (seed * 16807) % 2147483647; return a + Math.floor(seed / 2147483647 * ((b - a) / s + 1)) * s; }; let hinweise = 0, pfosten = 0, innen = 0;
  for (let i = 0; i < 150; i++) {
    const w = rnd(3000, 9000), h = rnd(3000, 8000), m = haus(w, h, { extDepth: [120, 160, 240][i % 3] }); m.segs = E.addSegs(m.segs, E.roomSegs(rnd(0, w), rnd(0, h), w + rnd(1000, 3000), h + rnd(1000, 3000))); if (i % 2) m.segs = E.addSegs(m.segs, [{ x1: -2000, y1: h, x2: 0, y2: h }]);
    m.posts = [1, 2, 3].map(n => ({ id: 's' + n, x: rnd(-1500, w + 2000), y: rnd(-1500, h + 2000), w: 100, d: 140 }));
    for (const boden of ['ohne', 'holz']) for (const art of ['platte', 'streifen', 'punkt']) {
      const { D, F, g, text } = gr(mitArt(m, art, art === 'punkt' ? { abstand: rnd(800, 3000) } : { breite: [200, 400][i % 2] }, boden)), unter = [...F.platte, ...F.streifen, ...F.fuesse.map(f => f.rect)], fest = (r, auf = unter) => { for (let a = 0; a <= 8; a++) for (let b = 0; b <= 4; b++) if (!auf.some(u => im(u, r[0] + (r[2] - r[0]) * a / 8, r[1] + (r[3] - r[1]) * b / 4))) return false; return true; };
      for (const q of D.walls.filter(e => e.cls === 'ext')) {
        if (art === 'punkt') { const s = F.fuesse.filter(f => Math.abs((q.o === 'h' ? f.y : f.x) - q.c) < 1).map(f => q.o === 'h' ? f.x : f.y).filter(v => v > q.n0 - 1 && v < q.n1 + 1).sort((a, b) => a - b); assert(Math.abs(s[0] - q.n0) < 1 && Math.abs(s[s.length - 1] - q.n1) < 1); s.slice(1).forEach((v, j) => assert(v - s[j] <= F.masse.abstand + 1)); }
        else if (!fest(E.wallRect(q), art === 'streifen' ? F.streifen : unter)) {   // unter der Außenwand zählt der Streifen selbst, nicht die Platte darüber
          hinweise++; assert(art === 'platte' ? new RegExp(`Wand.*\\b${q.id}\\b.*neben der Bodenplatte`).test(text) : /schmaler als die Außenwand/.test(text), `${i} ${art} ${q.id}`); }
      }
      for (const p of D.posts.filter(e => e.box && !e.on)) { pfosten++; if (!fest(p.rect)) { hinweise++; assert(art === 'platte' && new RegExp(`Pfosten.*\\b${p.name}\\b.*neben der Bodenplatte`).test(text), `${i} ${art} ${p.name}`); } }
      if (boden === 'holz' && art !== 'platte') for (const [achse, c, a, b] of [...D.walls.filter(q => q.cls !== 'ext').map(q => [q.o, q.c, q.n0, q.n1]), ...D.boden.holz.filter(p => p.role === 'Bodenträger').map(({ box: r }) => r[3] - r[0] > r[4] - r[1] ? ['h', (r[1] + r[4]) / 2, r[0], r[3]] : ['v', (r[0] + r[3]) / 2, r[1], r[4]])]) {   // auch Innenwände und Träger: höchstens ein Abstand ohne Fundament oder tragende Wand
        const st = [a, ...F.fuesse.filter(f => Math.abs((achse === 'h' ? f.y : f.x) - c) < 1).map(f => achse === 'h' ? f.x : f.y).filter(v => v > a && v < b), b].sort((p, q) => p - q); innen++; st.slice(1).forEach((v, j) => assert(v - st[j] <= F.masse.abstand + 200, `${i} ${art} ${achse} ${c}: ${v - st[j]}`)); }
      const o = new Set(F.fuesse.map(f => f.x + ',' + f.y)); assert.strictEqual(o.size, F.fuesse.length); for (const k of ['beton', 'aushub', 'kies', 'platte', 'gruendung']) assert(g[k] >= -1e-9 && Number.isFinite(g[k]), k);
    }
  }
  assert(hinweise > 50 && pfosten > 300 && innen > 1000, `${hinweise} ${pfosten} ${innen}`);
  const l = { ...haus(6000, 4000), segs: E.addSegs(E.roomSegs(0, 0, 6000, 4000), E.roomSegs(0, 4000, 3000, 7000)), posts: [{ id: 's1', x: 5000, y: 6000, w: 100, d: 100 }] }; assert(/Pfosten S1 steht neben der Bodenplatte/.test(gr(mitArt(l, 'platte')).text), 'Kerbe der L-Form'); assert.strictEqual(gr(mitArt(haus(6000, 4000), 'platte')).text, '');
  assert(/schmaler als das Holz/.test(gr(mitArt({ ...l, posts: [{ ...l.posts[0], w: 300 }] }, 'streifen', { seite: 200 })).text)); assert(/brauchen einen Holzboden/.test(gr(mitArt(l, 'punkt')).text));
});
test('Fundamenttiefe: eigene Eingabe vor Landeswert vor Annahme, Frostvergleich je Fall', () => {
  const m = mitArt(haus(5000, 4000), 'streifen'), t = (land, own) => { const g = gr({ ...m, grund: own ? { tiefe: own } : {} }, land ? L.WERTE[land].frost : null).g; return [g.masse.tiefe, g.von]; };
  assert.deepStrictEqual([t(''), t('DE'), t('PL'), t('CZ'), t('FR'), t('PL', 900)], [[800, 'annahme'], [800, 'annahme'], [1400, 'land'], [800, 'land'], [900, 'land'], [900, 'eigen']]);
  for (const k in L.WERTE) if (L.WERTE[k].frost === NH) assert.strictEqual(t(k)[1], 'annahme', k); else for (const e of L.WERTE[k].frost) assert(t(k)[0] >= e.bis, k);
  const v = own => gr({ ...m, grund: { tiefe: own } }, L.WERTE.PL.frost).g.frost.map(e => e.ok); assert.deepStrictEqual([v(1399), v(1400)], [[false], [true]]); assert.deepStrictEqual(gr(mitArt(haus(5000, 4000), 'platte'), L.WERTE.PL.frost).g.frost, []);
});
test('Fundamentmaße: Speichern, Öffnen, „Neu“, kaputte Dateien', () => {
  const grund = { breite: 500, seite: 350.5, abstand: 1800, tiefe: 1000, kies: 0 }, m = { ...E.example(), grund }, w = [], lies = g => { w.length = 0; return E.sanitize({ ...copy(E.example()), grund: g }, w).grund; }; assert.deepStrictEqual(lies(copy(grund)), grund); assert.deepStrictEqual(w, []);
  assert.deepStrictEqual(E.blank(m.rules).grund, {}); assert.deepStrictEqual(E.moveLine(m, 'v', 6000, 0, 7000, 6200).grund, grund); assert.deepStrictEqual(E.optimize(m, 1).model.grund, grund);
  for (const bad of [null, 5, 'x', [1]]) { assert.deepStrictEqual(lies(bad), {}); assert.strictEqual(w.length, 1); } assert.deepStrictEqual(lies({ breite: '500', tiefe: -1, kies: 200, constructor: 1 }), { kies: 200 }); assert.deepStrictEqual(w, ['Fundament, breite = 500', 'Fundament, tiefe = -1', 'Fundament, constructor = 1']); assert.deepStrictEqual(lies(undefined), {}); assert.deepStrictEqual(w, []);
});
test('Anzeige des Fundaments, Betonmengen in Material und CSV, Statik-Hinweis auch für Fundamente', () => {
  const src = fs.readFileSync(__dirname + '/app.js', 'utf8').replace(/\r\n/g, '\n'), line = k => src.match(new RegExp(`^  const ${k} = .*$`, 'm'))[0], fn = k => src.match(new RegExp(`^  function ${k}\\([\\s\\S]*?^  \\}$`, 'm'))[0], plain = h => h.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
  const lauf = m => streng('E', 'Laender', 'Aufbau', 'model', 'D', `const INK = '#000';\n${['esc', 'num', 'mm', 'table', 'frost'].map(line).join('\n')}\n${['txt', 'dim', 'grundHTML', 'grundPlan'].map(k => src.includes('  function ' + k + '(') ? fn(k) : line(k)).join('\n')}\nreturn { html: grundHTML(), druck: grundHTML(true), beton: (Aufbau.bedarf(model, D, frost()).posten.find(p => p.key === 'beton') || { orte: [] }).orte.map(o => [o.name.split(',')[0], '', null, o.netto]) };`)(E, L, A, m, E.derive(m));
  for (const art in E.FUNDAMENTE) for (const land of ['', ...Object.keys(E.LAENDER)]) for (const posts of [[], [{ id: 's1', x: 2500, y: 2000, w: 100, d: 100 }]]) {
    const m = { ...haus(5000, 4000), posts, bau: { art: '', land, fundament: art }, grund: {} }, { html, beton } = lauf(m), p = plain(html), g = gr(m, land ? L.WERTE[land].frost : null).g; assert(!/undefined|NaN|\[object|\bnull\b/.test(html), art + land); assert(/Keine Bemessung/.test(p) && /<svg/.test(html));
    near(beton.reduce((a, z) => a + z[3], 0), g.beton, 1e-9, 'Beton in Material und CSV'); assert.strictEqual(beton.some(z => z[0] === 'Bodenplatte'), art !== 'punkt'); assert(p.includes(`Beton zusammen ${g.beton.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m³`), p);
    assert.strictEqual(/nur eine Annahme ohne Quelle/.test(p), art !== 'platte' && g.von === 'annahme'); assert.strictEqual(/Frostschürze/.test(p), art === 'platte'); if (g.von === 'land' && art !== 'platte') assert(/tief genug/.test(p) && !/nicht tief genug/.test(p), land);
  }
  for (const art in E.FUNDAMENTE) for (const boden of ['holz', 'ohne']) for (const posts of [[], [{ id: 's1', x: 2500, y: 2000, w: 100, d: 100 }]]) {   // mit und ohne Holzboden: Felder und Zeilen passen zum Beton, den es gibt
    const m = { ...haus(5000, 4000), posts, bau: { art: '', land: 'DE', fundament: art }, balken: { boden } }, D = E.derive(m), { html, beton } = lauf(m), p = plain(html), platte = D.fundament.platte.length > 0, name = [art, boden, posts.length].join(); assert(!/undefined|NaN|\[object|\bnull\b/.test(html), name);
    assert.strictEqual(platte, art === 'platte' || (art === 'streifen' && boden === 'ohne'), name); assert.strictEqual(html.includes('Kies unter der Bodenplatte'), platte, name); assert.strictEqual(/Größter Abstand/.test(p), art === 'punkt' || (art === 'streifen' && boden === 'holz'), name);
    assert.strictEqual((p.match(/Größter Abstand/g) || []).length <= 1, true, name); assert.strictEqual(beton.some(z => z[0] === 'Bodenplatte'), platte, name); assert.strictEqual(/hell: Bodenplatte/.test(p), platte, name); assert.strictEqual(/Die Fundamente ragen 200 mm über das Gelände/.test(p), !platte, name); near(beton.reduce((a, z) => a + z[3], 0), A.gruendung(m, D, L.WERTE.DE.frost).beton, 1e-9, name);
  }
  const pl = plain(lauf({ ...haus(5000, 4000), bau: { art: '', land: 'PL', fundament: 'streifen' }, grund: { tiefe: 700 } }).html); assert(/nicht tief genug/.test(pl)); assert(/nur für einen Teil der Lagen/.test(plain(lauf({ ...haus(5000, 4000), bau: { art: '', land: 'PL', fundament: 'streifen' }, grund: { tiefe: 1000 } }).html))); assert(/deine Tiefe ist deshalb nicht verglichen/.test(plain(lauf({ ...haus(5000, 4000), bau: { art: '', land: 'DE', fundament: 'streifen' }, grund: { tiefe: 700 } }).html)));
  assert(/noch keine Wände/.test(lauf(E.blank(E.PRESETS.de)).html));
  const lies = f => fs.readFileSync(__dirname + '/' + f, 'utf8').replace(/\s+/g, ' '), seite = lies('index.html'); assert(/Keine Statik!.{0,60}nichts statisch berechnet, auch kein Fundament/.test(seite), 'Leiste'); assert(/keinerlei statische Berechnungen.{0,140}alle Fundamente/.test(seite), 'Startfenster'); assert(/Keine statische Berechnung!.{0,90}Fundament/.test(line('NOTE')), 'Druck'); assert(/auch nicht für Fundamente/.test(fn('csv')), 'CSV'); assert(/KEINE STATIK!.{0,200}alle Fundamente/.test(lies('README.md')), 'README');
});
/* ---------- Holzboden und Decke ---------- */
const mitHolz = (m, fundament, balken = {}, land = '', art = '') => ({ ...m, bau: { art, land, fundament }, balken }), rolle = (d, r) => d.pieces.filter(p => p.role === r);
test('Holzboden und Decke eines Raums 5 × 4 m, von Hand gezählt', () => {
  const m = haus(5000, 4000, { roofType: 'none' }), d = E.derive(mitHolz(m, 'punkt', { decke: 'holz' })), len = r => rolle(d, r).map(p => p.len).sort((a, b) => a - b);
  // Innenmaß 4840 × 3840. Ein Träger teilt die 3840 in 2 × 1870; Bodenbalken: Rand, 7 im Raster 625, Rand = 9 je Feld
  assert.deepStrictEqual(len('Randbalken'), [3840, 3840, 5160, 5160]); assert.deepStrictEqual(len('Bodenträger'), [4840]); assert.deepStrictEqual(len('Bodenbalken'), Array(18).fill(1870)); assert.deepStrictEqual(len('Deckenbalken'), Array(9).fill(3840));
  assert.deepStrictEqual([rolle(d, 'Randbalken')[0].sec, rolle(d, 'Bodenträger')[0].sec, rolle(d, 'Bodenbalken')[0].sec], [[160, 200], [100, 200], [80, 200]]); for (const p of d.boden.holz) assert.deepStrictEqual([p.box[2], p.box[5]], [-222, -22]); for (const p of d.decke.holz) assert.deepStrictEqual([p.box[2], p.box[5]], [2400, 2600]);
  near(d.boden.flaeche, 5.16 * 4.16, 1e-9, 'Platte'); assert.strictEqual(d.fundament.fuesse.length, 14 + 3); assert.strictEqual(d.buy.tooLong.length, 0);
  assert.strictEqual(E.derive(mitHolz(m, 'punkt', { spann: 4000 })).boden.holz.filter(p => p.role === 'Bodenbalken').length, 9); const pl = E.derive(mitHolz(m, 'platte', { boden: 'holz' })); assert.deepStrictEqual([rolle(pl, 'Bodenträger').length, rolle(pl, 'Bodenbalken').length], [0, 9]);
});
test('Startwerte: Holzboden nur bei Punktfundamenten, Decke nie, eigene Wahl bleibt', () => {
  const m = haus(5000, 4000), hat = (f, b) => { const d = E.derive(mitHolz(m, f, b)); return [!!d.boden, !!d.decke]; };
  assert.deepStrictEqual([hat('platte'), hat('streifen'), hat('punkt'), hat('punkt', { boden: 'ohne' }), hat('platte', { boden: 'holz', decke: 'holz' }), hat('platte', { decke: 'ohne' })], [[false, false], [false, false], [true, false], [false, false], [true, true], [false, false]]);
  const text = b => E.derive(mitHolz(m, 'punkt', b)).issues.map(i => i.text).join(); assert(/brauchen einen Holzboden/.test(text({ boden: 'ohne' })) && !/brauchen einen Holzboden/.test(text({})));
  for (const f of Object.values(oldFiles())) { const d = E.derive(E.sanitize(f)); assert(!d.boden && !d.decke); }
});
test('Holzboden und Decke: keine Überschneidung, jedes Ende liegt auf, kein Feld zu weit (Zufallshäuser)', () => {
  let seed = 11; const rnd = (a, b, s = 100) => { seed = (seed * 16807) % 2147483647; return a + Math.floor(seed / 2147483647 * ((b - a) / s + 1)) * s; }, el = a => a[rnd(0, a.length - 1, 1)]; let balken = 0, stoss = 0, pfosten = 0;
  for (let i = 0; i < 160; i++) {
    const w = rnd(2500, 11000), h = rnd(2500, 9000), preset = el(['de', 'nord', 'us']), m = { ...E.blank({ ...copy(E.PRESETS[preset]), preset, roofType: el(Object.keys(E.ROOFS)), pitch: rnd(5, 45, 5), extDepth: el([120, 160, 240]) }), segs: E.addSegs([], E.roomSegs(0, 0, w, h)) };
    if (i % 3 === 0) m.segs = E.addSegs(m.segs, E.roomSegs(rnd(500, w - 500), rnd(500, h - 500), w + rnd(1000, 3000), h + rnd(1000, 3000))); if (i % 3 === 1) { const x = rnd(1200, w - 1200), y = rnd(1200, h - 1200); m.segs = E.addSegs(E.addSegs(m.segs, [{ x1: x, y1: 0, x2: x, y2: h }]), [{ x1: 0, y1: y, x2: x, y2: y }]); }
    m.posts = [1, 2].map(n => ({ id: 's' + n, x: rnd(-500, w + 500, 50), y: rnd(-500, h + 500, 50), w: 100, d: 140 })); if (i % 2) m.beams = [{ id: 'b1', x1: 0, y1: rnd(800, h - 800), x2: w, y2: 0, w: 100, h: 200 }].map(b => ({ ...b, y2: b.y1 }));
    const art = el(['platte', 'streifen', 'punkt']), g = { boden: 'holz', decke: 'holz', bodenB: el([60, 80, 120]), bodenH: el([160, 240]), bodenCC: el([400, 625]), deckeCC: el([400, 625]), deckeB: el([60, 100]), spann: el([2000, 3500]) }, d = E.derive(mitHolz(m, art, g)), name = `${i} ${preset} ${art} ${m.rules.roofType} ${w}×${h}`;
    const neu = d.pieces.filter(p => p.wall === 'Boden' || p.wall === 'Decke'), eben = d.pieces.filter(p => p.roof && Math.abs(p.roof.ang) < 1e-9).map(({ role, roof: { c, dir, size: [l, b, t] } }) => { const x = Math.abs(dir[0]) * l + Math.abs(dir[1]) * b, y = Math.abs(dir[1]) * l + Math.abs(dir[0]) * b; return { role, box: [c[0] - x / 2, c[1] - y / 2, c[2] - t / 2, c[0] + x / 2, c[1] + y / 2, c[2] + t / 2] }; }), kisten = [...d.pieces.filter(p => p.box), ...eben], max = Math.max(...m.rules.stock);
    for (const p of neu) for (const q of kisten) if (p !== q) assert(![0, 1, 2].every(k => Math.min(p.box[k + 3], q.box[k + 3]) - Math.max(p.box[k], q.box[k]) > 0.11), `${name}: ${p.role} ${p.box} in ${q.role} ${q.box}`);
    // schräge Dachhölzer: Punkte im Holz dürfen in keinem Deckenbalken liegen
    for (const p of d.pieces.filter(p => p.roof)) { const { c, dir, ang, size: [l, b, hh] } = p.roof, C = Math.cos(ang), S = Math.sin(ang); for (let a = -20; a <= 20; a++) for (const u of [-0.45, 0, 0.45]) for (const v of [-0.48, 0, 0.48]) { const A_ = a / 20 * 0.499 * l, U = u * b, V = v * hh, x = c[0] + dir[0] * (C * A_ - S * V) - dir[1] * U, y = c[1] + dir[1] * (C * A_ - S * V) + dir[0] * U, z = c[2] + S * A_ + C * V; if (d.decke) for (const q of d.decke.holz) assert(!(x > q.box[0] + 1 && x < q.box[3] - 1 && y > q.box[1] + 1 && y < q.box[4] - 1 && z > q.box[2] + 1 && z < q.box[5] - 1), `${name}: ${p.role} im Deckenbalken`); } }
    // Maße in der Liste = Maße der Kiste
    for (const p of neu) { const e = [0, 1, 2].map(k => p.box[k + 3] - p.box[k]).sort((a, b) => a - b), f = [...p.sec, p.len].sort((a, b) => a - b); e.forEach((v, k) => near(v, f[k], 0.15, name + p.role)); assert(p.len >= 100, name); }
    // unter jeder Wand liegt auf ganzer Länge Holz
    const auf = (x, y, list) => list.some(q => x > q.box[0] - 0.2 && x < q.box[3] + 0.2 && y > q.box[1] - 0.2 && y < q.box[4] + 0.2);
    for (const q of d.walls) { const r = E.wallRect(q); for (let k = 0; k <= 20; k++) assert(auf(r[0] + (r[2] - r[0]) * k / 20, r[1] + (r[3] - r[1]) * k / 20, d.boden.holz.filter(p => /Randbalken|Bodenträger/.test(p.role))), `${name}: ${q.id} ohne Balken`); }
    // beide Enden stoßen an ein tragendes Teil oder an die nächste Länge
    const waende = d.walls.map(q => { const r = E.wallRect(q); return { box: [r[0], r[1], 0, r[2], r[3], 0] }; }), sonst = kisten.filter(p => p.wall !== 'Boden' && p.wall !== 'Decke');
    for (const p of neu.filter(p => /Bodenbalken|Deckenbalken/.test(p.role))) { balken++; const k = p.box[3] - p.box[0] > p.box[4] - p.box[1] ? 0 : 1, mitte = (p.box[1 - k] + p.box[4 - k]) / 2; if (Math.abs(p.len - (p.box[k + 3] - p.box[k])) > 0.2) continue; for (const e of [p.box[k] - 1, p.box[k + 3] + 1]) { const nach = p.wall === 'Boden' ? d.boden.holz.filter(q => q !== p) : [...waende, ...sonst], an = [-0.45, 0, 0.45].some(t => { const c = mitte + t * (p.box[4 - k] - p.box[1 - k]); return k ? auf(c, e, nach) : auf(e, c, nach); }); assert(an, `${name}: ${p.role} ${p.box} endet frei`); } }
    // Abstand: an jeder freien Stelle im Raum liegt der nächste Balken höchstens ein Raster entfernt
    for (const r of d.rooms) for (const c of r.cells) for (let n = 0; n < 49; n++) { const x = c[0] + (c[2] - c[0]) * (n % 7 + 0.5) / 7, y = c[1] + (c[3] - c[1]) * (Math.floor(n / 7) + 0.5) / 7; for (const [l, cc] of [[d.boden.holz, g.bodenCC], [[...d.decke.holz, ...waende, ...sonst], g.deckeCC]]) assert(l.some(q => { const dx = Math.max(q.box[0] - x, x - q.box[3], 0), dy = Math.max(q.box[1] - y, y - q.box[4], 0); return Math.hypot(dx, dy) <= cc / 2; }), `${name}: Lücke bei ${x}, ${y}`); }
    // Stöße der Balken unter den Wänden liegen auf einem Fundament
    if (art === 'punkt') for (const q of d.walls) { const k = q.o === 'h' ? 0 : 1, r = E.wallRect(q); for (const p of d.boden.holz.filter(p => /Randbalken|Bodenträger/.test(p.role) && p.box[k] >= r[k] - 0.2 && p.box[k + 3] < r[k + 2] - 1 && Math.abs((p.box[1 - k] + p.box[4 - k]) / 2 - q.c) < 1)) { stoss++; assert(d.fundament.fuesse.some(f => Math.abs((k ? f.x : f.y) - q.c) < 1 && Math.abs((k ? f.y : f.x) - p.box[k + 3]) < 1), `${name}: Stoß ohne Fundament`); } }
    for (const p of d.boden.holz) if (p.len > max + 0.1) assert(d.issues.some(q => /länger als die längste Lagerlänge/.test(q.text)), name);
    for (const p of d.posts.filter(p => p.box && !p.on)) { pfosten++; assert(d.boden.holz.some(q => q.role === 'Auflagerholz' && Math.abs(q.box[0] - p.rect[0]) < 0.1 && Math.abs(q.box[1] - p.rect[1]) < 0.1), name); }
    near(d.buy.net + d.buy.tooLong.reduce((a, p) => a + p.len, 0), d.pieces.reduce((a, p) => a + p.len, 0), 1, 'Einkauf');
  }
  assert(balken > 3000 && stoss > 20 && pfosten > 100, `${balken} ${stoss} ${pfosten}`);
});
test('Fundament unter dem Holzboden: Streifen ohne Platte, Punkte gleich groß, Pfosten im Freien bis oben', () => {
  const m = haus(6000, 4000), g = (f, b, x = m) => { const q = mitHolz(x, f, b), D = E.derive(q); return { D, ...A.gruendung(q, D, null) }; };
  const s = g('streifen', { boden: 'holz' }), n = s.D.fundament.fuesse.length; assert.strictEqual(n, 3); assert.strictEqual(s.platte + s.kies, 0);   // ein Träger, 5840 lang: 3 Füße
  near(s.beton, 6.4 + (6.16 * 4.16 - 5.84 * 3.84) * 0.2 + 3 * 0.16 * 1, 1e-9, 'Streifen mit Sockel und Füßen'); near(s.aushub, 6.4 + 3 * 0.16 * 0.8, 1e-9, 'Aushub');
  // Innenwand bei 3000 über die kurze Seite: 4000 lang, zwei Füße dazwischen, keine auf den Streifen
  const iw = g('streifen', { boden: 'holz', spann: 6000 }, { ...m, segs: E.addSegs(m.segs, [{ x1: 3000, y1: 0, x2: 3000, y2: 4000 }]) }).D.fundament.fuesse.map(f => [f.x, Math.round(f.y)]); assert.deepStrictEqual(iw, [[3000, 1333], [3000, 2667]]);
  const p = g('punkt', {}), o = g('punkt', { boden: 'ohne' }); near(p.beton / p.D.fundament.fuesse.length, 0.16, 1e-9, 'je Punkt 0,4 × 0,4 × 1,0'); near(o.beton / o.D.fundament.fuesse.length, 0.16, 1e-9, 'ohne Boden gleich');
  const pl = g('platte', { boden: 'holz' }); near(pl.beton, 6.16 * 4.16 * 0.2, 1e-9, 'Platte bleibt'); assert.strictEqual(pl.D.fundament.fuesse.length, 0);
  const d = g('punkt', {}, { ...m, posts: [{ id: 's1', x: 8000, y: 2000, w: 100, d: 100 }, { id: 's2', x: 1500, y: 1500, w: 100, d: 100 }] }).D, h = d.boden.holz.filter(q => q.role === 'Auflagerholz').map(q => q.len); assert.deepStrictEqual(h, [222, 200]);
});
test('Schichten von Holzboden, Decke und Fußboden auf der Platte, von Hand nachgerechnet', () => {
  const m = haus(5000, 4000), r = (t, f, b, art = 'wohnen', auf = {}) => teil({ ...mitHolz(m, f, b, '', art), aufbau: { ...leer, [t]: auf } }, t), hand = (f, rest, h, x) => 2 / (1 / (f / (rest + h) + (1 - f) / (rest + x)) + rest + 1 / (f / h + (1 - f) / x));
  // Boden: Holz im Grundriss = 2 × 5,16 + 2 × 3,84 (0,16 breit) + 4,84 × 0,10 + 18 × 1,87 × 0,08
  const f = (2 * 5.16 * 0.16 + 2 * 3.84 * 0.16 + 4.84 * 0.1 + 18 * 1.87 * 0.08) / (5.16 * 4.16), b = r('boden', 'punkt', {}); near(b.f, f, 1e-9, 'Holzanteil Boden'); near(b.U, hand(f, 0.17 + 0.02 / 0.13 + 0.022 / 0.13 + 0.04 / 0.052 + 0.04, 0.2 / 0.13, 5), 1e-6, 'U Holzboden');
  near(b.liste.reduce((a, e) => a + (e.kg || 0), 0), 4.84 * 3.84 * 8.4 + 5.16 * 4.16 * (14.3 + (1 - f) * 8 + 10.8), 1e-6, 'Gewicht der Schichten'); near(b.gewicht.holz, f * 5.16 * 4.16 * 0.2 * 420, 1e-6, 'Gewicht der Balken');
  near(r('boden', 'punkt', {}, 'wohnen', { gefach: { stoff: 'ohne' } }).U, hand(f, 0.17 + 0.042 / 0.13 + 0.04 / 0.052 + 0.04, 0.2 / 0.13, 0.22), 1e-6, 'leeres Gefach nach unten');
  const fd = 9 * 0.08 / 4.84, k = r('decke', 'platte', { decke: 'holz' }, 'wohnen', { gefach: { stoff: 'glaswolle' }, platteAussen: { stoff: 'osb' } }); near(k.f, fd, 1e-9, 'Holzanteil Decke'); near(k.U, hand(fd, 0.1 + 0.05 + 0.015 / 0.13 + 0.1, 0.2 / 0.13, 5), 1e-6, 'U Decke');
  const p = r('platte', 'platte', {}); assert.strictEqual(p.U, null); near(p.rc, 0.02 / 0.13 + 0.016 / 0.18 + 2.5, 1e-9, 'R auf der Platte'); near(p.liste[0].flaeche, 4.84 * 3.84, 1e-9, 'Fläche'); assert(/keinen U-Wert/.test(texte(p)) && /Raumhöhe um 141 mm/.test(texte(p)));
  const auf = r('boden', 'platte', { boden: 'holz' }); assert(auf.U === null && /keinen U-Wert/.test(texte(auf)) && !/Außenluft angenommen/.test(texte(auf))); assert(/Außenluft angenommen/.test(texte(b)));
  for (const x of [b, p, k]) assert(/warn: Feuchte nicht beurteilt/.test(texte(x)) && !/ohne Rechnung auskommt/.test(texte(x))); assert(/fehlt eine Platte, die sie hält/.test(texte(r('boden', 'punkt', {}, 'wohnen', { platteAussen: { stoff: 'ohne' } }))));
  // was es nicht gibt, bleibt leer; die Platte oben gehört zum Holzboden und folgt seiner Dicke
  assert.deepStrictEqual([r('boden', 'platte', {}).leer, r('decke', 'platte', {}).leer, r('platte', 'punkt', {}).leer, r('platte', 'platte', { boden: 'holz' }).leer], ['', '', '', '']); const o = r('boden', 'punkt', { deck: 30 }, '', { platteInnen: { stoff: 'ohne', d: 9 } }).liste[1]; assert.deepStrictEqual([o.stoff, o.d], ['osb', 30]); assert.deepStrictEqual(r('boden', 'punkt', {}, '', { platteInnen: { stoff: 'osb', d: 9 } }).liste[1].stumm, ['d']); assert.strictEqual(r('boden', 'punkt', { deck: 30 }, '', { platteInnen: { stoff: 'schalung', d: 9 } }).liste[1].d, 30);
  // Vergleich: Holzboden mit „Boden über Außenluft“, gegen Erdreich gar nicht
  assert.deepStrictEqual(A.vergleich({ ...b, U: 0.2 }, L.WERTE.PL.u).map(e => e.soll), L.WERTE.PL.u.map(e => e.luft)); for (const k in L.WERTE) if (L.WERTE[k].u !== NH) { assert(L.WERTE[k].u.every(e => e.luft !== undefined), k); assert.strictEqual(A.vergleich(b, L.WERTE[k].u).length, L.WERTE[k].u.length, k); }   // keine Vorgabe verschwindet still
  assert.deepStrictEqual(A.vergleich(p, L.WERTE.PL.u), []); assert.deepStrictEqual(A.vergleich(auf, L.WERTE.PL.u), []); assert.deepStrictEqual(A.vergleich(k, L.WERTE.PL.u), []);
  for (const art of ['', ...Object.keys(E.ARTEN)]) for (const t of ['boden', 'platte', 'decke']) for (const e of A.schichten(mitHolz(m, 'platte', {}, '', art), t)) assert((e.stoff === 'ohne' && !A.pflicht(t, e.platz)) || A.wahl(t, e.platz).includes(e.stoff), `${art} ${t} ${e.platz}`);
});
test('Boden und Decke: Speichern, Öffnen, „Neu“, kaputte Dateien, Hinweise', () => {
  const balken = { boden: 'holz', decke: 'ohne', bodenB: 60, bodenH: 220, bodenCC: 500, spann: 3000, deck: 25, deckeB: 100, deckeH: 180, deckeCC: 400 }, m = { ...E.example(), balken }, w = [], lies = b => { w.length = 0; return E.sanitize({ ...copy(E.example()), balken: b }, w).balken; };
  assert.deepStrictEqual(lies(copy(balken)), balken); assert.deepStrictEqual(w, []); assert.deepStrictEqual(E.blank(m.rules).balken, {}); assert.deepStrictEqual(E.moveLine(m, 'v', 6000, 0, 7000, 6200).balken, balken); assert.deepStrictEqual(E.optimize(m, 1).model.balken, balken);
  // sehr kurze Lagerlängen: die Rechnung endet, kein Stück ist länger als die Lagerlänge
  for (const stock of [[300], [700]]) { const d = E.derive({ ...mitHolz(haus(5000, 4000, { stock }), 'platte', { boden: 'holz' }) }), l = d.boden.holz.map(p => p.len); assert(l.every(v => v > 0 && v <= stock[0] + 0.1), String(stock)); }
  for (const bad of [null, 7, []]) { assert.deepStrictEqual(lies(bad), {}); assert.strictEqual(w.length, 1); } assert.deepStrictEqual(lies({ boden: 'beton', decke: 1, bodenH: -5, deck: '22', toString: 1, spann: 2000 }), { spann: 2000 }); assert.strictEqual(w.length, 5);
  const t = (rules, ops, mehr) => E.derive({ ...mitHolz(haus(5000, 4000, rules), 'platte', { decke: 'holz', ...mehr }), ops }).issues.map(i => i.text).join('\n'); assert(/Flachdach.*doppelt/.test(t({ roofType: 'flach' }, [])) && !/doppelt/.test(t({}, []))); const hoch = [{ ...fenster[0], sill: 1000, h: 1310 }]; assert(/Wand W2 reichen bis in die Deckenbalken/.test(t({}, hoch, { deckeH: 300 })) && !/reichen bis/.test(t({}, hoch)) && !/reichen bis/.test(t({}, fenster))); assert(/bis 3,84 m frei/.test(t({}, [])));
  // flaches Walmdach: über der Innenecke liegt der Gratsparren 61,1 mm unter der Wandhöhe (mit einer Probe aus Punkten im Holz gemessen), abgerundet auf ganze mm, steil genug bleibt die Decke oben
  const w2 = pitch => E.derive(mitHolz(haus(6400, 4400, { roofType: 'walm', pitch }), 'platte', { decke: 'holz' })), oben = d => d.decke.holz[0].box[5]; assert.deepStrictEqual([oben(w2(15)), oben(w2(35))], [2538, 2600]); assert(/62 mm unter der Wandhöhe/.test(w2(15).issues.map(i => i.text).join()) && !/unter der Wandhöhe/.test(w2(35).issues.map(i => i.text).join()));
});
test('Anzeige und Eingabe von Boden und Decke für alle Kombinationen', () => {
  const src = fs.readFileSync(__dirname + '/app.js', 'utf8').replace(/\r\n/g, '\n'), line = k => src.match(new RegExp(`^  const ${k} = .*$`, 'm'))[0], fn = k => src.match(new RegExp(`^  function ${k}\\([\\s\\S]*?^  \\}$`, 'm'))[0], plain = h => h.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
  const lauf = m => streng('E', 'Laender', 'Aufbau', 'model', 'D', `const INK = '#000';\n${['esc', 'num', 'mm', 'table', 'frost'].map(line).join('\n')}\n${['balkenHTML', 'schichtHTML'].map(fn).join('\n')}\nreturn { b: balkenHTML(), s: t => schichtHTML(t), beton: (Aufbau.bedarf(model, D, frost()).posten.find(p => p.key === 'beton') || { orte: [] }).orte.map(o => [o.name, '', null, o.netto]) };`)(E, L, A, m, E.derive(m));
  for (const f in E.FUNDAMENTE) for (const boden of ['', 'holz', 'ohne']) for (const decke of ['', 'holz']) for (const land of ['', 'DE', 'FR', 'NL']) for (const art of ['garten', 'wohnen']) {
    const balken = { ...(boden && { boden }), ...(decke && { decke }) }, m = mitHolz(haus(5000, 4000), f, balken, land, art), D = E.derive(m), q = lauf(m), alles = q.b + ['platte', 'boden', 'wand', 'decke', 'dach'].map(q.s).join(''), p = plain(alles), name = [f, boden, decke, land, art].join(); assert(!/undefined|NaN|\[object|\bnull\b/.test(alles), name);
    assert.deepStrictEqual([/Holzboden: Schichten von oben/.test(p), /Decke: Schichten von unten/.test(p), /Fußboden auf der Bodenplatte: Schichten/.test(p)], [!!D.boden, !!D.decke, !D.boden && f !== 'punkt'], name);
    for (const t of ['platte', 'boden', 'decke']) for (const pl of E.PLAETZE[t]) { const s = q.s(t).match(new RegExp(`<select[^>]*id="s-${t}-${pl}-stoff"[^]*?</select>`)); if (s) assert.deepStrictEqual([...s[0].matchAll(/value="(\w+)"/g)].map(x => x[1]), [...(t === 'boden' && pl === 'platteInnen' ? [] : ['ohne']), ...A.wahl(t, pl)], `${name} ${t} ${pl}`); }
    assert(!alles.includes('id="s-boden-platteInnen-d"') && !/id="s-boden-platteInnen-stoff"[^]*?<option value="ohne"/.test((q.s('boden').match(/<select[^>]*id="s-boden-platteInnen-stoff"[^]*?<\/select>/) || [''])[0]), name); near(q.beton.reduce((a, z) => a + z[3], 0), A.gruendung(m, D, land ? L.WERTE[land].frost : null).beton, 1e-9, name);
  }
  const handler = src.match(/^  \$\('v-bau'\)\.addEventListener\('change', e => \{   \/\/ Boden und Decke[\s\S]*?^  \}\);$/m)[0], gib = (b, value, balken = {}) => { let neu = null, meldung = ''; const m = { ...haus(5000, 4000), balken }; streng('E', 'model', 'set', 'flash', 'drawBau', 'aufruf', `${['mm', 'parse'].map(line).join('\n')}\nconst $ = () => ({ focus() {}, addEventListener: (n, f) => f(aufruf) });\n${handler}`)(E, m, q => { neu = q.balken; }, t => { meldung = t; }, () => {}, { target: { dataset: { b }, id: 'x', value } }); return meldung || neu; };
  assert.deepStrictEqual([gib('boden', 'holz'), gib('boden', '', { boden: 'holz' }), gib('bodenH', '220'), gib('spann', '3.000'), gib('bodenH', '', { bodenH: 220, deck: 25 })], [{ boden: 'holz' }, {}, { bodenH: 220 }, { spann: 3000 }, { deck: 25 }]); for (const v of ['9', 'x', '900']) assert(/Erlaubt sind 80 bis 400/.test(gib('bodenH', v)));
});
/* ---------- Plattenplan ---------- */
const alleOhne = () => Object.fromEntries(Object.entries(E.PLAETZE).map(([t, l]) => [t, Object.fromEntries(l.map(p => [p, { stoff: 'ohne' }]))]));
test('Plattenplan eines Hauses 5 × 4 m, von Hand belegt und zugeschnitten', () => {
  const plan = (h, ops = [], art = {}) => { const a = alleOhne(); a.wand.platteAussen = { stoff: 'osb', d: 15 }; Object.assign(a.wand, art); const m = { ...haus(5000, 4000, { roofType: 'none', height: h }), ops, aufbau: a }, D = E.derive(m); return A.plattenplan(m, D); }, maße = g => g.pos.map(p => [p.b, p.l, p.n]);
  // Von außen gesehen, links beginnend. Süden 5160: 4 × 1250 + 160. Norden läuft gegen das Raster: 160 + 625 = 785, 3 × 1250, 625.
  // Westen 4160, das Raster beginnt 160 hinter der Ecke: 785, 2 × 1250, 875. Osten dagegen: 875, 2 × 1250, 785. Auf Resten geht nur 160 neben 875
  const p = plan(2500), g = p.gruppen[0]; assert.strictEqual(p.gruppen.length, 1); assert.deepStrictEqual(maße(g), [[1250, 2500, 11], [875, 2500, 2], [785, 2500, 3], [625, 2500, 1], [160, 2500, 1]]); assert.strictEqual(g.stueck, 17); near(g.netto, 2 * (5.16 + 4.16) * 2.5, 1e-9, 'Fläche'); near(g.verschnitt, 17 * 3.125 - 46.6, 1e-9, 'Verschnitt'); assert.deepStrictEqual(p.hinweise, []);
  // 100 mm höher: ein Streifen je Spalte, 1250 × 100; 24 Stück passen mit 4 mm Schnitt in eine Platte
  const q = plan(2600); assert(/Streifen von 100 mm/.test(q.hinweise.join())); assert.deepStrictEqual(maße(q.gruppen[0]).filter(e => e[1] === 100), [[1250, 100, 11], [875, 100, 2], [785, 100, 3], [625, 100, 1], [160, 100, 1]]); assert.strictEqual(q.gruppen[0].stueck, 18);
  // Fenster 1200 × 1200 mittig in der Südwand, Brüstung 900: 2500 ± 600 ab Achse = 1980 bis 3180 ab Außenecke, also je Platte ein Ausschnitt
  const f = plan(2500, fenster).gruppen[0], aus = f.pos.filter(e => !e.voll).map(e => [e.b, e.l, e.form.aus]); assert.deepStrictEqual(aus.sort((a, b) => a[2][0][0] - b[2][0][0]), [[1250, 2500, [[0, 900, 680, 2100]]], [1250, 2500, [[730, 900, 1250, 2100]]]]); near(f.netto, 46.6 - 1.44, 1e-9, 'ohne Fenster');
  assert.deepStrictEqual(plan(2500, [], { platteAussen: { stoff: 'ohne' } }).gruppen, []); assert.strictEqual(plan(2500, [], { platteInnen: { stoff: 'osb', d: 15 } }).gruppen.length, 1); assert.strictEqual(plan(2500, [], { platteInnen: { stoff: 'osb', d: 18 } }).gruppen.length, 2); assert.deepStrictEqual(A.plattenplan(E.blank(E.PRESETS.de), E.derive(E.blank(E.PRESETS.de))).gruppen, []);
});
test('Plattenplan: Fläche geht auf, Fugen liegen auf Holz, jedes Teil liegt genau einmal auf einer Platte (Zufallshäuser)', () => {
  let seed = 23; const rnd = (a, b, s = 100) => { seed = (seed * 16807) % 2147483647; return a + Math.floor(seed / 2147483647 * ((b - a) / s + 1)) * s; }, el = a => a[rnd(0, a.length - 1, 1)]; let fugen = 0, schraeg = 0, ausschnitt = 0, stueck = 0;
  const poly = p => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2;
  for (let i = 0; i < 90; i++) {
    const w = rnd(3000, 11000), h = rnd(3000, 9000), preset = el(['de', 'nord', 'us']), m = { ...E.blank({ ...copy(E.PRESETS[preset]), preset, roofType: el(Object.keys(E.ROOFS)), pitch: rnd(10, 45, 5), kerf: el([0, 4]) }), segs: E.addSegs([], E.roomSegs(0, 0, w, h)) };
    if (i % 3 === 0) m.segs = E.addSegs(m.segs, E.roomSegs(rnd(500, w - 500), rnd(500, h - 500), w + rnd(1000, 3000), h + rnd(1000, 3000))); if (i % 3 === 1) m.segs = E.addSegs(m.segs, [{ x1: 1500, y1: 0, x2: 1500, y2: h }, { x1: 1500, y1: 1400, x2: w, y2: 1400 }]);
    m.ops = [{ id: 'o1', kind: 'window', o: 'h', x: w / 2 + 300, y: 0, w: 1000, h: 1000, sill: 900 }, { id: 'o2', kind: 'door', o: 'v', x: 0, y: h / 2 + 400, w: 900, h: 2050 }, { id: 'o3', kind: 'door', o: 'v', x: 1500, y: h / 2 + 500, w: 800, h: 2000 }]; m.bau = { art: el(['wohnen', 'garten']), land: '', fundament: el(['platte', 'streifen', 'punkt']) }; m.balken = { decke: el(['holz', 'ohne']) };
    m.aufbau = { ...leer, wand: { innen: { stoff: 'gipskarton' }, platteInnen: { stoff: 'osb' }, platteAussen: { stoff: 'holzfaserplatte' } }, dach: { innen: { stoff: 'gipskarton' }, platteAussen: { stoff: 'osb' } }, decke: { innen: { stoff: 'gipskarton' }, platteAussen: { stoff: 'osb' } }, platte: { platteInnen: { stoff: 'spanplatte' } }, boden: { platteAussen: { stoff: 'zementplatte' } } };
    const D = E.derive(m), R = m.rules, W = R.panelW, H = R.panelH, p = A.plattenplan(m, D), name = `${i} ${preset} ${R.roofType} ${w}×${h}`, orte = {}; for (const g of p.gruppen) for (const o of g.orte) orte[o.name] = (orte[o.name] || 0) + o.netto;
    const F = D.flaechen, soll = { 'Außenwand außen, Platte außen': F.wand.aussen, 'Außenwand innen, Raumseite': F.wand.innen, 'Außenwand innen, Platte innen': F.wand.innen, 'Innenwände, beide Seiten': F.wand.innenwand, 'Dach außen': F.dach && F.dach.deck, 'Dach innen, Raumseite': F.dach && F.dach.innen, 'Decke, Raumseite': D.decke && D.q.living, 'Decke, Platte oben': D.decke && D.q.living, 'Holzboden oben': D.boden && D.boden.flaeche, 'Holzboden unten': D.boden && D.q.slabArea, 'Fußboden': !D.boden && D.fundament.platte.length && D.q.living };
    for (const k in orte) assert(k in soll, k); for (const k in soll) near(orte[k] || 0, soll[k] || 0, 0.004 + (soll[k] || 0) * 1e-5, `${name}: ${k}`);
    for (const g of p.gruppen) {
      near(g.netto + g.verschnitt, g.stueck * W * H / 1e6, 1e-9, name); near(g.netto, g.orte.reduce((a, o) => a + o.netto, 0), 1e-9, name); assert.strictEqual(g.pos.reduce((a, q) => a + q.n, 0), g.teile.length); assert(g.verschnitt >= -1e-9, name);
      const da = new Set(); for (const b of g.platten) { stueck++; assert(b.length > 0); b.forEach((c, k) => { assert(!da.has(c.t)); da.add(c.t); assert(c.x >= 0 && c.y >= 0 && c.x + c.t.b <= W + 0.11 && c.y + c.t.l <= H + 0.11, `${name}: Teil ragt über die Platte`); for (const e of b.slice(k + 1)) assert(c.x + c.t.b + R.kerf <= e.x + 0.11 || e.x + e.t.b + R.kerf <= c.x + 0.11 || c.y + c.t.l + R.kerf <= e.y + 0.11 || e.y + e.t.l + R.kerf <= c.y + 0.11, `${name}: Teile überschneiden sich`); }); } assert.strictEqual(da.size, g.teile.length);
      for (const q of g.pos) for (const t of q.teile) {   // gleiche Nummer = gleiche Form, und die Form ergibt die Fläche
        near(t.b, q.b, 0.06, name); near(t.l, q.l, 0.06, name); if (t.form.ecken) { schraeg++; near(poly(t.form.ecken) / 1e6, t.A / 1e6, 0.0006, name + ' Ecken'); assert.strictEqual(t.voll, q.voll); if (!t.voll) for (const e of t.form.ecken) assert(q.form.ecken.some(a => Math.hypot(a[0] - e[0], a[1] - e[1]) < 1.6), name); }
        else if (!t.voll) { ausschnitt++; near(t.form.teile.reduce((a, r) => a + (r[2] - r[0]) * (r[3] - r[1]), 0) / 1e6, t.A / 1e6, 0.001, name); if (t.form.genau) near(E.area(t.form.aus) / 1e6, (t.b * t.l - t.A) / 1e6, 0.001, name + ' Ausschnitt'); assert.strictEqual(t.form.aus.length, q.form.aus.length); t.form.aus.forEach((r, a) => r.forEach((v, b) => near(v, q.form.aus[a][b], 1.1, name + ' gleiche Nummer, andere Form'))); }
      }
    }
    // Fugen: an Wänden im Raster der Stiele, an der Decke auf der Achse eines Deckenbalkens, am Dach auf einer Sparrenachse
    const balken = D.decke ? D.decke.holz.map(q => q.box) : [], sparren = D.roofInfo ? D.roofInfo.pieces.filter(q => /^(Sparren|Schifter|Dachbalken)$/.test(q.role)).map(q => q.roof.c) : [];
    for (const g of p.gruppen) for (const o of g.orte) for (const { f, teile } of o.flaechen) { if (/^boden|fuss/.test(f.teil)) continue; for (const e of new Set(teile.filter(t => !t.poly || t.poly.filter(a => Math.abs(a[0] - t.box[2]) < 0.05).length > 1).map(t => Math.round(t.box[2] * 10) / 10))) {   // nur senkrechte Kanten, die Schräge am Grat ist keine Fuge

      if (e > f.b - 0.5 || f.minus && f.minus.some(r => Math.abs(r[0] - e) < 0.5) || f.plus && f.plus.length > 1 && f.plus.some(r => Math.abs(r[0] - e) < 0.5 || Math.abs(r[2] - e) < 0.5) || !f.raster.length) continue; fugen++;
      if (f.steht) { const g = f.lage, s = g.flip ? g.s1 - e : g.s0 + e; assert(D.walls.some(q => q.o === g.o && Math.abs(Math.abs(q.c - g.c) - q.depth / 2) < 0.3 && s > q.a0 - 1 && Math.abs((s - q.a0) / R.cc - Math.round((s - q.a0) / R.cc)) * R.cc < 0.7), `${name}: ${f.name} Fuge ${e} neben dem Raster`); }
      else if (f.teil === 'decke') { const r = D.rooms[+f.name.slice(5) - 1].cells, k = f.quer ? 1 : 0, s = Math.min(...r.map(c => c[k])) + e; assert(balken.some(b => Math.abs((b[k] + b[k + 3]) / 2 - s) < 0.7), `${name}: ${f.name} Fuge ${e} ohne Deckenbalken`); }
      else { const G = D.roofInfo.geo, [x0, y0, x1, y1] = D.foot, d = f.teil === 'dachInnen' ? R.extDepth : R.roofType === 'walm' ? -D.roofInfo.overhang : 0, seite = f.name.split(' nach ')[1], laengsX = seite ? /Norden|Süden/.test(seite) : G.alongX;
        const rueck = seite && (/Norden|Osten/.test(seite) !== (f.teil === 'dachInnen')), k = laengsX ? 0 : 1, s = rueck ? (laengsX ? x1 : y1) - d - e : (laengsX ? x0 : y0) + d + e; assert(sparren.some(c => Math.abs(c[k] - s) < 0.7), `${name}: ${f.name} ${f.teil} Fuge ${e} ohne Sparren`); }
    } }
    assert(balken.length || !D.decke);
  }
  assert(fugen > 1500 && schraeg > 300 && ausschnitt > 300 && stueck > 3000, [fugen, schraeg, ausschnitt, stueck].join());
});
test('Plattenplan: spiegelbildliche Teile bekommen eigene Nummern, Ausschnitte zählen auf der stehenden Platte', () => {
  const a = alleOhne(); a.dach.platteAussen = { stoff: 'osb' }; const m = { ...haus(6000, 4000, { roofType: 'walm', pitch: 30 }), aufbau: a }, g = A.plattenplan(m, E.derive(m)).gruppen[0], s = g.pos.filter(p => !p.voll).map(p => JSON.stringify(p.form.ecken.map(e => e.map(Math.round)).sort())); assert.strictEqual(new Set(s).size, s.length);
  const f = { b: 3000, h: 1000, plus: [[0, 0, 3000, 1000]], minus: [[100, 200, 400, 500]] }, eins = x => A.belegen({ ...f, ...x, raster: [] }, 1250, 2500).teile.find(t => !(t.A > t.b * t.l - 1)).form.aus[0];
  assert.deepStrictEqual(eins({ steht: true }), [100, 200, 400, 500]); assert.deepStrictEqual(eins({ auf: true }), [500, 100, 800, 400]); assert.deepStrictEqual(eins({ quer: true }), [500, 100, 800, 400]); assert.deepStrictEqual(eins({}), [200, 100, 500, 400]);
  // Reihen versetzt; eine Außenwand bleibt eine Fläche, auch wenn innen Wände anstoßen; der Holzboden reicht auch unter eine freie Wand
  const reihe = A.belegen({ b: 6000, h: 2500, plus: [[0, 0, 6000, 2500]], minus: [], raster: null, versatz: true }, 1250, 2500).teile; assert.deepStrictEqual([0, 1250].map(v => reihe.filter(t => t.box[1] === v).map(t => t.box[2])), [[2500, 5000, 6000], [1250, 3750, 6000]]);
  const iw = haus(6000, 4000); iw.segs = E.addSegs(iw.segs, [{ x1: 2300, y1: 0, x2: 2300, y2: 4000 }, { x1: 6000, y1: 2000, x2: 8000, y2: 2000 }]); iw.bau = { art: '', land: '', fundament: 'punkt' }; const iD = E.derive(iw), sf = A.seiten(iw, iD), flaeche = t => sf.filter(q => q.teil === t); assert.strictEqual(flaeche('wandAussen').length, 4); assert.strictEqual(flaeche('wandInnen').length, 6); assert.strictEqual(flaeche('innenwand').length, 2);
  near(A.belegen(flaeche('bodenOben')[0], 1250, 2500).teile.reduce((a, t) => a + t.A, 0) / 1e6, iD.boden.flaeche, 1e-3, 'Boden mit freier Wand'); assert(iD.boden.flaeche > iD.q.slabArea + 0.2);
  const z = A.zuschneiden([{ b: 1250, l: 1000 }, { b: 1250, l: 1496 }, { b: 600, l: 2500 }, { b: 647, l: 2500 }], 1250, 2500, 4); assert.strictEqual(z.length, 3); assert.strictEqual(A.zuschneiden([{ b: 1250, l: 1000 }, { b: 1250, l: 1497 }], 1250, 2500, 4).length, 2);
  const weit = A.plattenplan({ ...haus(5000, 4000, { cc: 1250, panelW: 900 }), aufbau: a }, E.derive(haus(5000, 4000, { cc: 1250, panelW: 900 }))); assert.deepStrictEqual(weit.hinweise.filter(h => /nicht auf einem Holz/.test(h)).length <= 1, true); const b = alleOhne(); b.wand.platteAussen = { stoff: 'osb' }; const n = { ...haus(5000, 4000, { cc: 1250, panelW: 900 }), aufbau: b }; assert(/Kein Holz .*hinter \d+ Fugen.*W1 außen bei/.test(A.plattenplan(n, E.derive(n)).hinweise.join()));
});
test('Anzeige des Plattenplans: vollständig für alle Dachformen, zugeklappt ohne Inhalt', () => {
  const src = fs.readFileSync(__dirname + '/app.js', 'utf8').replace(/\r\n/g, '\n'), line = k => src.match(new RegExp(`^  (const|let) ${k} = .*$`, 'm'))[0], fn = k => src.match(new RegExp(`^  function ${k}\\([\\s\\S]*?^  \\}$`, 'm'))[0], plain = h => h.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
  const lauf = m => streng('E', 'Aufbau', 'model', 'D', 'alles', `const INK = '#000';\n${['esc', 'num', 'mm', 'table', 'planVon', 'ausschnitt'].map(line).join('\n')}\n${['flaecheSVG', 'schnittSVG', 'plattenTeil', 'plattenHTML'].map(fn).join('\n')}\nreturn plattenHTML(alles);`).bind(null, E, A, m, E.derive(m));
  for (const roofType of Object.keys(E.ROOFS)) for (const fundament of Object.keys(E.FUNDAMENTE)) for (const art of ['garten', 'wohnen']) {
    const m = { ...haus(5000, 4000, { roofType }, { ops: fenster }), bau: { art, land: '', fundament }, balken: { decke: 'holz' } }, p = A.plattenplan(m, E.derive(m)), h = lauf(m), auf = h(true), zu = h(false), name = [roofType, fundament, art].join(); assert(!/undefined|NaN|\[object|\bnull\b|Infinity/.test(auf + zu), name); if (!p.gruppen.length) { assert(/noch keine Platten/.test(auf)); continue; }
    assert(!/<svg/.test(zu) && (zu.match(/<details/g) || []).length === p.gruppen.length, name); for (const g of p.gruppen) { assert(plain(zu).includes(`${g.netto.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} m² ${g.stueck} `), name); for (const q of g.pos) assert(auf.includes(`<td>${q.pos}</td>`), q.pos); const n = g.orte.reduce((a, o) => a + o.flaechen.length, 0); assert((auf.match(/Plattenverlegung/g) || []).length >= n); }
    const gezeigt = [...auf.matchAll(/<figcaption>(\d+) ×<\/figcaption>/g)].reduce((a, x) => a + +x[1], 0) + [...plain(auf).matchAll(/(\d+) Platten? (?:bleibt|bleiben) ganz/g)].reduce((a, x) => a + +x[1], 0) + [...plain(auf).matchAll(/Aus (\d+) weiteren/g)].reduce((a, x) => a + +x[1], 0); const ganz = p.gruppen.reduce((a, g) => a + g.platten.filter(b => b.length === 1 && b[0].t.voll && b[0].t.b > 1249 && b[0].t.l > 2499).length, 0); assert.strictEqual([...plain(auf).matchAll(/(\d+) Platten? (?:bleibt|bleiben) ganz/g)].reduce((a, x) => a + +x[1], 0), ganz, name); assert.strictEqual(gezeigt, p.gruppen.reduce((a, g) => a + g.stueck, 0), name);
  }
  assert(/plattenHTML\(\)/.test(fn('drawBau')));
});
/* ---------- Mengen, Kosten, Druck, CSV, 3D ---------- */
test('Mengen und Kosten eines Hauses 5 × 4 m, von Hand gerechnet', () => {
  const a = alleOhne(); a.wand = { ...a.wand, innen: { stoff: 'profilholz', d: 19 }, folie: { stoff: 'dampfbremse' }, gefach: { stoff: 'glaswolle' }, platteAussen: { stoff: 'osb', d: 15 } };
  const m = { ...haus(5000, 4000, { roofType: 'none', height: 2500, price: 500 }), ops: fenster, aufbau: a, bau: { art: '', land: '', fundament: 'platte' }, preise: { 'osb-15': 10, 'profilholz-19': 20, beton: 100, 'glaswolle-160': 0, 'osb-18': 99 } }; m.segs = E.addSegs(m.segs, [{ x1: 1000, y1: 0, x2: 1000, y2: 4000 }]);
  const D = E.derive(m), b = A.bedarf(m, D), p = k => b.posten.find(q => q.key === k); assert.deepStrictEqual(b.posten.map(q => q.key), ['holz', 'osb-15', 'profilholz-19', 'dampfbremse', 'glaswolle-160', 'beton', 'kies', 'aushub']);
  // Innen 4840 × 3840, die Innenwand (100 mm) nimmt an beiden Langseiten 0,1 m weg, das Fenster 1,2 × 1,2 m geht ab
  const innen = (2 * (4.84 + 3.84) - 0.2) * 2.5 - 1.44, trenn = 2 * 3.84 * 2.5; near(p('profilholz-19').orte[0].netto, innen, 1e-6, 'Außenwand innen'); near(p('profilholz-19').orte[1].netto, trenn, 1e-6, 'Innenwand'); near(p('profilholz-19').menge, (innen + trenn) * 1.1, 1e-6, 'Zuschlag'); near(p('dampfbremse').netto, innen, 1e-6, 'Dampfbremse nur an Außenwänden');
  near(p('osb-15').netto, 46.6 - 1.44, 1e-6, 'OSB'); assert.strictEqual(p('osb-15').stueck, 17); near(p('osb-15').kosten, 17 * 3.125 * 10, 1e-9, 'ganze Platten'); near(p('profilholz-19').kosten, (innen + trenn) * 1.1 * 20, 1e-6, 'Kosten'); near(p('beton').menge, 5.16 * 4.16 * 0.2, 1e-9, 'Beton'); near(p('kies').menge, 5.16 * 4.16 * 0.2, 1e-9, 'Kies'); near(p('holz').kosten, D.buy.vol * 500, 1e-9, 'Holz');
  assert.strictEqual(p('glaswolle-160').kosten, 0); assert.deepStrictEqual(b.ohne, ['Dampfbremse', 'Kies', 'Aushub, festes Volumen']); near(b.summe, ['osb-15', 'profilholz-19', 'beton', 'holz'].reduce((x, k) => x + p(k).kosten, 0), 1e-9, 'Summe');
  assert.deepStrictEqual(A.bedarf(E.blank(E.PRESETS.de), E.derive(E.blank(E.PRESETS.de))), { posten: [], summe: 0, ohne: [], luecken: [], notizen: [] }); assert.strictEqual(A.bedarf({ ...m, rules: { ...m.rules, price: 0 } }, D).posten[0].preis, null);
});
const bunt = () => { const l = []; for (const roofType of Object.keys(E.ROOFS)) for (const fundament of Object.keys(E.FUNDAMENTE)) for (const art of ['garten', 'wohnen']) l.push({ ...haus(5000, 4000, { roofType }), ops: fenster, segs: E.addSegs(haus(5000, 4000).segs, [{ x1: 2000, y1: 0, x2: 2000, y2: 4000 }]), bau: { art, land: art === 'garten' ? '' : 'AT', fundament }, balken: { decke: 'holz' }, aufbau: { ...leer, wand: { innen: { stoff: roofType === 'walm' ? 'profilholz' : 'gipskarton' }, fassade: { stoff: roofType === 'pult' ? 'zementluft' : 'putz' } }, decke: { gefach: { stoff: 'zellulose' } } } }); return l; };
test('Mengen: jede Schicht kommt genau einmal vor und passt zu ihrer Fläche', () => {
  for (const m of bunt()) {
    const D = E.derive(m), name = [m.rules.roofType, m.bau.fundament, m.bau.art].join(), plan = A.plattenplan(m, D), b = A.bedarf(m, D, null, plan), soll = new Map(), dazu = (k, v) => soll.set(k, (soll.get(k) || 0) + v);
    for (const teil of Object.keys(E.PLAETZE)) { const r = A.rechne(m, D, teil); if (r.leer !== undefined) continue; for (const e of r.liste) if (e.m) { dazu(e.stoff + (e.d ? '-' + e.d : ''), e.flaeche); if (teil === 'wand' && e.platz === 'innen') dazu(e.stoff + '-' + e.d, D.flaechen.wand.innenwand); } }
    const flaeche = b.posten.filter(p => p.einheit === 'm²'); assert.deepStrictEqual(flaeche.map(p => p.key).sort(), [...soll.keys()].sort(), name); for (const p of flaeche) { near(p.netto, soll.get(p.key), 0.004 + p.netto * 1e-5, name + p.key); near(p.netto, p.orte.reduce((a, o) => a + o.netto, 0), 1e-9, name); near(p.menge, p.stueck ? p.stueck * 3.125 : p.netto * 1.1, 1e-9, name); }
    const g = A.gruendung(m, D, null), raum = k => (b.posten.find(p => p.key === k) || { menge: 0 }).menge; near(raum('beton'), g.beton, 1e-9, name); near(raum('kies'), g.kies, 1e-9, name); near(raum('aushub'), g.aushub, 1e-9, name); assert.strictEqual(new Set(b.posten.map(p => p.key)).size, b.posten.length);
    // jeder Schlüssel übersteht Speichern und Öffnen, und jeder Preis zählt
    const preise = Object.fromEntries(b.posten.filter(p => p.key !== 'holz').map((p, i) => [p.key, i + 1.25])), w = [], n = E.sanitize(copy({ ...m, preise, rules: { ...m.rules, price: 300 } }), w), c = A.bedarf(n, D, null, plan); assert.deepStrictEqual(w, []); assert.deepStrictEqual(n.preise, preise); assert.deepStrictEqual(c.ohne, []); near(c.summe, b.posten.reduce((a, p) => a + p.menge * (p.key === 'holz' ? 300 : preise[p.key]), 0), 1e-6, name);
  }
});
test('Preise: Speichern, Öffnen, „Neu“, kaputte Dateien', () => {
  const preise = { 'gipskarton-12.5': 4.2, beton: 0, aushub: 30 }, m = { ...E.example(), preise }, w = [], lies = p => { w.length = 0; return E.sanitize({ ...copy(E.example()), preise: p }, w).preise; }; assert.deepStrictEqual(lies(copy(preise)), preise); assert.deepStrictEqual(w, []);
  assert.deepStrictEqual(E.blank(m.rules).preise, {}); assert.deepStrictEqual(E.moveLine(m, 'v', 6000, 0, 7000, 6200).preise, preise); assert.deepStrictEqual(E.optimize(m, 1).model.preise, preise); assert.deepStrictEqual(lies(undefined), {}); assert.deepStrictEqual(w, []);
  for (const bad of [null, 5, 'x', [1]]) { assert.deepStrictEqual(lies(bad), {}); assert.deepStrictEqual(w, ['Preise insgesamt']); } assert.deepStrictEqual(lies({ beton: '5', kies: -1, aushub: 1e9, 'osb-15': 3, 'OSB<b>': 1, 'osb-15-3': 1 }), { 'osb-15': 3 }); assert.strictEqual(w.length, 5); assert.deepStrictEqual(lies({ 'osb-12.3456': 9 }), { 'osb-12.3456': 9 });
});
test('Wandplatten in 3D: gleiche Fläche wie im Plattenplan, stecken in keinem Holz, Schichten liegen hintereinander', () => {
  const schnitt = (a, b) => [0, 1, 2].every(i => Math.min(a[i + 3], b[i + 3]) - Math.max(a[i], b[i]) > 0.3);
  for (const m of [...bunt().filter((x, i) => i % 5 === 0), { ...E.example(), bau: { art: 'wohnen', land: '', fundament: 'platte' } }]) {
    const D = E.derive(m), plan = A.plattenplan(m, D), t = A.tafeln(m, plan), dick = q => Math.min(q.box[3] - q.box[0], q.box[4] - q.box[1]), F = q => (q.box[3] - q.box[0]) * (q.box[4] - q.box[1]) * (q.box[5] - q.box[2]) / dick(q) / 1e6, soll = plan.gruppen.flatMap(g => g.orte).filter(o => o.flaechen[0].f.steht).reduce((a, o) => a + o.netto, 0);
    assert(t.length > 10); near(t.reduce((a, q) => a + F(q), 0), soll, 0.01, 'Fläche'); const holz = D.walls.flatMap(w => w.pieces); for (const q of t) assert(!holz.some(p => schnitt(p.box, q.box)), m.rules.roofType + ' Platte steckt im Holz');
    // keine Platte verdeckt eine Öffnung, und jede liegt am Holz oder an der Schicht davor an
    for (const w of D.walls) for (const p of w.good) { const s = E.opPos(p), z = p.kind === 'door' ? 0 : p.sill, r = E.wallRect(w), loch = w.o === 'h' ? [s - p.w / 2 + 1, r[1] - 90, z + 1, s + p.w / 2 - 1, r[3] + 90, z + p.h - 1] : [r[0] - 90, s - p.w / 2 + 1, z + 1, r[2] + 90, s + p.w / 2 - 1, z + p.h - 1]; assert(!t.some(q => schnitt(q.box, loch)), 'Öffnung verdeckt'); }
    const wand = D.walls.map(w => { const r = E.wallRect(w); return [r[0], r[1], 0, r[2], r[3], m.rules.height]; }); for (const q of t) { const k = q.box[3] - q.box[0] < q.box[4] - q.box[1] ? 0 : 1, dicker = q.box.map((v, i) => i === k ? v - 1 : i === k + 3 ? v + 1 : v); assert([...wand, ...t.filter(r => r !== q).map(r => r.box)].some(r => [0, 1, 2].every(i => Math.min(dicker[i + 3], r[i + 3]) - Math.max(dicker[i], r[i]) > 0.3) && (wand.includes(r) || r[k] >= q.box[k + 3] - 0.5 || r[k + 3] <= q.box[k] + 0.5)), 'Platte schwebt'); }
    for (const [i, q] of t.entries()) for (const r of t.slice(i + 1)) if (schnitt(q.box, r.box)) assert(q.box[3] - q.box[0] > q.box[4] - q.box[1] !== r.box[3] - r.box[0] > r.box[4] - r.box[1], 'Platten derselben Wand überschneiden sich');   // nur in Raumecken stoßen zwei Richtungen ineinander
  }
});
test('Anzeige von Kosten, CSV und Druck: vollständig, ohne Eingabefelder im Druck, immer mit Statik-Hinweis', () => {
  const src = fs.readFileSync(__dirname + '/app.js', 'utf8').replace(/\r\n/g, '\n'), line = k => src.match(new RegExp(`^  (const|let) ${k} = .*$`, 'm'))[0], fn = k => src.match(new RegExp(`^  function ${k}\\([\\s\\S]*?^  \\}$`, 'm'))[0], plain = h => h.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
  const lauf = m => streng('E', 'Laender', 'Aufbau', 'model', 'D', `const INK = '#000'; let datei; const download = (n, t) => { datei = [n, t]; };\n${['esc', 'num', 'mm', 'table', 'frost', 'planVon', 'bedarf', 'ausschnitt', 'unten', 'NOTE', 'sec', 'fname', 'dim', 'txt'].map(k => src.includes('  function ' + k + '(') ? fn(k) : line(k)).join('\n')}\n${['flaecheSVG', 'schnittSVG', 'plattenTeil', 'plattenHTML', 'kostenHTML', 'materialHTML', 'schichtHTML', 'grundHTML', 'grundPlan', 'gebaeudeDruck', 'csv'].map(fn).join('\n')}\nreturn { mat: materialHTML(), matDruck: materialHTML(true), druck: gebaeudeDruck('1.1.2027'), csv: k => { csv(k); return datei; } };`)(E, L, A, m, E.derive(m));
  const deutsch = (v, d) => v.toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d }), zahl = v => +v.replace(',', '.');
  for (const [i, m0] of [...bunt(), { ...haus(6000, 4000), segs: E.roomSegs(0, 0, 6000, 4000).slice(0, 3) }, E.blank({ ...E.PRESETS.de, preset: 'de' })].entries()) {   // zuletzt: drei Wände ohne Raum, leer
    const m = { ...m0, preise: i % 2 ? { beton: 150, 'osb-15': 8.5 } : {}, rules: { ...m0.rules, price: i % 2 ? 480 : 0 } }, x = lauf(m), name = [m.rules.roofType, m.bau.fundament, m.bau.art].join(), D = E.derive(m), b = A.bedarf(m, D, m.bau.land ? L.WERTE.AT.frost : null), teile = ['cut', 'buy', 'platten'].map(k => x.csv(k));
    assert(!/undefined|NaN|\[object|\bnull\b|Infinity/.test(x.mat + x.matDruck + x.druck + teile.join()), name); assert(!/<input|<select/.test(x.matDruck + x.druck), name + ' Eingabefeld im Druck'); for (const [, t] of teile) assert(/Keine statische Berechnung, auch nicht für Fundamente/.test(t), name);
    assert.deepStrictEqual(teile.map(t => t[0].split(' ').pop()), ['Zuschnitt.csv', 'Einkauf.csv', 'Plattenteile.csv']); if (!D.walls.length) { assert.strictEqual(x.druck, ''); assert(/Noch nichts geplant/.test(x.mat)); continue; }
    const seiten = x.druck.split('<div class="page sheet">').slice(1); assert.strictEqual(seiten.length, 3, name); for (const s of [...seiten, x.matDruck]) assert(/Keine statische Berechnung!/.test(s), name); assert(!/<details(?! open)/.test(x.druck), 'im Druck ist nichts zugeklappt'); if (D.fundament.fuesse.length) assert(x.druck.includes(D.fundament.fuesse[0].name));
    for (const h of [x.mat, x.matDruck]) { for (const p of b.posten) assert(h.includes(p.name), p.name); assert(plain(h).includes(b.ohne.length === b.posten.length ? 'Summe der Posten mit Preis –' : `Summe der Posten mit Preis ${deutsch(b.summe, 2)} €`), name); assert(h.includes('Ohne Preis und nicht in der Summe')); } for (const p of b.posten) assert(x.mat.includes(`data-preis="${p.key}"`));
    const z = teile[1][1].split('\r\n').map(r => r.split(';')), kosten = z.filter(r => r.length === 6 && r[5] !== '""' && /^[\d,]+$/.test(r[5]) && !/Summe/.test(r[0])); near(kosten.reduce((a, r) => a + zahl(r[5]), 0), b.summe, 0.01, name); for (const r of kosten) near(zahl(r[2]) * zahl(r[4]), zahl(r[5]), zahl(r[5]) * 0.002 + 0.01, name + r[0]);
    const plan = A.plattenplan(m, D); for (const g of plan.gruppen) assert(z.some(r => r[0].includes(g.name) && +r[2] === g.stueck && /1250×2500/.test(r[1])), g.name); assert.strictEqual(teile[2][1].split('\r\n').length, plan.gruppen.reduce((a, g) => a + g.pos.length, 0) + 2 + plan.hinweise.length + A.luecken(m, D).length + D.issues.length);
  }
  const lang = { ...haus(9000, 8000, { roofType: 'walm', stock: [3000] }), ops: [] }, l = lauf(lang); assert(/fehlen in Bedarf und Kosten/.test(l.mat) && /Achtung: .*fehlen im Einkauf/.test(l.csv('buy')[1]));
  const seite = fs.readFileSync(__dirname + '/index.html', 'utf8'); for (const k of ['roof', 'decke', 'boden', 'beton', 'platten']) assert(seite.includes(`id="show${k}"`), k); assert(/gebaeudeDruck\(date\)/.test(fn('buildPrint')) && /materialHTML\(true\)/.test(fn('buildPrint')));
});
/* ---------- Befunde der unabhängigen Prüfung ---------- */
const appTeile = () => { const src = fs.readFileSync(__dirname + '/app.js', 'utf8').replace(/\r\n/g, '\n'), line = k => src.match(new RegExp(`^  (const|let) ${k} = .*$`, 'm'))[0], fn = k => src.match(new RegExp(`^  function ${k}\\([\\s\\S]*?^  \\}$`, 'm'))[0]; return { src, line, fn, beides: k => src.includes('  function ' + k + '(') ? fn(k) : line(k) }; };
const offen = () => ({ ...haus(6000, 4000), segs: [{ x1: 0, y1: 0, x2: 6000, y2: 0 }, { x1: 0, y1: 0, x2: 0, y2: 4000 }, { x1: 0, y1: 4000, x2: 6000, y2: 4000 }], bau: { art: '', land: '', fundament: 'platte' } });
test('Reiter „Gebäude“ über drawBau: jede Schicht hat ihre Eingabefelder', () => {
  const { line, fn, beides } = appTeile(), lauf = m => streng('E', 'Laender', 'Aufbau', 'model', 'D', `const INK = '#000', KEY = 'k', weg = [], altText = null, el = {}, $ = () => el;\n${['esc', 'num', 'mm', 'table', 'frost', 'planVon', 'ausschnitt', 'unten', 'NOTE', 'choice', 'dim', 'txt', 'istAlt', 'altStaende'].map(beides).join('\n')}\n${['flaecheSVG', 'schnittSVG', 'plattenTeil', 'plattenHTML', 'schichtHTML', 'grundHTML', 'grundPlan', 'balkenHTML', 'stoffHTML', 'landHTML', 'drawBau'].map(fn).join('\n')}\ndrawBau(); return el.innerHTML;`)(E, L, A, m, E.derive(m));
  for (const boden of ['holz', 'ohne']) for (const land of ['', 'DE']) {
    const m = { ...E.example(), bau: { art: '', land, fundament: 'platte' }, balken: { boden, decke: 'holz' } }, h = lauf(m); assert(!/undefined|NaN/.test(h));
    for (const teil of ['wand', 'innenwand', 'dach', 'decke', boden === 'holz' ? 'boden' : 'platte']) for (const platz of E.PLAETZE[teil]) assert(h.includes(`id="s-${teil}-${platz}-stoff"`), `${teil}, ${platz}: Auswahl fehlt`); for (const id of ['s-wand-gefach-lam', 's-wand-folie-sd', 's-wand-fassade-d', 'g-kies', 'b-deckeH', 'f-art', 'f-land', 'f-fundament']) assert(h.includes(`id="${id}"`), id);
  }
  assert(/noch keinen geschlossenen Raum/.test(lauf(offen())) && /stehen neben der Bodenplatte/.test(lauf(offen()))); assert(!/Wähle sie oben bei den Schichten/.test(lauf(offen())));
  // Was fehlt, steht auch beim Plattenplan, ob mit oder ohne Platten
  const anbau = haus(6000, 4000); anbau.segs = E.addSegs(anbau.segs, [{ x1: 6000, y1: 2000, x2: 10000, y2: 2000 }]); for (const [m, leerer] of [[offen(), true], [anbau, false]]) { const h = lauf(m).split('<h3>Plattenplan</h3>')[1], l = A.luecken(m, E.derive(m)); assert(l.length); for (const t of l) assert(h.includes(t + '.'), t); assert.strictEqual(/Für die vorhandenen Flächen gibt es keinen Plattenplan/.test(h), leerer); }
});
test('Innenwände: Dämmung in Mengen, Kosten, Gewicht, Anzeige, CSV und Druck, ohne Wahl ein Hinweis', () => {
  const roh = haus(6000, 4000, { price: 0 }); roh.segs = E.addSegs(roh.segs, [{ x1: 3000, y1: 0, x2: 3000, y2: 4000 }, { x1: 3000, y1: 2000, x2: 6000, y2: 2000 }]); roh.ops = [{ id: 'o1', kind: 'door', o: 'v', x: 3000, y: 1000, w: 900, h: 2100, sill: 0, hinge: 0, side: 0 }];
  const mitD = (e, m = roh) => ({ ...m, aufbau: { ...m.aufbau, innenwand: { gefach: e } } }), m = mitD({ stoff: 'steinwolle', rho: 40 }), D = E.derive(m), wand = D.walls.filter(w => w.cls !== 'ext'), r = A.rechne(m, D, 'innenwand'); assert.strictEqual(wand.length, 2); assert(wand.some(w => w.good.length === 1));
  // Holzfläche ohne Doppelzählung aus den Quadern, nicht aus den Angaben, mit denen das Tool rechnet
  const flaeche = w => { const k = w.o === 'h' ? 0 : 1, R = w.pieces.map(p => [p.box[k], p.box[2], p.box[k + 3], p.box[5]]), xs = [...new Set(R.flatMap(q => [q[0], q[2]]))].sort((a, b) => a - b), ys = [...new Set(R.flatMap(q => [q[1], q[3]]))].sort((a, b) => a - b); let s = 0; for (let i = 1; i < xs.length; i++) for (let j = 1; j < ys.length; j++) { const x = (xs[i] + xs[i - 1]) / 2, y = (ys[j] + ys[j - 1]) / 2; if (R.some(q => x > q[0] && x < q[2] && y > q[1] && y < q[3])) s += (xs[i] - xs[i - 1]) * (ys[j] - ys[j - 1]); } return s / 1e6; };
  const brutto = (3.84 + 2.87) * 2.6 - 0.9 * 2.1, holz = wand.reduce((a, w) => a + flaeche(w), 0), netto = brutto - holz; near(r.flaechen.gefach, brutto, 1e-9, 'Ständerwerk'); near(r.liste[0].flaeche, netto, 1e-6, 'Dämmung'); near(r.f, holz / brutto, 1e-6, 'Holzanteil'); assert.strictEqual(r.liste[0].d, 100); assert.strictEqual(r.U, null);
  const ohneRho = A.rechne(mitD({ stoff: 'steinwolle' }), D, 'innenwand'); assert(ohneRho.liste[0].kg === undefined && /Ohne Gewicht: Steinwolle/.test(texte(ohneRho))); assert.deepStrictEqual(ohneRho.gewicht.fehlt, ['Steinwolle']);
  const dichte = 40, gips = A.schichten(m, 'wand').find(e => e.platz === 'innen').mass, kgHolz = wand.flatMap(w => w.pieces).reduce((a, p) => a + p.sec[0] * p.sec[1] * p.len / 1e9, 0) * 420; near(r.liste[0].kg, netto * 0.1 * dichte, 1e-6, 'Gewicht der Dämmung'); near(r.gewicht.summe, netto * 0.1 * dichte + D.flaechen.wand.innenwand * gips + kgHolz, 1e-6, 'Gewicht'); near(D.flaechen.wand.innenwand, 2 * brutto - 0.1 * 2.6, 1e-9, 'Bekleidung: am T-Stoß fehlt eine Seite');
  // Mengen und Kosten: eigener Posten, bei gleicher Dicke zusammen mit der Außenwand
  const b = A.bedarf({ ...m, preise: { 'steinwolle-100': 4 } }, D), p = b.posten.find(q => q.basis === 'steinwolle-100'); assert.strictEqual(p.key, 'steinwolle-100_rho40'); near(p.netto, netto, 1e-6, 'Menge'); near(p.kosten, netto * (1 + m.rules.sheetWaste / 100) * 4, 1e-6, 'Kosten'); assert.deepStrictEqual(p.orte.map(o => o.name), ['Innenwände, Dämmung']); assert.deepStrictEqual(b.notizen, ['Preis vom gleichen Baustoff in gleicher Dicke übernommen, nicht für diesen Kennwert eingetragen: ' + p.name]);
  const gleich = mitD({ stoff: 'glaswolle' }, { ...roh, rules: { ...roh.rules, intDepth: 160 } }), g = A.bedarf(gleich, E.derive(gleich)).posten.filter(q => /^glaswolle/.test(q.key)); assert(g.some(q => q.orte.length > 1 && q.orte.some(o => o.name === 'Innenwände, Dämmung')));
  const dick = E.derive(gleich), innen = dick.walls.filter(w => w.cls !== 'ext'); assert(innen.some(w => w.pieces.some(p => p.d0 > 0)), 'mehrlagiger Sturz'); near(dick.flaechen.innenwand.holz, innen.reduce((a, w) => a + flaeche(w), 0), 1e-6, 'Lagen hintereinander zählen einmal');
  // sonst ändert sich nichts: gleiche Hölzer, alle anderen Posten gleich
  const D0 = E.derive(roh), b0 = A.bedarf(roh, D0); assert.deepStrictEqual(D.pieces, D0.pieces); assert.deepStrictEqual(b.posten.filter(q => q !== p).map(q => [q.key, q.menge]), b0.posten.map(q => [q.key, q.menge])); assert.strictEqual(b0.notizen.length, 1); assert(/Innenwände sind ungedämmt gerechnet/.test(b0.notizen[0]) && /ungedämmt gerechnet/.test(texte(A.rechne(roh, D0, 'innenwand'))));
  const ein = haus(6000, 4000); assert.deepStrictEqual(A.bedarf(ein, E.derive(ein)).notizen, []); assert.strictEqual(teil(ein, 'innenwand').leer, ''); assert(/„lehm“/.test(A.luecken(mitD({ stoff: 'lehm' }), D).join())); near(teil(mitD({ stoff: 'hanf' }), 'innenwand').liste[0].kg, netto * 0.1 * 90, 1e-6, 'hinterlegte Rohdichte');
  // zu kurz für ein Ständerwerk: keine Hölzer, also auch keine Dämmung
  const stummel = mitD({ stoff: 'glaswolle' }, haus(6000, 4000)); stummel.segs = E.addSegs(stummel.segs, [{ x1: 3000, y1: 0, x2: 3000, y2: 250 }]); const kurz = E.derive(stummel).walls.filter(q => q.cls !== 'ext'); assert(kurz.length === 1 && !kurz[0].pieces.length); assert(!A.bedarf(stummel, E.derive(stummel)).posten.some(q => q.orte.some(o => /^Innenwände, D/.test(o.name)))); const warum = x => A.luecken(x, E.derive(x)).filter(t => /^Innenwände/.test(t)); assert.deepStrictEqual(warum(stummel).map(t => /zu kurz für ein Ständerwerk\.?$/.test(t) && !/Öffnung/.test(t)), [true], warum(stummel).join());
  { const voll = copy(stummel); voll.segs = E.addSegs(haus(6000, 4000).segs, [{ x1: 3000, y1: 0, x2: 3000, y2: 4000 }]); const DV = E.derive(voll); assert(!A.luecken(voll, DV).some(t => /^Innenwände/.test(t))); DV.flaechen.innenwand.gefach = 0; assert(A.luecken(voll, DV).some(t => /^Innenwände.*Die Öffnungen nehmen die ganze Wand ein/.test(t))); }
  // Speichern und Öffnen
  const w = []; assert.deepStrictEqual(E.sanitize(copy(m), w).aufbau, m.aufbau); assert.deepStrictEqual(w, []); const alt = copy(roh); delete alt.aufbau.innenwand; assert.deepStrictEqual(E.sanitize(alt).aufbau, leer);
  // Anzeige, Druck und Einkaufsliste über die Wege der Seite
  const { src, fn, beides } = appTeile(), lauf = m => streng('E', 'Laender', 'Aufbau', 'model', 'D', `const INK = '#000', KEY = 'k', weg = [], altText = null, el = {}, $ = () => el; let datei; const download = (n, t) => { datei = t; };\n${['esc', 'num', 'mm', 'table', 'frost', 'planVon', 'bedarf', 'ausschnitt', 'unten', 'NOTE', 'sec', 'fname', 'choice', 'dim', 'txt', 'istAlt', 'altStaende'].map(beides).join('\n')}\n${['flaecheSVG', 'schnittSVG', 'plattenTeil', 'plattenHTML', 'kostenHTML', 'materialHTML', 'schichtHTML', 'grundHTML', 'grundPlan', 'balkenHTML', 'stoffHTML', 'landHTML', 'gebaeudeDruck', 'drawBau', 'csv'].map(fn).join('\n')}\n${src.match(/^  function drawMat\(\).*$/m)[0]}\ndrawBau(); const bau = el.innerHTML; drawMat(); return { bau, mat: el.innerHTML, druck: gebaeudeDruck('1.1.2027') + materialHTML(true), csv: k => { csv(k); return datei; } };`)(E, L, A, m, E.derive(m));
  const x = lauf(m), y = lauf(roh), z = lauf(ein); for (const h of [x.bau, x.druck, y.bau, y.druck]) { assert(/<h3>Innenwände: Dämmung<\/h3>/.test(h)); assert(!/undefined|NaN/.test(h)); } assert(/id="s-innenwand-gefach-stoff"/.test(x.bau) && /id="s-innenwand-gefach-stoff"/.test(y.bau));
  for (const h of [y.bau, y.mat, y.druck, y.csv('buy')]) assert(/Innenwände sind ungedämmt gerechnet/.test(h)); for (const h of [x.bau, x.mat, x.druck, x.csv('buy'), z.bau, z.mat, z.druck, z.csv('buy')]) assert(!/ungedämmt gerechnet/.test(h)); assert(/Steinwolle/.test(x.csv('buy')) && /Steinwolle/.test(x.mat) && !/<h3>Innenwände/.test(z.bau));
});
test('Eigener Preis je Kennwert, der bisherige Preis gilt gemeinsam weiter', () => {
  const bau = (innen, aussen, mehr = {}) => ({ ...haus(5000, 4000, { price: 0 }), aufbau: { ...leer, wand: { platteInnen: { stoff: 'osb', d: 15, ...innen }, platteAussen: { stoff: 'osb', d: 15, ...aussen }, ...mehr } } }), posten = (m, preise = {}) => A.bedarf({ ...m, preise }, E.derive(m)).posten, osb = l => l.filter(p => /^osb-15/.test(p.key));
  const gleich = bau({}, {}), zwei = bau({}, { lam: 0.1 }), a = osb(posten(gleich)), b = osb(posten(zwei)); assert.deepStrictEqual(a.map(p => p.key), ['osb-15']); assert.deepStrictEqual(b.map(p => p.key).sort(), ['osb-15', 'osb-15_lam0.1']); near(b.reduce((s, p) => s + p.netto, 0), a[0].netto, 1e-6, 'zusammen dieselbe Fläche'); assert(b.some(p => /\(λ 0,1\), 15 mm$/.test(p.name))); assert.strictEqual(new Set(b.map(p => p.zeichen)).size, 2);
  const std = A.STOFFE.osb.lam[0]; assert.deepStrictEqual(osb(posten(bau({}, { lam: std }))).map(p => p.key), ['osb-15'], 'gleicher Wert wie hinterlegt ist dasselbe Produkt');
  const k = (l, key) => l.find(p => p.key === key), v = 'osb-15_lam0.1', alt = posten(zwei, { 'osb-15': 8 }); assert.deepStrictEqual([k(alt, 'osb-15').preis, k(alt, v).preis, k(alt, 'osb-15').gemeinsam, k(alt, v).gemeinsam], [8, 8, false, true]); near(alt.reduce((s, p) => s + (p.kosten || 0), 0), 8 * osb(alt).reduce((s, p) => s + p.menge, 0), 1e-9, 'alter Preis zählt für beide'); const neu = posten(zwei, { 'osb-15': 8, [v]: 12 }); assert.deepStrictEqual([k(neu, 'osb-15').preis, k(neu, v).preis, k(neu, v).gemeinsam], [8, 12, false]); near(k(neu, v).kosten, 12 * k(neu, v).menge, 1e-9, 'eigener Preis'); assert.strictEqual(k(posten(zwei, { 'osb-15': 8, [v]: 0 }), v).preis, 0, 'null Euro ist ein eigener Preis'); assert.strictEqual(k(posten(zwei, { [v]: 12 }), 'osb-15').preis, null, 'ein eigener Preis gilt nicht für andere');
  const notiz = p => A.bedarf({ ...zwei, preise: p }, E.derive(zwei)).notizen; assert(/^Preis vom gleichen Baustoff.*: OSB-Platte \(λ 0,1\), 15 mm$/.test(notiz({ 'osb-15': 8 })[0])); for (const p of [{}, { 'osb-15': 8, [v]: 12 }, { [v]: 12 }]) assert.deepStrictEqual(notiz(p), []);
  // andere Kennwerte: sd, Rohdichte und Gewicht, auch mehrere zugleich; jeder Schlüssel übersteht Speichern und Öffnen
  const alles = bau({ lam: 0.123456789 }, { lam: 0.1 }, { folie: { stoff: 'dampfbremse', sd: 1e-7 }, gefach: { stoff: 'steinwolle', lam: 0.035, rho: 33.3 }, fassade: { stoff: 'putz', d: 12.5 } }); alles.aufbau.dach = { deckung: { stoff: 'blech', kg: 5 } }; const l = posten(alles), keys = l.map(p => p.key); for (const q of ['osb-15_lam0.123456789', v, 'dampfbremse_sd1e-7', 'dampfbremse', 'steinwolle-160_lam0.035_rho33.3', 'blech_kg5']) assert(keys.includes(q), q + ' fehlt in ' + keys.join()); assert.strictEqual(new Set(l.map(p => p.name)).size, l.length); assert(/^Steinwolle \(λ 0,035, 33,3 kg\/m³\), 160 mm$/.test(k(l, 'steinwolle-160_lam0.035_rho33.3').name));
  const preise = Object.fromEntries(keys.filter(q => q !== 'holz').map((q, i) => [q, i + 1])), w = [], x = E.sanitize(copy({ ...alles, preise }), w); assert.deepStrictEqual(w, []); assert.deepStrictEqual(x.preise, preise); for (const q of ['osb-15_x1', 'osb-15_lam', 'osb-15_lam0.1_', '_lam0.1', 'osb_lam0.1<b>']) { const w = []; E.sanitize({ ...copy(alles), preise: { [q]: 1 } }, w); assert.strictEqual(w.length, 1, q); }
  // Preisfeld und Verlegung über die Wege der Seite
  const { src, fn, beides } = appTeile(), feld = src.match(/^  \$\('v-mat'\)\.addEventListener\('change'[\s\S]*?^  \}\);$/m)[0], seite = m => streng('E', 'Laender', 'Aufbau', 'model', 'D', `const INK = '#000', LIM = E.REGELN; let f, meldung = ''; const el = { addEventListener: (t, g) => { f = g; }, focus() {} }, $ = () => el, flash = t => { meldung = t; }, set = m => { model = m; }, drawMat = () => {};\n${['esc', 'num', 'mm', 'parse', 'table', 'frost', 'planVon', 'bedarf', 'ausschnitt'].map(beides).join('\n')}\n${['flaecheSVG', 'schnittSVG', 'plattenTeil', 'plattenHTML', 'kostenHTML'].map(fn).join('\n')}\n${feld}\nreturn { html: () => kostenHTML(), platten: () => plattenHTML(), preise: () => model.preise, tippe: (k, v) => { meldung = ''; f({ target: { dataset: { preis: k }, id: 'x', value: v } }); return meldung; } };`)(E, L, A, m, E.derive(m));
  const s = seite({ ...zwei, preise: { 'osb-15': 8 } }), hin = h => (h.match(/gemeinsamer Preis, bis du hier/g) || []).length; assert.strictEqual(hin(s.html()), 1); assert(s.html().includes('data-preis="' + v + '"')); assert.strictEqual(new Set((s.platten().match(/data-platte="[^"]+"/g) || []).filter(t => /osb-15/.test(t))).size, 2);
  assert(/gilt gemeinsam mit „OSB[^“]*, 15 mm“/.test(s.tippe(v, ''))); assert.deepStrictEqual(s.preise(), { 'osb-15': 8 }); assert.strictEqual(s.tippe(v, '12,5'), ''); assert.deepStrictEqual(s.preise(), { 'osb-15': 8, [v]: 12.5 }); assert.strictEqual(hin(s.html()), 0); s.tippe(v, ''); assert.deepStrictEqual(s.preise(), { 'osb-15': 8 }); assert(/Erlaubt sind/.test(s.tippe(v, '-1'))); s.tippe('osb-15', ''); assert.deepStrictEqual(s.preise(), {});
  const nur = seite({ ...bau({ lam: 0.1 }, { lam: 0.1 }), preise: { 'osb-15': 8 } }); assert.strictEqual(nur.tippe(v, ''), ''); assert.deepStrictEqual(nur.preise(), {}, 'sonst käme der alte Preis immer wieder');
  const paar = seite({ ...bau({ lam: 0.1 }, { lam: 0.2 }), preise: { 'osb-15': 8 } }); assert.strictEqual(paar.tippe(v, ''), ''); assert.deepStrictEqual(paar.preise(), { 'osb-15_lam0.2': 8 }, 'der andere Posten behält den Preis');
});
test('Ziehen: Ein abgelehnter Zug zählt nicht als Bewegung', () => {
  const { src, line } = appTeile(), f = ok => streng('drag', 'set', `${line('ziehen')}\nreturn ziehen;`)(ok.drag, (m, hist) => { assert.strictEqual(hist, false); return ok.gut; }); for (const vor of [undefined, true]) for (const gut of [true, false]) { const drag = { moved: vor }; assert.strictEqual(f({ drag, gut })({}), gut); assert.strictEqual(drag.moved, gut || vor); } assert(!/set\([^;]*, false\);/.test(src.replace(line('ziehen'), '')), 'jeder Zug läuft über ziehen');
});
test('Knöpfe „Neu“, Rückgängig und Wiederholen behalten oder leeren alle neuen Felder', () => {
  const { src, fn } = appTeile(), neu = src.match(/^  \$\('new'\)\.onclick = [\s\S]*?^  \};$/m)[0], voll = { ...E.example(), bau: { art: 'garten', land: 'DK', fundament: 'punkt' }, grund: { tiefe: 900 }, balken: { decke: 'holz' }, preise: { beton: 9 }, aufbau: { ...leer, wand: { gefach: { stoff: 'hanf' } } } };
  const app = streng('E', 'model', `let D, altText = null, weg = []; const istAlt = () => false; let sel, draft, picked, report, undo = [], redo = []; const merk = w => { gemerkt = w; }; let gemerkt = null; const knopf = {}, $ = k => knopf[k] = knopf[k] || {}, View3D = { reframe() {} }, flash = () => {}, store = () => {}, draw = () => {}, setView = () => {}, fit = () => {}, setTool = () => {};\n${fn('set')}\n${fn('travel')}\n${neu}\nreturn { gemerkt: () => gemerkt, neu: () => knopf.new.onclick(), undo: () => travel(undo, redo), redo: () => travel(redo, undo), set, model: () => model };`)(E, copy(voll)), felder = m => copy({ bau: m.bau, grund: m.grund, balken: m.balken, preise: m.preise, aufbau: m.aufbau });
  app.neu(); assert.deepStrictEqual(app.gemerkt(), []); assert.deepStrictEqual(felder(app.model()), { bau: { art: '', land: '', fundament: '' }, grund: {}, balken: {}, preise: {}, aufbau: copy(E.blank(voll.rules).aufbau) }); app.undo(); assert.deepStrictEqual(app.model(), copy(voll)); app.redo(); assert.deepStrictEqual(app.model().preise, {}); app.undo(); app.set({ ...app.model(), grund: {} }); app.undo(); assert.deepStrictEqual(app.model(), copy(voll));
});
test('Lücken: was in Mengen und Kosten fehlt, steht in Anzeige und CSV', () => {
  const l = m => A.bedarf(m, E.derive(m)).luecken; assert.deepStrictEqual(l(E.example()), []); assert.deepStrictEqual(l({ ...haus(5000, 4000, { roofType: 'none' }) }), []);
  const c = l(offen()); assert.deepStrictEqual(c.map(t => t.split(':')[0]), ['Außenwand', 'Dach', 'Fußboden auf der Bodenplatte']); for (const t of c) assert(/fehlen hier\. Es gibt noch keinen geschlossenen Raum$/.test(t), t);
  const frei = haus(6000, 4000); frei.segs = E.addSegs(frei.segs, [{ x1: 6000, y1: 2000, x2: 10000, y2: 2000 }]); assert(l(frei).some(t => /^Außenwand: [\d,]+ m grenzen an keinen Raum/.test(t))); const lehm = { ...haus(5000, 4000), aufbau: { ...leer, wand: { innen: { stoff: 'lehm' } } } }; assert(/„lehm“.*Gipskarton/.test(l(lehm).join()));
  const kaputt = haus(5000, 4000, { panelW: 0 }); assert(/Plattenformat ist ungültig/.test(l(kaputt).join()));
  const { fn, beides } = appTeile(), lauf = m => streng('E', 'Laender', 'Aufbau', 'model', 'D', `const INK = '#000'; let datei; const download = (n, t) => { datei = t; };\n${['esc', 'num', 'mm', 'table', 'frost', 'planVon', 'bedarf', 'ausschnitt', 'sec', 'fname'].map(beides).join('\n')}\n${['kostenHTML', 'csv'].map(fn).join('\n')}\nreturn { html: kostenHTML(), csv: k => { csv(k); return datei; } };`)(E, L, A, m, E.derive(m));
  const eck = haus(6000, 4000); eck.segs = E.addSegs(eck.segs, E.roomSegs(0, 0, 3000, 7000)); for (const m of [offen(), frei, lehm, kaputt, eck]) { const x = lauf(m), k = x.csv('buy'); for (const t of l(m)) { assert(x.html.includes(t.replace(/&/g, '&amp;')), t); assert(k.includes('Achtung: ' + t), t); } for (const i of E.derive(m).issues) assert(k.includes('Achtung: ' + i.text), i.text); }
  // Zufallsgrundrisse: Was gewählt ist und bei den Hölzern oder Flächen fehlt, muss genannt sein, in der Anzeige und in allen drei CSV
  let seed = 11, faelle = { Decke: 0, Dach: 0, Holzboden: 0, 'Fußboden auf der Bodenplatte': 0, Bodenplatte: 0, Außenwand: 0 }, voll = 0; const rnd = n => { seed = (seed * 16807) % 2147483647; return seed % n; };
  for (let i = 0; i < 120; i++) {
    const w = 1000 + rnd(8) * 1000, t = 2000 + rnd(5) * 1000, alle = E.roomSegs(0, 0, w, t), m = { ...haus(5000, 4000, { roofType: ['sattel', 'none', 'pult'][rnd(3)] }), segs: E.addSegs([], i % 3 ? alle.slice(0, 1 + rnd(4)) : [...alle, ...(rnd(2) ? E.roomSegs(0, t, w / 2, t + 3000) : [])]), bau: { art: '', land: '', fundament: ['platte', 'streifen', 'punkt'][rnd(3)] }, balken: { boden: ['holz', 'ohne'][rnd(2)], decke: ['holz', 'ohne'][rnd(2)] } };
    const D = E.derive(m), hat = r => D.pieces.some(p => r.test(p.role + ' ' + p.wall)), x = lauf(m), da = A.luecken(m, D), soll = [];
    if (!D.q.living) soll.push('Außenwand'); if (m.rules.roofType !== 'none' && !hat(/Dach$|Sparren/)) soll.push('Dach'); if (m.balken.decke === 'holz' && !hat(/^Deckenbalken/)) soll.push('Decke'); if (m.balken.boden === 'holz' && !hat(/^Bodenbalken/) && !D.q.living) soll.push('Holzboden'); if (m.balken.boden === 'ohne' && m.bau.fundament !== 'punkt' && !D.fundament.platte.length) soll.push('Fußboden auf der Bodenplatte'); if (m.balken.boden === 'holz' && m.bau.fundament === 'platte' && !D.fundament.platte.length) soll.push('Bodenplatte');
    assert.deepStrictEqual(da.filter(t => /fehlen hier(,|\.)/.test(t) && !/grenzen an/.test(t)).map(t => t.split(':')[0]), soll, `Fall ${i}`); for (const s of soll) faelle[s]++; if (!soll.length) voll++;
    for (const kind of ['cut', 'buy', 'platten']) { const k = x.csv(kind); for (const t of [...da, ...D.issues.map(q => q.text)]) assert.strictEqual(k.split('Achtung: ' + t.replace(/"/g, '""')).length, 2, `${kind}: ${t}`); assert(/Keine statische Berechnung/.test(k)); } for (const t of da) assert(x.html.includes(t));
    if (!D.rooms.length) assert(!A.seiten(m, D).some(f => /^boden/.test(f.teil)));
  }
  for (const k in faelle) assert(faelle[k] > 3, k + ' ' + faelle[k]); assert(voll > 5);
  const kurz = { ...haus(5000, 4000), segs: [{ x1: 0, y1: 0, x2: 150, y2: 0 }] }; assert(/Noch nichts geplant.*Außenwand: Platten, Dämmung und Fassade fehlen hier/.test(lauf(kurz).html)); assert(/^Holzboden: .*gezählt sind nur die Balken unter den Wänden/.test(l({ ...offen(), balken: { boden: 'holz' } }).find(t => /^Holz/.test(t))));
  const eng = (w, cc) => ({ ...haus(w, 3000), balken: { decke: 'holz', deckeCC: cc } }), e1 = eng(300, 1000), D1 = E.derive(e1); assert(/^Decke: .*Zwischen die Wände passt kein Deckenbalken/.test(l(e1).join()) && D1.issues.some(i => /^In Raum 1 \([\d,]+ m²\) passt kein Deckenbalken/.test(i.text)));
  const zwei = eng(5000, 1000); zwei.segs = E.addSegs(zwei.segs, [{ x1: 220, y1: 0, x2: 220, y2: 3000 }]); assert.strictEqual(E.derive(zwei).issues.filter(i => /passt kein Deckenbalken/.test(i.text)).length, 1); assert.deepStrictEqual(l(zwei), []); assert(!E.derive(eng(5000, 625)).issues.some(i => /passt kein/.test(i.text)));
  // Bodenplatte unter einem Holzboden: Ohne Raum fehlt auch ihr Beton, beim Streifenfundament gibt es dort keine Platte
  for (const [fundament, soll] of [['platte', 1], ['streifen', 0], ['punkt', 0]]) { const m = { ...offen(), bau: { art: '', land: '', fundament }, balken: { boden: 'holz' } }, x = lauf(m); assert.strictEqual(l(m).filter(t => t === 'Bodenplatte: Beton und Kies fehlen hier. Es gibt noch keinen geschlossenen Raum').length, soll, fundament); if (soll) for (const h of [x.html, ...['cut', 'buy', 'platten'].map(x.csv)]) assert(/Bodenplatte: Beton und Kies fehlen hier/.test(h)); const zu = { ...m, segs: E.roomSegs(0, 0, 5000, 4000) }; assert(!l(zu).some(t => /^Bodenplatte/.test(t))); assert.strictEqual(E.derive(zu).fundament.platte.length > 0, !!soll); }
  // Nur Pfosten und Pfette, keine Wand
  const nurHolz = { ...E.blank({ ...E.PRESETS.de, preset: 'de' }), posts: [{ id: 'p1', x: 0, y: 0, w: 100, d: 100 }, { id: 'p2', x: 3000, y: 0, w: 100, d: 100 }], beams: [{ id: 'b1', x1: 0, y1: 0, x2: 3000, y2: 0, w: 100, h: 200 }], balken: { decke: 'holz' } }, nx = lauf(nurHolz); assert.deepStrictEqual(l(nurHolz).map(t => t.split(':')[0]), ['Dach', 'Decke', 'Fußboden auf der Bodenplatte']); for (const h of [nx.html, ...['cut', 'buy', 'platten'].map(nx.csv)]) for (const t of l(nurHolz)) assert(h.includes(t)); const nb = l({ ...nurHolz, balken: { boden: 'holz' } }); assert(!/unter den Wänden/.test(nb.join())); assert.deepStrictEqual(nb.map(t => t.split(':')[0]), ['Dach', 'Holzboden', 'Bodenplatte']);
  // Passt kein Balken, zählen auch keine Platten der Decke
  assert(!A.seiten(e1, D1).some(f => f.teil === 'decke')); assert(!A.bedarf(e1, D1).posten.some(p => p.orte.some(o => /^Decke/.test(o.name)))); assert(A.seiten(eng(5000, 625), E.derive(eng(5000, 625))).some(f => f.teil === 'decke'));
  const L2 = haus(6000, 4000); L2.segs = E.addSegs(L2.segs, E.roomSegs(0, 4000, 3000, 7000)); assert(/^Dach: .*nicht rechteckig ist$/.test(l(L2)[0]));
  const hoch = haus(5000, 4000, { height: 3000 }); for (const t of A.plattenplan(hoch, E.derive(hoch)).hinweise) assert(lauf(hoch).csv('platten').includes('Achtung: ' + t)); assert(A.plattenplan(hoch, E.derive(hoch)).hinweise.length);
});
test('Plattenfugen ohne Holz dahinter werden gemeldet, und nur diese (gegen die Hölzer selbst abgetastet)', () => {
  let seed = 7; const rnd = (a, b, s = 100) => { seed = (seed * 16807) % 2147483647; return a + Math.floor(seed / 2147483647 * ((b - a) / s + 1)) * s; }; let gut = 0, schlecht = 0;
  for (let i = 0; i < 40; i++) {
    const w = rnd(3000, 9000), h = rnd(3000, 7000), m = { ...haus(w, h, { roofType: 'none', height: rnd(2500, 3000) }), ops: [{ id: 'o1', kind: 'window', o: 'h', x: rnd(900, w - 900, 50), y: 0, w: 1000, h: 1000, sill: 900 }], bau: { art: '', land: '', fundament: ['punkt', 'platte'][i % 2] }, balken: { boden: 'holz', decke: 'holz', bodenCC: rnd(400, 700) } }; if (i % 3 === 0) m.segs = E.addSegs(m.segs, [{ x1: 1500, y1: 0, x2: 1500, y2: h }]);
    const D = E.derive(m), alle = D.pieces.filter(p => p.box); for (const f of A.seiten(m, D)) {
      if (!f.holz) continue; const teile = A.belegen(f, 1250, 2500).teile, gemeldet = new Set(A.fugen(f, teile).map(q => q.waagerecht + '|' + Math.round(q.bei))), g = f.lage, ox = f.steht ? 0 : Math.min(...(f.teil === 'bodenOben' ? [...D.slabRects, ...D.walls.map(E.wallRect)] : f.teil === 'bodenUnten' ? D.slabRects : D.rooms[+f.name.slice(5) - 1].cells).map(r => r[f.quer ? 1 : 0])), oy = f.steht ? 0 : Math.min(...(f.teil === 'bodenOben' ? [...D.slabRects, ...D.walls.map(E.wallRect)] : f.teil === 'bodenUnten' ? D.slabRects : D.rooms[+f.name.slice(5) - 1].cells).map(r => r[f.quer ? 0 : 1]));
      const holz = (u, v) => { if (f.steht) { const s = g.flip ? g.s1 - u : g.s0 + u, k = g.o === 'h' ? 0 : 1; return alle.some(p => !['Boden', 'Decke', 'Dach'].includes(p.wall) && s > p.box[k] - 0.8 && s < p.box[k + 3] + 0.8 && v > p.box[2] - 0.8 && v < p.box[5] + 0.8 && g.c > p.box[1 - k] - (p.role === 'Sturz' ? 200 : 0.8) && g.c < p.box[4 - k] + (p.role === 'Sturz' ? 200 : 0.8)); } const x = f.quer ? oy + v : ox + u, y = f.quer ? ox + u : oy + v; return alle.some(p => p.wall === (f.teil === 'decke' ? 'Decke' : 'Boden') && x > p.box[0] - 0.8 && x < p.box[3] + 0.8 && y > p.box[1] - 0.8 && y < p.box[4] + 0.8); };
      const drin = (u, v) => teile.findIndex(t => t.rects.some(r => u > r[0] && u < r[2] && v > r[1] && v < r[3])), offen = new Map();
      for (const e of new Set(teile.flatMap(t => t.rects.map(r => Math.round(r[2] * 10) / 10)))) for (let v = 5; v < f.h; v += 10) { const a = drin(e - 1, v), b = drin(e + 1, v); if (a >= 0 && b >= 0 && a !== b) { const k = 'false|' + Math.round(e); offen.set(k, (offen.get(k) || 0) + (holz(e, v) ? 0 : 10)); } }
      if (f.steht) for (const e of new Set(teile.flatMap(t => t.rects.map(r => Math.round(r[3] * 10) / 10)))) for (let u = 5; u < f.b; u += 10) { const a = drin(u, e - 1), b = drin(u, e + 1); if (a >= 0 && b >= 0 && a !== b) { const k = 'true|' + Math.round(e); offen.set(k, (offen.get(k) || 0) + (holz(u, e) ? 0 : 10)); } }
      for (const [k, l] of offen) { if (l > 45) { schlecht++; assert(gemeldet.has(k), `${w}×${h} ${f.teil} ${f.name} ${k}: ${l} mm ohne Holz, nicht gemeldet`); } else if (l === 0) { gut++; assert(!gemeldet.has(k), `${w}×${h} ${f.teil} ${f.name} ${k}: gemeldet, aber überall Holz`); } }
    }
  }
  assert(gut > 300 && schlecht > 20, [gut, schlecht].join());
  // Beispielhaus: Balken, die unter der ganzen Plattenreihe durchlaufen, gehen vor; nur eine Reihe wechselt über einem Raum die Richtung
  for (const bodenCC of [400, 625]) { const b = { ...E.example(), bau: { art: '', land: '', fundament: 'punkt' }, balken: { bodenCC } }; assert.deepStrictEqual(A.seiten(b, E.derive(b)).filter(f => /^boden/.test(f.teil)).map(f => A.fugen(f, A.belegen(f, 1250, 2500).teile).length), [1, 1]); }
  const g = { ...haus(6000, 4000, { height: 2500 }), bau: { art: 'garten', land: '', fundament: 'punkt' } }; assert.deepStrictEqual(A.plattenplan(g, E.derive(g)).hinweise, []);
});
test('Fugen: Wandflächen einmal gezählt, Holz der verlängerten Wand zählt, Holzboden versetzt und auf Balken', () => {
  const plan = m => A.plattenplan(m, E.derive(m)).hinweise.join('\n'), zwei = haus(5000, 4000, { height: 3000, panelH: 1250, roofType: 'none' }); assert(/An 8 Wandflächen liegt hinter der waagerechten Fuge in 1\.250 und 2\.500 mm Höhe/.test(plan(zwei)), plan(zwei));
  const lang = haus(10400, 5430, { height: 2600 }), ohne = plan(lang); lang.segs = E.addSegs(lang.segs, [{ x1: 10400, y1: 0, x2: 13000, y2: 0 }]); assert(!/waagerechten Fuge/.test(ohne) && !/waagerechten Fuge/.test(plan(lang)), plan(lang));
  const stoesse = f => { const t = A.belegen(f, 1250, 2500), reihen = new Map(); for (const q of t.teile) if (q.box[2] < f.b - 1) { const k = Math.round(q.box[1]); reihen.set(k, [...(reihen.get(k) || []), q.box[2]]); } const z = [...reihen].sort((a, b) => a[0] - b[0]).map(r => r[1]); let n = 0; for (let i = 1; i < z.length; i++) n += z[i].filter(x => z[i - 1].some(y => Math.abs(x - y) < 200)).length; return { n, t }; };
  let flaechen = 0; for (let w = 3000; w <= 9000; w += 700) for (let h = 3000; h <= 8000; h += 900) for (const fundament of ['punkt', 'platte']) { const m = { ...haus(w, h), bau: { art: '', land: '', fundament }, balken: { boden: 'holz' } }, D = E.derive(m); for (const f of A.seiten(m, D).filter(f => /^boden/.test(f.teil))) { const s = stoesse(f); flaechen++; assert.strictEqual(s.n, 0, `${w}×${h} ${fundament}: Stöße in einer Linie`); assert.strictEqual(s.t.kreuz, 0); assert.deepStrictEqual(A.fugen(f, s.t.teile), [], `${w}×${h} ${fundament}`); } } assert(flaechen > 200);
  const b = { ...E.example(), bau: { art: '', land: '', fundament: 'punkt' }, balken: { bodenCC: 400 } }, f = A.seiten(b, E.derive(b)).find(x => x.teil === 'bodenOben'), s = stoesse(f); assert(s.n > 0 && s.n <= 8 && s.t.kreuz === s.n, [s.n, s.t.kreuz].join()); assert(plan(b).includes(`nicht gegen die Nachbarreihe versetzt sind, weil dort kein anderer Balken trägt: Holzboden oben: ${s.n}`), plan(b));
});
test('Holzboden bei L- und U-Form: Reihen enden am Boden, Stöße gezählt wie sie liegen', () => {
  const L_ = (a, b, w) => E.addSegs(E.roomSegs(0, 0, a, b), E.roomSegs(0, b, w, b + 4000)), U_ = (a, b, w) => E.addSegs(L_(a, b, w), E.roomSegs(a - w, b, a, b + 4000)); let haeuser = 0, streifen = 0, kreuze = 0;
  const pruefe = (segs, fundament) => {
    const m = { ...haus(5000, 4000), segs, bau: { art: '', land: '', fundament }, balken: { boden: 'holz' } }, D = E.derive(m); haeuser++; let schmal = false;
    for (const f of A.seiten(m, D).filter(f => /^boden/.test(f.teil))) {
      const { teile, kreuz } = A.belegen(f, 1250, 2500), reihen = []; for (const p of teile) { assert(p.b <= 1250.1 && p.l <= 2500.1); for (const q of teile) if (p !== q) for (const r of p.rects) for (const s of q.rects) if (Math.abs(r[2] - s[0]) < 0.3 && Math.min(r[3], s[3]) - Math.max(r[1], s[1]) > 1) { const i = Math.floor((Math.max(r[1], s[1]) + 1) / 1250); (reihen[i] = reihen[i] || new Set()).add(Math.round(r[2])); } }
      let n = 0; reihen.forEach((r, i) => { if (reihen[i - 1]) n += [...r].filter(x => [...reihen[i - 1]].some(y => Math.abs(x - y) < 200)).length; }); assert.strictEqual(kreuz, n, 'Zähler'); kreuze += n; assert(Math.abs(teile.reduce((s, t) => s + t.A, 0) - E.area(D.slabRects.concat(f.teil === 'bodenOben' ? D.walls.map(E.wallRect) : []))) < 100, 'Fläche');
      if (teile.some(t => t.box[2] - t.box[0] < 150)) schmal = true;
    }
    if (schmal) streifen++; return A.plattenplan(m, D);
  };
  const p = pruefe(L_(6000, 3000, 2000), 'platte'); assert(!/versetzt sind/.test(p.hinweise.join()), p.hinweise.join()); assert(p.gruppen.find(g => g.d === 22).pos.every(q => q.l >= 150 && q.b >= 150));
  for (let a = 6000; a <= 10000; a += 1000) for (let b = 3000; b <= 5000; b += 1000) for (const w of [2000, 2500, 3000]) for (const fu of ['platte', 'punkt']) { pruefe(L_(a, b, w), fu); if (a >= 2 * w + 1000) pruefe(U_(a, b, w), fu); }
  for (const [w, h] of [[3130, 3000], [4430, 3000], [4430, 3750]]) assert(pruefe(E.addSegs([], E.roomSegs(0, 0, w, h)), 'platte').gruppen.find(g => g.d === 22).pos.every(q => q.l >= 150), `${w}×${h}: Streifen am Rand`);
  assert(haeuser > 150 && kreuze > 50 && streifen <= haeuser / 10, [haeuser, kreuze, streifen].join());
});
/* ---------- Vertrag 2: keine stillen Ausfälle ---------- */
test('Datei: jede Regel wird geprüft, ersetzt und gemeldet; gültige Werte bleiben', () => {
  const lies = (k, v) => { const f = copy(E.example()), w = []; f.rules[k] = v; const s = E.sanitize(f, w); return { v: s.rules[k], w, s }; }, start = E.PRESETS.de;
  for (const k in start) if (typeof start[k] === 'number' && k !== 'cut') assert(E.REGELN[k], k + ' ohne Grenzen'); for (const p in E.PRESETS) for (const k in E.REGELN) assert(E.PRESETS[p][k] >= E.REGELN[k][0] && E.PRESETS[p][k] <= E.REGELN[k][1], p + ' ' + k);
  for (const k in E.REGELN) {
    const [a, b] = E.REGELN[k]; for (const v of [a, b]) { const r = lies(k, v); assert.strictEqual(r.v, v, k); assert.deepStrictEqual(r.w, [], k); }
    for (const v of [a - (k === 'height' ? 20 : 0.1), b + (k === 'height' ? 20 : 0.1), -5000, 1e9, null, '625', 'x', true, [], {}]) { const r = lies(k, v); assert.strictEqual(r.v, start[k], `${k} = ${v}`); assert.strictEqual(r.w.length, 1, `${k} = ${v} nicht gemeldet`); assert(!/undefined/.test(r.w[0]), r.w[0]); }
  }
  assert.deepStrictEqual(lies('topPlates', 1.5).w, ['Rähmlagen = 1.5']);
  for (const [k, gut] of [['roofType', 'walm'], ['ridgeDir', 'y'], ['eave', 'O'], ['cut', 5], ['blocking', false]]) { assert.strictEqual(lies(k, gut).v, gut); assert.deepStrictEqual(lies(k, gut).w, []); for (const v of ['xy', 3, null]) { const r = lies(k, v); assert.strictEqual(r.v, start[k]); assert.strictEqual(r.w.length, 1, k); } }
  assert.deepStrictEqual(lies('stock', [3000, 100, '4000', 5000]).v, [3000, 5000]); assert.deepStrictEqual(lies('stock', [3000, 100, '4000', 5000]).w, ['Lagerlänge = 100, 4000']); for (const v of [[], [1], 'x', null]) { assert.deepStrictEqual(lies('stock', v).v, start.stock); assert.strictEqual(lies('stock', v).w.length, 1); }
  assert.deepStrictEqual(lies('erfunden', 1).w, ['Regel erfunden']); const p = lies('preset', 'constructor'); assert.strictEqual(p.v, 'de'); assert.deepStrictEqual(p.w, ['Vorgabe = constructor']);
  for (const r of [undefined, null, 5, [], {}]) { const w = [], f = { ...copy(E.example()), rules: r }; assert.deepStrictEqual(E.sanitize(f, w).rules, { ...start, preset: 'de' }); assert.deepStrictEqual(w, ['Regeln insgesamt']); }
  const ohne = (...k) => { const f = copy(E.example()), w = []; for (const q of k) delete f.rules[q]; return [E.sanitize(f, w).rules, w]; }; assert.deepStrictEqual(ohne('cc', 'stock')[1], ['Fehlende Regeln: Stielabstand, Lagerlänge']); assert.deepStrictEqual(ohne('preset')[1], []); for (const k in start) if (k !== 'name') assert.strictEqual(ohne(k)[1].length, 1, k);
  // „Optimieren“ ging früher knapp über die Grenze: nächster erlaubter Wert statt Startwert
  assert.deepStrictEqual([lies('height', 1799).v, lies('height', 6001).v], [1800, 6000]); assert.deepStrictEqual(lies('height', 1799).w, ['Wandhöhe = 1799, gesetzt auf 1800']); assert.strictEqual(lies('height', 1700).v, 2600);
  assert.deepStrictEqual(lies('roofOn', 'false').w, ['Dach an oder aus = false']); assert.strictEqual(lies('kerf', { toString: 1 }).w.length, 1);
});
test('Datei: unsinnige Regeln lassen die Rechnung nicht hängen', () => {
  // In eigenem Prozess mit Zeitgrenze: Ein Rückfall würde sonst den ganzen Test anhalten
  const code = "require('./engine.js');const E=globalThis.Engine;for(const [k,v] of [['pitch',90],['pitch',89.9],['cc',0],['cc',-5],['roofCC',0],['roofCC',-1],['blockMax',0],['blockMax',-1],['t',0],['panelW',0],['topPlates',1e6]]){const f=JSON.parse(JSON.stringify(E.example()));f.rules[k]=v;const n=E.derive(E.sanitize(f,[])).pieces.length;if(n!==384)throw new Error(k+' '+v+' '+n)}";
  const r = require('child_process').spawnSync(process.execPath, ['--max-old-space-size=300', '-e', code], { cwd: __dirname, timeout: 20000, encoding: 'utf8' }); assert.strictEqual(r.status, 0, r.error ? r.error.message : r.stderr.slice(0, 500));
});
test('Datei: Gebäude, Preise, Wände, Öffnungen, Pfetten und fremde Baustoffe werden gemeldet', () => {
  const lies = more => { const w = [], m = E.sanitize({ ...copy(E.example()), ...more }, w); return { m, w }; };
  assert.deepStrictEqual(lies({ bau: { art: 'burg', land: 'XX', fundament: 'pfahl', x: 1 } }), { m: E.sanitize({ ...copy(E.example()), bau: { art: '', land: '', fundament: '' } }), w: ['Gebäudeart = burg', 'Land = XX', 'Fundament = pfahl', 'Gebäude, x'] }); assert.deepStrictEqual(lies({ bau: { art: 'constructor' } }).w, ['Gebäudeart = constructor']);
  assert.deepStrictEqual(lies({ bau: { art: 'garten', land: '', fundament: '' } }).w, []); for (const bau of [null, 5, []]) { assert.strictEqual(lies({ bau }).m.bau.fundament, 'platte'); assert.deepStrictEqual(lies({ bau }).w, ['Gebäude insgesamt']); }
  const lager100 = Array.from({ length: 100000 }, (_, i) => 500 + i / 10), lw = lies({ rules: { ...E.example().rules, stock: lager100 } }); assert.deepStrictEqual(lw.w, ['Lagerlänge: 99900 über der Höchstzahl von 100']); assert.strictEqual(lw.m.rules.stock.length, 100); assert(/a\.length > E\.STOCKMAX/.test(fs.readFileSync(__dirname + '/app.js', 'utf8')));
  const viele = Object.fromEntries(Array.from({ length: 305 }, (_, i) => ['osb-' + (i + 1), 1])); assert.deepStrictEqual(lies({ preise: viele }).w, ['Preise: 5 über der Höchstzahl von 300']); assert.strictEqual(Object.keys(lies({ preise: viele }).m.preise).length, 300);
  const b = E.example(); assert.deepStrictEqual(lies({ segs: [...b.segs, { x1: 0, y1: 0, x2: 500, y2: 900 }] }).w, ['Wände: 1 schräg oder ohne Länge']); assert.deepStrictEqual(lies({ ops: [...b.ops, { kind: 'tor', o: 'h', x: 1, y: 1, w: 1, h: 1, sill: 0 }] }).w, ['Öffnungen: 1 mit unbekannter Art oder Richtung']);
  assert.deepStrictEqual(lies({ beams: [{ x1: 0, y1: 0, x2: 900, y2: 0, w: 5, h: 900 }], posts: 'x' }).w, ['Querschnitt 5 mm, begrenzt auf 20', 'Querschnitt 900 mm, begrenzt auf 600', 'Pfosten insgesamt']);
  const tuer = b.ops.findIndex(p => p.kind === 'door'), mitTuer = x => ({ ops: b.ops.map((p, i) => i === tuer ? { ...p, ...x } : p) }); assert.deepStrictEqual(lies(mitTuer({ hinge: '0' })).w, ['Türen: 1 mit unklarem Anschlag']); assert.strictEqual(lies(mitTuer({ hinge: '0' })).m.ops[tuer].hinge, 0); assert.strictEqual(lies(mitTuer({ hinge: true })).m.ops[tuer].hinge, 1); assert.throws(() => lies(mitTuer({ sill: null })), /ungültige Maße/);
  assert.deepStrictEqual(lies({ segs: [...b.segs, { x1: 0, y1: 0, x2: 0.5, y2: 0 }] }).w, ['Wände: 1 schräg oder ohne Länge']); assert.deepStrictEqual(lies({ name: 'x'.repeat(90) }).w, ['Name auf 80 Zeichen gekürzt']); assert.deepStrictEqual(lies({ name: { a: 1 }, keller: 1 }).w, ['Name', 'Feld keller']); assert.strictEqual(lies({ name: { a: 1 } }).m.name, 'Ohne Namen');
  for (const k of ['grund', 'balken', 'preise']) assert.strictEqual(lies({ [k]: { tiefe: { toString: 1 } } }).w.length, 1, k);
  // Zu große Häuser würden den Browser anhalten: klare Absage, beim Zeichnen wie beim Öffnen
  const gitter = n => Array.from({ length: n }, (_, i) => [{ x1: i * 2000, y1: 0, x2: i * 2000, y2: n * 2000 }, { x1: 0, y1: i * 2000, x2: n * 2000, y2: i * 2000 }]).flat(); assert.throws(() => lies({ segs: gitter(25), ops: [] }), /Zu viele verschiedene Wandachsen/); assert.throws(() => lies({ segs: E.roomSegs(0, 0, 100001, 4000), ops: [] }), /größer als 100 m/); assert.strictEqual(E.zuGross({ ...b, segs: E.roomSegs(0, 0, 100000, 4000) }), ''); assert.strictEqual(E.zuGross({ ...b, segs: E.roomSegs(0, 0, 60000, 60000) }), ''); assert(/3\.600 m²/.test(E.zuGross({ ...b, segs: E.roomSegs(0, 0, 60000, 60100) }))); const klein = { ...b.rules, panelW: 300, panelH: 600 }; assert.strictEqual(E.zuGross({ ...b, rules: klein }), ''); assert.throws(() => lies({ rules: klein, segs: E.roomSegs(0, 0, 40000, 40000), ops: [] }), /Platten zu klein/); assert.strictEqual(E.zuGross({ ...b, ops: [{ ...b.ops[0], w: 2e6 }] }), 'Ein Maß liegt zu weit außerhalb'); assert(E.zuGross({ ...b, ops: [{ ...b.ops[0], w: NaN }] })); assert.deepStrictEqual(lies({ ops: Array.from({ length: 502 }, () => b.ops[0]) }).w, ['Öffnungen: 2 über der Höchstzahl von 500']);
  for (const segs of [[null], [{ x1: null, y1: 0, x2: 5, y2: 0 }], [{ x1: '0', y1: 0, x2: 5, y2: 0 }]]) assert.throws(() => lies({ segs }), /ungültige Maße/);
  assert.deepStrictEqual(A.fremde({ ...E.example(), aufbau: { ...leer, wand: { innen: { stoff: 'lehm' } }, dach: { deckung: { stoff: 'gold' } } } }), ['Baustoff „lehm“ (Außenwand, Raumseite)', 'Baustoff „gold“ (Dach, Eindeckung)']); assert.deepStrictEqual(A.fremde(E.example()), []);
  for (const [k, f] of Object.entries(oldFiles())) { const w = []; E.sanitize(f, w); assert.deepStrictEqual(w, [], k); } for (const m of [E.example(), { ...E.blank(E.PRESETS.us) }]) { const w = [], s = E.sanitize(copy(m), w); assert.deepStrictEqual(w, []); assert.deepStrictEqual(E.sanitize(copy(s)), s); }
});
test('Optimieren und Lagerlängen bleiben in den erlaubten Grenzen', () => {
  for (const height of E.REGELN.height) for (const t of [57, 63]) { const m = E.example(); m.rules = { ...m.rules, height, t }; const o = E.optimize(m, 10).model, w = []; assert.deepStrictEqual(E.sanitize(copy(o), w).rules, o.rules); assert.deepStrictEqual(w, []); }
  const stock = w => E.derive({ ...haus(w, 4000), rules: { ...haus(w, 4000).rules, stock: [500] } }).issues.map(i => i.stock).filter(Boolean); assert.deepStrictEqual(stock(8000), [2500]); assert(stock(8000)[0] >= E.STOCK[0] && stock(8000)[0] <= E.STOCK[1]);
});
test('Meldung zu verworfenen Angaben: beim Öffnen, beim Start, nach dem Neuladen, bis „Gelesen“', async () => {
  const { src, fn, line } = appTeile(), oeffnen = src.match(/^  \$\('file'\)\.addEventListener.*$/m)[0], klick = src.match(/^  \$\('v-bau'\)\.addEventListener\('click'[\s\S]*?^  \}\);$/m)[0], ende = src.match(/^  beginn\(\);.*$/m)[0], neu = src.match(/^  \$\('new'\)\.onclick = [\s\S]*?^  \};$/m)[0], speicher = src.match(/^  let gespeichert = .*$/m)[0];
  const seite = lager => { const los = {}, app = streng('E', 'Aufbau', 'localStorage', 'los', `let sicht = ''; const NOTE = '', choice = () => '', grundHTML = choice, balkenHTML = choice, schichtHTML = choice, plattenHTML = choice, stoffHTML = choice, landHTML = choice; let model, D, weg = [], sel, picked, view = '', undo = [], redo = [], report; const KEY = 'k', blitz = [], geladen = [], download = (n, t) => geladen.push(t), flash = t => blitz.push(t), draw = () => {}, setView = v => { sicht = v; }, fit = draw, setTool = draw, View3D = { reframe() {} }, knopf = {}, $ = id => knopf[id] = knopf[id] || ({ addEventListener: (t, f) => { los[id] = f; } });\n${speicher}\n${line('store')}\n${fn('set')}\n${['istAlt', 'altStaende', 'grund', 'fussnote', 'esc'].map(line).join('\n')}\n${fn('drawBau')}\n${line('merk')}\n${line('lies')}\n${line('wegText')}\n${oeffnen}\n${klick}\n${neu}\n${fn('beginn')}\n${ende}\nreturn { weg: () => weg, blitz, geladen, model: () => model, D: () => D, set, geht: () => gespeichert && altText === null, neu: () => $('new').onclick(), fuss: () => fussnote(), sicht: () => sicht, undo: () => undo.length, bau: () => { drawBau(); return $('v-bau').innerHTML; } };`)(E, A, lager, los); return { ...app, datei: o => los.file({ target: { files: [{ text: async () => typeof o === 'string' ? o : JSON.stringify(o) }], value: '' } }), klick: (d, nr) => los['v-bau']({ target: { dataset: { do: d, nr } } }), gelesen: () => los['v-bau']({ target: { dataset: { do: 'gelesen' } } }) }; };
  const lager = () => { const d = new Map(); return { getItem: k => d.has(k) ? d.get(k) : null, setItem: (k, v) => { d.set(k, String(v)); }, removeItem: k => { d.delete(k); }, d }; }, kaputt = { ...copy(E.example()), aufbau: { ...leer, wand: { innen: { stoff: 'lehm' } } } }; kaputt.rules.pitch = 90;
  const l = lager(); let s = seite(l); assert.deepStrictEqual([s.weg(), s.blitz], [[], []]); await s.datei(kaputt); const soll = ['Dachneigung = 90', 'Baustoff „lehm“ (Außenwand, Raumseite)']; assert.deepStrictEqual(s.weg(), soll); assert(/2 Angaben nicht übernommen/.test(s.blitz[0])); assert.strictEqual(s.model().rules.pitch, 35);
  s = seite(l); assert.deepStrictEqual(s.weg(), soll); s.gelesen(); assert.deepStrictEqual(s.weg(), []); s = seite(l); assert.deepStrictEqual([s.weg(), s.blitz], [[], []]); await s.datei(kaputt); await s.datei(E.example()); assert.deepStrictEqual(s.weg(), []); await s.datei('{'); assert(/kein gültiges JSON/.test(s.blitz.pop()));
  const a = lager(); a.setItem('k', JSON.stringify(kaputt)); s = seite(a); assert.deepStrictEqual(s.weg(), soll); assert(/2 Angaben nicht übernommen/.test(s.blitz[0])); s.gelesen(); assert.deepStrictEqual(seite(a).weg(), []);
  for (const text of ['{"segs":[null],"ops":[]}', '{', 'null']) { const z = lager(); z.setItem('k', text); z.setItem('k.weg', '{'); s = seite(z); assert(/^Dein gespeicherter Stand ließ sich nicht öffnen \((kein gültiges JSON|Die Datei enthält ungültige Maße|Das ist keine Ständerwerk-Datei)\).*Eine Kopie bleibt/.test(s.weg()[0]), s.weg()[0]); assert(/gespeicherter Stand ließ sich nicht öffnen/.test(s.blitz[0]) && /alter Stand ist nicht offen/.test(s.fuss())); assert(/data-do="sichern"/.test(s.bau()) && !/Angabe/.test(s.bau())); s.klick('sichern'); assert.deepStrictEqual(s.geladen, [text]); s = seite(z); assert.strictEqual(s.weg().length, 1, 'zweimal laden, eine Meldung'); assert.strictEqual(z.d.get('k.defekt'), text); assert.deepStrictEqual(s.model(), E.example()); assert(s.geht()); s.neu(); assert.strictEqual(s.model().segs.length, 0); await s.datei(kaputt); assert.strictEqual(s.weg().length, 3); assert(/<p>Dein gespeicherter.*<\/p>2 Angaben/.test(s.bau())); s = seite(z); assert.strictEqual(s.weg().length, 3); s.gelesen(); assert.deepStrictEqual([s.weg(), s.fuss()], [[], '']); assert.strictEqual(z.d.get('k.defekt'), text);
    // Die Kopie bleibt auch nach „Gelesen“ erreichbar, bis man sie löscht
    s = seite(z); assert.deepStrictEqual(s.weg(), []); assert(/liegt noch die Kopie/.test(s.bau()) && !/"gelesen"/.test(s.bau())); s.klick('sichern', '0'); assert.deepStrictEqual(s.geladen, [text]); s.klick('loeschen'); assert(!z.d.has('k.defekt')); assert(!/data-do/.test(s.bau())); assert(z.d.has('k')); }
  // Zweiter unlesbarer Stand, während die erste Kopie noch da ist: beide sind zu haben
  { const z = lager(); z.setItem('k', '{eins'); seite(z); z.setItem('k', '{zwei'); s = seite(z); assert.strictEqual((s.bau().match(/data-do="sichern"/g) || []).length, 2); s.klick('sichern', '0'); s.klick('sichern', '1'); assert.deepStrictEqual(s.geladen, ['{zwei', '{eins']); s.gelesen(); assert(/liegt noch die Kopie/.test(s.bau())); assert.strictEqual(z.d.get('k.defekt'), '{eins'); }
  // Voller Speicher nach der Meldung: Im Speicher liegt weiter das alte Haus, also bleibt auch seine Meldung
  { const z = lager(), setze = z.setItem; z.setItem('k', '{alt'); s = seite(z); const vor = z.d.get('k.weg'); assert(/gespeicherter Stand/.test(vor)); z.setItem = () => { throw new Error('voll'); }; await s.datei(kaputt); assert(!s.geht()); assert.strictEqual(z.d.get('k.weg'), vor); z.setItem = setze; s = seite(z); assert(/^Dein gespeicherter Stand/.test(s.weg()[0]) && /alter Stand ist nicht offen/.test(s.fuss())); }
  // Klappt das Speichern wieder, kommt die Meldung zum offenen Haus mit in den Speicher
  for (const gelesen of [false, true]) { const z = lager(), setze = z.setItem, eins = { ...copy(E.example()), name: 'Eins' }; eins.rules.cc = 0; s = seite(z); await s.datei(eins); assert.strictEqual(s.weg().length, 1); assert(!/Dachneigung/.test(z.d.get('k.weg'))); z.setItem = () => { throw new Error('voll'); }; await s.datei({ ...copy(kaputt), name: 'Zwei' }); if (gelesen) s.gelesen(); assert(!s.geht()); z.setItem = setze; s.set({ ...s.model(), name: 'Drei' }); assert(s.geht()); s = seite(z); assert.strictEqual(s.model().name, 'Drei'); assert.deepStrictEqual(s.weg().filter(t => !/Baustoff/.test(t)), gelesen ? [] : [soll[0]]); }
  // Beschädigter Nebeneintrag verdrängt keinen gesunden Stand
  for (const g of ['5', '{', 'null', '{}', '"x"']) { const z = lager(); z.setItem('k', JSON.stringify({ ...copy(kaputt), rules: copy(E.example().rules), name: 'Gesund' })); z.setItem('k.gelesen', g); s = seite(z); assert.strictEqual(s.model().name, 'Gesund'); assert.deepStrictEqual(s.weg(), [soll[1]]); }
  // Zu groß: der wahre Grund steht dabei
  { const z = lager(); z.setItem('k', JSON.stringify({ ...copy(E.example()), segs: E.roomSegs(0, 0, 120000, 4000), ops: [] })); assert(/nicht öffnen \(Das Haus ist größer als 100 m/.test(seite(z).weg()[0])); }
  // Scheitert erst die Berechnung, bleiben Modell, Hölzer, Meldung und gespeicherter Stand beim Alten
  const derive = E.derive, bombe = { ...copy(E.example()), name: 'Bombe' }; E.derive = m => { if (m.name === 'Bombe') throw new RangeError('stack'); return derive(m); }; try {
    const z = lager(); z.setItem('k', JSON.stringify({ ...copy(E.example()), name: 'Gut' })); s = seite(z); await s.datei({ ...copy(kaputt), name: 'Gut2' }); const vor = [z.d.get('k'), z.d.get('k.weg'), s.D()]; await s.datei(bombe); assert(/nicht zu berechnen\. Dein bisheriger Stand bleibt offen/.test(s.blitz.pop())); assert.strictEqual(s.model().name, 'Gut2'); assert.deepStrictEqual(s.weg(), soll); assert(vor[2] === s.D() && z.d.get('k') === vor[0] && z.d.get('k.weg') === vor[1]); s.gelesen(); assert.strictEqual(JSON.parse(z.d.get('k')).name, 'Gut2');
    const y = lager(); y.setItem('k', JSON.stringify(bombe)); s = seite(y); assert(/ließ sich nicht öffnen \(nicht zu berechnen\)/.test(s.weg()[0])); assert.strictEqual(s.model().name, 'Beispielhaus'); assert.strictEqual(JSON.parse(y.d.get('k.defekt')).name, 'Bombe');
  } finally { E.derive = derive; }
  // Ohne Platz für die Kopie, oder wenn schon eine andere da ist: nichts überschreiben, bis der Nutzer es gelesen hat
  for (const art of ['voll', 'andere']) { const z = lager(), setze = z.setItem; z.setItem('k', '{alt'); z.setItem('k.weg', '["frueher"]'); if (art === 'andere') z.setItem('k.defekt', '{erste'); else z.setItem = (k, v) => { if (k === 'k.defekt') throw new Error('voll'); setze(k, v); }; s = seite(z); assert.strictEqual(s.weg()[1], 'frueher'); assert(/einzige Fassung/.test(s.weg()[0]) && !s.geht()); assert(/Autospeichern wartet/.test(s.fuss()) && /Gelesen, alten Stand verwerfen/.test(s.bau())); s.set({ ...s.model(), name: 'Anders' }); assert.strictEqual(z.d.get('k'), '{alt'); s.klick('sichern'); assert.deepStrictEqual(s.geladen, ['{alt']); if (art === 'andere') { assert.strictEqual(z.d.get('k.defekt'), '{erste'); const da = s.model(); s.neu(); assert(s.model() === da && s.sicht() === 'bau' && /Sichere zuerst den alten Stand/.test(s.blitz.pop())); assert.strictEqual(z.d.get('k'), '{alt'); } s.gelesen(); if (art === 'andere') { s.neu(); assert.strictEqual(s.model().segs.length, 0); } assert(s.geht() && /^\{"name"/.test(z.d.get('k'))); }
  // Alter Stand ohne Kopie: Auch nach dem Öffnen einer Datei bleiben Meldung und Knöpfe, sonst gäbe es keinen Weg zurück zum Autospeichern
  for (const [f, mehr] of [[E.example(), []], [kaputt, soll]]) { const z = lager(); z.setItem('k', '{alt'); z.setItem('k.defekt', '{erste'); z.setItem('k.weg', '["frueher"]'); s = seite(z); await s.datei({ ...copy(f), name: 'Offen' }); assert(/einzige Fassung/.test(s.weg()[0])); assert.deepStrictEqual(s.weg().slice(1), mehr); assert(/data-do="sichern"/.test(s.bau())); assert(!s.geht()); assert.deepStrictEqual([z.d.get('k'), z.d.get('k.weg')], ['{alt', '["frueher"]']); s.klick('sichern'); assert.deepStrictEqual(s.geladen, ['{alt']); s.gelesen(); assert(s.geht()); assert.strictEqual(JSON.parse(z.d.get('k')).name, 'Offen'); assert.deepStrictEqual(s.weg(), []); assert(!z.d.has('k.weg')); }
  // Unbekannter Baustoff im gespeicherten Stand: beim Start gemeldet, bis er gelesen ist
  { const z = lager(), f = { ...copy(kaputt), rules: copy(E.example().rules) }; z.setItem('k', JSON.stringify(f)); s = seite(z); assert.deepStrictEqual(s.weg(), [soll[1]]); s = seite(z); assert.deepStrictEqual(s.weg(), [soll[1]]); s.gelesen(); s = seite(z); assert.deepStrictEqual(s.weg(), []); f.aufbau.dach = { gefach: { stoff: 'moos' } }; z.setItem('k', JSON.stringify(f)); s = seite(z); assert.strictEqual(s.weg().length, 1); assert(/moos/.test(s.weg()[0])); }
  // Voller Speicher: Die Fußzeile sagt es, und die Meldung einer Datei wird nicht ohne ihr Haus gespeichert
  for (const nurHaus of [false, true]) { const z = lager(), setze = z.setItem; s = seite(z); z.setItem = (k, v) => { if (!nurHaus || k === 'k') throw new Error('voll'); setze(k, v); }; await s.datei(kaputt); assert(!s.geht() && !z.d.has('k.weg')); assert.deepStrictEqual(s.weg(), soll); assert(/Autospeichern geht nicht/.test(s.fuss()) && /\$\{fussnote\(\)\}/.test(src)); }
  { s = seite(lager()); assert.strictEqual(s.set({ ...s.model(), segs: E.roomSegs(0, 0, 200000, 4000) }), false); assert.strictEqual(s.model().segs.length, E.example().segs.length); assert(/größer als 100 m/.test(s.blitz.pop())); await s.datei({ ...copy(E.example()), segs: E.roomSegs(0, 0, 200000, 4000) }); assert(/größer als 100 m/.test(s.blitz.pop())); }
  const zu = { getItem() { throw new Error('gesperrt'); }, setItem() { throw new Error('gesperrt'); }, removeItem() { throw new Error('gesperrt'); } }; assert.deepStrictEqual(seite(zu).weg(), []);
});
test('laender.js und aufbau.js sind in Seite und Weitergabe-Datei enthalten', () => {
  const page = fs.readFileSync(__dirname + '/index.html', 'utf8'), at = f => page.indexOf(`<script src="${f}"></script>`);
  assert(at('laender.js') > 0 && at('laender.js') < at('app.js')); assert(at('aufbau.js') > 0 && at('aufbau.js') < at('app.js')); const all = require('./build.js').html(); assert(all.includes('root.Laender =') && all.includes('root.Aufbau ='));
});
Promise.all(offene).then(() => console.log(`\n${n} Prüfungen bestanden`));   // ein Fehler darin beendet den Lauf mit Exit 1
