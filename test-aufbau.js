/* Prüfungen für Gebäude, Schichten und Fundamente: node test-aufbau.js */
require('./engine.js'); require('./laender.js'); require('./aufbau.js');
const E = globalThis.Engine, L = globalThis.Laender, A = globalThis.Aufbau, assert = require('assert'), crypto = require('crypto');
let n = 0; const test = (name, f) => { f(); n++; console.log('ok  ' + name); };
const copy = m => JSON.parse(JSON.stringify(m));

/* ---------- Alte Dateien ----------
   Die Prüfsummen stammen aus dem Rechenkern vor dem Reiter „Gebäude“ (Commit 94f5ca0). Sie dürfen sich
   nicht ändern: Dateien von damals müssen dieselben Hölzer und dieselbe Bodenplatte ergeben. */
function oldFiles() {
  const out = {}, old = (rules, more) => { const m = { ...copy(E.example()), ...more }; delete m.bau; delete m.aufbau; Object.assign(m.rules, rules); return copy(m); };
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
  const landHTML = new Function('E', 'Laender', `${['esc', 'num', 'mm', 'table'].map(line).join('\n')}\n${fn[0]}\nreturn landHTML;`)(E, L);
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
const near = (a, b, eps, what) => assert(Math.abs(a - b) <= eps, `${what}: ${a} statt ${b}`), leer = { wand: {}, dach: {} };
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
  assert(/keine Dachfläche/.test(teil(haus(8000, 5000, { roofType: 'none' }), 'dach').leer)); assert(/keine Außenwand/.test(teil(E.blank(E.PRESETS.de), 'wand').leer));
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
  for (const [t, rules] of [['dach', { rafterH: -100 }], ['dach', { rafterH: 0 }], ['wand', { extDepth: 0 }], ['wand', { t: 0 }]]) { const x = haus(8000, 5000, rules), y = teil(x, t); assert(/^Nicht berechenbar|keine Außenwand/.test(y.leer) && y.U === undefined, JSON.stringify(rules)); }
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
  assert.deepStrictEqual(lies({ wand: { innen: { stoff: 'osb', d: 0, lam: '0,1', sd: -1, kg: 1e9, x: 1 }, folie: { stoff: 'ohne', sd: 3 } } }), { wand: { innen: { stoff: 'osb' }, folie: { stoff: 'ohne' } }, dach: {} });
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
  gipskarton: '0.25 rigips | 680 rigips | 4 10 rigips', profilholz: '0.13 trd | 420 kvh | 40 40 kvh', osb: '0.13 trd | 650 trd | 30 50 mu', sperrholz: '0.13 trd | 5kN ec1 | -', spanplatte: '0.18 trd | 8kN ec1 | -',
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
  const bau = new Function('E', 'Laender', 'Aufbau', 'model', 'D', `${['esc', 'num', 'mm', 'table'].map(line).join('\n')}\n${fn('schichtHTML')}\n${fn('stoffHTML')}\nreturn t => t ? schichtHTML(t) : stoffHTML();`), plain = h => h.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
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
  const gib = (model, s, k, value) => { let neu = null, meldung = ''; const run = new Function('E', 'Aufbau', 'model', 'set', 'flash', 'drawBau', 'aufruf', `${['num', 'mm', 'parse'].map(line).join('\n')}\nconst $ = () => ({ focus() {}, addEventListener: (n, f) => f(aufruf) });\n${handler}`); run(E, A, model, q => { neu = q; }, t => { meldung = t; }, () => {}, { target: { dataset: { s, k }, id: 'x', value } }); return { a: neu && neu.aufbau, meldung }; };
  const m = haus(5000, 4000), alt = copy(m), ok = (s, k, v, soll) => { const g = gib(m, s, k, v), [t, p] = s.split('.'); assert.deepStrictEqual(g.a, { ...leer, [t]: { [p]: soll } }, `${s} ${k} ${v}`); assert.strictEqual(g.meldung, ''); }, nein = (s, k, v) => { const g = gib(m, s, k, v); assert(g.a === null && /Erlaubt sind/.test(g.meldung), `${k} ${v}`); };
  ok('wand.folie', 'sd', '0.500', { stoff: 'dampfbremse', sd: 0.5 }); ok('wand.folie', 'sd', '2.000', { stoff: 'dampfbremse', sd: 2 }); ok('wand.folie', 'sd', '1.500,5', { stoff: 'dampfbremse', sd: 1500.5 }); ok('wand.gefach', 'lam', '0,035', { stoff: 'glaswolle', lam: 0.035 }); ok('wand.innen', 'd', '18', { stoff: 'gipskarton', d: 18 }); ok('dach.deckung', 'stoff', 'blech', { stoff: 'blech' }); ok('dach.deckung', 'stoff', 'ohne', { stoff: 'ohne' }); ok('wand.innen', 'd', '', { stoff: 'gipskarton' });
  for (const [k, v] of [['sd', '-1'], ['sd', '2001'], ['lam', '0'], ['lam', 'x'], ['d', '0.500'], ['d', '900']]) nein('wand.folie', k, v);
  const n = { ...m, aufbau: { ...leer, wand: { gefach: { stoff: 'hanf', lam: 0.04 } } } }; assert.deepStrictEqual(gib(n, 'wand.gefach', 'stoff', 'zellulose').a.wand, { gefach: { stoff: 'zellulose' } }); assert.deepStrictEqual(gib(n, 'wand.gefach', 'stoff', '').a.wand, {}); assert.deepStrictEqual(gib(n, 'wand.gefach', 'lam', '').a.wand, { gefach: { stoff: 'hanf' } }); assert.deepStrictEqual(m, alt);
});
test('laender.js und aufbau.js sind in Seite und Weitergabe-Datei enthalten', () => {
  const page = fs.readFileSync(__dirname + '/index.html', 'utf8'), at = f => page.indexOf(`<script src="${f}"></script>`);
  assert(at('laender.js') > 0 && at('laender.js') < at('app.js')); assert(at('aufbau.js') > 0 && at('aufbau.js') < at('app.js')); const all = require('./build.js').html(); assert(all.includes('root.Laender =') && all.includes('root.Aufbau ='));
});
console.log(`\n${n} Prüfungen bestanden`);
