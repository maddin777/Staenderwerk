/* Ständerwerk – Schichten von Wand und Dach: Baustoffe, U-Wert mit Holzanteil, Gewicht, Feuchte-Hinweise.
   Reine Funktionen ohne Oberfläche. Eingang sind Modell und Flächen aus engine.js, das Modell wird nie verändert.
   Alles hier ist eine Orientierung, kein Nachweis nach Norm.

   Baustoffe: Jeder Wert steht als [Wert(e), Quelle]. Was in keiner gelesenen Quelle steht, ist null und fehlt dann sichtbar
   im Ergebnis; es wird nie geschätzt oder still mit 0 gerechnet. */
(function (root) {
  'use strict';
  const GELESEN = '31.12.2026';
  const BNW = 'https://www.baunetzwissen.de/', DAEMM = BNW + 'daemmstoffe/fachwissen/daemmstoffe/', OHNE = 'Seite ohne Datum';
  const QUELLEN = {
    trd: { name: 'Region Brüssel, Transmissie Referentie Document, Tabellen 1, 2, A.12, A.13', stand: 'Fassung 2021', url: 'https://document.environnement.brussels/opac_css/elecfile/Bijlage_TRD_2021' },
    kvh: { name: 'Technische Informationen KVH, Duobalken, Triobalken, Tabelle 5.4 (C24) und Rechenwerte', stand: '03/2016', url: 'https://www.ghz-cham.de/files/downloads/Technische-Informationen-KVH_DUO_Triobalken.pdf' },
    ec1: { name: 'Becker/Rautenstrauch, Ingenieurholzbau nach Eurocode 5, Tabelle A3.1 (Auszug DIN EN 1991-1-1)', stand: '2012', url: 'https://application.wiley-vch.de/books/sample/3433030138_c01.pdf' },
    rigips: { name: 'Produktdatenblatt Rigips Bauplatte RB 12,5 (ein Hersteller, Mindestwerte)', stand: '09.11.2026', url: 'https://rigips.de/documents/produktdatenblatt/produktdatenblatt-rigips-bauplatte-rb-12-5.pdf' },
    mu: { name: 'Baunetz Wissen, µ nach DIN 4108-4:2017-03 und DIN EN ISO 10456:2010-05', stand: OHNE, url: BNW + 'bauphysik/fachwissen/feuchteschutz/stoffeigenschaften-und-wasserdampfdiffusionswiderstand-4383625' },
    sd: { name: 'Baunetz Wissen, nachweisfreie Bauteile nach DIN 68800-2 und DIN 4108-3', stand: OHNE, url: BNW + 'holz/fachwissen/waerme--und-feuchteschutz/nachweisfreie-bauteile-8607053' },
    steinwolle: { name: 'Baunetz Wissen, Steinwolle', stand: OHNE, url: DAEMM + 'steinwolle-5326856' },
    glaswolle: { name: 'Baunetz Wissen, Glaswolle', stand: OHNE, url: DAEMM + 'glaswolle-8311726' },
    zellulose: { name: 'Baunetz Wissen, Zellulose', stand: OHNE, url: DAEMM + 'zellulose-793615' },
    holzfaser: { name: 'Baunetz Wissen, Holzfasern', stand: OHNE, url: DAEMM + 'holzfasern-152200' },
    eps: { name: 'Baunetz Wissen, Expandiertes Polystyrol (EPS)', stand: OHNE, url: DAEMM + 'expandiertes-polystyrol-eps-152198' },
    hanf: { name: 'Baunetz Wissen, Hanf', stand: OHNE, url: DAEMM + 'hanf-152196' },
    ziegel: { name: 'Baunetz Wissen, Flachdachpfannen einschließlich Lattung 0,55 kN/m²', stand: OHNE, url: BNW + 'bauen-im-bestand/fachwissen/dach-deckungen/ziegel-148288' }
  };

  /* lam W/mK, rho kg/m³, mu [kleinster, größter Wert], kg kg/m² fest, sd in m fest, d Startdicke in mm.
     Dämmstoffe: ungünstiges Ende der Spanne (größtes λ, größte Rohdichte). luft = Hinterlüftung direkt hinter dieser Schicht:
     Sie und alles weiter außen zählt weder für den U-Wert noch für die Feuchte, wohl aber für Gewicht und Menge. */
  const KN = 1000 / 9.81;   // kN/m³ -> kg/m³
  const holz = { lam: [0.13, 'trd'], rho: [420, 'kvh'], mu: [[40, 40], 'kvh'] };
  const STOFFE = {
    gipskarton: { name: 'Gipskartonplatte', platte: true, d: 12.5, lam: [0.25, 'rigips'], rho: [680, 'rigips'], mu: [[4, 10], 'rigips'] },
    profilholz: { name: 'Profilholz', d: 20, ...holz },
    dielen: { name: 'Holzdielen', d: 20, ...holz },
    eps: { name: 'EPS-Dämmplatte', d: 100, lam: [0.040, 'eps'], rho: [30, 'eps'], mu: [[20, 100], 'eps'] },
    osb: { name: 'OSB-Platte', platte: true, d: 15, lam: [0.13, 'trd'], rho: [650, 'trd'], mu: [[30, 50], 'mu'] },
    sperrholz: { name: 'Nadelsperrholz', platte: true, d: 15, lam: [0.13, 'trd'], rho: [5 * KN, 'ec1'], mu: null },
    spanplatte: { name: 'Spanplatte', platte: true, d: 16, lam: [0.18, 'trd'], rho: [8 * KN, 'ec1'], mu: null },
    dampfbremse: { name: 'Dampfbremse', folie: true, sd: 2 },   // sd ist eine Annahme ohne Quelle und wird so angezeigt
    glaswolle: { name: 'Glaswolle', daemm: true, lam: [0.040, 'glaswolle'], rho: [40, 'glaswolle'], mu: [[1, 2], 'glaswolle'] },
    steinwolle: { name: 'Steinwolle', daemm: true, lam: [0.045, 'steinwolle'], rho: null, mu: [[1, 2], 'steinwolle'] },
    zellulose: { name: 'Zellulose', daemm: true, lam: [0.040, 'zellulose'], rho: [60, 'zellulose'], mu: [[1, 2], 'zellulose'] },
    holzfasermatte: { name: 'Holzfasermatte', daemm: true, lam: [0.052, 'holzfaser'], rho: [55, 'holzfaser'], mu: [[1, 3], 'holzfaser'] },
    hanf: { name: 'Hanfmatte', daemm: true, lam: [0.048, 'hanf'], rho: [90, 'hanf'], mu: [[1, 2], 'hanf'] },
    holzfaserplatte: { name: 'Holzfaserplatte', platte: true, d: 40, lam: [0.052, 'holzfaser'], rho: [270, 'holzfaser'], mu: [[2, 5], 'holzfaser'] },
    zementplatte: { name: 'Zementgebundene Platte', platte: true, d: 16, lam: [0.23, 'trd'], rho: [12 * KN, 'ec1'], mu: null },
    schalung: { name: 'Holzschalung', d: 24, ...holz },
    holzluft: { name: 'Holzfassade, hinterlüftet', d: 20, luft: true, ...holz },
    holzdirekt: { name: 'Holzfassade ohne Hinterlüftung', d: 20, ...holz },
    zementluft: { name: 'Zementplatten, hinterlüftet', platte: true, d: 12, luft: true, lam: [0.23, 'trd'], rho: [12 * KN, 'ec1'], mu: null },
    putz: { name: 'Kalkputz auf Putzträgerplatte', d: 10, lam: [1.20, 'trd'], rho: [1600, 'trd'], mu: [[15, 35], 'mu'] },
    ziegel: { name: 'Dachziegel mit Lattung', flach: true, luft: true, kg: [0.55 * KN, 'ziegel'] },
    blech: { name: 'Blechdach, hinterlüftet', flach: true, luft: true, kg: null },
    bitumen: { name: 'Bitumenbahn', d: 5, lam: null, rho: null, mu: [[20000, 20000], 'mu'] }
  };
  const PLATTEN = ['osb', 'sperrholz', 'spanplatte'], DAEMMUNG = ['glaswolle', 'steinwolle', 'zellulose', 'holzfasermatte', 'hanf'];
  const WAHL = {   // Platz -> wählbare Stoffe, dazu immer „ohne“
    innen: ['gipskarton', 'profilholz'], platteInnen: PLATTEN, folie: ['dampfbremse'], gefach: DAEMMUNG,
    platteAussen: ['osb', 'holzfaserplatte', 'schalung', 'sperrholz', 'zementplatte'], fassade: ['holzluft', 'zementluft', 'holzdirekt', 'putz'], deckung: ['ziegel', 'blech', 'bitumen'], daemmung: ['eps'], bahn: ['bitumen']
  };
  const SONST = { boden: { innen: ['dielen'], platteInnen: [...PLATTEN, 'schalung'] }, platte: { innen: ['dielen'] }, decke: { platteAussen: [...PLATTEN, 'schalung'] } };   // andere Auswahl je Bauteil
  const wahl = (teil, platz) => (SONST[teil] && SONST[teil][platz]) || WAHL[platz], pflicht = (teil, platz) => teil === 'boden' && platz === 'platteInnen';   // ohne Platte trägt der Holzboden nichts
  const PLATZ = { innen: 'Raumseite', platteInnen: 'Platte innen', folie: 'Dampfbremse', gefach: 'Gefach', platteAussen: 'Platte außen', fassade: 'Fassade', deckung: 'Eindeckung', daemmung: 'Dämmung', bahn: 'Abdichtung' };
  const PLATZ_TEIL = { boden: { innen: 'Belag', platteInnen: 'Platte oben', platteAussen: 'Platte unten' }, platte: { innen: 'Belag', platteInnen: 'Platte' }, decke: { platteAussen: 'Platte oben' }, innenwand: { gefach: 'Dämmung' } }, platzName = (teil, p) => (PLATZ_TEIL[teil] && PLATZ_TEIL[teil][p]) || PLATZ[p];
  const TEIL = { wand: 'Außenwand', dach: 'Dach', decke: 'Decke', boden: 'Holzboden', platte: 'Fußboden auf der Bodenplatte', innenwand: 'Innenwände' };
  const RICHTUNG = { dach: 'von innen nach außen', wand: 'von innen nach außen', decke: 'von unten nach oben', boden: 'von oben nach unten', platte: 'von oben nach unten' };

  /* ---------- Startwerte ----------
     Unbeheizt gedachte Gebäude bleiben ungedämmt. Ohne Gebäudeart gilt der gedämmte Aufbau. */
  const KALT = ['garten', 'garage', 'stall'];
  function start(art, roofType) {
    const kalt = KALT.includes(art), flach = roofType === 'flach', o = 'ohne';
    const drin = kalt ? { innen: o, platteInnen: o, folie: o, gefach: o } : { innen: 'gipskarton', platteInnen: o, folie: 'dampfbremse', gefach: 'glaswolle' };
    return {
      wand: { ...drin, platteInnen: kalt ? o : 'osb', platteAussen: kalt ? 'osb' : 'holzfaserplatte', fassade: 'holzluft' },
      dach: { ...drin, platteAussen: kalt || flach ? 'schalung' : 'holzfaserplatte', deckung: flach ? 'bitumen' : 'ziegel' },
      decke: { innen: drin.innen, folie: o, gefach: o, platteAussen: o },
      boden: { innen: kalt ? o : 'dielen', platteInnen: 'osb', folie: o, gefach: drin.gefach, platteAussen: kalt ? o : 'holzfaserplatte' },
      platte: { innen: kalt ? o : 'dielen', platteInnen: kalt ? o : 'spanplatte', daemmung: kalt ? o : 'eps', bahn: kalt ? o : 'bitumen' },
      innenwand: { gefach: o }   // zwischen beheizten Räumen nicht nötig, deshalb nur auf Wunsch
    };
  }

  /* Welche eigenen Werte zu einem Stoff passen. Dämmung im Gefach hat keine eigene Dicke, deshalb Rohdichte statt kg/m² */
  const felder = m => m.folie ? ['sd'] : m.flach ? ['kg'] : m.daemm ? ['lam', 'rho'] : ['d', 'lam', ...(m.rho ? [] : ['kg'])];

  const fremde = model => Object.keys(TEIL).flatMap(t => schichten(model, t).filter(e => e.fremd).map(e => `Baustoff „${e.fremd}“ (${TEIL[t]}, ${platzName(t, e.platz)})`));   // Baustoffe einer Datei, die das Tool nicht kennt
  /* Wirksame Schichten von innen nach außen: eigene Wahl, sonst Startwert */
  function schichten(model, teil) {
    const R = model.rules, B = root.Engine.balkenOf(model), tief = { wand: R.extDepth, dach: R.rafterH, boden: B.bodenH, decke: B.deckeH, innenwand: R.intDepth }[teil], own = (model.aufbau && model.aufbau[teil]) || {}, s0 = start(model.bau ? model.bau.art : '', R.roofType)[teil];
    return Object.keys(s0).map(platz => {
      const w = own[platz], fest = pflicht(teil, platz), ok = w && ((w.stoff === 'ohne' && !fest) || wahl(teil, platz).includes(w.stoff)), stoff = ok ? w.stoff : s0[platz], m = STOFFE[stoff], v = {};
      const e = { platz, stoff, eigen: !!ok, start: s0[platz], fremd: w && !ok ? w.stoff : '', stumm: [] }; if (!m) return e;
      if (ok) for (const k of Object.keys(w)) if (felder(m).includes(k) && !(fest && k === 'd')) v[k] = w[k]; else if (k !== 'stoff') e.stumm.push(k);
      const val = p => p ? p[0] : null;
      Object.assign(e, { m, fest, d: m.daemm ? tief : fest ? B.deck : m.folie || m.flach ? null : v.d || m.d, lam: v.lam || val(m.lam), mu: val(m.mu), rho: v.rho || val(m.rho) });
      if (m.folie) { e.angenommen = v.sd === undefined; e.sd = e.angenommen ? m.sd : v.sd; e.mass = 0; }
      // Ein anderer Kennwert ist ein anderes Produkt: eigener Posten, eigener Preis. „basis“ trägt den gemeinsamen Preis, der ohne eigenen gilt
      const std = { lam: val(m.lam), sd: m.sd, kg: m.flach ? val(m.kg) : null, rho: val(m.rho) }, kenn = Object.keys(std).filter(k => v[k] !== undefined && v[k] !== std[k]);
      e.basis = stoff + (e.d ? '-' + e.d : ''); e.key = e.basis + kenn.map(k => `_${k}${v[k]}`).join(''); e.name = m.name + (kenn.length ? ` (${kenn.map(k => ({ lam: 'λ ', sd: 'sd ' }[k] || '') + v[k].toLocaleString('de-DE', { maximumFractionDigits: 6 }) + { lam: '', sd: ' m', kg: ' kg/m²', rho: ' kg/m³' }[k]).join(', ')})` : '');
      if (v.kg !== undefined) { e.mass = v.kg; e.kgEigen = true; } else if (m.flach) e.mass = val(m.kg); else if (!m.folie) e.mass = e.rho === null ? null : e.rho * e.d / 1000;
      return e;
    });
  }

  /* ---------- U-Wert ----------
     Verfahren mit oberem und unterem Grenzwert (EN ISO 6946). abschnitte: [{ f: Flächenanteil, R: [Widerstand je Schicht] }] */
  function uWert(abschnitte, rsi, rse) {
    const sum = a => a.reduce((x, y) => x + y, 0), n = abschnitte[0].R.length;
    const oben = 1 / sum(abschnitte.map(a => a.f / (rsi + sum(a.R) + rse)));
    let unten = rsi + rse; for (let j = 0; j < n; j++) unten += abschnitte.some(a => a.f && !a.R[j]) ? 0 : 1 / sum(abschnitte.map(a => a.f ? a.f / a.R[j] : 0));
    const RT = (oben + unten) / 2; return { oben, unten, RT, U: 1 / RT, rc: RT - rsi - rse, gueltig: oben / unten <= 1.5 };
  }

  /* ---------- Feuchte ----------
     Innen zählt der kleine µ-Wert, außen der große (ungünstige Annahme). Grenzen aus der Tabelle der nachweisfreien Bauteile.
     Deren erste Zeile (außen bis 0,1 m) ist in der Quelle unklar gedruckt, deshalb gilt hier bis 0,3 m durchgehend innen mindestens 2,0 m.
     Über 0,3 m verlangt die Quelle Vorfertigung oder geprüfte Luftdichtheit, deshalb steht dort immer „Nachweis nötig“. */
  const SD = { aussen: 0.3, innen: 2 };
  function feuchte(innen, aussen) {
    const sd = (list, k) => list.reduce((a, e) => a + (e.sd !== undefined ? e.sd : e.mu[k] * e.d / 1000), 0), known = list => list.filter(e => e.sd !== undefined || e.mu), miss = [...innen, ...aussen].filter(e => e.sd === undefined && !e.mu).map(e => e.m.name);
    const i = sd(known(innen), 0), a = sd(known(aussen), 1), out = { innen: i, aussen: a, fehlt: miss }, eps = 1e-9;
    if (a > SD.aussen + eps) out.stufe = 'nachweis'; else if (aussen.some(e => miss.includes(e.m.name))) out.stufe = 'offen';
    else if (i >= SD.innen - eps) out.stufe = 'passt'; else out.stufe = innen.some(e => miss.includes(e.m.name)) ? 'offen' : 'innen';
    return out;
  }

  /* Flächen eines Bauteils in m². Boden und Decke: Holzanteil aus dem Grundriss der Balken */
  function flaechen(D, teil) {
    if (teil === 'wand' || teil === 'dach' || teil === 'innenwand') return D.flaechen[teil];
    const im = p => D.slabRects.some(r => (p.box[0] + p.box[3]) / 2 > r[0] && (p.box[0] + p.box[3]) / 2 < r[2] && (p.box[1] + p.box[4]) / 2 > r[1] && (p.box[1] + p.box[4]) / 2 < r[3]), quer = l => l.filter(im).reduce((a, p) => a + (p.box[3] - p.box[0]) * (p.box[4] - p.box[1]), 0) / 1e6, A = D.q.living;
    if (teil === 'boden') return D.boden && { innen: A, aussen: D.q.slabArea, gefach: D.q.slabArea, holz: quer(D.boden.holz) };
    return { innen: A, aussen: A, gefach: A, holz: teil === 'decke' && D.decke ? quer(D.decke.holz) : 0 };
  }

  /* Innenwände: nur die Dämmung ist wählbar. Die Beplankung folgt der Raumseite der Außenwand und zählt im Gewicht beidseitig mit. Kein U-Wert, sie trennen beheizte Räume */
  function innenwaende(model, D) {
    const teil = 'innenwand', F = flaechen(D, teil), waende = D.walls.filter(w => w.cls !== 'ext'); if (!waende.length) return { teil, leer: '' }; if (!(F.gefach > 0)) return { teil, leer: `Nicht berechenbar: ${waende.every(w => w.pieces.length) ? 'Die Öffnungen nehmen die ganze Wand ein' : waende.some(w => w.pieces.length) ? 'Die Innenwände sind zu kurz für ein Ständerwerk oder ganz von Öffnungen eingenommen' : 'Die Innenwände sind zu kurz für ein Ständerwerk'}.` };
    const list = schichten(model, teil), e = list[0], bekl = schichten(model, 'wand').find(q => q.platz === 'innen'), f = Math.min(1, F.holz / F.gefach), hinweise = [], fehlt = [], sag = (text, stufe = 'info') => hinweise.push({ text, stufe });
    if (e.fremd) sag(`${platzName(teil, e.platz)}: Der Baustoff „${e.fremd}“ aus der Datei ist unbekannt, gerechnet wird mit dem Startwert`, 'warn'); else if (e.stumm.length) sag(`${platzName(teil, e.platz)}: Angaben aus der Datei, die nicht zu ${e.m ? e.m.name : 'dieser Schicht'} passen, zählen nicht (${e.stumm.join(', ')})`, 'warn');
    if (e.m) { e.flaeche = F.gefach * (1 - f); if (e.mass === null) fehlt.push(e.m.name); else e.kg = e.mass * e.flaeche; } else sag(UNGEDAEMMT);
    let platten = 0; if (bekl.m) { if (bekl.mass === null) fehlt.push(bekl.m.name); else platten = bekl.mass * D.flaechen.wand.innenwand; sag(`Beide Seiten sind mit ${bekl.m.name} bekleidet wie die Raumseite der Außenwand${bekl.mass === null ? '' : `, das sind ${Math.round(platten).toLocaleString('de-DE')} kg im Gewicht`}`); } else sag('Die Innenwände haben keine Bekleidung, sie folgen der Raumseite der Außenwand');
    if (fehlt.length) sag(`Ohne Gewicht: ${fehlt.join(', ')}. Die Summe ist deshalb zu klein`, 'warn');
    const gewicht = { holz: waende.flatMap(w => w.pieces).reduce((a, p) => a + p.sec[0] * p.sec[1] * p.len / 1e9, 0) * holz.rho[0], schichten: (e.kg || 0) + platten, fehlt }; gewicht.summe = gewicht.holz + gewicht.schichten;
    return { teil, liste: list, f, U: null, gueltig: true, feuchte: null, gewicht, flaechen: F, hinweise };
  }
  const UNGEDAEMMT = 'Die Innenwände sind ungedämmt gerechnet';
  const RAUMLOS = 'Es gibt noch keinen geschlossenen Raum';
  /* ---------- Alles für ein Bauteil ---------- */
  function rechne(model, D, teil) {
    if (teil === 'innenwand') return innenwaende(model, D);
    const F = flaechen(D, teil); if (teil === 'boden' && !D.boden) return { teil, leer: root.Engine.balkenOf(model).hatBoden && !D.rooms.length ? RAUMLOS + '.' : '' }; if (teil === 'decke' && !D.decke) return { teil, leer: root.Engine.balkenOf(model).hatDecke ? RAUMLOS + '.' : '' }; if (teil === 'platte' && (D.boden || !D.fundament.platte.length)) return { teil, leer: '' };
    if (!F || !(F.gefach > 0)) { if (teil === 'dach' && model.rules.roofType === 'none') return { teil, leer: 'Es ist kein Dach gewählt.' }; if (!D.rooms.length) return { teil, leer: RAUMLOS + '.' }; if (teil === 'dach') return { teil, leer: 'Das Dach ist ausgelassen, weil der Grundriss nicht rechteckig ist.' }; }
    if (teil === 'decke' && !D.decke.holz.length) return { teil, leer: 'Zwischen die Wände passt kein Deckenbalken. Prüf Balkenbreite und Raumbreite.' };
    const R = model.rules, dach = teil === 'dach', wand = teil === 'wand', aufPlatte = teil === 'platte', B = root.Engine.balkenOf(model), list = schichten(model, teil), da = list.filter(e => e.m), at = p => list.find(e => e.platz === p), i0 = aufPlatte ? list.length : list.findIndex(e => e.platz === 'gefach');
    const [tief, maß] = { wand: [R.extDepth, 'Wandtiefe'], dach: [R.rafterH, 'Sparrenhöhe'], boden: [B.bodenH, 'Balkenhöhe'], decke: [B.deckeH, 'Balkenhöhe'], platte: [1, ''] }[teil]; if (!(tief > 0 && F.gefach > 0 && (F.holz > 0 || aufPlatte) && F.innen > 0)) return { teil, leer: `Nicht berechenbar: ${maß}, Holzbreite oder Innenmaße ergeben keine Fläche. Prüf die Regeln.` };
    const f = Math.min(1, F.holz / (dach ? F.deck : F.gefach)), aussenF = dach ? F.deck : F.aussen, hinweise = [], fehlt = [], sag = (text, stufe = 'info') => hinweise.push({ text, stufe });
    for (const e of list) if (e.fremd) sag(`${platzName(teil, e.platz)}: Der Baustoff „${e.fremd}“ aus der Datei ist unbekannt, gerechnet wird mit dem Startwert`, 'warn'); else if (e.stumm.length) sag(`${platzName(teil, e.platz)}: Angaben aus der Datei, die nicht zu ${e.m ? e.m.name : 'dieser Schicht'} passen, zählen nicht (${e.stumm.join(', ')})`, 'warn');

    // Flächen und Gewicht
    for (const e of da) {
      const i = list.indexOf(e); e.flaeche = teil === 'boden' && e.platz === 'platteInnen' ? D.boden.flaeche : i < i0 ? F.innen : i > i0 ? aussenF : F.gefach * (1 - f);
      if (e.mass === null) fehlt.push(e.m.name); else e.kg = e.mass * e.flaeche;
    }
    const hoelzer = !wand ? D.pieces.filter(p => p.wall === { dach: 'Dach', boden: 'Boden', decke: 'Decke' }[teil]) : D.walls.filter(w => w.cls === 'ext').flatMap(w => w.pieces), kgHolz = hoelzer.reduce((a, p) => a + p.sec[0] * p.sec[1] * p.len / 1e9, 0) * holz.rho[0];
    const gewicht = { holz: kgHolz, schichten: da.reduce((a, e) => a + (e.kg || 0), 0), fehlt }; gewicht.summe = gewicht.holz + gewicht.schichten;

    // Schichten, die für Wärme und Feuchte zählen: alles innerhalb der Hinterlüftung
    const innen = da.filter(e => list.indexOf(e) < i0), rest = da.filter(e => list.indexOf(e) > i0), l = rest.findIndex(e => e.m.luft), aussen = l < 0 ? rest : rest.slice(0, l);
    const g = at('gefach') || {}, rsi = { wand: 0.13, dach: 0.10, decke: 0.10, boden: 0.17, platte: 0.17 }[teil], rse = teil === 'decke' ? rsi : l < 0 ? 0.04 : rsi,   // Decke zum unbeheizten Dachraum: beidseitig innen
      ruhe = teil === 'boden' ? (tief < 100 ? 0.21 : tief < 300 ? 0.22 : 0.23) : wand ? 0.18 : 0.16, RL = e => e.d / 1000 / e.lam;
    const ohneLam = [...innen, ...aussen, ...(g.m ? [g] : [])].filter(e => !e.m.folie && !e.lam), zaehlt = e => !e.m.folie && e.lam, fest = [...innen, ...aussen].filter(zaehlt).map(RL);
    let gefach = null;   // [Holz, Feld]; ein Gefach ohne Innenbekleidung ist offen und zählt nicht
    if (g.m) gefach = [tief / 1000 / holz.lam[0], RL(g)]; else if (innen.some(e => !e.m.folie) && aussen.length) {
      gefach = [tief / 1000 / holz.lam[0], ruhe]; sag(`Das leere Gefach ist als ruhende Luftschicht mit ${gefach[1].toLocaleString('de-DE')} m²K/W gerechnet`);
    }
    const gegenErde = aufPlatte || (teil === 'boden' && D.fundament.platte.length > 0), u = uWert(gefach ? [{ f, R: [...fest, gefach[0]] }, { f: 1 - f, R: [...fest, gefach[1]] }] : [{ f: 1, R: fest }], rsi, rse);
    if (gegenErde) { sag(`Zum Erdreich zeigt das Tool keinen U-Wert, denn er hängt auch von Grundfläche, Umfang und Boden ab. Die Schichten${aufPlatte ? '' : ' und Balken'} allein haben R = ${(u.rc).toLocaleString('de-DE', { maximumFractionDigits: 2 })} m²K/W`); u.U = null; u.gueltig = true; }
    if (!u.gueltig) sag('Holz und Gefach unterscheiden sich hier so stark, dass das vereinfachte Verfahren nicht mehr gilt. Der U-Wert ist nur ein Anhalt', 'warn');
    if (ohneLam.length) sag(`Ohne λ und deshalb im U-Wert weggelassen: ${ohneLam.map(e => e.m.name).join(', ')}`);
    if (fehlt.length) sag(`Ohne Gewicht: ${fehlt.join(', ')}. Die Summe ist deshalb zu klein`, 'warn');

    // Hinweise zu Feuchte und Wetterschutz
    let fe = null; const z = v => (Math.round(v * 100) / 100).toLocaleString('de-DE');
    if (!wand && !dach) {
      if (list.some(e => e.m && (e.m.daemm || e.stoff === 'eps'))) sag(`Feuchte nicht beurteilt: Die hinterlegte Regel gilt nur für Außenwand und Dach${teil === 'boden' ? '. Ein Holzboden braucht trockene, belüftete Luft darunter' : ''}`, 'warn');
      if (teil === 'boden' && g.m && !at('platteAussen').m) sag('Unter der Dämmung fehlt eine Platte, die sie hält', 'warn');
      if (teil === 'boden' && !gegenErde) sag('Als Klima unter dem Boden ist Außenluft angenommen');
      if (teil === 'decke' && !g.m && D.flaechen.dach && schichten(model, 'dach').some(e => e.platz === 'gefach' && e.m)) sag('Die Dämmung liegt im Dach, die Decke bleibt ungedämmt');
      if (aufPlatte) { const h = da.reduce((a, e) => a + (e.d || 0), 0); if (h) sag(`Der Aufbau verringert die Raumhöhe um ${h.toLocaleString('de-DE')} mm. Schwellen und Türhöhen berücksichtigen ihn nicht`); }
    } else if (g.m) {
      fe = feuchte(innen, aussen); const werte = `sd innen ${z(fe.innen)} m, außen ${z(fe.aussen)} m`;
      if (fe.stufe === 'passt') sag(`Feuchte: ${werte}. Das liegt im Bereich, der nach der gelesenen Tabelle ohne Rechnung auskommt. Voraussetzung sind trockenes Holz und eine luftdichte Raumseite`, 'gut');
      if (at('folie').m && at('folie').angenommen) sag(`Für die Dampfbremse sind ${z(at('folie').sd)} m nur angenommen. Trag den sd-Wert deines Produkts ein, davon hängt das Ergebnis ab`, 'warn');
      if (fe.stufe === 'innen') sag(`Feuchte: ${werte}. Innen sollten es mindestens ${z(SD.innen)} m sein, sonst kann Tauwasser im Gefach entstehen. Dampfbremse einplanen`, 'warn');
      if (fe.stufe === 'nachweis') sag(`Feuchte: ${werte}. Außen über ${z(SD.aussen)} m braucht der Aufbau einen rechnerischen Nachweis durch eine Fachperson`, 'warn');
      if (fe.stufe === 'offen') sag(`Feuchte: nicht zu beurteilen, für ${[...new Set(fe.fehlt)].join(', ')} ist kein µ-Wert hinterlegt`, 'warn');
      if (!at('platteAussen').m && (l === 0 || !rest.length)) sag('Außen fehlt eine winddichte Schicht vor der Dämmung', 'warn');
    } else sag('Feuchte nicht beurteilt: Die hinterlegte Regel gilt nur für gedämmte Gefache');
    if (dach && R.roofType === 'flach' && l < 0 && (g.m || [...innen, ...aussen].some(e => e.lam && e.lam < 0.1))) sag('Gedämmtes Flachdach ohne Hinterlüftung: Diese Bauart ist besonders empfindlich gegen Feuchte', 'warn');
    if (wand && !at('fassade').m) sag(at('platteAussen').m ? `${at('platteAussen').m.name} ohne Fassade ist dem Wetter ausgesetzt` : 'Die Wand hat außen keine Bekleidung', 'warn');
    if (wand && at('fassade').stoff === 'putz' && at('platteAussen').stoff !== 'holzfaserplatte') sag('Putz braucht eine Putzträgerplatte, zum Beispiel aus Holzfaser', 'warn');
    if (dach && !at('deckung').m) sag('Das Dach hat keine Eindeckung', 'warn');
    if (dach && R.roofType === 'flach' && at('deckung').stoff === 'ziegel') sag('Dachziegel passen nicht auf ein Flachdach', 'warn');
    if (dach && at('deckung').stoff === 'bitumen' && !at('platteAussen').m) sag('Die Bitumenbahn braucht eine Schalung oder Platte darunter', 'warn');
    if (dach && F.giebel > 0) sag(`Wandflächen über dem Rähm (Giebel${R.roofType === 'pult' ? ' und hohe Seite' : ''}, rund ${z(F.giebel)} m²) sind nirgends enthalten`);
    if (wand && F.frei > 0.001) sag(`${z(F.frei)} m Außenwand grenzen an keinen Raum, ihre Schichten sind nicht enthalten`, 'warn');
    return { teil, liste: list, f, ...u, rsi, rse, feuchte: fe, gewicht, flaechen: F, hinweise };
  }

  /* Vergleich mit den Länderwerten: jede Zeile gilt nur für ihren Fall, ob er zutrifft, entscheidet der Nutzer.
     Rc (Niederlande) zählt ohne Übergangswiderstände und umgekehrt: größer ist besser. */
  function vergleich(erg, zeilen) {
    const k = erg.teil === 'boden' ? 'luft' : erg.teil; if (erg.U === null) return [];   // Holzboden: Boden über Außenluft
    return zeilen.filter(e => e[k] !== undefined).map(e => { const soll = e[k], ist = e.art === 'rc' ? erg.rc : erg.U; return { zeile: e, soll, ist, ok: soll === null ? null : e.art === 'rc' ? ist >= soll : ist <= soll }; });
  }

  /* ---------- Fundament: Tiefe und Mengen ----------
     Höhen: 0 ist hier die Oberkante Beton, das Gelände liegt um die Plattendicke darunter (ein Holzboden kommt obendrauf). Die Tiefe zählt ab Gelände bis Unterkante Beton.
     Streifen- und Einzelfundamente liegen unter der Bodenplatte; ohne Platte reichen sie bis zur Oberkante Beton. */
  const TIEFE0 = 800;   // Annahme ohne Quelle, gilt nur ohne Eingabe und ohne Landeswert
  function tiefe(model, zeilen) {
    const own = model.grund && model.grund.tiefe, z = Array.isArray(zeilen) ? zeilen : [];
    if (own) return { mm: own, von: 'eigen' }; return z.length ? { mm: Math.max(...z.map(e => e.bis)), von: 'land' } : { mm: TIEFE0, von: 'annahme' };
  }
  /* Rauminhalt der Vereinigung von Kisten [Rechteck, unten, oben] ohne die Kisten in minus, in m³. Überlappungen zählen dadurch nur einmal. */
  function inhalt(plus, minus = []) {
    const zs = [...new Set([...plus, ...minus].flatMap(k => [k[1], k[2]]))].sort((a, b) => a - b), in_ = (l, z) => l.filter(k => k[1] < z && k[2] > z).map(k => k[0]); let v = 0;
    for (let i = 0; i < zs.length - 1; i++) { const z = (zs[i] + zs[i + 1]) / 2, p = in_(plus, z); if (p.length) v += root.Engine.area(p, in_(minus, z)) * (zs[i + 1] - zs[i]); }
    return v / 1e9;
  }
  function gruendung(model, D, zeilen) {   // zeilen: Frosttiefen des Landes aus laender.js
    const F = D.fundament, g = F.masse, G = -model.rules.slab, t = tiefe(model, zeilen), tief = G - t.mm, platte = F.platte.map(r => [r, G, 0]);
    const unten = [...F.streifen, ...F.fuesse.map(f => f.rect)].map(r => [r, tief, G]), oben = [...F.steg, ...(F.platte.length ? [] : F.fuesse.map(f => f.rect))].map(r => [r, G, 0]);
    const beton = [...platte, ...unten, ...oben], kies = g.kies ? F.platte.map(r => [r, G - g.kies, G]) : [];
    const m = { beton: inhalt(beton), platte: inhalt(platte), kies: inhalt(kies, beton), aushub: inhalt([...unten, ...kies]) }; m.gruendung = m.beton - m.platte;
    const frost = F.art === 'platte' || !Array.isArray(zeilen) ? [] : zeilen.map(e => ({ zeile: e, ok: t.mm >= e.bis }));
    return { art: F.art, masse: { ...g, tiefe: t.mm }, von: t.von, ...m, frost, leer: !(F.platte.length || F.streifen.length || F.fuesse.length) };
  }

  /* ---------- Plattenplan ----------
     Jede Fläche wird in Reihen mit ganzen Platten belegt, Fugen liegen auf dem Raster der Hölzer dahinter. Öffnungen und Schrägen werden aus den
     Platten geschnitten, der Ausschnitt ist Verschnitt. Reste gehen in andere Teile derselben Platte. u läuft in der Fläche nach rechts, v nach oben. */
  function seiten(model, D) {
    const E = root.Engine, R = model.rules, H = R.height, out = [], rects = D.walls.map(E.wallRect), da = (plus, minus) => plus.length > 0 && E.area(plus, minus) > 1;
    const wand = (teil, plus, minus, raum) => {   // Wandflächen aus den Kanten des Grundrisses; raum: die Fläche ist der Raum, man sieht von innen darauf
      const runs = [];
      E.edges(plus, minus, (l, x, y, k) => runs.push({ ...k, int: raum && !D.walls.some((w, i) => { const c = rects[i]; return w.cls === 'ext' && x > c[0] && x < c[2] && y > c[1] && y < c[3]; }) }));
      runs.sort((p, q) => (p.o < q.o ? -1 : p.o > q.o ? 1 : 0) || p.c - q.c || p.dir - q.dir || p.int - q.int || p.s0 - q.s0);
      const list = []; for (const r of runs) { const l = list[list.length - 1]; if (l && l.o === r.o && Math.abs(l.c - r.c) < 0.2 && l.dir === r.dir && l.int === r.int && Math.abs(l.s1 - r.s0) < 0.2) l.s1 = r.s1; else list.push({ ...r }); }
      for (const f of list) {
        const len = f.s1 - f.s0, an = D.walls.filter(w => w.o === f.o && Math.abs(Math.abs(w.c - f.c) - w.depth / 2) < 0.3 && Math.min(w.a1, f.s1) - Math.max(w.a0, f.s0) > 0.1).sort((p, q) => Math.min(q.a1, f.s1) - Math.max(q.a0, f.s0) - Math.min(p.a1, f.s1) + Math.max(p.a0, f.s0));
        const n = f.dir * (raum ? -1 : 1), flip = (f.o === 'h' ? -1 : 1) * n > 0, um = s => flip ? f.s1 - s : s - f.s0, loch = [], raster = [];
        for (const w of an) for (const p of w.good) { const m = E.opPos(p), u = [um(Math.max(f.s0, m - p.w / 2)), um(Math.min(f.s1, m + p.w / 2))].sort((x, y) => x - y), z = p.kind === 'door' ? 0 : p.sill; if (u[1] - u[0] > 0.1) loch.push([u[0], z, u[1], z + p.h]); }
        if (an[0]) for (let s = an[0].a0 + Math.ceil((f.s0 - an[0].a0) / R.cc) * R.cc; s <= f.s1; s += R.cc) raster.push(um(s));
        const k = f.o === 'h' ? 0 : 1, q = 1 - k, holz = [...an.flatMap(w => w.pieces.filter(p => p.role === 'Sturz')), ...D.walls.flatMap(w => w.pieces).filter(p => p.role !== 'Sturz' && p.box[q] < f.c + 0.5 && p.box[q + 3] > f.c - 0.5)].map(p => { const s = [um(p.box[k]), um(p.box[k + 3])].sort((x, y) => x - y); return [s[0], p.box[2], s[1], p.box[5]]; });
        // holz: alles, was die Fläche berührt, an Ecken auch die Querwand. Ein Sturz zählt mit, obwohl er meist etwas zurückspringt
        out.push({ holz, teil: f.int ? 'innenwand' : teil, name: an.length ? an.map(w => w.id).join(', ') : 'Wandende', blick: 'von ' + (f.o === 'h' ? (n > 0 ? 'Süden' : 'Norden') : n > 0 ? 'Osten' : 'Westen') + ' gesehen', b: len, h: H, plus: [[0, 0, len, H]], minus: loch, raster: raster.sort((p, q) => p - q), steht: true, lage: { o: f.o, c: f.c, s0: f.s0, s1: f.s1, n, flip } });   // n: Seite, zu der die Fläche zeigt
      }
    };
    wand('wandAussen', D.slabRects, [], false); for (const r of D.rooms) wand('wandInnen', r.cells, rects, true);
    const flach = (teil, name, plus, minus, quer, raster, hoelzer) => {   // liegende Flächen; quer: die Platten liegen mit der langen Seite nach unten statt nach rechts
      if (!da(plus, minus)) return; const x0 = Math.min(...plus.map(r => r[0])), y0 = Math.min(...plus.map(r => r[1])), x1 = Math.max(...plus.map(r => r[2])), y1 = Math.max(...plus.map(r => r[3]));
      const um = quer ? r => [r[1] - y0, r[0] - x0, r[3] - y0, r[2] - x0] : r => [r[0] - x0, r[1] - y0, r[2] - x0, r[3] - y0];
      const holz = hoelzer && hoelzer.map(p => um([p.box[0], p.box[1], p.box[3], p.box[4]]));
      out.push({ holz, teil, name, blick: 'von oben gesehen, wie im Grundriss', b: quer ? y1 - y0 : x1 - x0, h: quer ? x1 - x0 : y1 - y0, plus: plus.map(um), minus: minus.map(um), raster: raster ? raster.map(v => v - (quer ? y0 : x0)).filter(v => v > 0).sort((p, q) => p - q) : null, versatz: true, quer });
    };
    const lang = l => Math.max(...l.map(r => r[3])) - Math.min(...l.map(r => r[1])) > Math.max(...l.map(r => r[2])) - Math.min(...l.map(r => r[0]));
    // Platten auf dem Holzboden liegen quer zu den Bodenbalken
    const laengs = D.boden ? D.boden.holz.filter(p => p.role === 'Bodenbalken').reduce((a, p) => a + (p.box[3] - p.box[0] > p.box[4] - p.box[1] ? 1 : -1) * p.len, 0) : 0, quer = laengs ? laengs > 0 : lang(D.slabRects);
    if (D.boden && D.slabRects.length) { flach('bodenOben', 'ganzer Boden', [...D.slabRects, ...rects], [], quer, null, D.boden.holz); flach('bodenUnten', 'ganzer Boden', D.slabRects, [], quer, null, D.boden.holz); }
    D.rooms.forEach((r, i) => {
      const name = 'Raum ' + (i + 1), holz = D.decke ? D.decke.holz.filter(p => r.cells.some(c => (p.box[0] + p.box[3]) / 2 > c[0] && (p.box[0] + p.box[3]) / 2 < c[2] && (p.box[1] + p.box[4]) / 2 > c[1] && (p.box[1] + p.box[4]) / 2 < c[3])) : [];
      if (!D.boden && D.fundament.platte.length) flach('fussboden', name, r.cells, rects, lang(r.cells), null);
      if (D.decke && D.decke.holz.length) { const h = holz[0], x = h && h.box[3] - h.box[0] >= h.box[4] - h.box[1]; flach('decke', name, r.cells, rects, h ? x : lang(r.cells), h ? holz.map(p => x ? (p.box[1] + p.box[4]) / 2 : (p.box[0] + p.box[3]) / 2) : null, holz); }
    });
    if (D.roofInfo) {   // Dachflächen in ihrer wahren Größe, v von der Traufe zum First
      const { type, L, S, th, alongX: X } = D.roofInfo.geo, ov = D.roofInfo.overhang, cos = Math.cos(th), [x0, y0] = D.foot;
      const achsen = (laengs, seite) => D.roofInfo.pieces.filter(p => /^(Sparren|Schifter|Dachbalken)$/.test(p.role)).map(p => { const lx = X ? 0 : 1, a = p.roof.c[lx] - (X ? x0 : y0), s = p.roof.c[1 - lx] - (X ? y0 : x0), d = Math.abs(p.roof.dir[lx]) > 0.5; return d ? { laengs: false, u: s, seite: a < L / 2 ? 0 : 1 } : { laengs: true, u: a, seite: s < S / 2 ? 0 : 1 }; }).filter(p => p.laengs === laengs && (seite === null || p.seite === seite)).map(p => p.u);
      for (const [teil, l, s, o, d] of [['dachAussen', L, S, ov, 0], ['dachInnen', L - 2 * R.extDepth, S - 2 * R.extDepth, 0, R.extDepth]]) {
        if (!(l > 0 && s > 0)) continue; const side = type === 'walm' ? o : 0, add = (name, b, h, poly, laengs, seite) => {   // seite 0 schaut nach Norden oder Westen, 1 nach Süden oder Osten
          const himmel = seite === null ? '' : (laengs ? X : !X) ? ['Norden', 'Süden'][seite] : ['Westen', 'Osten'][seite], flip = (himmel === 'Norden' || himmel === 'Osten') !== (teil === 'dachInnen');
          out.push({ teil, name: name + (himmel ? ' nach ' + himmel : ''), blick: seite === null ? 'von oben gesehen, links ist ' + (X ? 'Westen' : 'Norden') : teil === 'dachInnen' ? 'von innen gesehen' : 'von außen gesehen', auf: true, b, h, ...(poly ? { poly } : { plus: [[0, 0, b, h]], minus: [] }), raster: [...new Set(achsen(laengs, seite).map(v => v - d + side).map(v => Math.round((flip && seite !== null ? b - v : v) * 10) / 10))].filter(v => v > 0 && v < b).sort((p, q) => p - q), versatz: true });
        };
        if (type === 'pult' || type === 'flach') add('Dachfläche', l, (s + 2 * o) / cos, null, true, null);
        else if (type === 'sattel') for (const i of [0, 1]) add('Dachseite', l, (s / 2 + o) / cos, null, true, i);
        else { const h = s / 2 + o, trapez = b => [[0, 0], [b, 0], [b - h, h / cos], ...(b - 2 * h > 0.1 ? [[h, h / cos]] : [])]; for (const i of [0, 1]) add('Dachseite', l + 2 * o, h / cos, trapez(l + 2 * o), true, i); for (const i of [0, 1]) add('Walm', s + 2 * o, h / cos, trapez(s + 2 * o), false, i); }
      }
    }
    return out;
  }
  function teileIn(f, z) {   // Teile der Fläche f in der Zelle z = [u0, v0, u1, v1]; getrennte Stücke einzeln
    if (f.poly) {
      let p = f.poly; const cut = (k, w, s) => { const o = []; p.forEach((a, i) => { const b = p[(i + 1) % p.length], ia = s * (a[k] - w) >= -1e-9, ib = s * (b[k] - w) >= -1e-9; if (ia) o.push(a); if (ia !== ib) { const t = (w - a[k]) / (b[k] - a[k]); o.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]); } }); p = o; };
      cut(0, z[0], 1); cut(0, z[2], -1); cut(1, z[1], 1); cut(1, z[3], -1); if (p.length < 3) return [];
      const A = Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2, u = p.map(a => a[0]), v = p.map(a => a[1]); return A > 1 ? [{ box: [Math.min(...u), Math.min(...v), Math.max(...u), Math.max(...v)], A, poly: p }] : [];
    }
    // Kanten, die nur durch Rundung um bis zu 0,2 mm auseinanderliegen, zählen als eine: sonst trennt ein Spalt die Platte
    const linien = (a, b, l) => { const o = [a]; for (const v of l.filter(v => v > a + 0.2 && v < b - 0.2).sort((p, q) => p - q)) if (v - o[o.length - 1] > 0.2) o.push(v); o.push(b); return o; };
    const all = [...f.plus, ...f.minus], us = linien(z[0], z[2], all.flatMap(r => [r[0], r[2]])), vs = linien(z[1], z[3], all.flatMap(r => [r[1], r[3]]));
    const inn = (r, x, y) => x > r[0] && x < r[2] && y > r[1] && y < r[3], on = us.slice(1).map((u1, i) => vs.slice(1).map((v1, j) => { const x = (us[i] + u1) / 2, y = (vs[j] + v1) / 2; return f.plus.some(r => inn(r, x, y)) && !f.minus.some(r => inn(r, x, y)); })), out = [];
    for (let i = 0; i < on.length; i++) for (let j = 0; j < on[i].length; j++) if (on[i][j]) {
      const stack = [[i, j]], rects = []; on[i][j] = false;
      while (stack.length) { const [a, b] = stack.pop(); rects.push([us[a], vs[b], us[a + 1], vs[b + 1]]); for (const [c, d] of [[a - 1, b], [a + 1, b], [a, b - 1], [a, b + 1]]) if (on[c] && on[c][d]) { on[c][d] = false; stack.push([c, d]); } }
      out.push({ box: [Math.min(...rects.map(r => r[0])), Math.min(...rects.map(r => r[1])), Math.max(...rects.map(r => r[2])), Math.max(...rects.map(r => r[3]))], A: rects.reduce((s, r) => s + (r[2] - r[0]) * (r[3] - r[1]), 0), rects });
    }
    return out;
  }
  function form(f, t) {   // Form eines Teils auf der stehenden Platte: b von links, l von unten. Beim Drehen in die Lage der Fläche wird nichts gespiegelt
    const [u0, v0, u1, v1] = t.box, S = f.steht ? (u, v) => [u - u0, v - v0] : f.auf || f.quer ? (u, v) => [v1 - v, u - u0] : (u, v) => [v - v0, u - u0], r = v => Math.round(v * 10) / 10 + 0;
    const R = q => { const [a, b] = [S(q[0], q[1]), S(q[2], q[3])]; return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])].map(r); };
    if (t.poly) return { ecken: t.poly.map(p => S(...p).map(r)) };
    const aus = f.minus.map(q => [Math.max(q[0], u0), Math.max(q[1], v0), Math.min(q[2], u1), Math.min(q[3], v1)]).filter(q => q[2] - q[0] > 0.15 && q[3] - q[1] > 0.15), fehlt = (u1 - u0) * (v1 - v0) - t.A;
    return { aus: aus.map(R).sort((p, q) => p[0] - q[0] || p[1] - q[1]), genau: Math.abs(root.Engine.area(aus) - fehlt) < 200, teile: t.rects.map(R).sort((p, q) => p[0] - q[0] || p[1] - q[1]) };
  }
  const deckt = (l, a, b) => { let bis = a, offen = 0; for (const [p, q] of l.map(r => [Math.max(a, r[0]), Math.min(b, r[1])]).filter(r => r[1] > r[0]).sort((p, q) => p[0] - q[0])) { if (p > bis + 0.5) offen += p - bis; bis = Math.max(bis, q); } return offen + (b > bis + 0.5 ? b - bis : 0); };   // unbedeckte Länge von a bis b
  function achsen(f, v0, v1) {   // Balkenachsen einer Reihe im Holzboden: zuerst die, die über die ganze Reihe tragen
    const l = [...new Set(f.holz.filter(r => r[2] - r[0] < r[3] - r[1] && r[3] > v0 && r[1] < v1).map(r => (r[0] + r[2]) / 2))].sort((p, q) => p - q), offen = u => deckt(f.holz.filter(r => r[0] < u + 0.6 && r[2] > u - 0.6).map(r => [r[1], r[3]]), v0, v1);
    const ganz = l.filter(u => offen(u) < 20); return { ganz, alle: l };
  }
  function fugen(f, teile) {   // Fugen zwischen zwei Platten, hinter denen auf mehr als 20 mm kein Holz liegt. An Wänden alle, bei liegenden Platten nur die Stöße an den kurzen Enden
    if (!f.holz) return []; const R = teile.flatMap((t, i) => (t.rects || []).map(r => ({ i, r }))), out = new Map();
    for (const k of f.steht ? [0, 1] : [0]) { const ab = new Map(), an = new Map(); for (const b of R) { const m = Math.round(b.r[k]); if (!ab.has(m)) ab.set(m, []); ab.get(m).push(b); }   // nach Lage geordnet, sonst dauern große Häuser zu lang
      const holz = e => { if (!an.has(e)) an.set(e, f.holz.filter(r => r[k] < e + 0.6 && r[k + 2] > e - 0.6).map(r => [r[1 - k], r[3 - k]])); return an.get(e); };
    for (const a of R) for (const b of [-1, 0, 1].flatMap(d => ab.get(Math.round(a.r[k + 2]) + d) || [])) {
      if (a.i === b.i || Math.abs(a.r[k + 2] - b.r[k]) > 0.3) continue; const e = a.r[k + 2], q = 1 - k, von = Math.max(a.r[q], b.r[q]), bis = Math.min(a.r[q + 2], b.r[q + 2]); if (bis - von < 1) continue;
      const offen = deckt(holz(e), von, bis); if (offen > 20) { const key = k + '|' + Math.round(e); out.set(key, { waagerecht: k === 1, bei: e, offen: offen + (out.has(key) ? out.get(key).offen : 0) }); }
    } }
    return [...out.values()];
  }
  function strecken(f, v0, v1) {   // Stücke einer Reihe, in denen Boden liegt, und die Ränder des Bodens darin (bei L- und U-Form auch mitten in der Reihe)
    const r = teileIn(f, [0, v0, f.b, v1]).flatMap(t => t.rects), stuecke = [], an = (k, x) => r.filter(q => Math.abs(q[k] - x) < 0.05).map(q => q[1]).sort((p, q) => p - q).join();
    for (const [a, b] of r.map(q => [q[0], q[2]]).sort((p, q) => p[0] - q[0])) { const s = stuecke[stuecke.length - 1]; if (s && a < s[1] + 0.15) s[1] = Math.max(s[1], b); else stuecke.push([a, b]); }
    return { stuecke, raender: [...new Set(r.flatMap(q => [q[0], q[2]]))].filter(x => an(0, x) !== an(2, x)) };
  }
  const stoesse = teile => { const r = teile.flatMap((t, i) => (t.rects || []).map(q => ({ i, q }))); return [...new Set(r.filter(a => r.some(b => a.i !== b.i && Math.abs(a.q[2] - b.q[0]) < 0.3 && Math.min(a.q[3], b.q[3]) - Math.max(a.q[1], b.q[1]) > 1)).map(a => Math.round(a.q[2])))]; };   // wo in einer Reihe wirklich zwei Platten aneinanderliegen
  function belegen(f, W, H) {   // Fläche in Platten W × H teilen; b und l eines Teils zählen in Plattenbreite und Plattenlänge
    const A = f.steht ? W : H, B = f.steht ? H : W, teile = []; let frei = 0, kreuz = 0, vor = []; const boden = !!f.holz && !f.steht && !f.raster;
    for (let v = 0, n = 0; v < f.h - 0.15; v += B, n++) { const start = teile.length, { stuecke, raender } = boden ? strecken(f, v, Math.min(v + B, f.h)) : { stuecke: [[0, f.b]] }; let tragend = null; for (const [von, ende] of stuecke) for (let u = von, first = true; u < ende - 0.15; first = false) {
      const max = first && f.versatz && n % 2 && !(boden && ende - u <= A + 0.1) ? A / 2 : A; let e = Math.min(u + max, ende);
      if (e < ende - 0.15 && boden) {   // Holzboden: erst ein Balken, der die ganze Reihe trägt, dann kein Streifen unter 150 mm am Rand, dann Abstand zur Fuge der Reihe davor, dann die längste Platte
        const { ganz, alle } = tragend || (tragend = achsen(f, v, Math.min(v + B, f.h))), nah = l => l.filter(x => x > u + A / 5 && x <= u + A + 0.1), breit = l => l.filter(x => raender.every(y => Math.abs(x - y) < 0.2 || Math.abs(x - y) >= 150)), frisch = l => l.filter(x => !vor.some(y => Math.abs(x - y) < 200)), kurz = l => l.filter(x => x <= e + 0.1).pop() || l[0], wahl = l => kurz(frisch(breit(l))) || kurz(breit(l)) || kurz(frisch(l)) || kurz(l);
        e = wahl(nah(ganz)) || wahl(nah(alle)) || e;
      }
      if (e < ende - 0.15 && f.raster) { const r = f.raster.filter(x => x > u + 1 && x <= e + 0.1).pop() || (max < A && f.raster.filter(x => x > u + 1 && x <= u + A + 0.1)[0]); if (r) e = r; else if (f.raster.length) frei++; }
      for (const t of teileIn(f, [u, v, e, Math.min(v + B, f.h)])) { const x = Math.min(A, t.box[2] - t.box[0]), y = Math.min(B, t.box[3] - t.box[1]); teile.push({ ...t, flaeche: f, b: f.steht ? x : y, l: f.steht ? y : x, form: form(f, t) }); }
      u = e;
    } if (boden) { const s = stoesse(teile.slice(start)); kreuz += s.filter(x => vor.some(y => Math.abs(x - y) < 200)).length; vor = s; } }
    return { teile, frei, kreuz };
  }
  function zuschneiden(teile, W, H, kerf) {   // Teile auf Platten verteilen: große zuerst, jedes in den Rest, in dem am wenigsten übrig bleibt; geschnitten wird immer durch
    const platten = [], frei = [], leg = (r, t) => {
      platten[r.n].push({ t, x: r.x, y: r.y }); const w = r.w - t.b - kerf, h = r.h - t.l - kerf, quer = w * r.h < r.w * h;   // der größere Rest bleibt am Stück
      if (w > 1) frei.push({ n: r.n, x: r.x + t.b + kerf, y: r.y, w, h: quer ? t.l : r.h }); if (h > 1) frei.push({ n: r.n, x: r.x, y: r.y + t.l + kerf, w: quer ? r.w : t.b, h });
    };
    for (const t of [...teile].sort((p, q) => q.l * q.b - p.l * p.b || q.l - p.l)) {
      let best = -1, rest = Infinity; frei.forEach((r, i) => { if (t.b <= r.w + 0.05 && t.l <= r.h + 0.05) { const s = Math.min(r.w - t.b, r.h - t.l); if (s < rest) { rest = s; best = i; } } });
      if (best < 0) { platten.push([]); leg({ n: platten.length - 1, x: 0, y: 0, w: W, h: H }, t); } else leg(frei.splice(best, 1)[0], t);
    }
    return platten;
  }
  const ORTE = { wandAussen: ['wand', ['platteAussen', 'fassade'], 'Außenwand außen'], wandInnen: ['wand', ['innen', 'platteInnen'], 'Außenwand innen'], innenwand: ['wand', ['innen'], 'Innenwände, beide Seiten'], dachAussen: ['dach', ['platteAussen'], 'Dach außen'], dachInnen: ['dach', ['innen', 'platteInnen'], 'Dach innen'],
    decke: ['decke', ['innen', 'platteAussen'], 'Decke'], bodenOben: ['boden', ['platteInnen'], 'Holzboden oben'], bodenUnten: ['boden', ['platteAussen'], 'Holzboden unten'], fussboden: ['platte', ['platteInnen'], 'Fußboden'] };
  function plattenplan(model, D) {
    const R = model.rules, W = R.panelW, H = R.panelH, gruppen = new Map(), lagen = {}, hinweise = [], stumm = [], quer = [], ueber = []; if (!(W > 0 && H > 0)) return { gruppen: [], hinweise: ['Das Plattenformat ist ungültig, deshalb gibt es keinen Plattenplan. Prüf Plattenbreite und Plattenlänge in der Seitenleiste'], W, H };
    for (const f of seiten(model, D)) {
      const [teil, plaetze, ort] = ORTE[f.teil], list = lagen[teil] || (lagen[teil] = schichten(model, teil)); let bel = null;
      for (const p of plaetze) {
        const e = list.find(x => x.platz === p); if (!e.m || !e.m.platte) continue; if (!bel) { bel = belegen(f, W, H); const wo = f.steht ? `${f.name} ${f.teil === 'wandAussen' ? 'außen' : 'innen'}` : f.teil === 'decke' ? `Decke ${f.name}` : ort; if (bel.kreuz) ueber.push(`${wo}: ${bel.kreuz}`); const offen = fugen(f, bel.teile), w = offen.filter(q => q.waagerecht).map(q => q.bei); if (w.length) quer.push(w); for (const q of offen) if (!q.waagerecht) stumm.push(`${wo} bei ${Math.round(q.bei).toLocaleString('de-DE')} mm`); } const key = e.key, name = plaetze.length > 1 ? `${ort}, ${platzName(teil, p)}` : ort;
        if (!gruppen.has(key)) gruppen.set(key, { key, basis: e.basis, stoff: e.stoff, name: e.name, d: e.d, teile: [], orte: new Map(), frei: 0 }); const g = gruppen.get(key), o = g.orte.get(name) || { name, netto: 0, n: 0, flaechen: [] };
        const teile = bel.teile.map(t => ({ ...t })); g.orte.set(name, o); o.flaechen.push({ f, teile, platz: p }); o.n += teile.length; o.netto += teile.reduce((a, t) => a + t.A, 0) / 1e6; g.teile.push(...teile); if (!f.holz) g.frei += bel.frei;
      }
    }
    const list = [...gruppen.values()].map((g, i) => {
      const art = new Map(), rund = v => Math.round(v * 10) / 10; g.zeichen = String.fromCharCode(65 + i % 26) + (i > 25 ? Math.floor(i / 26) : '');
      for (const t of g.teile) { t.voll = t.A > t.b * t.l - 100; const k = [rund(t.b), rund(t.l), t.voll ? 'r' : (t.form.ecken || t.form.teile).map(p => p.map(Math.round)).sort().join('/')].join('x'); if (!art.has(k)) art.set(k, { b: rund(t.b), l: rund(t.l), voll: t.voll, form: t.form, n: 0, teile: [] }); const a = art.get(k); a.n++; a.teile.push(t); }
      const pos = [...art.values()].sort((p, q) => q.b * q.l - p.b * p.l || q.l - p.l || q.voll - p.voll); pos.forEach((p, k) => { p.pos = g.zeichen + (k + 1); p.teile.forEach(t => { t.pos = p.pos; }); });
      const platten = zuschneiden(g.teile, W, H, R.kerf), netto = g.teile.reduce((a, t) => a + t.A, 0) / 1e6, brutto = platten.length * W * H / 1e6;
      return { ...g, orte: [...g.orte.values()], pos, platten, stueck: platten.length, netto, brutto, verschnitt: brutto - netto };
    });
    const mm = v => v.toLocaleString('de-DE', { maximumFractionDigits: 1 }), wand = list.some(g => g.orte.some(o => o.flaechen.some(q => q.f.steht))), rest = R.height % H;
    if (wand && R.height > H + 0.5 && rest > 0.5 && rest < 400) hinweise.push(`Die Wand ist ${mm(R.height)} mm hoch, die Platte ${mm(H)} mm lang: Oben bleibt ein Streifen von ${mm(rest)} mm. Längere Platten sparen ihn`);
    if (quer.length) hinweise.push(`An ${quer.length === 1 ? 'einer Wandfläche' : quer.length + ' Wandflächen'} liegt hinter der waagerechten Fuge in ${[...new Set(quer.flat())].sort((a, b) => a - b).map(mm).join(' und ')} mm Höhe kein durchgehendes Holz. Dort Riegel ergänzen`);
    if (ueber.length) hinweise.push(`Stöße, die nicht gegen die Nachbarreihe versetzt sind, weil dort kein anderer Balken trägt: ${ueber.join('; ')}`);
    if (stumm.length) hinweise.push(`Kein Holz oder nur auf einem Teil der Länge hinter ${stumm.length === 1 ? 'einer Fuge' : stumm.length + ' Fugen'}, gemessen ab dem linken Rand der Zeichnung: ${stumm.slice(0, 8).join('; ')}${stumm.length > 8 ? ' und weitere' : ''}. Dort ein Holz ergänzen`);
    const ohne = list.reduce((a, g) => a + g.frei, 0); if (ohne) hinweise.push(`${ohne === 1 ? 'Eine Fuge liegt' : ohne + ' Fugen liegen'} nicht auf einem Holz, weil der Abstand der Hölzer größer ist als die Platte`);
    return { gruppen: list, hinweise, W, H };
  }

  /* Wandplatten als Quader für die 3D-Ansicht, jede Schicht vor der vorigen */
  function tafeln(model, plan) {
    const list = schichten(model, 'wand'), i0 = list.findIndex(e => e.platz === 'gefach'), out = [];
    for (const g of plan.gruppen) for (const o of g.orte) for (const { f, teile, platz } of o.flaechen) {
      if (!f.lage) continue; const l = f.lage, i = list.findIndex(e => e.platz === platz), davor = f.teil === 'innenwand' ? 0 : list.slice(Math.min(i, i0) + 1, Math.max(i, i0)).reduce((a, e) => a + (e.d || 0), 0);
      const q = [l.c + l.n * davor, l.c + l.n * (davor + g.d)].sort((a, b) => a - b);
      for (const t of teile) for (const r of t.rects) { const s = (l.flip ? [l.s1 - r[2], l.s1 - r[0]] : [l.s0 + r[0], l.s0 + r[2]]); out.push({ stoff: g.stoff, box: l.o === 'h' ? [s[0], q[0], r[1], s[1], q[1], r[3]] : [q[0], s[0], r[1], q[1], s[1], r[3]] }); }
    }
    return out;
  }
  /* Was in Mengen, Kosten und Listen fehlt, obwohl es gewählt ist, mit Grund. Anzeige und alle drei CSV nennen es */
  function luecken(model, D) {
    if (!D.walls.length && !D.pieces.length) return []; const R = model.rules, B = root.Engine.balkenOf(model), out = [], raumlos = !D.rooms.length, was = { wand: 'Platten, Dämmung und Fassade', dach: 'Dachhölzer und Schichten', decke: 'Balken und Schichten', boden: 'Bodenbalken und Schichten', platte: 'Beton der Bodenplatte und Schichten darauf', innenwand: 'Flächen' };
    for (const teil of ['wand', 'dach', 'decke', 'boden', 'platte', 'innenwand']) {
      if ((teil === 'dach' && R.roofType === 'none') || (teil === 'wand' && !D.walls.length)) continue; const r = rechne(model, D, teil), platteFehlt = teil === 'platte' && raumlos && !B.hatBoden && D.fundament.art !== 'punkt';
      if (r.leer || platteFehlt) { out.push(`${TEIL[teil]}: ${was[teil]} fehlen hier${teil === 'boden' && raumlos && D.walls.length ? ', gezählt sind nur die Balken unter den Wänden' : ''}. ${(r.leer || RAUMLOS).replace(/\.$/, '')}`); continue; } if (r.leer === '') continue;
      if (teil === 'wand' && r.flaechen.frei > 0.001) out.push(`Außenwand: ${r.flaechen.frei.toLocaleString('de-DE', { maximumFractionDigits: 1 })} m grenzen an keinen Raum, deren Platten, Dämmung und Fassade fehlen hier. Dach, Decke und Boden gibt es nur bei geschlossenen Räumen`);
      for (const e of r.liste) if (e.fremd) out.push(`${TEIL[teil]}, ${platzName(teil, e.platz)}: Der Baustoff „${e.fremd}“ aus der Datei ist unbekannt, gezählt ist der Startwert ${e.m ? e.m.name : 'ohne'}`);
    }
    if (raumlos && B.hatBoden && D.fundament.art === 'platte') out.push(`Bodenplatte: Beton und Kies fehlen hier. ${RAUMLOS}`);   // trägt hier den Holzboden
    if (!(R.panelW > 0 && R.panelH > 0)) out.push('Das Plattenformat ist ungültig, deshalb fehlen alle Platten');
    return out;
  }
  /* Einkauf: Platten aus dem Plattenplan, alle anderen Schichten nach Fläche mit Zuschlag, Holz nach gekauften Stangen.
     Preise sind immer eigene Eingaben; ein Posten ohne Preis zählt nicht zur Summe und wird genannt. */
  function bedarf(model, D, zeilen, plan = plattenplan(model, D)) {
    const R = model.rules, preise = model.preise || {}, mm = v => v.toLocaleString('de-DE', { maximumFractionDigits: 1 }), posten = [], nach = new Map();
    if (D.buy.vol > 0) posten.push({ key: 'holz', name: 'Bauholz, ganze Stangen', orte: [], netto: null, menge: D.buy.vol, einheit: 'm³' });
    for (const g of plan.gruppen) posten.push({ key: g.key, basis: g.basis, zeichen: g.zeichen, name: `${g.name}, ${mm(g.d)} mm`, d: g.d, orte: g.orte.map(o => ({ name: o.name, netto: o.netto })), netto: g.netto, menge: g.brutto, stueck: g.stueck, einheit: 'm²' });
    const dazu = (e, ort, A) => {
      if (!(A > 0)) return; const key = e.key; if (!nach.has(key)) { const p = { key, basis: e.basis, name: e.name + (e.d ? `, ${mm(e.d)} mm` : ''), d: e.d, orte: [], netto: 0, menge: 0, einheit: 'm²' }; nach.set(key, p); posten.push(p); }
      const p = nach.get(key); p.orte.push({ name: ort, netto: A }); p.netto += A; p.menge = p.netto * (1 + R.sheetWaste / 100);
    };
    const notizen = [];   // gerechnet wie gewählt, aber leicht zu übersehen
    for (const teil of ['wand', 'innenwand', 'dach', 'decke', 'boden', 'platte']) {
      const r = rechne(model, D, teil); if (r.leer !== undefined) continue; if (teil === 'innenwand' && !r.liste[0].m) notizen.push(UNGEDAEMMT + '. Eine Dämmung wählst du im Reiter „Gebäude“');
      for (const e of r.liste) if (e.m && !e.m.platte) { dazu(e, `${TEIL[teil]}, ${platzName(teil, e.platz)}`, e.flaeche); if (teil === 'wand' && e.platz === 'innen') dazu(e, ORTE.innenwand[2], D.flaechen.wand.innenwand); }
    }
    const g = gruendung(model, D, zeilen), n = D.fundament.fuesse.length, je = (z, wort) => `${z} ${wort}${z === 1 ? '' : 'e'}`, raum = (key, name, menge, orte = []) => { if (menge > 1e-9) posten.push({ key, name, orte, netto: null, menge, einheit: 'm³' }); };
    raum('beton', 'Beton', g.beton, [...(g.platte > 1e-9 ? [{ name: `Bodenplatte, ${mm(R.slab)} mm`, netto: g.platte }] : []), ...(g.gruendung > 1e-9 ? [{ name: (g.art === 'punkt' ? je(n, 'Punktfundament') : 'Streifenfundament' + (n ? ' und ' + je(n, 'Einzelfundament') : '')) + `, ${mm(g.masse.tiefe)} mm tief`, netto: g.gruendung }] : [])]);
    raum('kies', 'Kies', g.kies); raum('aushub', 'Aushub, festes Volumen', g.aushub);
    const hat = k => k !== undefined && Object.prototype.hasOwnProperty.call(preise, k);
    for (const p of posten) { p.gemeinsam = p.key !== 'holz' && !hat(p.key) && hat(p.basis); const v = p.key === 'holz' ? (R.price > 0 ? R.price : null) : hat(p.key) ? preise[p.key] : p.gemeinsam ? preise[p.basis] : null; p.preis = v; p.kosten = v === null ? null : v * p.menge; }
    const geteilt = posten.filter(p => p.gemeinsam).map(p => p.name); if (geteilt.length) notizen.push(`Preis vom gleichen Baustoff in gleicher Dicke übernommen, nicht für diesen Kennwert eingetragen: ${geteilt.join('; ')}`);
    return { posten, summe: posten.reduce((a, p) => a + (p.kosten || 0), 0), ohne: posten.filter(p => p.preis === null).map(p => p.name), luecken: luecken(model, D), notizen };
  }
  root.Aufbau = { fremde, luecken, tafeln, bedarf, fugen, seiten, teileIn, belegen, zuschneiden, plattenplan, ORTE, GELESEN, QUELLEN, STOFFE, WAHL, PLATZ, TEIL, SD, RICHTUNG, wahl, pflicht, platzName, flaechen, TIEFE0, felder, tiefe, inhalt, gruendung, start, schichten, uWert, feuchte, rechne, vergleich };
})(typeof globalThis !== 'undefined' ? globalThis : this);
