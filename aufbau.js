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
    gipskarton: { name: 'Gipskartonplatte', d: 12.5, lam: [0.25, 'rigips'], rho: [680, 'rigips'], mu: [[4, 10], 'rigips'] },
    profilholz: { name: 'Profilholz', d: 20, ...holz },
    dielen: { name: 'Holzdielen', d: 20, ...holz },
    eps: { name: 'EPS-Dämmplatte', d: 100, lam: [0.040, 'eps'], rho: [30, 'eps'], mu: [[20, 100], 'eps'] },
    osb: { name: 'OSB-Platte', d: 15, lam: [0.13, 'trd'], rho: [650, 'trd'], mu: [[30, 50], 'mu'] },
    sperrholz: { name: 'Nadelsperrholz', d: 15, lam: [0.13, 'trd'], rho: [5 * KN, 'ec1'], mu: null },
    spanplatte: { name: 'Spanplatte', d: 16, lam: [0.18, 'trd'], rho: [8 * KN, 'ec1'], mu: null },
    dampfbremse: { name: 'Dampfbremse', folie: true, sd: 2 },   // sd ist eine Annahme ohne Quelle und wird so angezeigt
    glaswolle: { name: 'Glaswolle', daemm: true, lam: [0.040, 'glaswolle'], rho: [40, 'glaswolle'], mu: [[1, 2], 'glaswolle'] },
    steinwolle: { name: 'Steinwolle', daemm: true, lam: [0.045, 'steinwolle'], rho: null, mu: [[1, 2], 'steinwolle'] },
    zellulose: { name: 'Zellulose', daemm: true, lam: [0.040, 'zellulose'], rho: [60, 'zellulose'], mu: [[1, 2], 'zellulose'] },
    holzfasermatte: { name: 'Holzfasermatte', daemm: true, lam: [0.052, 'holzfaser'], rho: [55, 'holzfaser'], mu: [[1, 3], 'holzfaser'] },
    hanf: { name: 'Hanfmatte', daemm: true, lam: [0.048, 'hanf'], rho: [90, 'hanf'], mu: [[1, 2], 'hanf'] },
    holzfaserplatte: { name: 'Holzfaserplatte', d: 40, lam: [0.052, 'holzfaser'], rho: [270, 'holzfaser'], mu: [[2, 5], 'holzfaser'] },
    zementplatte: { name: 'Zementgebundene Platte', d: 16, lam: [0.23, 'trd'], rho: [12 * KN, 'ec1'], mu: null },
    schalung: { name: 'Holzschalung', d: 24, ...holz },
    holzluft: { name: 'Holzfassade, hinterlüftet', d: 20, luft: true, ...holz },
    holzdirekt: { name: 'Holzfassade ohne Hinterlüftung', d: 20, ...holz },
    zementluft: { name: 'Zementplatten, hinterlüftet', d: 12, luft: true, lam: [0.23, 'trd'], rho: [12 * KN, 'ec1'], mu: null },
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
  const PLATZ_TEIL = { boden: { innen: 'Belag', platteInnen: 'Platte oben', platteAussen: 'Platte unten' }, platte: { innen: 'Belag', platteInnen: 'Platte' }, decke: { platteAussen: 'Platte oben' } }, platzName = (teil, p) => (PLATZ_TEIL[teil] && PLATZ_TEIL[teil][p]) || PLATZ[p];
  const TEIL = { wand: 'Außenwand', dach: 'Dach', decke: 'Decke', boden: 'Holzboden', platte: 'Fußboden auf der Bodenplatte' };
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
      platte: { innen: kalt ? o : 'dielen', platteInnen: kalt ? o : 'spanplatte', daemmung: kalt ? o : 'eps', bahn: kalt ? o : 'bitumen' }
    };
  }

  /* Welche eigenen Werte zu einem Stoff passen. Dämmung im Gefach hat keine eigene Dicke, deshalb Rohdichte statt kg/m² */
  const felder = m => m.folie ? ['sd'] : m.flach ? ['kg'] : m.daemm ? ['lam', 'rho'] : ['d', 'lam', ...(m.rho ? [] : ['kg'])];

  /* Wirksame Schichten von innen nach außen: eigene Wahl, sonst Startwert */
  function schichten(model, teil) {
    const R = model.rules, B = root.Engine.balkenOf(model), tief = { wand: R.extDepth, dach: R.rafterH, boden: B.bodenH, decke: B.deckeH }[teil], own = (model.aufbau && model.aufbau[teil]) || {}, s0 = start(model.bau ? model.bau.art : '', R.roofType)[teil];
    return Object.keys(s0).map(platz => {
      const w = own[platz], fest = pflicht(teil, platz), ok = w && ((w.stoff === 'ohne' && !fest) || wahl(teil, platz).includes(w.stoff)), stoff = ok ? w.stoff : s0[platz], m = STOFFE[stoff], v = {};
      const e = { platz, stoff, eigen: !!ok, start: s0[platz], fremd: w && !ok ? w.stoff : '', stumm: [] }; if (!m) return e;
      if (ok) for (const k of Object.keys(w)) if (felder(m).includes(k) && !(fest && k === 'd')) v[k] = w[k]; else if (k !== 'stoff') e.stumm.push(k);
      const val = p => p ? p[0] : null;
      Object.assign(e, { m, fest, d: m.daemm ? tief : fest ? B.deck : m.folie || m.flach ? null : v.d || m.d, lam: v.lam || val(m.lam), mu: val(m.mu), rho: v.rho || val(m.rho) });
      if (m.folie) { e.angenommen = v.sd === undefined; e.sd = e.angenommen ? m.sd : v.sd; e.mass = 0; }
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
    if (teil === 'wand' || teil === 'dach') return D.flaechen[teil];
    const im = p => D.slabRects.some(r => (p.box[0] + p.box[3]) / 2 > r[0] && (p.box[0] + p.box[3]) / 2 < r[2] && (p.box[1] + p.box[4]) / 2 > r[1] && (p.box[1] + p.box[4]) / 2 < r[3]), quer = l => l.filter(im).reduce((a, p) => a + (p.box[3] - p.box[0]) * (p.box[4] - p.box[1]), 0) / 1e6, A = D.q.living;
    if (teil === 'boden') return D.boden && { innen: A, aussen: D.q.slabArea, gefach: D.q.slabArea, holz: quer(D.boden.holz) };
    return { innen: A, aussen: A, gefach: A, holz: teil === 'decke' && D.decke ? quer(D.decke.holz) : 0 };
  }

  /* ---------- Alles für ein Bauteil ---------- */
  function rechne(model, D, teil) {
    const F = flaechen(D, teil); if (teil === 'boden' && !D.boden) return { teil, leer: '' }; if (teil === 'decke' && !D.decke) return { teil, leer: '' }; if (teil === 'platte' && (D.boden || !D.fundament.platte.length)) return { teil, leer: '' };
    if (!F || !(F.gefach > 0)) return { teil, leer: teil === 'dach' ? 'Es gibt keine Dachfläche: kein Dach gewählt oder der Grundriss ist nicht rechteckig.' : teil !== 'wand' ? 'Es gibt noch keinen Raum.' : 'Es gibt noch keine Außenwand um einen Raum.' };
    const R = model.rules, dach = teil === 'dach', wand = teil === 'wand', aufPlatte = teil === 'platte', B = root.Engine.balkenOf(model), list = schichten(model, teil), da = list.filter(e => e.m), at = p => list.find(e => e.platz === p), i0 = aufPlatte ? list.length : list.findIndex(e => e.platz === 'gefach');
    const [tief, maß] = { wand: [R.extDepth, 'Wandtiefe'], dach: [R.rafterH, 'Sparrenhöhe'], boden: [B.bodenH, 'Balkenhöhe'], decke: [B.deckeH, 'Balkenhöhe'], platte: [1, ''] }[teil]; if (!(tief > 0 && (F.holz > 0 || aufPlatte) && F.innen > 0)) return { teil, leer: `Nicht berechenbar: ${maß}, Holzbreite oder Innenmaße ergeben keine Fläche. Prüf die Regeln.` };
    const f = Math.min(1, F.holz / (dach ? F.deck : F.gefach)), aussenF = dach ? F.deck : F.aussen, hinweise = [], fehlt = [], sag = (text, stufe = 'info') => hinweise.push({ text, stufe });
    for (const e of list) if (e.fremd) sag(`${platzName(teil, e.platz)}: Der Baustoff „${e.fremd}“ aus der Datei ist unbekannt, gerechnet wird mit dem Startwert`, 'warn'); else if (e.stumm.length) sag(`${platzName(teil, e.platz)}: Angaben aus der Datei, die nicht zu ${e.m ? e.m.name : 'dieser Schicht'} passen, zählen nicht (${e.stumm.join(', ')})`, 'warn');

    // Flächen und Gewicht
    for (const e of da) {
      const i = list.indexOf(e); e.flaeche = i < i0 ? F.innen : i > i0 ? aussenF : F.gefach * (1 - f);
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

  root.Aufbau = { GELESEN, QUELLEN, STOFFE, WAHL, PLATZ, TEIL, SD, RICHTUNG, wahl, pflicht, platzName, flaechen, TIEFE0, felder, tiefe, inhalt, gruendung, start, schichten, uWert, feuchte, rechne, vergleich };
})(typeof globalThis !== 'undefined' ? globalThis : this);
