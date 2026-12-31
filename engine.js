/* Ständerwerk – Rechenkern.
   Reine Funktionen ohne Oberfläche: Modell + Regeln -> Einzelteile, Zuschnitt, Einkauf, Mengen.
   Alle Maße in mm. Grundriss: x nach rechts (Osten), y nach unten (Süden), z nach oben.
   Klassisches Skript (kein Modul), damit es per Doppelklick (file://) und in Node läuft. */
(function (root) {
  'use strict';
  const EPS = 0.05;
  const r1 = v => Math.round(v * 10) / 10;

  const PRESETS = {
    de: {
      name: 'Deutschland, Raster 625', t: 60, extDepth: 160, intDepth: 100, cc: 625, height: 2600, topPlates: 2,
      blocking: true, blockMax: 1400, h1: 160, h2: 200, h3: 240, h4: 300, stock: [3000, 4000, 5000, 6000], kerf: 4,
      panelW: 1250, panelH: 2500, slab: 200, sheetWaste: 10, roofType: 'sattel', ridgeDir: 'auto', eave: 'S', cut: 0, pitch: 35, overhang: 500, roofCC: 625, rafterH: 200, price: 0
    },
    nord: {
      name: 'Skandinavien, Raster 600', t: 45, extDepth: 145, intDepth: 95, cc: 600, height: 2500, topPlates: 2,
      blocking: true, blockMax: 1400, h1: 145, h2: 195, h3: 220, h4: 295, stock: [3000, 3600, 4200, 4800, 5400], kerf: 4,
      panelW: 1200, panelH: 2500, slab: 100, sheetWaste: 10, roofType: 'sattel', ridgeDir: 'auto', eave: 'S', cut: 0, pitch: 27, overhang: 500, roofCC: 1200, rafterH: 220, price: 0
    },
    us: {
      name: 'USA, 2×6, 16 Zoll', t: 38.1, extDepth: 139.7, intDepth: 88.9, cc: 406.4, height: 2743.2, topPlates: 2,
      blocking: true, blockMax: 1400, h1: 139.7, h2: 184.2, h3: 235, h4: 285.8, stock: [2438.4, 3048, 3657.6, 4267.2, 4876.8], kerf: 3.2,
      panelW: 1219.2, panelH: 2438.4, slab: 101.6, sheetWaste: 10, roofType: 'sattel', ridgeDir: 'auto', eave: 'S', cut: 0, pitch: 26.6, overhang: 400, roofCC: 406.4, rafterH: 184.2, price: 0
    }
  };

  /* ---------- Gebäude ----------
     model.bau speichert nur, was gewählt wurde; leer heißt „nicht gewählt“. Startwerte folgen daraus erst in bauOf(),
     deshalb kann eine andere Gebäudeart nie eine eigene Eingabe überschreiben. */
  const FUNDAMENTE = { platte: 'Bodenplatte', streifen: 'Streifenfundament', punkt: 'Punktfundamente' };
  const ARTEN = {
    garten: { name: 'Gartenhaus / Schuppen', fundament: 'punkt' }, garage: { name: 'Garage', fundament: 'platte' }, werkstatt: { name: 'Werkstatt', fundament: 'platte' },
    stall: { name: 'Stall / Lager', fundament: 'streifen' }, ferien: { name: 'Ferienhaus', fundament: 'platte' }, wohnen: { name: 'Wohnhaus', fundament: 'platte' }, anbau: { name: 'Anbau', fundament: 'platte' }
  };
  const LAENDER = { DE: 'Deutschland', AT: 'Österreich', CH: 'Schweiz', FR: 'Frankreich', LU: 'Luxemburg', BE: 'Belgien', NL: 'Niederlande', DK: 'Dänemark', PL: 'Polen', CZ: 'Tschechien' };
  const BAU = { art: ARTEN, land: LAENDER, fundament: FUNDAMENTE };   // Feld -> erlaubte Werte
  const pick = (v, list) => typeof v === 'string' && Object.keys(list).includes(v) ? v : '';
  const noBau = () => ({ art: '', land: '', fundament: '' });
  /* model.aufbau: Schichten je Bauteil auf festen Plätzen, von innen nach außen. Gespeichert wird nur die eigene Wahl
     { stoff, d (mm), lam (W/mK), sd (m), kg (kg/m²), rho (kg/m³) }. Fehlt ein Platz, gilt der Startwert aus aufbau.js; stoff 'ohne' heißt bewusst keine Schicht.
     Die Gefachdicke steht nie hier, sie folgt aus Wandtiefe und Sparrenhöhe. */
  const PLAETZE = { wand: ['innen', 'platteInnen', 'folie', 'gefach', 'platteAussen', 'fassade'], dach: ['innen', 'platteInnen', 'folie', 'gefach', 'platteAussen', 'deckung'],
    boden: ['innen', 'platteInnen', 'folie', 'gefach', 'platteAussen'], platte: ['innen', 'platteInnen', 'daemmung', 'bahn'], decke: ['innen', 'folie', 'gefach', 'platteAussen'], innenwand: ['gefach'] };
  const wert = v => String(v && typeof v === 'object' ? JSON.stringify(v) : v).slice(0, 30);   // fremder Wert, kurz für eine Meldung
  const SCHICHT = { d: [1, 500], lam: [0.01, 5], sd: [0, 2000], kg: [0, 500], rho: [5, 3000] };   // Feld -> erlaubter Bereich
  const noAufbau = () => ({ wand: {}, dach: {}, boden: {}, platte: {}, decke: {}, innenwand: {} });
  /* Aus einer Datei: nur bekannte Plätze, Stoffnamen nach Muster und Zahlen im Bereich. Was nicht passt, landet als Text in „weg“ und wird angezeigt. */
  function readAufbau(a, weg = []) {
    const out = noAufbau(), obj = o => o && typeof o === 'object' && !Array.isArray(o);
    if (a === undefined) return out; if (!obj(a)) { weg.push('Schichten insgesamt'); return out; }
    for (const t of Object.keys(a)) {
      if (!Object.keys(PLAETZE).includes(t) || !obj(a[t])) { weg.push(`Bauteil ${wert(t)}`); continue; }
      for (const p of Object.keys(a[t])) {
        const e = a[t][p], wo = `${t}, ${wert(p)}`; if (!PLAETZE[t].includes(p) || !obj(e)) { weg.push(wo); continue; }
        if (typeof e.stoff !== 'string' || !/^[a-zA-Z0-9]{1,24}$/.test(e.stoff)) { weg.push(`${wo}: Baustoff ${wert(e.stoff)}`); continue; }
        out[t][p] = { stoff: e.stoff };
        for (const k of Object.keys(e)) if (k !== 'stoff') { const v = e[k], l = SCHICHT[k]; if (e.stoff !== 'ohne' && l && typeof v === 'number' && v >= l[0] && v <= l[1]) out[t][p][k] = v; else weg.push(`${wo}: ${wert(k)} = ${wert(v)}`); }
      }
    }
    return out;
  }
  /* model.grund: eigene Maße des Fundaments in mm, leer = Startwert. Die Startwerte sind Annahmen ohne Bemessung; die Tiefe (unter Gelände) löst aufbau.js auf. */
  const GRUND = { breite: [200, 1500], seite: [200, 1500], abstand: [500, 4000], tiefe: [100, 2500], kies: [0, 1000] };   // Feld -> erlaubter Bereich
  const GRUND0 = { breite: 400, seite: 400, abstand: 1500, kies: 200 };
  function readGrund(g, weg = []) {
    const out = {}; if (g === undefined) return out; if (!g || typeof g !== 'object' || Array.isArray(g)) { weg.push('Fundament insgesamt'); return out; }
    for (const k of Object.keys(g)) { const l = Object.keys(GRUND).includes(k) && GRUND[k], v = g[k]; if (l && typeof v === 'number' && v >= l[0] && v <= l[1]) out[k] = v; else weg.push(`Fundament, ${wert(k)} = ${wert(v)}`); }
    return out;
  }
  /* model.balken: Holzboden und Deckenbalken. boden und decke sind '', 'holz' oder 'ohne'; leer = Startwert (Holzboden nur bei Punktfundamenten, Decke nie).
     Maße in mm, nur eigene Werte. Die Startwerte sind Annahmen ohne Bemessung. */
  const BALKEN = { bodenB: [40, 200], bodenH: [80, 400], bodenCC: [200, 1250], spann: [1000, 6000], deck: [12, 60], deckeB: [40, 200], deckeH: [80, 400], deckeCC: [200, 1250] };
  const BALKEN0 = { bodenB: 80, bodenH: 200, bodenCC: 625, spann: 2500, deck: 22, deckeB: 80, deckeH: 200, deckeCC: 625 }, HOLZ = ['holz', 'ohne'];
  function readBalken(b, weg = []) {
    const out = {}; if (b === undefined) return out; if (!b || typeof b !== 'object' || Array.isArray(b)) { weg.push('Boden und Decke insgesamt'); return out; }
    for (const k of Object.keys(b)) {
      const v = b[k], l = Object.keys(BALKEN).includes(k) && BALKEN[k];
      if (l ? typeof v === 'number' && v >= l[0] && v <= l[1] : (k === 'boden' || k === 'decke') && HOLZ.includes(v)) out[k] = v; else weg.push(`Boden und Decke, ${wert(k)} = ${wert(v)}`);
    }
    return out;
  }
  /* model.preise: eigene Preise in Euro je m² oder m³, Schlüssel wie in Aufbau.bedarf (Stoff und Dicke, etwa „osb-15“). Startwerte gibt es keine; den Holzpreis führt rules.price. */
  const PREIS = [0, 100000], PREISKEY = /^[a-z]{2,30}(-\d{1,4}(\.\d{1,15})?)?(_(lam|sd|kg|rho)\d{1,4}(\.\d{1,20})?(e-\d{1,3})?){0,4}$/;   // Baustoff, Dicke, eigene Kennwerte: osb-15_lam0.1
  function readPreise(p, weg = []) {
    const out = {}; if (p === undefined) return out; if (!p || typeof p !== 'object' || Array.isArray(p)) { weg.push('Preise insgesamt'); return out; }
    if (Object.keys(p).length > 300) weg.push(`Preise: ${Object.keys(p).length - 300} über der Höchstzahl von 300`);
    for (const k of Object.keys(p).slice(0, 300)) { const v = p[k]; if (PREISKEY.test(k) && typeof v === 'number' && v >= PREIS[0] && v <= PREIS[1]) out[k] = v; else weg.push(`Preis, ${wert(k)} = ${wert(v)}`); }
    return out;
  }
  function balkenOf(model) {
    const own = model.balken || {}, g = { ...BALKEN0, ...own }, punkt = bauOf(model).fundament === 'punkt';
    return { ...g, startBoden: punkt ? 'holz' : 'ohne', hatBoden: (own.boden || (punkt ? 'holz' : 'ohne')) === 'holz', hatDecke: own.decke === 'holz' };
  }
  const blank = rules => ({ name: 'Neues Projekt', rules, segs: [], ops: [], beams: [], posts: [], bau: noBau(), aufbau: noAufbau(), grund: {}, balken: {}, preise: {} });

  function bauOf(model) {   // gewählte Werte, ergänzt um die Startwerte der Gebäudeart
    const b = model.bau || noBau(), start = b.art ? ARTEN[b.art].fundament : 'platte';
    return { ...b, fundament: b.fundament || start, start: { fundament: start } };
  }

  /* ---------- Wände: speichern als achsparallele Strecken, zusammengefasst ---------- */
  const isH = s => Math.abs(s.y1 - s.y2) < EPS;

  function normalize(segs) {
    const lines = new Map();
    for (const s of segs) {
      const h = isH(s), c = h ? s.y1 : s.x1;
      const a = h ? Math.min(s.x1, s.x2) : Math.min(s.y1, s.y2), b = h ? Math.max(s.x1, s.x2) : Math.max(s.y1, s.y2);
      if (b - a < 1) continue;
      const k = (h ? 'h' : 'v') + r1(c);
      if (!lines.has(k)) lines.set(k, { h, c: r1(c), iv: [] });
      lines.get(k).iv.push([r1(a), r1(b)]);
    }
    const out = [];
    for (const l of lines.values()) {
      l.iv.sort((p, q) => p[0] - q[0]);
      const m = [];
      for (const i of l.iv) {
        const last = m[m.length - 1];
        if (last && i[0] <= last[1] + EPS) last[1] = Math.max(last[1], i[1]); else m.push(i.slice());
      }
      for (const [a, b] of m) out.push(l.h ? { x1: a, y1: l.c, x2: b, y2: l.c } : { x1: l.c, y1: a, x2: l.c, y2: b });
    }
    return out;
  }
  const addSegs = (segs, add) => normalize(segs.concat(add));
  const roomSegs = (x1, y1, x2, y2) => [
    { x1, y1, x2, y2: y1 }, { x1: x2, y1, x2, y2 }, { x1, y1: y2, x2, y2 }, { x1, y1, x2: x1, y2 }];

  function removeSpan(segs, o, c, a, b) {
    const out = [];
    for (const s of segs) {
      const h = isH(s);
      if ((h ? 'h' : 'v') !== o || Math.abs((h ? s.y1 : s.x1) - c) > EPS) { out.push(s); continue; }
      const p = h ? s.x1 : s.y1, q = h ? s.x2 : s.y2;
      for (const [u, v] of [[p, Math.min(q, a)], [Math.max(p, b), q]])
        if (v - u > 1) out.push(h ? { x1: u, y1: c, x2: v, y2: c } : { x1: c, y1: u, x2: c, y2: v });
    }
    return normalize(out);
  }

  /* Verschiebt die ganze gerade Wandflucht; quer anschließende Wände wachsen oder schrumpfen mit. */
  function moveLine(model, o, c, a, b, to) {
    const same = s => (isH(s) ? 'h' : 'v') === o;
    const chain = model.segs.find(s => same(s) && Math.abs((o === 'h' ? s.y1 : s.x1) - c) < EPS &&
      (o === 'h' ? s.x1 : s.y1) <= a + EPS && (o === 'h' ? s.x2 : s.y2) >= b - EPS);
    if (!chain) return model;
    const lo = o === 'h' ? chain.x1 : chain.y1, hi = o === 'h' ? chain.x2 : chain.y2, MIN = 300;
    let min = -Infinity, max = Infinity;
    for (const s of model.segs) {
      if (same(s)) continue;
      const pos = o === 'h' ? s.x1 : s.y1, p = o === 'h' ? s.y1 : s.x1, q = o === 'h' ? s.y2 : s.x2;
      if (pos < lo - EPS || pos > hi + EPS) continue;
      if (Math.abs(p - c) < EPS) max = Math.min(max, q - MIN);
      if (Math.abs(q - c) < EPS) min = Math.max(min, p + MIN);
    }
    to = Math.max(min, Math.min(max, to));
    const segs = model.segs.map(s => {
      if (s === chain) return o === 'h' ? { ...s, y1: to, y2: to } : { ...s, x1: to, x2: to };
      if (same(s)) return s;
      const pos = o === 'h' ? s.x1 : s.y1, n = { ...s };
      if (pos < lo - EPS || pos > hi + EPS) return s;
      const [k1, k2] = o === 'h' ? ['y1', 'y2'] : ['x1', 'x2'];
      if (Math.abs(s[k1] - c) < EPS) n[k1] = to;
      if (Math.abs(s[k2] - c) < EPS) n[k2] = to;
      return n;
    });
    const ops = model.ops.map(p => p.o === o && Math.abs((o === 'h' ? p.y : p.x) - c) < 1 &&
      (o === 'h' ? p.x : p.y) >= lo && (o === 'h' ? p.x : p.y) <= hi ? { ...p, [o === 'h' ? 'y' : 'x']: to } : p);
    return { ...model, segs: normalize(segs), ops, movedTo: to };
  }

  /* ---------- Topologie: Räume, Außen/Innen, Ecken und T-Stöße ---------- */
  const uniq = a => [...new Set(a.map(r1))].sort((p, q) => p - q);

  function topology(segs, rules) {
    const xs = uniq(segs.flatMap(s => [s.x1, s.x2])), ys = uniq(segs.flatMap(s => [s.y1, s.y2]));
    const hE = {}, vE = {}, key = (i, j) => i + ',' + j;
    for (const s of segs) {
      if (isH(s)) { const j = ys.indexOf(r1(s.y1)); xs.forEach((x, i) => { if (i < xs.length - 1 && x >= s.x1 - EPS && xs[i + 1] <= s.x2 + EPS) hE[key(i, j)] = 1; }); }
      else { const i = xs.indexOf(r1(s.x1)); ys.forEach((y, j) => { if (j < ys.length - 1 && y >= s.y1 - EPS && ys[j + 1] <= s.y2 + EPS) vE[key(i, j)] = 1; }); }
    }
    const comp = {}, nx = xs.length, ny = ys.length;
    const flood = (i0, j0, id) => {
      const st = [[i0, j0]]; comp[key(i0, j0)] = id;
      while (st.length) {
        const [i, j] = st.pop();
        const go = (a, b, wall) => {
          if (a < -1 || b < -1 || a > nx - 1 || b > ny - 1 || wall || comp[key(a, b)] !== undefined) return;
          comp[key(a, b)] = id; st.push([a, b]);
        };
        go(i + 1, j, vE[key(i + 1, j)]); go(i - 1, j, vE[key(i, j)]);
        go(i, j + 1, hE[key(i, j + 1)]); go(i, j - 1, hE[key(i, j)]);
      }
    };
    flood(-1, -1, 0);
    let n = 0; const rooms = [];
    for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      if (comp[key(i, j)] === undefined) { flood(i, j, ++n); rooms.push({ id: n, cells: [] }); }
      const c = comp[key(i, j)];
      if (c) rooms[c - 1].cells.push([xs[i], ys[j], xs[i + 1], ys[j + 1]]);
    }
    for (const k in hE) { const [i, j] = k.split(',').map(Number); hE[k] = comp[key(i, j - 1)] && comp[key(i, j)] ? 'int' : 'ext'; }
    for (const k in vE) { const [i, j] = k.split(',').map(Number); vE[k] = comp[key(i - 1, j)] && comp[key(i, j)] ? 'int' : 'ext'; }

    const dep = c => c === 'ext' ? rules.extDepth : rules.intDepth;
    const arms = (o, i, j) => (o === 'h' ? [hE[key(i - 1, j)], hE[key(i, j)]] : [vE[key(i, j - 1)], vE[key(i, j)]]);
    const through = (i, j) => {
      const h = arms('h', i, j).filter(Boolean), v = arms('v', i, j).filter(Boolean);
      if (!h.length || !v.length) return null;
      const e = a => a.filter(c => c === 'ext').length;
      return (e(h) - e(v) || h.length - v.length) >= 0 ? 'h' : 'v';
    };
    const walls = [];
    const walk = o => {
      const along = o === 'h' ? xs : ys, across = o === 'h' ? ys : xs, E = o === 'h' ? hE : vE, q = o === 'h' ? 'v' : 'h';
      const at = (k, l) => o === 'h' ? [k, l] : [l, k];
      for (let l = 0; l < across.length; l++) for (let k = 0; k < along.length - 1; k++) {
        const cls = E[key(...at(k, l))];
        if (!cls) continue;
        let e = k + 1; const joints = [];
        const perp = m => Math.max(0, ...arms(q, ...at(m, l)).filter(Boolean).map(dep));
        while (E[key(...at(e, l))] === cls) {
          const t = through(...at(e, l));
          if (t && t !== o) break;
          if (t) joints.push({ pos: along[e], d: perp(e), kind: 'T' });
          e++;
        }
        const end = (m, sign) => {
          const p = perp(m); if (!p) return 0;
          if (through(...at(m, l)) !== o) return -p / 2;
          const other = E[key(...at(sign < 0 ? m - 1 : m, l))];
          if (other && cls === 'int') return -p / 2;
          joints.push({ pos: along[m], d: p, kind: sign < 0 ? 'L0' : 'L1' });
          return p / 2;
        };
        const n0 = along[k], n1 = along[e], a0 = n0 - end(k, -1), a1 = n1 + end(e, 1);
        walls.push({ o, c: across[l], n0, n1, a0: r1(a0), a1: r1(a1), len: r1(a1 - a0), cls, depth: dep(cls), joints });
        k = e - 1;
      }
    };
    walk('h'); walk('v');
    walls.sort((a, b) => (a.cls === b.cls ? 0 : a.cls === 'ext' ? -1 : 1));
    walls.forEach((w, i) => { w.id = 'W' + (i + 1); w.key = [w.o, w.c, w.n0, w.n1].join(':'); });
    return { walls, rooms };
  }

  /* Fläche der Vereinigung von Rechtecken, abzüglich anderer Rechtecke (mm²) */
  function area(plus, minus = []) {
    const xs = uniq([...plus, ...minus].flatMap(r => [r[0], r[2]])), ys = uniq([...plus, ...minus].flatMap(r => [r[1], r[3]]));
    let A = 0; const inn = (r, x, y) => x > r[0] && x < r[2] && y > r[1] && y < r[3];
    for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < ys.length - 1; j++) {
      const x = (xs[i] + xs[i + 1]) / 2, y = (ys[j] + ys[j + 1]) / 2;
      if (plus.some(r => inn(r, x, y)) && !minus.some(r => inn(r, x, y))) A += (xs[i + 1] - xs[i]) * (ys[j + 1] - ys[j]);
    }
    return A;
  }
  const wallRect = w => w.o === 'h' ? [w.a0, w.c - w.depth / 2, w.a1, w.c + w.depth / 2] : [w.c - w.depth / 2, w.a0, w.c + w.depth / 2, w.a1];

  /* ---------- Öffnungen ---------- */
  const opPos = p => p.o === 'h' ? p.x : p.y;
  const headerH = (w, R) => w <= 1200 ? R.h1 : w <= 1800 ? R.h2 : w <= 2400 ? R.h3 : R.h4;
  const findWall = (walls, p) => walls.find(w => w.o === p.o && Math.abs(w.c - (p.o === 'h' ? p.y : p.x)) < 1 &&
    opPos(p) > Math.min(w.n0, w.a0) && opPos(p) < Math.max(w.n1, w.a1));

  function checkOpening(w, p, others, R) {
    const t = R.t, s = opPos(p) - w.a0, lo = s - p.w / 2, hi = s + p.w / 2, sill = p.kind === 'door' ? 0 : p.sill;
    if (p.w < 200 || p.h < 200) return 'Öffnung ist zu klein';
    if (lo - 2 * t < t - EPS || hi + 2 * t > w.len - t + EPS) return 'zu nah am Wandende';
    for (const j of w.joints) {
      const c = j.pos - w.a0;
      if (hi > c - j.d / 2 && lo < c + j.d / 2) return 'dort stößt eine andere Wand an';
    }
    for (const q of others) {
      if (q === p || q.id === p.id) continue;
      const d = Math.abs(opPos(q) - opPos(p));
      if (d < (q.w + p.w) / 2 + 4 * t - EPS) return 'zu nah an einer anderen Öffnung';
    }
    if (p.kind !== 'door' && sill < 2 * t) return 'Brüstung ist zu niedrig';
    if (sill + p.h + headerH(p.w, R) > R.height - R.topPlates * t + EPS) return 'über der Öffnung ist kein Platz für den Sturz';
    return null;
  }

  /* Türblatt im Grundriss: hinge = Band am Wandanfang (0) oder -ende (1), side = Aufschlag nach Norden/Westen (0) oder Süden/Osten (1).
     DIN links/rechts: Man steht auf der Seite, zu der die Tür aufgeht, und schaut, wo die Bänder sitzen. */
  function doorLeaf(w, p) {
    const h = w.o === 'h', s = p.side ? 1 : -1, c = w.c + s * w.depth / 2, m = opPos(p), a = m - p.w / 2, b = m + p.w / 2;
    const at = (u, v) => h ? [u, v] : [v, u], H = p.hinge ? b : a, O = p.hinge ? a : b;
    const n = at(0, s), left = [-n[1], n[0]], hinge = at(H, c), other = at(O, c);
    return { hinge, other, tip: at(H, c + s * p.w), din: (hinge[0] - other[0]) * left[0] + (hinge[1] - other[1]) * left[1] > 0 ? 'links' : 'rechts' };
  }

  /* ---------- Eine Wand in Hölzer zerlegen ---------- */
  /* Pfosten auf einer Wandachse: Die Wand bekommt darunter einen Stiel */
  function setLoads(model, walls) {
    for (const w of walls) w.loads = [];
    for (const p of model.posts || []) {
      const w = walls.find(q => { const r = wallRect(q); return p.x > r[0] && p.x < r[2] && p.y > r[1] && p.y < r[3]; });
      if (w) w.loads.push(w.o === 'h' ? { s: p.x - w.a0, half: p.w / 2 } : { s: p.y - w.a0, half: p.d / 2 });
    }
  }
  function frameWall(w, ops, R) {
    const t = R.t, H = R.height, L = w.len, D = w.depth, top = H - R.topPlates * t, out = [];
    const put = (role, s0, s1, z0, z1, d0 = 0, d1 = D) => {
      const dims = [s1 - s0, z1 - z0];
      const p = { role, s0, s1, z0, z1, d0, d1, wall: w.id };
      if (role === 'Sturz') { p.sec = [t, r1(z1 - z0)]; p.len = r1(dims[0]); }
      else { p.sec = [t, D]; p.len = r1(/stiel/i.test(role) ? dims[1] : dims[0]); }
      out.push(p); return p;
    };
    const O = ops.map(p => ({ p, lo: opPos(p) - w.a0 - p.w / 2, hi: opPos(p) - w.a0 + p.w / 2, sill: p.kind === 'door' ? 0 : p.sill, hh: headerH(p.w, R) }))
      .sort((a, b) => a.lo - b.lo);

    // Schwelle (an Türen unterbrochen) und Rähme, auf Lagerlänge gestoßen
    const maxStock = Math.max(...R.stock);
    const splice = (role, a, b, z, first) => {
      let s = a, lim = first;
      while (b - s > lim + EPS) {
        let cut = Math.floor((s + lim) / R.cc + 1e-6) * R.cc;
        if (b - cut < R.cc && cut - R.cc > s + R.cc / 2) cut -= R.cc;   // kein winziges Reststück
        if (cut <= s + R.cc / 2) cut = s + lim;
        if (R.cut) { cut = s + roundTo(cut - s, R.cut); if (cut - s > lim + EPS) cut -= R.cut; }
        put(role, s, cut, z, z + t); s = cut; lim = maxStock;
      }
      put(role, s, b, z, z + t);
    };
    let s = 0;
    for (const o of O) if (o.p.kind === 'door') { splice('Schwelle', s, o.lo, 0, maxStock); s = o.hi; }
    splice('Schwelle', s, L, 0, maxStock);
    for (let i = 0; i < R.topPlates; i++) splice('Rähm', 0, L, top + i * t, i % 2 ? maxStock / 2 : maxStock);

    // Stiele: Öffnungen zuerst, dann Wandenden, Ecken/Anschlüsse, zuletzt das Raster
    const busy = O.map(o => [o.lo - 2 * t, o.hi + 2 * t]);
    const free = (a, b) => a > -EPS && b < L + EPS && !busy.some(q => a < q[1] - EPS && b > q[0] + EPS);
    const loose = [];   // Anschluss- und Rasterstiele, dürfen für glatte Längen minimal rücken
    const stud = a => { if (!free(a, a + t)) return; busy.push([a, a + t]); loose.push({ a }); };
    for (const o of O) {
      const head = o.sill + o.p.h, up = head + o.hh;
      put('Stiel', o.lo - 2 * t, o.lo - t, t, top); put('Stiel', o.hi + t, o.hi + 2 * t, t, top);
      put('Sturzstiel', o.lo - t, o.lo, t, head); put('Sturzstiel', o.hi, o.hi + t, t, head);
      const plies = Math.max(1, Math.floor(D / t + 1e-6));
      for (let i = 0; i < plies; i++) put('Sturz', o.lo - t, o.hi + t, head, up, i * t, (i + 1) * t);
      const grid = (a, b, z0, z1) => {
        if (z1 - z0 < 20) return;
        put('Kurzstiel', a, a + t, z0, z1); put('Kurzstiel', b - t, b, z0, z1);
        for (let k = Math.ceil(a / R.cc); k * R.cc < b; k++) {
          const g = k * R.cc - t / 2;
          if (g >= a + t - EPS && g + t <= b - t + EPS) put('Kurzstiel', g, g + t, z0, z1);
        }
      };
      grid(o.lo - t, o.hi + t, up, top);
      if (o.p.kind !== 'door') { put('Brüstungsriegel', o.lo, o.hi, o.sill - t, o.sill); grid(o.lo, o.hi, t, o.sill - t); }
    }
    busy.push([0, t], [L - t, L]); put('Stiel', 0, t, t, top); put('Stiel', L - t, L, t, top);
    for (const j of w.joints) {
      const c = j.pos - w.a0;
      if (j.kind !== 'L0') stud(c - j.d / 2 - t / 2);
      if (j.kind !== 'L1') stud(c + j.d / 2 - t / 2);
    }
    for (const { s: c, half } of w.loads || []) {   // mittig unter dem Pfosten, sonst bündig neben dem Holz, das dort schon steht
      if (busy.some((q, i) => i >= O.length && q[0] <= c + 5 && q[1] >= c - 5)) continue;
      const a = [c - t / 2, ...busy.flatMap(q => [q[1], q[0] - t])].filter(v => Math.min(v + t, c + half) - Math.max(v, c - half) > Math.min(t, half) / 2 && free(v, v + t)).sort((p, q) => Math.abs(p + t / 2 - c) - Math.abs(q + t / 2 - c))[0];
      if (a !== undefined) stud(a);
    }
    // Rasterstiel: mittig auf der Linie; ist dort schon Holz, bündig daneben, solange er die Plattenfuge noch trägt
    for (let k = 1; k * R.cc < L; k++) {
      const g = k * R.cc;
      if (busy.some(q => g >= q[0] - EPS && g <= q[1] + EPS)) continue;
      const at = [g - t / 2, ...busy.flatMap(q => [q[1], q[0] - t])].filter(a => a <= g && a + t >= g && free(a, a + t))
        .sort((a, b) => Math.abs(a + t / 2 - g) - Math.abs(b + t / 2 - g))[0];
      if (at !== undefined) stud(at);
    }
    // Lichte Abstände auf das Schnittmaß bringen; die Rasterlinie muss dabei auf dem Stiel bleiben
    loose.sort((p, q) => p.a - q.a);
    if (R.cut) {
      const fix = [[0, t], ...O.map(o => [o.lo - 2 * t, o.hi + 2 * t]), [L - t, L]]; let prev = 0;
      for (const q of loose) {
        const line = Math.round((q.a + t / 2) / R.cc) * R.cc; if (line >= q.a - EPS && line <= q.a + t + EPS) q.g = line;   // trägt eine Plattenfuge
        const left = Math.max(prev, ...fix.filter(x => x[1] <= q.a + EPS).map(x => x[1])), right = Math.min(...fix.filter(x => x[0] >= q.a + t - EPS).map(x => x[0]));
        const g = q.a - left, ok = a => a >= left - EPS && a + t <= right + EPS && (q.g === undefined || (a <= q.g + EPS && a + t >= q.g - EPS));
        const a = [roundTo(g, R.cut), floorTo(g, R.cut), ceilTo(g, R.cut)].map(v => left + v).find(ok);
        q.a = a !== undefined ? a : Math.max(q.a, left); prev = q.a + t;
      }
    }
    for (const q of loose) put('Stiel', q.a, q.a + t, t, top);

    // Querriegel: lichte Länge zwischen den Nachbarn, abwechselnd um eine Holzdicke versetzt
    if (R.blocking) {
      const rows = Math.max(0, Math.ceil((top - t) / R.blockMax) - 1);
      const base = out.slice();
      for (let r = 1; r <= rows; r++) {
        const z = t + (top - t) * r / (rows + 1) - t / 2;
        const solid = base.filter(p => p.z0 < z + 1.5 * t && p.z1 > z - t / 2).sort((a, b) => a.s0 - b.s0);
        let end = null, n = 0;
        for (const p of solid) {
          if (end !== null && p.s0 - end >= 100 && !O.some(o => (p.s0 + end) / 2 > o.lo && (p.s0 + end) / 2 < o.hi))
            { const zz = z + (n++ % 2 ? t / 2 : -t / 2); put('Querriegel', end, p.s0, zz, zz + t); }
          end = Math.max(end ?? 0, p.s1);
        }
      }
    }
    for (const p of out) {
      const f = [w.a0 + p.s0, w.a0 + p.s1], g = [w.c - D / 2 + p.d0, w.c - D / 2 + p.d1];
      p.box = w.o === 'h' ? [f[0], g[0], p.z0, f[1], g[1], p.z1] : [g[0], f[0], p.z0, g[1], f[1], p.z1];
    }
    return out;
  }

  /* ---------- Dachkonzept über rechteckigem Grundriss ----------
     a läuft an der Traufe entlang, b quer dazu, u ist der Abstand von der Außenkante der Wand nach innen.
     Mit R.cut enden Sparren auf vollen Schnittmaßen; der Überstand gibt dafür um wenige Millimeter nach. */
  const ROOFS = { none: 'Kein Dach', sattel: 'Satteldach', walm: 'Walmdach', pult: 'Pultdach', flach: 'Flachdach' };
  const roundTo = (v, s) => s ? Math.round(v / s) * s : v;
  const ceilTo = (v, s) => s ? Math.ceil(v / s - 1e-6) * s : v;
  const floorTo = (v, s) => s ? Math.floor(v / s + 1e-6) * s : v;

  /* Lage des Dachs im Grundriss: Umrechnung auf (a längs First, b quer) und Unterkante der Sparren über jedem Punkt */
  function roofGeo(foot, R, on) {
    if (!on) return { on: false, under: () => R.height };
    const [x0, y0, x1, y1] = foot, X = x1 - x0, Y = y1 - y0, type = R.roofType, pult = type === 'pult', flach = type === 'flach', walm = type === 'walm';
    const alongX = pult ? R.eave === 'S' || R.eave === 'N' : !walm && !flach && R.ridgeDir !== 'auto' ? R.ridgeDir === 'x' : X >= Y;
    const flip = pult && (R.eave === 'S' || R.eave === 'O'), L = alongX ? X : Y, S = alongX ? Y : X, th = flach ? 0 : R.pitch * Math.PI / 180, tan = Math.tan(th);
    const local = (x, y) => alongX ? [x - x0, flip ? y1 - y : y - y0] : [y - y0, flip ? x1 - x : x - x0];
    const under = (x, y) => { const [a, b] = local(x, y); return R.height + tan * (pult || flach ? b : walm ? Math.min(b, S - b, a, L - a) : Math.min(b, S - b)); };
    const ridge = pult || flach ? null : { b: S / 2, a0: walm ? S / 2 : 0, a1: walm ? L - S / 2 : L, z: R.height + S / 2 * tan + R.rafterH / Math.cos(th) - Math.max(R.h4, R.rafterH) };
    return { on: true, alongX, flip, L, S, tan, local, under, ridge };
  }

  /* Balken über der Lagerlänge teilen, wenn möglich über einem Pfosten */
  function splitBeam(a0, a1, max, step, posts) {
    const out = [];
    for (let s = a0; a1 - s > EPS;) {
      let e = a1;
      if (a1 - s > max + EPS) { const c = posts.filter(p => p > s + 300 && p < a1 - 300 && p <= s + max).sort((p, q) => q - p)[0]; e = s + floorTo(c === undefined ? max : c - s, step); }
      out.push([s, e]); s = e;
    }
    return out;
  }
  /* Teile einer Strecke (o, Achse c, Breite w), die nicht in einer Wand liegen */
  function outsideWalls(walls, o, c, w, a0, a1) {
    let free = [[a0, a1]];
    for (const q of walls) {
      const r = wallRect(q), [p0, p1, s0, s1] = o === 'h' ? [r[1], r[3], r[0], r[2]] : [r[0], r[2], r[1], r[3]];
      if (Math.min(p1, c + w / 2) - Math.max(p0, c - w / 2) < 0.5) continue;
      free = free.flatMap(([a, b]) => s1 <= a || s0 >= b ? [[a, b]] : [[a, s0], [s1, b]]).filter(([a, b]) => b - a > 100);
    }
    return free;
  }

  /* Selbst eingetragene Pfetten: Oberkante liegt an der tiefsten Stelle der Sparrenunterkante an.
     Enden in einer Außenwand laufen bis zu deren Außenkante. */
  function ownBeams(model, G, walls) {
    const R = model.rules;
    return (model.beams || []).map((b, i) => {
      const o = Math.abs(b.y1 - b.y2) < EPS ? 'h' : 'v', c = o === 'h' ? b.y1 : b.x1, A = o === 'h' ? [b.x1, b.x2] : [b.y1, b.y2];
      let a0 = Math.min(...A), a1 = Math.max(...A);
      for (const w of walls) if (w.cls === 'ext' && w.o !== o && c > w.a0 - R.extDepth && c < w.a1 + R.extDepth) {
        const lo = w.c - w.depth / 2, hi = w.c + w.depth / 2; if (a0 > lo - 1 && a0 < hi + 1 && a1 > hi + 1) a0 = lo; if (a1 > lo - 1 && a1 < hi + 1 && a0 < lo - 1) a1 = hi;
      }
      const at = (a, d) => o === 'h' ? [a, c + d] : [c + d, a], ends = [at(a0, -b.w / 2), at(a0, b.w / 2), at(a1, -b.w / 2), at(a1, b.w / 2)];
      let top = Math.min(...ends.map(p => G.under(...p)));
      if (G.ridge) {
        const q = ends.map(p => G.local(...p)), lo = k => Math.min(...q.map(p => p[k])), hi = k => Math.max(...q.map(p => p[k])), g = G.ridge;
        if (hi(1) > g.b - R.t / 2 && lo(1) < g.b + R.t / 2 && hi(0) > g.a0 && lo(0) < g.a1) top = Math.min(top, g.z);
      }
      if (R.cut) top = ceilTo(top - b.h, R.cut) + b.h;   // glatte Pfostenlänge, der Sparren wird dafür ausgeklinkt
      const line = Array.from({ length: 21 }, (_, k) => G.under(...at(a0 + (a1 - a0) * k / 20, 0)));
      return { id: b.id, name: 'P' + (i + 1), o, c, a0, a1, w: b.w, h: b.h, top, z: top - b.h, level: Math.max(...line) - Math.min(...line) < 1 };
    });
  }

  function roof(foot, R, G, own, posts, walls) {
    const [x0, y0, x1, y1] = foot, X = x1 - x0, Y = y1 - y0, type = R.roofType, step = R.cut || 0, out = [], notes = [];
    const pult = type === 'pult', flach = type === 'flach', walm = type === 'walm';
    const alongX = pult ? R.eave === 'S' || R.eave === 'N' : !walm && !flach && R.ridgeDir !== 'auto' ? R.ridgeDir === 'x' : X >= Y;
    const flip = pult && (R.eave === 'S' || R.eave === 'O');
    const L = alongX ? X : Y, S = alongX ? Y : X, t = R.t, h = R.rafterH, H = R.height, max = Math.max(...R.stock);
    const th = flach ? 0 : R.pitch * Math.PI / 180, tan = Math.tan(th), cos = Math.cos(th), sin = Math.sin(th);
    const world = (a, b) => alongX ? [x0 + a, flip ? y1 - b : y0 + b] : [flip ? x1 - b : x0 + b, y0 + a];
    // Holz mit Achsrichtung (da, db) im Grundriss und Steigung ang; size = [Länge, Breite, Höhe]
    const beam = (role, sec, len, a, b, z, da, db, ang, L_) => {
      const f = flip ? -1 : 1;
      out.push({ role, sec, len: r1(len), wall: 'Dach', roof: { c: [...world(a, b), z], dir: alongX ? [da, db * f] : [db * f, da], ang, size: [L_, sec[0], sec[1]] } });
    };
    const pts = posts.map(p => G.local(p.x, p.y));
    const longBeam = (role, sec, a0, a1, b, zc, across) => {   // across: quer statt längs zum First
      const under = pts.map(p => across ? [p[1], p[0]] : p).filter(p => Math.abs(p[1] - b) <= sec[0] / 2 + 1 && p[0] >= a0 && p[0] <= a1).map(p => p[0]);
      if (role === 'Mittelpfette' && step && under.length) { const z = zc - sec[1] / 2; zc += ceilTo(z, step) - z; }
      let parts = [[a0, a1]];
      if (zc - sec[1] / 2 < H - 1) {   // Flachdach: liegt auf Wandhöhe und endet an den Wänden
        const base = alongX ? x0 : y0; parts = outsideWalls(walls, alongX ? 'h' : 'v', world(0, b)[alongX ? 1 : 0], sec[0], base + a0, base + a1).map(p => p.map(v => v - base));
      }
      for (const p of parts) for (const [s, e] of splitBeam(p[0], p[1], max, step, under)) {
        const c = (s + e) / 2; if (across) beam(role, sec, e - s, b, c, zc, 0, 1, 0, e - s); else beam(role, sec, e - s, c, b, zc, 1, 0, 0, e - s);
      }
    };
    const SIDE = { l0: (p, u) => [p, u, 0, 1], l1: (p, u) => [p, S - u, 0, -1], s0: (p, u) => [u, p, 1, 0], s1: (p, u) => [L - u, p, -1, 0] };
    const total = (u0, u1) => (u1 - u0) / cos + h * tan;
    const joints = new Set();
    // Stöße auf eigenen Pfetten: nur wenn dort jedes Teil in die Lagerlänge passt
    const ownJoints = (side, p, u0, u1, full) => {
      const at = own.filter(q => (q.o === 'h') === alongX === (side[0] === 'l')).map(q => {
        const e = [q.a0, q.a1].map(a => q.o === 'h' ? G.local(a, q.c) : G.local(q.c, a)), k = side[0] === 'l' ? 0 : 1, r = e.map(v => v[k]).sort((m, n) => m - n), v = e[0][1 - k];
        return { r, u: side === 'l1' ? S - v : side === 's1' ? L - v : v, q };
      }).filter(c => c.r[0] <= p + 1 && c.r[1] >= p - 1 && Math.abs(H + (c.u - c.q.w / 2) * tan - c.q.top) <= step + 1).map(c => (c.u - u0) / (u1 - u0) * full).filter(c => c >= 300 && c <= full - 300).sort((m, n) => n - m);
      const cuts = []; let done = 0;
      while (full - done > max + EPS) { const c = at.find(v => v >= done + 300 && v <= done + max); if (c === undefined) return null; done += floorTo(c - done, step); cuts.push(done); }
      return cuts;
    };
    const rafter = (role, side, p, u0, u1) => {
      const full = r1(total(u0, u1)), at = full > max + EPS ? ownJoints(side, p, u0, u1, full) : null, n = at ? at.length + 1 : Math.ceil(full / max - 1e-6), run = u1 - u0; let done = 0;
      for (let i = 0; i < n; i++) {   // zu lange Sparren stoßen über einer Mittelpfette
        const len = i < n - 1 ? (at ? at[i] - done : roundTo(full / n, step)) : full - done, a = u0 + run * done / full, b = u0 + run * (done + len) / full, um = (a + b) / 2;
        const [pa, pb, da, db] = SIDE[side](p, um - sin * h / 2);
        beam(role, [t, h], len, pa, pb, H + um * tan + cos * h / 2, da, db, th, (b - a) / cos); done += len;
        if (i < n - 1 && !at) joints.add(side + '|' + b);
      }
    };
    const rows = (from, to) => {
      const c = [from]; for (let k = 1; from + k * R.roofCC < to - 1.5 * t; k++) c.push(from + k * R.roofCC);
      if (to - from > t) c.push(to); return c;
    };
    // Überstand so nachstellen, dass die Sparrenlänge aufgeht
    let ov = R.overhang; const ridgeFace = S / 2 - t / 2;
    if (step) {
      const k = pult || flach ? 2 : 1, inner = k === 2 ? S : ridgeFace; let T = roundTo(total(-ov, inner + (k === 2 ? ov : 0)), step), v;
      while ((v = ((T - h * tan) * cos - inner) / k) < 0) T += step;
      ov = v;
    }
    const collar = (a, da) => {
      const len = roundTo(S / 2, step), kz = H + (S - len) / 2 * tan;
      if (kz - H > 400) beam('Kehlbalken', [t, R.h1], len, a + da, S / 2, kz + R.h1 / 2, 0, 1, 0, len);
    };
    const ridgeH = Math.max(R.h4, h), ridgeZ = H + (S / 2) * tan + h / cos - ridgeH / 2;

    if (pult || flach) {
      const pos = rows(t / 2, L - t / 2);
      for (const p of pos) rafter(flach ? 'Dachbalken' : 'Sparren', 'l0', p, -ov, S + ov);
      if (pult) {   // hohe Seite: kurze Stiele auf dem Rähm, darauf eine Pfette
        const D = R.extDepth; let post = (S - D) * tan - R.h1, u = S - D;
        if (step && post > 0) { const v = (ceilTo(post, step) + R.h1) / tan; if (v <= S - t) { u = v; post = ceilTo(post, step); } }
        if (post >= 100) {
          longBeam('Pfette', [t, R.h1], 0, L, u + t / 2, H + post + R.h1 / 2);
          for (const p of pos) beam('Dachstiel', [t, D], post, p, S - D / 2, H + post / 2, 0, 1, Math.PI / 2, post);
        }
      }
    } else if (!walm) {
      longBeam('Firstbohle', [t, ridgeH], 0, L, S / 2, ridgeZ);
      const pos = rows(t / 2, L - t / 2);
      pos.forEach((p, i) => { rafter('Sparren', 'l0', p, -ov, ridgeFace); rafter('Sparren', 'l1', p, -ov, ridgeFace); collar(p, i === pos.length - 1 ? -t : t); });
    } else {
      const m0 = S / 2, m1 = L - S / 2;
      if (m1 - m0 > 1) longBeam('Firstbohle', [t, ridgeH], ridgeFace, L - ridgeFace, S / 2, ridgeZ);
      const pos = m1 - m0 > t ? rows(m0, m1) : [L / 2];
      pos.forEach((p, i) => { rafter('Sparren', 'l0', p, -ov, ridgeFace); rafter('Sparren', 'l1', p, -ov, ridgeFace); collar(p, i === pos.length - 1 ? -t : t); });
      rafter('Sparren', 's0', S / 2, -ov, ridgeFace); rafter('Sparren', 's1', S / 2, -ov, ridgeFace);
      // Gratsparren: Oberkante in der Schnittlinie beider Dachflächen, um die Kantenbreite abgesenkt
      const q = Math.SQRT2, tg = tan / q, pg = Math.atan(tg), cg = Math.cos(pg), hg = ridgeH, uT = ridgeFace - t / (2 * q);
      const run = (uT + ov) * q, lg = run / cg, um = (uT - ov) / 2, zTop = H + um * tan + h / cos - t * tan / (2 * q);
      for (const [ea, eb] of [[0, 0], [0, 1], [1, 0], [1, 1]]) {
        const v = um + Math.sin(pg) * hg / 2 / q, zc = zTop - Math.cos(pg) * hg / 2;
        beam('Gratsparren', [t, hg], ceilTo(lg + hg * tg, step), ea ? L - v : v, eb ? S - v : v, zc, (ea ? -1 : 1) / q, (eb ? -1 : 1) / q, pg, lg);
      }
      // Schifter: enden am Gratsparren. Mit Schnittmaß rückt jeder um höchstens das halbe Maß, bis seine Länge aufgeht
      for (let k = 1; ; k++) {
        const tip = p => p - t / q; let p = S / 2 - k * R.roofCC;
        if (step) p = (roundTo(total(-ov, tip(p) + t / 2), step) - h * tan) * cos - ov - t / 2 + t / q;
        if (tip(p) + ov < 300) break;
        for (const [side, W] of [['l0', L], ['l1', L], ['s0', S], ['s1', S]]) for (const c of [p, W - p]) {
          const u1 = tip(p), a = -ov, mid = (a + u1) / 2, [pa, pb, da, db] = SIDE[side](c, mid - sin * h / 2);
          beam('Schifter', [t, h], total(a, u1 + t / 2), pa, pb, H + mid * tan + cos * h / 2, da, db, th, (u1 - a) / cos);
        }
      }
    }
    for (const j of joints) {
      const [side, u] = j.split('|'), w = +u, b = side === 'l1' ? S - w : side === 's1' ? L - w : w, z = H + w * tan - R.h4 / 2 - t * tan / 2;
      if (side[0] === 'l') longBeam('Mittelpfette', [t, R.h4], walm ? w : 0, walm ? L - w : L, b, z);
      else longBeam('Mittelpfette', [t, R.h4], w + t / 2, S - w - t / 2, b, z, true);
    }
    return { pieces: out, notes, overhang: ov, geo: { type, L, S, th, alongX: G.alongX }, ridge: flach ? H + h : pult ? H + (S + ov) * tan + h / cos : H + (S / 2) * tan + h / cos };
  }

  /* ---------- Zuschnitt und Einkauf ---------- */
  const secKey = s => s.map(r1).join('×');
  const ROLE = ['Randbalken', 'Bodenträger', 'Bodenbalken', 'Auflagerholz', 'Schwelle', 'Rähm', 'Stiel', 'Sturzstiel', 'Kurzstiel', 'Sturz', 'Brüstungsriegel', 'Querriegel', 'Pfosten', 'Unterzug', 'Dachstiel', 'Pfette', 'Mittelpfette', 'Sparren', 'Schifter', 'Gratsparren', 'Dachbalken', 'Kehlbalken', 'Firstbohle', 'Deckenbalken'];

  function cutList(pieces) {
    const m = new Map();
    for (const p of pieces) {
      const k = p.role + '|' + secKey(p.sec) + '|' + p.len;
      if (!m.has(k)) m.set(k, { role: p.role, sec: secKey(p.sec), len: p.len, n: 0, walls: new Set(), items: [] });
      const g = m.get(k); g.n++; g.walls.add(p.wall); g.items.push(p);
    }
    const list = [...m.values()].sort((a, b) => ROLE.indexOf(a.role) - ROLE.indexOf(b.role) || a.sec.localeCompare(b.sec) || b.len - a.len);
    list.forEach((g, i) => { g.pos = i + 1; g.items.forEach(p => { p.pos = i + 1; }); g.walls = [...g.walls]; delete g.items; });
    return list;
  }

  /* First-Fit-Decreasing je Querschnitt; jede Lagerlänge wird als Obergrenze probiert, die sparsamste gewinnt. */
  function purchase(pieces, R) {
    const by = new Map();
    for (const p of pieces) { const k = secKey(p.sec); if (!by.has(k)) by.set(k, { sec: k, dim: p.sec, lens: [] }); by.get(k).lens.push(p); }
    const stock = R.stock.slice().sort((a, b) => a - b), tooLong = [], bars = [];
    for (const g of by.values()) {
      const fit = g.lens.filter(p => p.len <= stock[stock.length - 1] + EPS).sort((a, b) => b.len - a.len);
      g.lens.filter(p => p.len > stock[stock.length - 1] + EPS).forEach(p => tooLong.push(p));
      if (!fit.length) continue;
      let best = null;
      for (const cap of stock) {
        if (cap < fit[0].len - EPS) continue;
        const bins = [];
        for (const p of fit) {
          let b = bins.find(q => q.used + R.kerf + p.len <= cap + EPS);
          if (!b) bins.push(b = { sec: g.sec, dim: g.dim, cuts: [], used: -R.kerf });
          b.cuts.push(p); b.used += R.kerf + p.len;
        }
        let sum = 0;
        for (const b of bins) { b.stock = stock.find(l => l >= b.used - EPS); sum += b.stock; }
        if (!best || sum < best.sum) best = { sum, bins };
      }
      for (const b of best.bins) {
        const net = b.cuts.reduce((a, p) => a + p.len, 0);
        b.kerf = Math.min(b.stock - net, b.cuts.length * R.kerf); b.waste = b.stock - net - b.kerf; bars.push(b);
      }
    }
    const m = new Map(), plans = new Map();
    for (const b of bars) {
      const k = b.sec + '|' + b.stock;
      if (!m.has(k)) m.set(k, { sec: b.sec, stock: b.stock, n: 0, vol: 0 });
      const e = m.get(k); e.n++; e.vol += b.dim[0] * b.dim[1] * b.stock / 1e9;
      const cuts = b.cuts.map(p => ({ pos: p.pos, len: p.len })), pk = k + '|' + cuts.map(c => c.pos).join(',');
      if (!plans.has(pk)) plans.set(pk, { sec: b.sec, stock: b.stock, cuts, waste: b.waste, n: 0 });
      plans.get(pk).n++;
    }
    const sum = f => bars.reduce((a, b) => a + f(b), 0);
    return {
      list: [...m.values()].sort((a, b) => a.sec.localeCompare(b.sec, 'de', { numeric: true }) || a.stock - b.stock), plans: [...plans.values()], bars, tooLong,
      bought: sum(b => b.stock), net: sum(b => b.cuts.reduce((a, p) => a + p.len, 0)), kerf: sum(b => b.kerf), waste: sum(b => b.waste),
      vol: sum(b => b.dim[0] * b.dim[1] * b.stock / 1e9)
    };
  }

  /* ---------- Alles zusammen ---------- */
  /* Kiste [x0, y0, z0, x1, y1, z1] eines waagerechten oder senkrechten Dachholzes */
  function roofBox(p) {
    const { c, dir, ang, size: [l, w, h] } = p.roof, up = ang > 1.5, a = up ? h : l, z = up ? l : h, e = [0, 1].map(k => Math.abs(dir[k]) * a / 2 + Math.abs(dir[1 - k]) * w / 2);
    return [c[0] - e[0], c[1] - e[1], c[2] - z / 2, c[0] + e[0], c[1] + e[1], c[2] + z / 2];
  }

  /* Eigene Pfetten und Pfosten in Hölzer übersetzen und auf Auflager und Zusammenstöße prüfen */
  function ownTimber(model, beams, walls, roofPieces, foot, sloped) {
    const R = model.rules, max = Math.max(...R.stock), step = R.cut || 0, pieces = [], issues = [], rects = walls.map(wallRect), list = a => a.join(', ');
    const soft = text => issues.push({ text, soft: true }), over = (p, q, t = 1) => [0, 1].every(k => Math.min(p[k + 2], q[k + 2]) - Math.max(p[k], q[k]) > t);
    const bars = [];   // alle waagerechten Balken, unter denen ein Pfosten stehen kann
    for (const b of beams) {
      const low = b.z < R.height - 1, parts = low ? outsideWalls(walls, b.o, b.c, b.w, b.a0, b.a1) : [[b.a0, b.a1]];
      const under = (model.posts || []).map(p => b.o === 'h' ? [p.x, p.y] : [p.y, p.x]).filter(p => Math.abs(p[1] - b.c) <= b.w / 2 + 1).map(p => p[0]);
      b.pieces = parts.flatMap(p => splitBeam(p[0], p[1], max, step, under)).map(([s, e]) => {
        const lo = b.c - b.w / 2, hi = b.c + b.w / 2, box = b.o === 'h' ? [s, lo, b.z, e, hi, b.top] : [lo, s, b.z, hi, e, b.top], p = { role: low ? 'Unterzug' : 'Pfette', sec: [b.w, b.h], len: r1(e - s), own: b.id };
        if (low) Object.assign(p, { wall: 'Innen', box }); else Object.assign(p, { wall: 'Dach', roof: { c: [0, 1, 2].map(k => (box[k] + box[k + 3]) / 2), dir: b.o === 'h' ? [1, 0] : [0, 1], ang: 0, size: [e - s, b.w, b.h] } });
        pieces.push(p); bars.push({ box, o: b.o, p, b }); return p;
      });
      if (!b.pieces.length) issues.push({ own: b.id, text: `Pfette ${b.name} liegt ganz in einer Wand und entfällt` });
      else if (sloped && !b.level) soft(`Pfette ${b.name} läuft nicht parallel zur Traufe und berührt die Sparren nur an der tiefsten Stelle`);
    }
    const autos = roofPieces.filter(p => /^(Mittelpfette|Pfette|Firstbohle)$/.test(p.role)).map(p => { const box = roofBox(p); return { box, o: Math.abs(p.roof.dir[0]) > 0.5 ? 'h' : 'v', p, role: p.role }; });
    bars.push(...autos);
    const lone = [], gone = [], stuck = [], bare = [];
    const posts = (model.posts || []).map((p, i) => {
      const q = { id: p.id, name: 'S' + (i + 1), x: p.x, y: p.y, w: p.w, d: p.d }, r = [p.x - p.w / 2, p.y - p.d / 2, p.x + p.w / 2, p.y + p.d / 2]; q.rect = r;
      const on = walls.find((w, k) => { const c = rects[k]; return p.x > c[0] && p.x < c[2] && p.y > c[1] && p.y < c[3]; });
      if (!on && rects.some(c => over(r, c))) { stuck.push(q.name); return q; }
      const up = bars.filter(b => { const e = b.o === 'h' ? [p.w / 2, 1] : [1, p.d / 2]; return p.x > b.box[0] - e[0] && p.x < b.box[3] + e[0] && p.y > b.box[1] - e[1] && p.y < b.box[4] + e[1]; }).sort((a, b) => a.box[2] - b.box[2])[0];
      q.z0 = on ? R.height : 0; q.z1 = up ? up.box[2] : R.height; q.on = on ? on.id : null; q.bar = up || null;
      if (q.z1 - q.z0 < 50) { gone.push(q.name); q.stud = !!on; return q; }
      if (!up) lone.push(q.name);
      if (on) { const h = on.o === 'h', s = h ? p.x - on.a0 : p.y - on.a0, half = (h ? p.w : p.d) / 2; if (!on.pieces.some(k => /^(Stiel|Sturzstiel)$/.test(k.role) && k.s0 < s + half && k.s1 > s - half)) bare.push(`${q.name} (${on.id})`); }
      q.len = r1(q.z1 - q.z0); q.box = [r[0], r[1], q.z0, r[2], r[3], q.z1];
      pieces.push({ role: 'Pfosten', sec: [Math.min(p.w, p.d), Math.max(p.w, p.d)], len: q.len, wall: 'Innen', own: p.id, box: q.box }); return q;
    });
    if (stuck.length) issues.push({ text: `Pfosten ${list(stuck)} ${stuck.length > 1 ? 'stecken' : 'steckt'} teilweise in einer Wand und ${stuck.length > 1 ? 'entfallen' : 'entfällt'}, bitte daneben oder auf die Wandachse setzen` });
    if (gone.length) soft(`Pfosten ${list(gone)}: Wand ohne Pfette darüber, dort gibt es nur einen Stiel in der Wand`);
    if (lone.length) soft(`Über Pfosten ${list(lone)} liegt keine Pfette, Länge bis zur Wandhöhe`);
    if (bare.length) soft(`Pfosten ${list(bare)} ${bare.length > 1 ? 'stehen' : 'steht'} über einer Öffnung oder am Wandende ohne Stiel darunter, bitte verschieben oder den Sturz dafür bemessen`);

    // Auflager: Pfosten unter dem Teil, oder die Wand, an der es endet bzw. auf der es liegt
    const held = bar => {
      const k = bar.o === 'h' ? 0 : 1, a = bar.box[k], b = bar.box[k + 3], bot = bar.box[2]; let n = 0;
      for (const p of posts) if (p.box && Math.abs(p.z1 - bot) < 1 && p.rect[1 - k] < bar.box[4 - k] && p.rect[3 - k] > bar.box[1 - k] && Math.min(b, p.rect[k + 2]) - Math.max(a, p.rect[k]) > 15) n++;
      if (bot < R.height + 1) for (const r of rects) if (r[1 - k] < bar.box[4 - k] && r[3 - k] > bar.box[1 - k] && (bot < R.height - 1 ? Math.abs(r[k + 2] - a) < 1 || Math.abs(r[k] - b) < 1 : r[k] < b && r[k + 2] > a)) n++;
      return n >= 2;
    };
    for (const b of beams) { const bad = bars.filter(q => q.b === b && !held(q)).length; if (bad) soft(`Pfette ${b.name}: ${b.pieces.length > 1 ? `${bad} von ${b.pieces.length} Teilen ${bad > 1 ? 'haben' : 'hat'}` : 'Sie hat'} weniger als zwei Auflager. Pfosten darunter setzen`); }
    const mid = autos.filter(a => a.role === 'Mittelpfette'), open = mid.filter(a => !held(a)).length;
    if (open) soft(`Die Sparren sind länger als die längste Lagerlänge und stoßen über einer automatischen Mittelpfette (im Plan gestrichelt). ${open === mid.length ? '' : `${open} von ${mid.length} Teilen fehlen noch Auflager. `}Jedes Teil braucht mindestens zwei Pfosten, oder du zeichnest eigene Pfetten`);

    // Zusammenstöße
    const mine = [...bars.filter(b => b.b).map(b => ({ box: b.box, name: 'Pfette ' + b.b.name, beam: true })), ...posts.filter(p => p.box).map(p => ({ box: p.box, name: 'Pfosten ' + p.name }))];
    const rest = roofPieces.filter(p => /^(Mittelpfette|Pfette|Firstbohle|Kehlbalken|Dachstiel)$/.test(p.role)).map(p => ({ box: roofBox(p), role: p.role })), hits = new Map();
    const clash = (p, q) => [0, 1, 2].every(k => Math.min(p.box[k + 3], q.box[k + 3]) - Math.max(p.box[k], q.box[k]) > 1 + (k === 2 ? step : 0));
    mine.forEach((p, i) => {
      for (const q of mine.slice(i + 1)) if (clash(p, q)) issues.push({ text: `${p.name} und ${q.name} liegen ineinander` });
      for (const q of rest) if (clash(p, q)) { const k = p.name + '|' + q.role; hits.set(k, (hits.get(k) || 0) + 1); }
    });
    for (const [k, n] of hits) { const [a, r] = k.split('|'); if (r === 'Mittelpfette' && a.startsWith('Pfette')) issues.push({ text: `${a} liegt auf der automatischen Mittelpfette, ersetzt sie aber nicht: Sie muss unter allen gestoßenen Sparren dieser Dachseite durchlaufen` }); else soft(`${a} trifft auf ${n > 1 ? n + ' Hölzer' : 'ein Holz'} (${r}), dort ausklinken oder verschieben`); }
    return { pieces, issues, posts, autos };
  }

  /* ---------- Holzboden und Decke ----------
     Holzboden: Unter jeder Wand liegt ein Balken mit genau ihrem Grundriss, dazwischen je Raum Bodenbalken über die kurze Seite. Ohne Bodenplatte
     teilen Bodenträger zu große Spannweiten. Alle Hölzer haben dieselbe Höhe und stoßen stumpf aneinander, deshalb kann sich nichts überschneiden.
     Unterkante Schwelle = 0, darunter die Bodenplatte (deck) und dann die Balken bis -u.
     Decke: Deckenbalken hängen zwischen den Wänden, Oberkante = Wandhöhe. Bei flachen Walmdächern ragen die Gratsparren über den Innenecken
     tiefer, dann liegt die ganze Decke knapp darunter. */
  function frei(cells, stops, o, c0, c1) {   // Abschnitte längs o, in denen der Streifen c0 bis c1 ganz in den Zellen liegt und nichts trifft
    const k = o === 'h' ? 0 : 1, q = 1 - k, cs = uniq([c0, c1, ...cells.flatMap(r => [r[q], r[q + 2]]).filter(v => v > c0 && v < c1)]); let list = null;
    for (let i = 0; i < cs.length - 1; i++) {
      const m = (cs[i] + cs[i + 1]) / 2, run = [];
      for (const r of cells.filter(r => r[q] < m && r[q + 2] > m).sort((a, b) => a[k] - b[k])) { const l = run[run.length - 1]; if (l && r[k] <= l[1] + EPS) l[1] = Math.max(l[1], r[k + 2]); else run.push([r[k], r[k + 2]]); }
      list = !list ? run : list.flatMap(a => run.map(b => [Math.max(a[0], b[0]), Math.min(a[1], b[1])])).filter(a => a[1] > a[0]);
    }
    for (const s of stops) if (Math.min(c1, s[q + 2]) - Math.max(c0, s[q]) > 0.1) list = (list || []).flatMap(a => s[k + 2] <= a[0] || s[k] >= a[1] ? [a] : [[a[0], s[k]], [s[k + 2], a[1]]].filter(b => b[1] - b[0] > EPS));
    return (list || []).filter(a => a[1] - a[0] >= 150);
  }
  function innenBox(cells, stops) {   // umschließendes Rechteck der freien Fläche
    const xs = uniq([...cells, ...stops].flatMap(r => [r[0], r[2]])), ys = uniq([...cells, ...stops].flatMap(r => [r[1], r[3]])), inn = (r, x, y) => x > r[0] && x < r[2] && y > r[1] && y < r[3]; let b = null;
    for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < ys.length - 1; j++) {
      const x = (xs[i] + xs[i + 1]) / 2, y = (ys[j] + ys[j + 1]) / 2; if (!cells.some(r => inn(r, x, y)) || stops.some(r => inn(r, x, y))) continue;
      b = b ? [Math.min(b[0], xs[i]), Math.min(b[1], ys[j]), Math.max(b[2], xs[i + 1]), Math.max(b[3], ys[j + 1])] : [xs[i], ys[j], xs[i + 1], ys[j + 1]];
    }
    return b;
  }
  const streifen = (o, c0, c1, s0, s1) => o === 'h' ? [s0, c0, s1, c1] : [c0, s0, c1, s1];
  function raster(lo, hi, b, cc) {   // linke Kanten: erste und letzte Lage an der Wand, dazwischen Achsen im Raster
    if (hi - lo < b) return []; const out = [lo]; for (let c = lo + cc; c + b / 2 < hi - b - 1; c += cc) if (c - b / 2 > lo + b + 1) out.push(c - b / 2); if (hi - lo >= 2 * b) out.push(hi - b); return out;
  }
  function daneben(cs, lo, hi, b, schmal) {   // trifft eine Lage auf ein schmales Hindernis (Pfosten, gleichlaufende Wand), liegt je eine links und rechts daneben
    const out = [], frei = c => c >= lo - EPS && c + b <= hi + EPS && !out.some(o => o < c + b - EPS && o > c - b + EPS);
    const lege = (c, n) => { const s = schmal.find(s => Math.min(c + b, s[1]) - Math.max(c, s[0]) > 0.1); if (s && n) { lege(s[0] - b, n - 1); lege(s[1], n - 1); } else if (frei(c)) out.push(c); };
    const klar = c => !schmal.some(s => Math.min(c + b, s[1]) - Math.max(c, s[0]) > 0.1); for (const c of cs.filter(klar)) lege(c, 0); for (const c of cs.filter(c => !klar(c))) lege(c, 3);
    return out.sort((p, q) => p - q);
  }
  function lagen(rooms, stops, b, cc, spann, tb) {   // je Raum: Balken über die kurze Seite, bei spann > 0 dazu quer liegende Träger
    const balken = [], traeger = [];
    for (const r of rooms) {
      const box = innenBox(r.cells, stops); if (!box) continue;
      const o = box[2] - box[0] <= box[3] - box[1] ? 'h' : 'v', p = o === 'h' ? 'v' : 'h', k = o === 'h' ? 0 : 1, a0 = box[k], a1 = box[k + 2], tr = [];
      if (spann) { const n = Math.ceil((a1 - a0 + tb) / (spann + tb) - 1e-9), w = (a1 - a0 - (n - 1) * tb) / n; for (let i = 1; i < n; i++) { const c = r1(a0 + i * w + (i - 1) * tb); for (const s of frei(r.cells, stops, p, c, c + tb)) tr.push({ o: p, rect: streifen(p, c, r1(c + tb), s[0], s[1]) }); } }
      const all = [...stops, ...tr.map(t => t.rect)];
      const lo = box[1 - k], hi = box[3 - k], schmal = stops.filter(s => s[3 - k] - s[1 - k] <= 400 && s[3 - k] > lo + EPS && s[1 - k] < hi - EPS && s[k + 2] > a0 + EPS && s[k] < a1 - EPS).map(s => [s[1 - k], s[3 - k]]);
      for (const c of daneben(raster(lo, hi, b, cc), lo, hi, b, schmal)) for (const s of frei(r.cells, all, o, c, c + b)) balken.push({ o, rect: streifen(o, r1(c), r1(c + b), s[0], s[1]) });
      traeger.push(...tr);
    }
    return { balken, traeger };
  }
  function stoesse(o, rect, max, fuesse) {   // zu lange Balken teilen: auf Fundamenten, ohne Fundamentliste an beliebiger Stelle
    const k = o === 'h' ? 0 : 1, m = (rect[1 - k] + rect[3 - k]) / 2, end = rect[k + 2], out = []; let at = rect[k];
    const st = fuesse && fuesse.filter(f => Math.abs((k ? f.x : f.y) - m) < 1).map(f => k ? f.y : f.x).sort((a, b) => a - b);
    while (max > 0 && end - at > max + EPS) {
      const ok = st && st.filter(v => v > at + 200 && v < end - 200), c = st ? ok.filter(v => v <= at + max).pop() || ok[0] : Math.min(at + max, Math.max(at + max / 2, end - 500));
      if (c === undefined) break; out.push([at, c]); at = c;
    }
    out.push([at, end]); return out.map(s => streifen(o, rect[1 - k], rect[3 - k], r1(s[0]), r1(s[1])));
  }
  const kiste = (role, wall, o, r, z0, z1) => { const l = r1(o === 'h' ? r[2] - r[0] : r[3] - r[1]), b = r1(o === 'h' ? r[3] - r[1] : r[2] - r[0]), h = r1(z1 - z0); return { role, sec: [Math.min(b, h), Math.max(b, h)], len: l, wall, box: [r[0], r[1], z0, r[2], r[3], z1] }; };

  function holzboden(R, g, art, walls, rooms, posts, slabRects) {   // Grundriss des Holzbodens; Stöße und Hölzer folgen nach dem Fundament
    const waende = walls.map(wallRect), ground = posts.filter(p => p.box && !p.on), L = lagen(rooms, [...waende, ...ground.map(p => p.rect)], g.bodenB, g.bodenCC, art === 'platte' ? 0 : g.spann, R.intDepth);
    return { ...L, waende, ground: ground.map(p => ({ ...p, frei: area([p.rect], slabRects) > 1000 })), u: g.bodenH + g.deck, deck: g.deck, flaeche: area([...slabRects, ...waende]) / 1e6 };
  }
  function bodenHoelzer(B, R, g, art, walls, F) {
    const max = Math.max(...R.stock), z0 = -B.u, z1 = -B.deck, out = [];
    walls.forEach((w, i) => { const voll = art === 'platte' || (art === 'streifen' && w.cls === 'ext'); for (const r of stoesse(w.o, B.waende[i], max, voll ? null : F.fuesse)) out.push(kiste(w.cls === 'ext' ? 'Randbalken' : 'Bodenträger', 'Boden', w.o, r, z0, z1)); });
    for (const t of B.traeger) for (const r of stoesse(t.o, t.rect, max, F.fuesse)) out.push(kiste('Bodenträger', 'Boden', t.o, r, z0, z1));
    for (const b of B.balken) for (const r of art === 'platte' ? stoesse(b.o, b.rect, max, null) : [b.rect]) out.push(kiste('Bodenbalken', 'Boden', b.o, r, z0, z1));
    for (const p of B.ground) out.push({ role: 'Auflagerholz', sec: [Math.min(p.w, p.d), Math.max(p.w, p.d)], len: r1((p.frei ? 0 : z1) - z0), wall: 'Boden', box: [p.rect[0], p.rect[1], z0, p.rect[2], p.rect[3], p.frei ? 0 : z1] });   // im Freien ohne Platte darüber
    return out;
  }
  function unterDach(pieces, boxes) {   // tiefste Unterkante schräger Dachhölzer über den Rechtecken; s = Weg im Grundriss längs, u = quer
    let low = Infinity;
    for (const { roof } of pieces) {
      if (!roof || Math.abs(roof.ang) < 1e-9) continue;
      const { c, dir: [dx, dy], ang, size: [l, b, h] } = roof, C = Math.cos(ang), S = Math.sin(ang), s0 = -C * l / 2 + S * h / 2, s1 = C * l / 2 + S * h / 2, z = s => c[2] + Math.tan(ang) * s - h / 2 / C;
      for (const r of boxes) {   // die Mittellinie des Gratsparrens läuft durch die Gebäudeecke, sein tiefster Punkt liegt deshalb auf ihr
        for (const u of [-b / 2, 0, b / 2]) {
          let a = s0, e = s1;
          for (const [o, d, lo, hi] of [[c[0] - dy * u, dx, r[0], r[2]], [c[1] + dx * u, dy, r[1], r[3]]]) { if (Math.abs(d) < 1e-9) { if (o <= lo || o >= hi) e = -Infinity; } else { const t = [(lo - o) / d, (hi - o) / d].sort((p, q) => p - q); a = Math.max(a, t[0]); e = Math.min(e, t[1]); } }
          if (e > a) low = Math.min(low, z(a), z(e));
        }
      }
    }
    return low;
  }
  function decke(R, g, walls, rooms, pieces) {
    const tief = unterDach(pieces, rooms.map(r => innenBox(r.cells, walls.map(wallRect))).filter(Boolean)), z1 = tief < R.height - EPS ? Math.floor(tief) : R.height, z0 = z1 - g.deckeH, issues = [], soft = text => issues.push({ text, soft: true });
    const im = pieces.filter(p => p.box || (p.roof && Math.abs(p.roof.ang) < 1e-9)).map(p => p.roof ? roofBox(p) : p.box).filter(b => b[2] < z1 - EPS && b[5] > z0 + EPS).map(b => [b[0], b[1], b[3], b[4]]);
    const L = lagen(rooms, [...walls.map(wallRect), ...im], g.deckeB, g.deckeCC, 0, 0).balken, holz = L.map(b => kiste('Deckenbalken', 'Decke', b.o, b.rect, z0, z1)), weit = Math.max(0, ...holz.map(p => p.len));
    if (weit) soft(`Deckenbalken spannen bis ${(weit / 1000).toLocaleString('de-DE', { maximumFractionDigits: 2 })} m frei und hängen zwischen den Wänden. Querschnitt und Anschluss bemessen lassen`);
    const hoch = walls.filter(w => w.good.some(p => (p.kind === 'door' ? 0 : p.sill) + p.h > z0 + EPS)).map(w => w.id); if (hoch.length && holz.length) soft(`Öffnungen in Wand ${hoch.join(', ')} reichen bis in die Deckenbalken`);
    if (z1 < R.height && holz.length) soft(`Deckenbalken liegen ${Math.round(R.height - z1)} mm unter der Wandhöhe, weil die Gratsparren über den Ecken so tief reichen`);
    if (R.roofType === 'flach' && holz.length) soft('Beim Flachdach tragen schon die Dachbalken die Decke, Deckenbalken liegen dann doppelt');
    const ohne = rooms.flatMap((r, i) => L.some(b => area(r.cells, [b.rect]) < area(r.cells) - 1000) ? [] : [`Raum ${i + 1} (${((r.area || 0)).toLocaleString('de-DE', { maximumFractionDigits: 1 })} m²)`]); if (ohne.length) soft(`In ${ohne.join(', ')} passt kein Deckenbalken zwischen die Wände, dort fehlen Balken`);
    return { holz, issues, z0 };
  }

  /* ---------- Fundament im Grundriss ----------
     platte: Rechtecke der Bodenplatte (bei Punktfundamenten keine). streifen: unter jeder Außenwand, mittig auf der Achse und an jedem Ende
     eine halbe Breite weiter, damit Ecken gefüllt sind. fuesse: Einzelfundamente unter Pfosten, bei Punktfundamenten auch unter allen Wänden an
     Ecken, Anschlüssen und dazwischen, unter einem Holzboden dazu unter Innenwänden und Bodenträgern. steg: Beton vom Gelände bis zur Oberkante
     Fundament, wo keine Platte liegt. Ein Holzboden auf Streifenfundamenten ersetzt die Bodenplatte.
     Der Grundriss des Hauses (slabRects, foot) bleibt davon unberührt, daran hängen Dach und Hüllflächen. */
  function fundament(model, art, walls, slabRects, posts, B) {
    const g = { ...GRUND0, ...model.grund }, F = { art, masse: g, platte: art === 'punkt' || (art === 'streifen' && B) ? [] : slabRects, streifen: [], steg: [], fuesse: [] }, issues = [];
    const ground = posts.filter(p => p.box && !p.on), ext = walls.filter(w => w.cls === 'ext'), list = a => a.length > 1 ? a.slice(0, -1).join(', ') + ' und ' + a[a.length - 1] : a[0];
    const nackt = (r, unter) => area([r], unter) > 1000, sq = (x, y, s) => [x - s / 2, y - s / 2, x + s / 2, y + s / 2], b = g.breite / 2;
    const fuss = (x, y, wer) => { const f = F.fuesse.find(q => Math.abs(q.x - x) < 1 && Math.abs(q.y - y) < 1); if (f) { if (!f.wer.includes(wer)) f.wer.push(wer); } else F.fuesse.push({ x: r1(x), y: r1(y), rect: sq(x, y, g.seite), wer: [wer] }); };
    if (art === 'streifen') for (const w of ext) { F.streifen.push(w.o === 'h' ? [w.n0 - b, w.c - b, w.n1 + b, w.c + b] : [w.c - b, w.n0 - b, w.c + b, w.n1 + b]); F.steg.push(wallRect(w)); }
    if (art === 'punkt' || (art === 'streifen' && B)) for (const w of art === 'punkt' ? walls : walls.filter(q => q.cls !== 'ext')) {
      const st = uniq([w.n0, ...w.joints.map(j => j.pos), w.n1]);
      st.forEach((s, i) => { const n = i ? Math.ceil((s - st[i - 1]) / g.abstand - 1e-9) : 1; for (let k = 1; k <= n; k++) { const at = i ? st[i - 1] + (s - st[i - 1]) * k / n : s, x = w.o === 'h' ? at : w.c, y = w.o === 'h' ? w.c : at; if (!F.streifen.some(r => x > r[0] && x < r[2] && y > r[1] && y < r[3])) fuss(x, y, w.id); } });   // wo schon ein Streifen liegt, braucht das Wandende keinen eigenen Fuß
    }
    if (art !== 'platte' && B) for (const t of B.traeger) { const k = t.o === 'h' ? 0 : 1, m = (t.rect[1 - k] + t.rect[3 - k]) / 2, n = Math.ceil((t.rect[k + 2] - t.rect[k]) / g.abstand - 1e-9); for (let i = 1; i < n; i++) { const s = t.rect[k] + (t.rect[k + 2] - t.rect[k]) * i / n; fuss(k ? m : s, k ? s : m, 'Bodenträger'); } }
    if (art !== 'platte') for (const p of ground) { fuss((p.rect[0] + p.rect[2]) / 2, (p.rect[1] + p.rect[3]) / 2, 'Pfosten ' + p.name); if (art === 'streifen') F.steg.push(p.rect); }
    F.fuesse.sort((p, q) => p.y - q.y || p.x - q.x).forEach((f, i) => { f.name = 'F' + (i + 1); });

    const soft = text => issues.push({ text, soft: true }), los = (was, n, wo) => soft(`${was} ${list(n)} ${n.length > 1 ? 'stehen' : 'steht'} ${wo}, dort fehlt ein Fundament`);
    if (art === 'platte') {
      const w = ext.filter(q => nackt(wallRect(q), slabRects)).map(q => q.id), p = ground.filter(q => nackt(q.rect, slabRects)).map(q => q.name);
      if (w.length) los('Wand', w, 'neben der Bodenplatte'); if (p.length) los('Pfosten', p, 'neben der Bodenplatte');
    } else {
      if (art === 'streifen' && ext.some(q => nackt(wallRect(q), F.streifen))) soft(`Das Streifenfundament ist mit ${g.breite} mm schmaler als die Außenwand`);
      const dick = [...(art === 'punkt' ? walls.map(q => q.depth) : []), ...(B ? B.traeger.map(t => t.o === 'h' ? t.rect[3] - t.rect[1] : t.rect[2] - t.rect[0]) : []), ...ground.map(q => Math.max(q.rect[2] - q.rect[0], q.rect[3] - q.rect[1]))];
      if (dick.some(d => d > g.seite)) soft(`Die ${art === 'punkt' ? 'Punktfundamente' : 'Einzelfundamente'} sind mit ${g.seite} mm schmaler als das Holz darauf`);
      if (art === 'punkt' && walls.length && !B) soft('Punktfundamente brauchen einen Holzboden mit Randbalken: Die Schwellen hängen sonst zwischen den Fundamenten frei. Schalte ihn im Reiter „Gebäude“ ein');
    }
    return { ...F, issues };
  }

  /* ---------- Flächen der Gebäudehülle (m²) ----------
     An den Ecken ist die Außenseite länger und die Raumseite kürzer als das Ständerwerk, deshalb drei Flächen je Wand.
     Öffnungen sind überall abgezogen. Wandstücke, die an keinen Raum grenzen, zählen nicht mit und stehen in frei (m). */
  function edges(plus, minus, hit) {   // ruft hit(Länge, x, y, Lage) für jedes Randstück von plus ohne minus; x, y liegt 1 mm außerhalb, Lage = Linie c von s0 bis s1, dir = Seite nach außen
    const all = [...plus, ...minus], xs = uniq(all.flatMap(r => [r[0], r[2]])), ys = uniq(all.flatMap(r => [r[1], r[3]])), inn = (r, x, y) => x > r[0] && x < r[2] && y > r[1] && y < r[3];
    const on = (x, y) => plus.some(r => inn(r, x, y)) && !minus.some(r => inn(r, x, y));
    for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < ys.length - 1; j++) {
      const [a, b, c, d] = [xs[i], xs[i + 1], ys[j], ys[j + 1]], x = (a + b) / 2, y = (c + d) / 2; if (!on(x, y)) continue;
      const near = (k, l) => [l ? x : k < 0 ? (xs[i - 1] + a) / 2 : (b + xs[i + 2]) / 2, l ? (l < 0 ? (ys[j - 1] + c) / 2 : (d + ys[j + 2]) / 2) : y];
      for (const [k, l] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { const p = near(k, l); if (!p.some(Number.isNaN) && on(...p)) continue; hit(l ? b - a : d - c, k < 0 ? a - 1 : k ? b + 1 : x, l < 0 ? c - 1 : l ? d + 1 : y, l ? { o: 'h', c: l < 0 ? c : d, s0: a, s1: b, dir: l } : { o: 'v', c: k < 0 ? a : b, s0: c, s1: d, dir: k }); }
    }
  }
  function hull(R, walls, rooms, slabRects, roofInfo) {
    const H = R.height, rects = walls.map(wallRect), q = { aussen: 0, innen: 0, innenwand: 0, gefach: 0, holz: 0, oeffnung: 0, frei: 0 }, trenn = { gefach: 0, holz: 0 };   // trenn: Ständerwerk der Innenwände ohne Öffnungen und Holz darin
    edges(slabRects, [], l => { q.aussen += l * H; });
    for (const r of rooms) edges(r.cells, rects, (l, x, y) => { const w = walls.find((_, i) => { const c = rects[i]; return x > c[0] && x < c[2] && y > c[1] && y < c[3] && walls[i].cls === 'ext'; }); q[w ? 'innen' : 'innenwand'] += l * H; });
    for (const w of walls) {
      const op = w.good.reduce((a, p) => a + p.w * p.h, 0); if (w.cls !== 'ext') { q.innenwand -= 2 * op; if (w.pieces.length) trenn.gefach += w.len * H - op; for (const p of w.pieces) if (p.d0 === 0) trenn.holz += (p.s1 - p.s0) * (p.z1 - p.z0); continue; }
      const iv = [];   // Stücke der Wand, die an einen Raum grenzen
      for (const c of slabRects) { const [p0, p1, s0, s1] = w.o === 'h' ? [c[1], c[3], c[0], c[2]] : [c[0], c[2], c[1], c[3]]; if (w.c > p0 && w.c < p1 && Math.min(s1, w.a1) - Math.max(s0, w.a0) > EPS) iv.push([Math.max(s0, w.a0) - w.a0, Math.min(s1, w.a1) - w.a0]); }
      iv.sort((a, b) => a[0] - b[0]); const run = []; for (const v of iv) { const l = run[run.length - 1]; if (l && v[0] <= l[1] + EPS) l[1] = Math.max(l[1], v[1]); else run.push(v.slice()); }
      const cut = (a, b) => run.reduce((s, v) => s + Math.max(0, Math.min(b, v[1]) - Math.max(a, v[0])), 0), len = cut(0, w.len); q.frei += (w.len - len) / 1000;
      const open = w.good.reduce((a, p) => { const m = opPos(p) - w.a0; return a + cut(m - p.w / 2, m + p.w / 2) * p.h; }, 0);
      q.oeffnung += open; q.aussen -= open; q.innen -= open; q.gefach += len * H - open;
      for (const p of w.pieces) if (p.d0 === 0) q.holz += cut(p.s0, p.s1) * (p.z1 - p.z0);
    }
    for (const k of ['aussen', 'innen', 'innenwand', 'gefach', 'holz', 'oeffnung']) q[k] /= 1e6;   // gefach = Ständerwerk ohne Öffnungen, holz = Anteil der Hölzer daran
    let dach = null;
    if (roofInfo) {
      const { type, L, S, th } = roofInfo.geo, ov = roofInfo.overhang, cos = Math.cos(th), tan = Math.tan(th), D = R.extDepth, side = type === 'walm' ? 2 * ov : 0;
      const holz = roofInfo.pieces.filter(p => /^(Sparren|Schifter|Gratsparren|Dachbalken)$/.test(p.role)).reduce((a, p) => a + p.roof.size[0] * Math.cos(p.roof.ang) * p.roof.size[1] / cos, 0);
      dach = { type, deck: (L + side) * (S + 2 * ov) / cos / 1e6, gefach: L * S / cos / 1e6, innen: (L - 2 * D) * (S - 2 * D) / cos / 1e6, holz: holz / 1e6,
        giebel: (type === 'sattel' ? S * S * tan / 2 : type === 'pult' ? S * S * tan + L * S * tan : 0) / 1e6 };   // Wandflächen über dem Rähm, für die es noch keine Hölzer gibt
    }
    trenn.gefach /= 1e6; trenn.holz /= 1e6; return { wand: q, dach, innenwand: trenn };
  }

  function derive(model) {
    const R = model.rules, { walls, rooms } = topology(model.segs, R), issues = [], pieces = [];
    setLoads(model, walls); for (const w of walls) w.ops = [];
    for (const p of model.ops) {
      const w = findWall(walls, p);
      if (w) w.ops.push(p); else issues.push({ op: p.id, text: 'Eine Öffnung liegt auf keiner Wand' });
    }
    for (const w of walls) {
      const good = [];
      for (const p of w.ops) {
        const e = checkOpening(w, p, good, R);
        if (e) issues.push({ op: p.id, wall: w.id, text: (p.kind === 'door' ? 'Tür' : 'Fenster') + ' in ' + w.id + ': ' + e }); else good.push(p);
      }
      w.good = good;
      if (w.len < 3 * R.t) { issues.push({ wall: w.id, text: w.id + ' ist zu kurz für ein Ständerwerk' }); w.pieces = []; continue; }
      w.pieces = frameWall(w, good, R); pieces.push(...w.pieces);
    }
    const cells = rooms.flatMap(r => r.cells), rects = walls.map(wallRect), e = R.extDepth / 2;
    rects.forEach((p, i) => { for (let j = i + 1; j < rects.length; j++) { const q = rects[j];
      if (Math.min(p[2], q[2]) - Math.max(p[0], q[0]) > 1 && Math.min(p[3], q[3]) - Math.max(p[1], q[1]) > 1) issues.push({ wall: walls[i].id, text: walls[i].id + ' und ' + walls[j].id + ' liegen ineinander, bitte weiter auseinander oder auf dieselbe Achse legen' }); } });
    const slabRects = cells.map(c => [c[0] - e, c[1] - e, c[2] + e, c[3] + e]);
    const slabA = area(slabRects);
    let foot = null, roofPieces = [], roofInfo = null, G = roofGeo(null, R, false), beams = null;
    if (slabRects.length) {
      foot = [Math.min(...slabRects.map(r => r[0])), Math.min(...slabRects.map(r => r[1])), Math.max(...slabRects.map(r => r[2])), Math.max(...slabRects.map(r => r[3]))];
      const rect = Math.abs((foot[2] - foot[0]) * (foot[3] - foot[1]) - slabA) < 1000;
      if (R.roofType !== 'none' && rect) {
        G = roofGeo(foot, R, true); beams = ownBeams(model, G, walls); roofInfo = roof(foot, R, G, beams, model.posts || [], walls); roofPieces = roofInfo.pieces;
        for (const text of roofInfo.notes) issues.push({ text, soft: true });
      } else if (R.roofType !== 'none') issues.push({ text: 'Das Dachkonzept geht nur bei rechteckigem Grundriss und ist hier ausgelassen', soft: true });
    }
    if (!beams) beams = ownBeams(model, G, walls);
    const own = ownTimber(model, beams, walls, roofPieces, foot, G.on && R.roofType !== 'flach');
    issues.push(...own.issues); pieces.push(...own.pieces, ...roofPieces);
    for (const r of rooms) {
      r.area = area(r.cells, rects) / 1e6;
      const big = r.cells.slice().sort((a, b) => (b[2] - b[0]) * (b[3] - b[1]) - (a[2] - a[0]) * (a[3] - a[1]))[0];
      r.at = [(big[0] + big[2]) / 2, (big[1] + big[3]) / 2];
    }
    const bau = bauOf(model), g = balkenOf(model), B = g.hatBoden && walls.length ? holzboden(R, g, bau.fundament, walls, rooms, own.posts, slabRects) : null;
    const grund = fundament(model, bau.fundament, walls, slabRects, own.posts, B); issues.push(...grund.issues);
    const boden = B ? { u: B.u, deck: B.deck, flaeche: B.flaeche, holz: bodenHoelzer(B, R, g, bau.fundament, walls, grund) } : null; if (B) pieces.push(...boden.holz);
    const dk = g.hatDecke && rooms.length ? decke(R, g, walls, rooms, pieces) : null; if (dk) { pieces.push(...dk.holz); issues.push(...dk.issues); }
    const cuts = cutList(pieces), buy = purchase(pieces, R);
    if (buy.tooLong.length) {
      const l = Math.max(...buy.tooLong.map(p => p.len));
      issues.push({ text: buy.tooLong.length + ' Teile sind länger als die längste Lagerlänge und fehlen im Einkauf (' + [...new Set(buy.tooLong.map(p => p.role))].join(', ') + ', bis ' + Math.ceil(l) + ' mm)', ...(l <= STOCK[1] ? { stock: Math.ceil(l / 500) * 500 } : {}) });
    }

    const q = { extGross: 0, extNet: 0, intNet: 0, insul: 0 };
    for (const w of walls) {
      const op = w.good.reduce((a, p) => a + p.w * p.h, 0), gross = w.len * R.height;
      const timber = w.pieces.filter(p => p.d0 === 0).reduce((a, p) => a + (p.s1 - p.s0) * (p.z1 - p.z0), 0);
      if (w.cls === 'ext') { q.extGross += gross / 1e6; q.extNet += (gross - op) / 1e6; q.insul += (gross - op - timber) / 1e6; } else q.intNet += (gross - op) / 1e6;
    }
    const flaechen = hull(R, walls, rooms, slabRects, roofInfo);
    q.slabArea = slabA / 1e6; q.slabVol = slabA * R.slab / 1e9; q.living = rooms.reduce((a, r) => a + r.area, 0);
    return { walls, rooms, pieces, cuts, buy, issues, q, bau, flaechen, fundament: grund, balken: g, boden, decke: dk, foot, slabRects, roofInfo, beams, posts: own.posts, autos: own.autos, odd: countOdd(pieces, R.cut || 1) };
  }

  /* ---------- Zuschnitt vereinfachen ----------
     Sucht kleine Änderungen (höchstens ein Schnittmaß je Größe), mit denen möglichst viele Hölzer
     auf volle Millimeter bzw. 5 oder 10 mm kommen. Holzquerschnitte bleiben, Öffnungen werden nie kleiner. */
  const offBy = (v, step) => v - Math.round(v / step) * step;
  const odd = (len, step) => Math.abs(offBy(len, step)) > EPS;
  const countOdd = (pieces, step) => pieces.reduce((a, p) => a + (odd(p.len, step) ? 1 : 0), 0);

  function frame(model) {   // schlanke Fassung von derive: nur Hölzer, ohne Einkauf und Mengen
    const R = model.rules, topo = topology(model.segs, R), pieces = []; let bad = 0; setLoads(model, topo.walls);
    for (const w of topo.walls) w.ops = [];
    for (const p of model.ops) { const w = findWall(topo.walls, p); if (w) w.ops.push(p); else bad++; }
    for (const w of topo.walls) {
      w.good = []; for (const p of w.ops) if (checkOpening(w, p, w.good, R)) bad++; else w.good.push(p);
      w.pieces = w.len < 3 * R.t ? [] : frameWall(w, w.good, R); pieces.push(...w.pieces);
    }
    return { ...topo, pieces, bad };
  }

  function optimize(model, step) {
    const before = derive(model); let m = { ...model, rules: { ...model.rules, cut: step } };
    const cost = q => { const f = frame(q); return f.bad * 1e4 + countOdd(f.pieces, step); };
    const shifts = (lens, up) => {   // welche Verschiebungen würden die krummen Längen glätten?
      const s = new Map();
      for (const l of lens) { const o = r1(offBy(l, step)); if (Math.abs(o) > EPS) for (const d of [o, -o, o - step, step - o, o + step, -step - o]) { const v = r1(d); if (Math.abs(v) <= step + EPS && v && (!up || v > 0)) s.set(v, (s.get(v) || 0) + 1); } }
      return [...s].sort((a, b) => b[1] - a[1] || Math.abs(a[0]) - Math.abs(b[0])).slice(0, 12).map(e => e[0]);
    };
    const line = (q, axis, c, d) => ({   // eine Wandflucht samt Öffnungen verschieben
      ...q, segs: q.segs.map(s => { const n = { ...s }; for (const k of [axis + '1', axis + '2']) if (Math.abs(n[k] - c) < EPS) n[k] = r1(n[k] + d); return n; }),
      ops: q.ops.map(o => (o.o === 'h') === (axis === 'y') && Math.abs(o[axis] - c) < 1 ? { ...o, [axis]: r1(o[axis] + d) } : o),
      // Pfosten und Pfetten an dieser Flucht wandern mit
      ...(q.beams ? { beams: q.beams.map(b => { const n = { ...b }; for (const k of [axis + '1', axis + '2']) if (Math.abs(n[k] - c) < q.rules.extDepth / 2 + 100) n[k] = r1(n[k] + d); return n; }) } : {}),
      ...(q.posts ? { posts: q.posts.map(p => Math.abs(p[axis] - c) < q.rules.extDepth / 2 + 100 ? { ...p, [axis]: r1(p[axis] + d) } : p) } : {})
    });
    const lines0 = { x: uniq(m.segs.flatMap(s => [s.x1, s.x2])), y: uniq(m.segs.flatMap(s => [s.y1, s.y2])) }, at = { x: lines0.x.slice(), y: lines0.y.slice() };
    let best = cost(m);
    for (let pass = 0; pass < 3; pass++) {
      const start = best;
      const f = frame(m);
      for (const d of shifts(f.pieces.filter(p => /stiel/i.test(p.role)).map(p => p.len))) {
        const v = r1(model.rules.height + d); if (v < REGELN.height[0] || v > REGELN.height[1]) continue; const q = { ...m, rules: { ...m.rules, height: v } }, c = cost(q); if (c < best) { best = c; m = q; }
      }
      for (const axis of ['x', 'y']) for (let i = 1; i < at[axis].length; i++) {   // die erste Flucht bleibt als Bezug stehen
        const g = topology(m.segs, m.rules).walls.filter(w => (w.o === 'h') === (axis === 'x')); let pick = null;
        for (const d of shifts(g.map(w => w.len))) {
          const n = r1(at[axis][i] + d); if (Math.abs(n - lines0[axis][i]) > step + EPS) continue;
          const q = line(m, axis, at[axis][i], d), c = cost(q); if (c < best) { best = c; pick = { q, n }; }
        }
        if (pick) { m = pick.q; at[axis][i] = pick.n; }
      }
      // Öffnungen: nur die eigene Wand neu rechnen
      for (const o0 of model.ops) for (const key of ['h', 'sill', 'pos', 'w']) {
        const o = m.ops.find(p => p.id === o0.id); if (key === 'sill' && o.kind === 'door') continue;
        const all = topology(m.segs, m.rules).walls, w = findWall(all, o); setLoads(m, all); if (!w || w.len < 3 * m.rules.t) continue;
        const wallCost = list => { const good = []; let bad = 0; for (const p of list) if (checkOpening(w, p, good, m.rules)) bad++; else good.push(p); const ps = frameWall(w, good, m.rules); return { ps, c: bad * 1e4 + countOdd(ps, step) }; };
        const mine = m.ops.filter(p => findWall([w], p)), k = key === 'pos' ? (w.o === 'h' ? 'x' : 'y') : key;
        const base = wallCost(mine); let c0 = base.c, pick = null;
        for (const d of shifts(base.ps.map(p => p.len), key === 'w' || key === 'h')) {
          const v = r1(o[k] + d); if (key === 'pos' ? false : Math.abs(v - o0[k]) > step + EPS) continue;
          const n = { ...o, [k]: v }, c = wallCost(mine.map(p => p.id === o.id ? n : p)).c; if (c < c0) { c0 = c; pick = n; }
        }
        if (pick) m = { ...m, ops: m.ops.map(p => p.id === o.id ? pick : p) };
      }
      best = cost(m); if (best >= start || !best) break;
    }
    m.segs = normalize(m.segs);
    const after = derive(m), changes = [], f = v => String(r1(v)).replace('.', ',');
    if (m.rules.height !== model.rules.height) changes.push(`Wandhöhe ${f(model.rules.height)} → ${f(m.rules.height)} mm`);
    const moved = ['x', 'y'].flatMap(a => at[a].map((v, i) => Math.abs(v - lines0[a][i]))).filter(v => v > EPS);
    if (moved.length) changes.push(`${moved.length} Wandachse${moved.length > 1 ? 'n' : ''} um höchstens ${f(Math.max(...moved))} mm verschoben`);
    let nudged = 0;
    for (const o of model.ops) {
      const n = m.ops.find(p => p.id === o.id), w = after.walls.find(q => q.ops.includes(n)), ch = [];
      for (const [k, name] of [['w', 'Breite'], ['h', 'Höhe'], ['sill', 'Brüstung']]) if (n[k] !== o[k]) ch.push(`${name} ${f(o[k])} → ${f(n[k])}`);
      if (ch.length) changes.push(`${o.kind === 'door' ? 'Tür' : 'Fenster'} in ${w ? w.id : '?'}: ${ch.join(', ')} mm`); else if (n.x !== o.x || n.y !== o.y) nudged++;
    }
    if (nudged) changes.push(`${nudged} Öffnung${nudged > 1 ? 'en' : ''} um wenige Millimeter verschoben`);
    if (after.roofInfo && before.roofInfo && Math.abs(after.roofInfo.overhang - before.roofInfo.overhang) > EPS) changes.push(`Dachüberstand ${f(before.roofInfo.overhang)} → ${f(after.roofInfo.overhang)} mm`);
    const left = [...new Set(after.pieces.filter(p => odd(p.len, step)).map(p => p.role))];
    return { model: m, step, changes, left, n: after.pieces.length, before: countOdd(before.pieces, step), after: countOdd(after.pieces, step), posBefore: before.cuts.length, posAfter: after.cuts.length };
  }

  function example() {
    let segs = roomSegs(0, 0, 10000, 7000);
    segs = addSegs(segs, [
      { x1: 6000, y1: 0, x2: 6000, y2: 7000 }, { x1: 6000, y1: 3500, x2: 10000, y2: 3500 }, { x1: 0, y1: 2500, x2: 3000, y2: 2500 }, { x1: 3000, y1: 0, x2: 3000, y2: 2500 }]);
    let n = 0; const op = (kind, o, x, y, w, h, sill = 0) => ({ id: 'o' + (++n), kind, o, x, y, w, h, sill });
    return {
      name: 'Beispielhaus', rules: { ...PRESETS.de, preset: 'de' }, segs, bau: noBau(), aufbau: noAufbau(), grund: {}, balken: {}, preise: {},
      ops: [op('door', 'h', 4500, 7000, 1100, 2100), op('window', 'h', 1900, 7000, 2000, 1300, 800), op('window', 'h', 8000, 7000, 1500, 1200, 900),
        op('window', 'h', 8000, 0, 1500, 1200, 900), op('window', 'h', 1500, 0, 800, 600, 1500), op('window', 'h', 4500, 0, 1200, 1200, 900),
        op('window', 'v', 0, 4700, 1600, 1200, 900), op('window', 'v', 10000, 5200, 1200, 1200, 900),
        op('door', 'v', 6000, 4700, 900, 2100), op('door', 'v', 6000, 2200, 900, 2100), op('door', 'h', 1900, 2500, 900, 2100)]
    };
  }

  /* Regeln: Feld -> erlaubter Bereich, gilt für die Eingabe in der Seitenleiste und für Dateien. Außerhalb davon kann die Rechnung hängen (Stielabstand 0, Neigung 90°) */
  const REGELN = { height: [1800, 6000], cc: [200, 1250], t: [20, 120], extDepth: [40, 400], intDepth: [40, 400], topPlates: [1, 3], blockMax: [300, 6000], h1: [60, 600], h2: [60, 600], h3: [60, 600], h4: [60, 600], pitch: [5, 60], overhang: [0, 1500], roofCC: [250, 1500], rafterH: [60, 400], kerf: [0, 10], panelW: [300, 3000], panelH: [600, 6000], sheetWaste: [0, 50], slab: [50, 600], price: [0, 5000] };
  const STOCK = [500, 20000], STOCKMAX = 100, WAHLEN = { roofType: Object.keys(ROOFS), ridgeDir: ['auto', 'x', 'y'], eave: ['S', 'N', 'W', 'O'], cut: [0, 1, 5, 10], blocking: [true, false] };
  const REGELNAME = { height: 'Wandhöhe', cc: 'Stielabstand', t: 'Holzdicke', extDepth: 'Tiefe Außenwand', intDepth: 'Tiefe Innenwand', topPlates: 'Rähmlagen', blockMax: 'Riegelabstand', h1: 'Sturzhöhe bis 1.200', h2: 'Sturzhöhe bis 1.800', h3: 'Sturzhöhe bis 2.400', h4: 'Sturzhöhe darüber', pitch: 'Dachneigung', overhang: 'Dachüberstand', roofCC: 'Sparrenabstand', rafterH: 'Sparrenhöhe', kerf: 'Sägeschnitt', panelW: 'Plattenbreite', panelH: 'Plattenlänge', sheetWaste: 'Zuschlag', slab: 'Dicke der Bodenplatte', price: 'Holzpreis', roofType: 'Dachform', ridgeDir: 'Firstrichtung', eave: 'Traufseite', cut: 'Zuschnitt vereinfachen', blocking: 'Querriegel', stock: 'Lagerlänge', preset: 'Vorgabe' };
  function readRegeln(q, weg = []) {
    if (!q || typeof q !== 'object' || Array.isArray(q)) q = {};
    const fort = k => weg.push(`${REGELNAME[k]} = ${wert(q[k])}`), bekannt = Object.keys(PRESETS).includes(q.preset), preset = bekannt ? q.preset : 'de', rules = { ...PRESETS[preset], preset }; if (q.preset !== undefined && !bekannt) fort('preset');
    if (q.roofOn === false) rules.roofType = 'none'; else if (q.roofOn !== undefined && q.roofOn !== true) weg.push(`Dach an oder aus = ${wert(q.roofOn)}`);   // Dateien der ersten Fassung
    // Jede bisherige Fassung hat alle Regeln gespeichert. Fehlt eine, ist die Datei beschädigt
    const leer = Object.keys(PRESETS.de).filter(k => k !== 'name' && q[k] === undefined && !(k === 'roofType' && q.roofOn !== undefined)); if (leer.length && Object.keys(q).length) weg.push(`Fehlende Regeln: ${leer.map(k => REGELNAME[k]).join(', ')}`); else if (leer.length) weg.push('Regeln insgesamt');
    for (const k of Object.keys(q)) {
      const v = q[k]; if (['name', 'preset', 'roofOn'].includes(k)) continue;
      if (Object.keys(REGELN).includes(k)) { if (typeof v === 'number' && v >= REGELN[k][0] && v <= REGELN[k][1] && (k !== 'topPlates' || Number.isInteger(v))) rules[k] = v; else if (k === 'height' && typeof v === 'number' && v > REGELN.height[0] - 20 && v < REGELN.height[1] + 20) { rules.height = v < REGELN.height[0] ? REGELN.height[0] : REGELN.height[1]; weg.push(`Wandhöhe = ${wert(v)}, gesetzt auf ${rules.height}`); } else fort(k); }   // „Optimieren“ ging in früheren Fassungen knapp über die Grenze
      else if (Object.keys(WAHLEN).includes(k)) { if (WAHLEN[k].includes(v)) rules[k] = v; else fort(k); }
      else if (k === 'stock' && Array.isArray(v)) { if (v.length > STOCKMAX) weg.push(`Lagerlänge: ${v.length - STOCKMAX} über der Höchstzahl von ${STOCKMAX}`); const l = v.slice(0, STOCKMAX), gut = l.filter(x => typeof x === 'number' && x >= STOCK[0] && x <= STOCK[1]); if (gut.length < l.length || !l.length) weg.push(`${REGELNAME.stock} = ${l.length ? l.filter(x => !gut.includes(x)).slice(0, 5).map(wert).join(', ') : 'leer'}`); if (gut.length) rules.stock = gut; }
      else if (k === 'stock') fort(k); else weg.push(`Regel ${wert(k)}`);
    }
    return rules;
  }
  function readBau(b, weg = []) {   // Dateien vor dem Reiter „Gebäude“ hatten immer eine Bodenplatte: Die gilt dort als eigene Wahl
    const bau = noBau(), NAME = { art: 'Gebäudeart', land: 'Land', fundament: 'Fundament' }; if (!b || typeof b !== 'object' || Array.isArray(b)) { if (b !== undefined) weg.push('Gebäude insgesamt'); return { ...bau, fundament: 'platte' }; }
    for (const k of Object.keys(b)) { if (!Object.keys(BAU).includes(k)) { weg.push(`Gebäude, ${wert(k)}`); continue; } bau[k] = pick(b[k], BAU[k]); if (b[k] !== bau[k]) weg.push(`${NAME[k]} = ${wert(b[k])}`); }
    return bau;
  }
  /* Grenze für Häuser, deren Berechnung den Browser anhalten würde. Gilt beim Zeichnen und für Dateien. Leer heißt: passt */
  function zuGross(m) {
    const alle = [...m.segs, ...m.ops, ...(m.beams || []), ...(m.posts || [])]; if (alle.some(o => Object.values(o).some(v => typeof v === 'number' && !(Math.abs(v) <= 1e6)))) return 'Ein Maß liegt zu weit außerhalb';
    const x = m.segs.flatMap(s => [s.x1, s.x2]), y = m.segs.flatMap(s => [s.y1, s.y2]), weit = l => l.length ? Math.max(...l) - Math.min(...l) : 0; const flaeche = weit(x) * weit(y), R = m.rules; if (weit(x) > 1e5 || weit(y) > 1e5 || flaeche > 3.6e9) return 'Das Haus ist größer als 100 m oder 3.600 m² (Rechteck um alle Wände), das berechnet das Tool nicht'; if (R && R.panelW * R.panelH > 0 && flaeche / (R.panelW * R.panelH) > 5500) return 'Für ein Haus dieser Größe sind die Platten zu klein, das berechnet das Tool nicht';
    return new Set(x.map(r1)).size * new Set(y.map(r1)).size > 400 ? 'Zu viele verschiedene Wandachsen, das berechnet das Tool nicht' : '';
  }
  /* Fremde oder ältere Dateien nur mit geprüften Zahlen übernehmen. weg sammelt, was nicht übernommen wurde; die Oberfläche zeigt es an */
  function sanitize(m, weg = []) {
    if (!m || !Array.isArray(m.segs) || !Array.isArray(m.ops)) throw new Error('Das ist keine Ständerwerk-Datei');
    const num = v => { if (typeof v !== 'number' || !Number.isFinite(v) || Math.abs(v) > 1e6) throw new Error('Die Datei enthält ungültige Maße'); return v; }, rules = readRegeln(m.rules, weg);
    const liste = (a, name) => { if (a === undefined) return []; if (!Array.isArray(a)) { weg.push(`${name} insgesamt`); return []; } if (a.length > 500) weg.push(`${name}: ${a.length - 500} über der Höchstzahl von 500`); if (a.some(e => !e || typeof e !== 'object')) throw new Error('Die Datei enthält ungültige Maße'); return a.slice(0, 500); };
    const gerade = (a, name, ok) => { const g = a.filter(ok); if (g.length < a.length) weg.push(`${name}: ${a.length - g.length} schräg oder ohne Länge`); return g; };
    const segs = gerade(liste(m.segs, 'Wände').map(s => ({ x1: num(s.x1), y1: num(s.y1), x2: num(s.x2), y2: num(s.y2) })), 'Wände', s => (Math.abs(s.x1 - s.x2) < EPS || Math.abs(s.y1 - s.y2) < EPS) && Math.max(Math.abs(s.x1 - s.x2), Math.abs(s.y1 - s.y2)) >= 1);
    const roh = liste(m.ops, 'Öffnungen'), fremd = roh.filter(p => !['door', 'window'].includes(p.kind) || !['h', 'v'].includes(p.o)).length; if (fremd) weg.push(`Öffnungen: ${fremd} mit unbekannter Art oder Richtung`); const seite = v => v === undefined || [0, 1, true, false].includes(v), dreh = roh.filter(p => p.kind === 'door' && !(seite(p.hinge) && seite(p.side))).length; if (dreh) weg.push(`Türen: ${dreh} mit unklarem Anschlag`);
    const ops = roh.map((p, i) => ({ id: 'o' + (i + 1), kind: p.kind === 'door' ? 'door' : 'window', o: p.o === 'v' ? 'v' : 'h', x: num(p.x), y: num(p.y), w: num(p.w), h: num(p.h), sill: p.sill === undefined ? 0 : num(p.sill), ...(p.kind === 'door' ? { hinge: p.hinge === 1 || p.hinge === true ? 1 : 0, side: p.side === 1 || p.side === true ? 1 : 0 } : {}) }));
    const size = v => { const n = Math.min(600, Math.max(20, num(v))); if (n !== v) weg.push(`Querschnitt ${v} mm, begrenzt auf ${n}`); return n; };
    const beams = gerade(liste(m.beams, 'Pfetten').map((b, i) => ({ id: 'b' + (i + 1), x1: num(b.x1), y1: num(b.y1), x2: num(b.x2), y2: num(b.y2), w: size(b.w), h: size(b.h) })), 'Pfetten', b => (Math.abs(b.x1 - b.x2) < EPS) !== (Math.abs(b.y1 - b.y2) < EPS));
    const posts = liste(m.posts, 'Pfosten').map((p, i) => ({ id: 's' + (i + 1), x: num(p.x), y: num(p.y), w: size(p.w), d: size(p.d) }));
    const name = typeof m.name === 'string' && m.name ? m.name.slice(0, 80) : 'Ohne Namen'; if (m.name !== undefined && m.name !== name) weg.push(typeof m.name === 'string' && m.name ? 'Name auf 80 Zeichen gekürzt' : 'Name'); for (const k of Object.keys(m)) if (!['name', 'rules', 'segs', 'ops', 'beams', 'posts', 'bau', 'aufbau', 'grund', 'balken', 'preise', 'movedTo'].includes(k)) weg.push(`Feld ${wert(k)}`);
    const gross = zuGross({ rules, segs, ops, beams, posts }); if (gross) throw new Error(gross);
    return { name, rules, segs: normalize(segs), ops, beams, posts, bau: readBau(m.bau, weg), aufbau: readAufbau(m.aufbau, weg), grund: readGrund(m.grund, weg), balken: readBalken(m.balken, weg), preise: readPreise(m.preise, weg) };
  }

  root.Engine = { zuGross, REGELN, STOCK, STOCKMAX, PREIS, PRESETS, normalize, addSegs, roomSegs, removeSpan, moveLine, topology, area, edges, wallRect, opPos, headerH, findWall, checkOpening, doorLeaf, derive, optimize, ROOFS, FUNDAMENTE, ARTEN, LAENDER, BAU, PLAETZE, SCHICHT, GRUND, GRUND0, BALKEN, BALKEN0, balkenOf, blank, bauOf, example, sanitize, secKey };
})(typeof globalThis !== 'undefined' ? globalThis : this);
