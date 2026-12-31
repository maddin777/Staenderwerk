# Ständerwerk

Planer für Holzrahmenbau im Browser: Grundriss zeichnen, das Ständerwerk entsteht von selbst in 3D, dazu
Wandpläne, Zuschnitt- und Einkaufsliste. Idee nach dem Tool „FRAME“ von Linus Ekenstam (X, 28.12.2026), eigener Code.

> [!CAUTION]
> # KEINE STATIK!
> **Dieses Tool enthält keinerlei statische Berechnungen.** Holzquerschnitte, Abstände, Stürze, Pfetten, Pfosten, das ganze
> Dach und alle Fundamente sind nur Annahmen für die Planung. **Alles muss vor dem Einkauf und vor dem Bauen von einer Fachperson geprüft werden**
> (Statik oder Zimmerei), auch wenn das Tool keinen Fehler meldet. Nutzung auf eigene Verantwortung.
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
- Obere Rähmlage läuft an Ecken nicht über die Nachbarwand. Platten nach Fläche statt nach Aufteilung.
- Keine Lüftungs- oder Heizungsplanung, keine Schnittstelle zum Holzhandel (nur CSV).

## Dateien
`engine.js` Rechenkern ohne Oberfläche, `app.js` Oberfläche, `view3d.js` 3D, `index.html` und `style.css` Seite, `test.js` Prüfungen (`node test.js`).

`Staenderwerk.html` ist die Fassung zum Weitergeben, alles in einer Datei. Nach Änderungen mit `node build.js` neu erzeugen.

3D-Darstellung: [three.js](https://threejs.org) (MIT-Lizenz).

## Lizenz
[PolyForm Noncommercial 1.0.0](LICENSE.md): Nutzen, verändern und weitergeben ist für nichtkommerzielle Zwecke erlaubt, etwa für
private Projekte. Beim Weitergeben müssen Lizenz und Urhebervermerk dabei sein. Für kommerzielle Nutzung bitte vorher anfragen.
Maßgeblich ist der englische Lizenztext.
