/* Prüfungen für Gebäude, Schichten und Fundamente: node test-aufbau.js */
require('./engine.js'); require('./laender.js');
const E = globalThis.Engine, L = globalThis.Laender, assert = require('assert'), crypto = require('crypto');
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
test('laender.js ist in Seite und Weitergabe-Datei enthalten', () => {
  const page = fs.readFileSync(__dirname + '/index.html', 'utf8'), at = f => page.indexOf(`<script src="${f}"></script>`);
  assert(at('laender.js') > 0 && at('laender.js') < at('app.js')); assert(require('./build.js').html().includes('root.Laender ='));
});
console.log(`\n${n} Prüfungen bestanden`);
