# Ständerwerk

Planer für Holzrahmenbau im Browser: Grundriss zeichnen, das Ständerwerk entsteht von selbst in 3D, dazu
Wandpläne, Schichten mit U-Wert, Fundament- und Plattenplan, Zuschnitt- und Einkaufsliste. Idee nach dem Tool „FRAME“ von Linus Ekenstam (X, 28.12.2026), eigener Code.

> [!CAUTION]
> # KEINE STATIK!
> **Dieses Tool enthält keinerlei statische Berechnungen.** Holzquerschnitte, Abstände, Stürze, Pfetten, Pfosten, das ganze
> Dach und alle Fundamente sind nur Annahmen für die Planung. **Alles muss vor dem Einkauf und vor dem Bauen von einer Fachperson geprüft werden**
> (Statik oder Zimmerei), auch wenn das Tool keinen Fehler meldet. U-Werte, Feuchte-Hinweise und Länderwerte sind Orientierung und kein Nachweis. Nutzung auf eigene Verantwortung.
>
> Ebenfalls nicht geprüft: Schnee- und Windlasten, Aussteifung, Verankerung, Fundament, Brand-, Wärme- und Feuchteschutz, Baugenehmigung.

## Starten
**Direkt im Browser: https://maddin777.github.io/Staenderwerk/**

Oder ohne Webseite: `Staenderwerk.html` herunterladen und doppelklicken, mehr braucht es nicht: keine Installation, kein Konto. Am besten am Computer in
Chrome, Edge oder Firefox. Entwürfe bleiben im eigenen Browser. Nur die 3D-Ansicht braucht Internet (lädt three.js 0.170 von jsDelivr).

Entwürfe tauschen: „Speichern“ legt eine JSON-Datei ab, die andere mit „Öffnen“ laden können.

## Bedienung
- **Raum (R)** aufziehen oder zwei Ecken klicken, **Wand (W)**, **Fenster (F)**, **Tür (T)**, **Pfette (P)**, **Pfosten (O)**, **Messen (M)**, **Auswahl (V)**.
- Ausgewählte Wände und Öffnungen lassen sich ziehen, rechts genau eingeben, mit Entf löschen. Strg+Z / Strg+Y.
- Tür auswählen, dann rechts „Andere Raumseite“ (Leertaste) oder „Anschlag wechseln“ (Umschalt + Leertaste).
- Pfetten und Pfosten lassen sich ziehen, Pfetten auch an den Enden. Rechts stehen Lage, Querschnitt und Holzlänge.
- Mausrad zoomt, leere Fläche oder rechte Maustaste verschiebt, Doppelklick zeigt alles.
- Fenster und Türen lassen sich auch in 3D setzen und ziehen.
- Der Stand bleibt im Browser gespeichert. „Speichern“ legt eine JSON-Datei ab, „Drucken / PDF“ den ganzen Plansatz.

- In 3D lassen sich Dach, Decke, Holzboden, Fundament und Wandplatten ein- und ausblenden.

## Reiter „Gebäude“
Alles hier setzt nur Startwerte. Was du selbst einträgst, bleibt erhalten; leere Felder zeigen den Startwert grau.
- **Gebäudeart und Land:** Gartenhaus, Garage, Werkstatt, Stall, Ferienhaus, Wohnhaus oder Anbau. Für DE, AT, CH, FR, LU, BE, NL, DK, PL und CZ
  stehen Mindestwerte für den Wärmeschutz, Frosttiefe und übliche Maße mit Quelle und Stand. Ohne verlässliche Quelle steht „nicht hinterlegt“.
- **Fundament:** Bodenplatte, Streifen oder Punkte, mit Plan, Beton, Kies und Aushub. Ecken und Kreuzungen zählen einmal.
  Fehlt unter einer Außenwand oder einem Pfosten das Fundament, erscheint ein Hinweis. **Maße und Abstände sind Annahmen, nichts davon ist bemessen.**
- **Holzboden und Deckenbalken:** mit Querschnitt, Abstand und Spannweite zum Einstellen. Bei Punktfundamenten ist der Holzboden der Startwert.
- **Schichten** für Außenwand, Dach, Decke, Holzboden und Fußboden: Daraus entstehen U-Wert mit Holzanteil, Gewicht, Flächen und Hinweise zur Feuchte.
  Zum Erdreich zeigt das Tool keinen U-Wert. Für **Innenwände** wählst du nur die Dämmung, die Bekleidung folgt der Raumseite der Außenwand.
  Startwert ist „ohne“, dann steht bei den Mengen, dass die Innenwände ungedämmt gerechnet sind.
- **Plattenplan:** Verlegung, Teileliste und Zuschnitt für jede Platte. Fugen liegen möglichst auf Stielen, Sparren und Balken,
  Reste werden wiederverwendet. Wo hinter einer Fuge Holz fehlt, etwa neben Fenstern, nennt ein Hinweis die Stelle.
  Nicht geprüft sind die Längsfugen zwischen den Plattenreihen in Dach, Decke und Boden: Dort Nut und Feder oder Querhölzer einplanen.

## Mengen und Kosten
Der Reiter „Material“ listet Holz, Platten, Dämmung, Bahnen, Fassade, Eindeckung, Beton, Kies und Aushub. **Preise trägst du selbst ein**, das Tool
hinterlegt keine. Posten ohne Preis zählen nicht zur Summe und werden genannt. Platten kommen aus dem Plattenplan, alles andere zählt nach Fläche mit einstellbarem Zuschlag.
Trägst du bei einem Baustoff einen anderen Kennwert ein, wird daraus ein eigener Posten mit eigenem Preis. Bis dahin gilt der Preis des gleichen Baustoffs in gleicher Dicke.
Fehlt etwas, zum Beispiel Dach und Decke ohne geschlossenen Raum, steht es mit Grund bei den Kosten, im Plattenplan und in allen drei CSV-Dateien, dort auch die Hinweise aus der Seitenleiste.
Zuschnitt, Einkauf und Plattenteile gibt es als CSV. „Neu“ leert auch die Preise, nur der Holzpreis bleibt als Regel stehen.

## So wird gerechnet
- Wände werden auf ihrer **Achse** gezeichnet. Das Außenmaß ist also um eine Wandtiefe größer.
- Aneinanderliegende Räume teilen sich eine Wand. Außen oder innen erkennt das Tool selbst.
- An Ecken läuft eine Wand durch, die andere stößt an. Anschlüsse bekommen eigene Stiele.
- Raster ab dem linken Wandende, Maß auf Stielmitte. Steht dort schon ein Holz, entfällt der Rasterstiel;
  stößt er nur an, rückt er bündig daneben, damit die Plattenfuge aufliegt.
- Einkauf: jeder Querschnitt wird auf die Lagerlängen verteilt, Sägeschnitt eingerechnet.

## Dachformen
Satteldach (Firstrichtung wählbar), Walmdach (bei quadratischem Grundriss wird es ein Zeltdach), Pultdach (tiefe Seite
wählbar), Flachdach oder kein Dach. Sind Sparren länger als die längste Lagerlänge, werden sie über einer Mittelpfette gestoßen.
Zu lange Gratsparren werden gemeldet, die passende Lagerlänge lässt sich per Knopf ergänzen.

## Pfetten und Pfosten
- **Pfette:** parallel zur Traufe zeichnen. Ihre Oberkante legt sich unter die Sparren. Läuft sie unter allen gestoßenen Sparren
  einer Dachseite durch, stoßen diese auf ihr und die automatische Mittelpfette entfällt. Sonst bleibt die automatische.
- Enden in einer Außenwand laufen bis zu deren Außenkante. Liegt die Pfette tiefer als die Wandoberkante (Flachdach, kein Dach),
  wird sie zum Unterzug und endet an den Wänden.
- **Pfosten:** auf eine eigene, eine automatische (gestrichelte) Pfette oder unter den First setzen. Er reicht bis zu deren Unterkante.
  Auf einer Wandachse steht er auf dem Rähm und die Wand bekommt darunter einen Stiel, sonst auf der Bodenplatte. Zu lange Pfetten werden möglichst über Pfosten gestoßen.
- Das Tool prüft nur, ob jedes Pfettenteil zwei Auflager hat, **nicht ob Spannweite und Querschnitt reichen**.
- Mit Schnittmaß rücken Pfetten um höchstens ein Maß nach oben, damit die Pfosten glatt werden (Sparren entsprechend ausklinken).

## Zuschnitt vereinfachen
„Optimieren“ bringt möglichst viele Hölzer auf volle Millimeter, 5 oder 10 mm. Dafür dürfen Wandhöhe, Wandachsen,
Öffnungen, Stiele, Stöße und Dachüberstand geringfügig nachgeben, Wandhöhe und Öffnungsgröße um höchstens ein Schnittmaß pro Lauf.
Öffnungen werden nie kleiner, Holzquerschnitte bleiben unverändert, und keine Plattenfuge verliert durch das Glätten
ihren Stiel (frei bleibt sie nur, wo schon vorher kein Holz mehr in die Lücke passte).
Was sich geändert hat, steht danach in der Seitenleiste; Strg+Z macht alles rückgängig. „Glätten ausschalten“ löst
nur das Rücken der Stiele, Stöße und Sparren, angepasste Wände und Öffnungen bleiben. Bei Zollhölzern (38,1 mm) bleibt
ein Rest, weil sich dort Maße gegenseitig widersprechen. Sparren- und Schifterlängen gelten über alles einschließlich Schrägschnitt,
Gratsparren werden aufgerundet und an der Traufe nachgeschnitten.

## Grenzen
- **Kein Standsicherheitsnachweis.** Sturzhöhen, Querschnitte und Dach sind Annahmen, die Vorgaben sind Startwerte und keine Norm.
- Nur rechtwinklige Wände, ein Geschoss. Dach nur als Konzept über rechteckigem Grundriss, ohne Giebelhölzer und Kerven. Pfosten werden nicht von selbst gesetzt.
- Obere Rähmlage läuft an Ecken nicht über die Nachbarwand.
- Platten werden nicht gedreht. Giebel über dem Rähm, Stirnseiten von Boden und Decke und die Plattendicke an Ecken fehlen in Plattenplan und Mengen.
- Keine Lüftungs- oder Heizungsplanung, keine Schnittstelle zum Holzhandel (nur CSV).

## Speichern und Öffnen
- Das Tool speichert von selbst im Browser. Geht das nicht, steht es unten in der Fußzeile: Dann die Datei selbst speichern.
- Unsinnige oder unbekannte Werte aus einer Datei übernimmt das Tool nicht. Es nimmt den Startwert und nennt jede Stelle im Reiter „Gebäude“, bis du „Gelesen“ drückst.
- Lässt sich eine Datei nicht lesen oder berechnen, bleibt dein bisheriger Stand offen.
- Lässt sich dein gespeicherter Stand beim Start nicht öffnen, steht im Reiter „Gebäude“ der Grund, und du kannst ihn dort als Datei sichern.
- Häuser über 100 m Länge, über 3.600 m² oder mit sehr vielen Wandachsen oder sehr kleinen Platten lehnt das Tool ab, weil die Rechnung den Browser anhalten würde.

## Dateien
`engine.js` Rechenkern ohne Oberfläche, `aufbau.js` Schichten, Fundamentmengen, Platten und Kosten, `laender.js` Länderwerte mit Quellen, `app.js` Oberfläche, `view3d.js` 3D, `index.html` und `style.css` Seite, `test.js` und `test-aufbau.js` Prüfungen (`node test.js`, `node test-aufbau.js`).

`Staenderwerk.html` ist die Fassung zum Weitergeben, alles in einer Datei. Nach Änderungen mit `node build.js` neu erzeugen.

3D-Darstellung: [three.js](https://threejs.org) (MIT-Lizenz).

## Lizenz
[PolyForm Noncommercial 1.0.0](LICENSE.md): Nutzen, verändern und weitergeben ist für nichtkommerzielle Zwecke erlaubt, etwa für
private Projekte. Beim Weitergeben müssen Lizenz und Urhebervermerk dabei sein. Für kommerzielle Nutzung bitte vorher anfragen.
Maßgeblich ist der englische Lizenztext.
