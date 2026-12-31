/* Länderwerte: Wärmeschutz, Frosttiefe, übliche Holz- und Plattenmaße.
   Regel: Jeder Eintrag nennt Quelle, Adresse und Stand. Wurde keine verlässliche Quelle im Original gelesen,
   steht dort NICHT („nicht hinterlegt“), nie eine Schätzung. Alle Quellen zuletzt gelesen am GELESEN.
   u:     Wärmeschutz je Bauteil. art 'max' = Höchstwert U, 'ref' = Rechenwert eines Vergleichsgebäudes U (keine Grenze
          je Bauteil), 'rc' = Mindestwert Rc in m²K/W (größer ist besser, nicht mit U vergleichbar).
          wand/dach/boden/luft: Zahl, oder null = die Quelle stellt dafür keine Anforderung.
          boden = auf Erdreich, luft = Boden über Außenluft (zum Beispiel aufgeständerter Holzboden, oft strenger).
   offen: Fälle, für die im Land nichts hinterlegt ist, obwohl u andere Fälle nennt; '' = keine bekannt.
   frost: frostfreie Gründungstiefe in mm unter Gelände, von/bis.
   holz:  breite [mm] -> Höhen [mm]; hoehen null = die Quelle nennt nur die Breite.
   platte: formate [Breite, Länge] in mm, dicken in mm. */
(function (root) {
  'use strict';
  const NICHT = 'nicht hinterlegt', GELESEN = '31.12.2026';
  const ARTEN = {
    max: { name: 'Höchstwert', einheit: 'U in W/m²K' },
    ref: { name: 'Rechenwert des Vergleichsgebäudes, keine Grenze je Bauteil', einheit: 'U in W/m²K' },
    rc: { name: 'Mindestwert', einheit: 'Rc in m²K/W' }
  };
  const mit = (q, liste) => liste.map(e => ({ ...q, ...e, hinweis: [q.hinweis, e.hinweis].filter(Boolean).join(' ') }));

  const DE_A7 = { art: 'max', hinweis: 'Vereinfachter Nachweis nur über die Bauteile.', quelle: 'GModG § 104 mit § 36 und Anlage 7', url: 'https://www.gesetze-im-internet.de/geg/anlage_7.html', stand: 'GModG in der Fassung nach BGBl. 2026 I Nr. 226' };
  const AT = { art: 'max', quelle: 'OIB-Richtlinie 6, Punkt 4.5.1', url: 'https://www.oib.or.at/wp-content/uploads/oib-rl_6_september_2025.pdf', stand: 'Ausgabe September 2025', wand: 0.35, dach: 0.20, boden: 0.40, luft: 0.20 };
  const DK = { art: 'max', stand: 'BR18, geltende Fassung am 31.12.2026' };
  const PL = { art: 'max', quelle: 'Dz.U. 2026 poz. 1579, Anlage 7, Punkt 1.1', url: 'https://api.sejm.gov.pl/eli/acts/DU/2026/1579/text.pdf', stand: 'in Kraft seit 1.12.2026' };

  const WERTE = {
    DE: {
      u: [
        ...mit(DE_A7, [
          { fuer: 'Neubau bis 50 m² Nutzfläche, beheizt auf mindestens 19 °C', wand: 0.24, dach: 0.24, boden: 0.30, luft: 0.24 },
          { fuer: 'Neubau bis 50 m² Nutzfläche, kein Wohngebäude, beheizt auf 12 bis unter 19 °C', wand: 0.35, dach: 0.35, boden: null, luft: 0.35 }
        ]),
        { fuer: 'Neubau über 50 m² Nutzfläche, Wohngebäude', art: 'ref', wand: 0.28, dach: 0.20, boden: 0.35, luft: 0.28, quelle: 'GModG § 15, § 16 und Anlage 1', url: 'https://www.gesetze-im-internet.de/geg/anlage_1.html', stand: DE_A7.stand, hinweis: 'Geprüft wird das ganze Gebäude: Energiebedarf und Wärmeverlust der Hülle.' }
      ],
      offen: 'Garage, Werkstatt, Stall und andere Nichtwohngebäude über 50 m² Nutzfläche',
      frost: NICHT,
      holz: [{ fuer: 'KVH und MH-Fix, Fichte/Tanne, C24', querschnitte: { 60: [100, 120, 140, 160, 180, 200, 220, 240], 80: [120, 160, 180, 200, 220, 240], 100: [100, 160, 200, 240], 120: [120, 160, 200, 240], 140: [140] }, quelle: 'Holzbau Deutschland, Ausschreibung für Planer und Architekten, Tabelle 3', url: 'https://www.holzbau-deutschland.de/fileadmin/user_upload/eingebundene_Downloads/2017-11_Information_Ausschreibung_Holzsortimente.pdf', stand: 'Ausgabe November 2017', hinweis: '' }],
      platte: [{ fuer: 'OSB 3, stumpfe Kante', formate: [[1250, 2500], [1250, 2800], [1250, 3000]], dicken: [12, 15, 18], quelle: 'Sonae Arauco, Lieferprogramm AGEPAN System', url: 'https://www.sonaearauco.com/media/g4qhdcj3/agepan_system_lieferprogramm__technische_daten.pdf', stand: 'PDF vom 10.12.2021', hinweis: 'Angaben eines einzelnen Herstellers.' }]
    },
    AT: {
      u: mit(AT, [{ fuer: 'Neubau, Wohn- und Nichtwohngebäude, beheizt', hinweis: 'Zusätzlich gelten Grenzen für den Energiebedarf des ganzen Gebäudes. „Sonstige konditionierte Gebäude“ ab 16 °C müssen mindestens 24 % darunter bleiben. Über einer Garage: 0,30. Jedes Bundesland setzt die Ausgabe selbst in Kraft.' }]),
      offen: '',
      frost: NICHT, holz: NICHT, platte: NICHT
    },
    CH: {
      u: [{ fuer: 'Neubau im Kanton Zug, Einzelbauteilnachweis, gegen außen oder bis 2 m im Erdreich', art: 'max', wand: 0.17, dach: 0.17, boden: 0.17, luft: 0.17, quelle: 'Kanton Zug, Anhang 1: MuKEn 2014, Basismodul Teil B, Tabelle 1', url: 'https://bgs.zg.ch/api/de/versions/2527/annexes', stand: 'PDF vom 12.09.2024', hinweis: 'Gilt nur mit Nachweis der Wärmebrücken. Gegen unbeheizte Räume oder tiefer als 2 m im Erdreich: 0,25.' }],
      offen: 'alle anderen Kantone, jeder hat eigenes Recht',
      frost: NICHT, holz: NICHT, platte: NICHT
    },
    FR: {
      u: NICHT,
      offen: '',
      frost: [{ fuer: 'Größenordnung: gemäßigte Lage bis Gebirge', von: 500, bis: 900, quelle: 'Agence Qualité Construction, Mémo Chantier Fondations de maisons individuelles', url: 'https://qualiteconstruction.com/wp-content/uploads/2024/05/Memo-Chantier-Fondations-Maisons-Individuelles-AQC.pdf', stand: 'Dezember 2021', hinweis: 'Der genaue Wert hängt von Ort und Höhenlage ab (NF DTU 13.1).' }],
      holz: [{ fuer: 'Holz für Ständerwände (bois d’ossature), C24', querschnitte: { 45: null }, quelle: 'FNB, Fiche Produit Bois d’ossature', url: 'https://franceboisforet.fr/wp-content/uploads/2024/04/Fiches-Produit-4-Bois-Ossature_6-pages_2018.pdf', stand: 'Mai 2018', hinweis: 'Die Quelle nennt nur die Breite.' }],
      platte: NICHT
    },
    LU: {
      u: mit({ art: 'max', quelle: 'Règlement grand-ducal vom 9. Juni 2021, Anhang I, Kapitel 1.1', url: 'http://data.legilux.public.lu/file/eli-etat-leg-rgd-2021-06-09-a439-jo-fr-pdf.pdf', stand: 'Mémorial A 439 vom 9.6.2021, Werte ab 1.1.2023', hinweis: 'Gelesen in der Urfassung, spätere Änderungen des Anhangs sind nicht geprüft.' }, [
        { fuer: 'Neubau, Wohngebäude', wand: 0.28, dach: 0.22, boden: 0.36, luft: 0.28, hinweis: 'Flächenheizung im Bauteil: Werte mal 0,8. Zusätzlich gelten Grenzen für das ganze Gebäude.' },
        { fuer: 'Anbau an ein Wohngebäude bis 80 m² ohne Nachweis für das ganze Gebäude', wand: 0.13, dach: 0.11, boden: 0.17, luft: 0.13 }
      ]),
      offen: 'Garage, Werkstatt, Stall und andere Nichtwohngebäude',
      frost: NICHT, holz: NICHT, platte: NICHT
    },
    BE: {
      u: [{ fuer: 'Flandern: Neubau, beheizt', art: 'max', wand: 0.24, dach: 0.24, boden: 0.24, luft: 0.24, quelle: 'Vlaanderen, EPB-pedia, U-waarden', url: 'https://www.vlaanderen.be/epb-pedia/epb-plichtig-toepassing-en-eisen/epb-eisentabellen-per-aanvraagjaar/u-waarden-huidig', stand: 'für Bauanträge ab 1.1.2018', hinweis: 'Zusätzlich gelten Grenzen für das ganze Gebäude.' }],
      offen: 'Wallonien und Brüssel',
      frost: NICHT, holz: NICHT, platte: NICHT
    },
    NL: {
      u: [{ fuer: 'Neubau, beheizt, Mittelwert je Bauteilart', art: 'rc', wand: 4.7, dach: 6.3, boden: 3.7, luft: 6.3, quelle: 'Besluit bouwwerken leefomgeving, Art. 4.152 und Tabelle 4.148B', url: 'https://www.iplo.nl/publish/pages/245245/besluit-bouwwerken-leefomgeving-werkversie.pdf', stand: 'Arbeitsfassung vom 31.12.2026', hinweis: 'Jedes Teilstück braucht mindestens Rc 2,6. Für Gebäude mit geringem Energiebedarf gibt es Ausnahmen. Die Arbeitsfassung enthält auch Änderungen, die noch nicht beschlossen sind.' }],
      offen: '',
      frost: NICHT, holz: NICHT, platte: NICHT
    },
    DK: {
      u: mit(DK, [
        { fuer: 'Neubau, allgemeine Mindestanforderung', wand: 0.30, dach: 0.20, boden: 0.20, luft: 0.20, quelle: 'BR18 § 257, Anlage 2, Tabelle 1', url: 'https://bygningsreglementet.dk/bilag/b2/bilag_2/tabel_1', hinweis: 'Zusätzlich gelten Grenzen für das ganze Gebäude.' },
        { fuer: 'Anbau, beheizt über 15 °C', wand: 0.15, dach: 0.12, boden: 0.10, luft: 0.10, quelle: 'BR18 Anlage 2, Tabelle 2', url: 'https://bygningsreglementet.dk/bilag/b2/bilag_2/tabel_2' },
        { fuer: 'Anbau, beheizt auf 5 bis 15 °C', wand: 0.25, dach: 0.15, boden: 0.15, luft: 0.15, quelle: 'BR18 Anlage 2, Tabelle 2', url: 'https://bygningsreglementet.dk/bilag/b2/bilag_2/tabel_2' },
        { fuer: 'Ferienhaus (sommerhus)', wand: 0.25, dach: 0.15, boden: 0.15, luft: 0.15, quelle: 'BR18 Anlage 2, Tabelle 4', url: 'https://bygningsreglementet.dk/bilag/b2/bilag_2/tabel_4' }
      ]),
      offen: '',
      frost: mit({ quelle: 'BR18, Allgemeine Anleitung zu Konstruktionen (§ 340 bis § 357)', url: 'https://www.bygningsreglementet.dk/media/richix4d/generel_vejledning.pdf', stand: DK.stand, hinweis: 'Üblicher Wert, hängt vom Boden ab.' }, [
        { fuer: 'unter beheizten Gebäuden', von: 900, bis: 900 }, { fuer: 'unter frei stehenden Fundamenten', von: 1200, bis: 1200 }
      ]),
      holz: NICHT, platte: NICHT
    },
    PL: {
      u: mit(PL, [
        { fuer: 'alle Gebäude, beheizt auf mindestens 16 °C', wand: 0.20, dach: 0.15, boden: 0.30, luft: 0.15, hinweis: 'Über unbeheiztem Raum oder geschlossenem Kriechraum: 0,25.' },
        { fuer: 'alle Gebäude, beheizt auf 8 bis unter 16 °C', wand: 0.45, dach: 0.30, boden: 1.20, luft: 0.30, hinweis: 'Über unbeheiztem Raum oder geschlossenem Kriechraum: 0,30.' },
        { fuer: 'alle Gebäude, beheizt auf unter 8 °C', wand: 0.90, dach: 0.70, boden: 1.50, luft: 0.70, hinweis: 'Über unbeheiztem Raum oder geschlossenem Kriechraum: 1,00.' }
      ]),
      offen: '',
      frost: [{ fuer: 'je nach Zone I bis IV: 0,8 / 1,0 / 1,2 / 1,4 m', von: 800, bis: 1400, quelle: 'Inżynier Budownictwa, Przemarzanie gruntu a projektowanie fundamentów (nach PN-81/B-03020)', url: 'https://inzynierbudownictwa.pl/przemarzanie-gruntu-a-projektowanie-fundamentow/', stand: '21.07.2020', hinweis: 'Der Autor hält größere Tiefen für nötig: meist 1,3 m, im Westen teils 1,5 m. Fachartikel, nicht die Norm selbst.' }],
      holz: NICHT, platte: NICHT
    },
    CZ: {
      u: [{ fuer: 'Neubau, auf übliche Raumtemperatur beheizt', art: 'max', wand: 0.30, dach: 0.24, boden: 0.45, luft: 0.24, quelle: 'Šubrt, Vortrag zur ČSN 73 0540-2:2025, geforderte Werte UN,20', url: 'https://defektybudov.vstecb.cz/wp-content/uploads/2025/11/01-DefektyBudov_2025-Subrt-WEB.pdf', stand: 'November 2025', hinweis: 'Dach bis 60° Neigung, steiler 0,30. Boden über belüftetem Kriechraum 0,30. Für nur temperierte Räume gelten mildere Werte. Vortragsfolien, nicht die Norm selbst.' }],
      offen: '',
      frost: [{ fuer: 'üblicher Mindestwert', von: 800, bis: 800, quelle: 'ČVUT Prag, Lehrstuhl für Geotechnik, Vorlesung Flachgründungen', url: 'https://geotechnika.fsv.cvut.cz/wp-content/uploads/2025/02/MZA8.pdf', stand: 'PDF von Februar 2025', hinweis: 'Für zeitlich begrenzte Bauten mindestens 0,4 m, in sehr plastischem Ton mindestens 1,6 m. Vorlesungsfolien, nicht die Norm selbst.' }],
      holz: NICHT, platte: NICHT
    }
  };
  root.Laender = { NICHT, GELESEN, ARTEN, WERTE };
})(typeof globalThis !== 'undefined' ? globalThis : this);
