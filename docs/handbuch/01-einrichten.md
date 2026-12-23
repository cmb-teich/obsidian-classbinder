# 1 Einrichten

[← Startseite](README.md)

Auf dieser Seite installierst du Classbinder in Obsidian, legst den Ordner für deine Noten an und bestimmst, wo die Namen deiner Schülerinnen und Schüler stehen. Das machst du einmal, am besten am Computer. Rechne mit etwa zehn Minuten.

Du brauchst:

- [Obsidian](https://obsidian.md/download) (kostenlos herunterladen) auf deinem Computer (Windows, Mac oder Linux) und einen Vault, also einen Ordner, den Obsidian geöffnet hat.
- Die drei Dateien des Plugins aus dem [neuesten Release](https://github.com/cmb-teich/obsidian-classbinder/releases/latest): `main.js`, `manifest.json` und `styles.css`.

## Plugin installieren

1. Lade die drei Dateien aus dem Release herunter (unter „Assets“ jeweils anklicken).
2. Öffne in Obsidian die **Einstellungen** (Zahnrad unten links) und dort **Externe Erweiterungen**.
3. Ist der **Eingeschränkte Modus** eingeschaltet, schalte ihn aus. Sonst lädt Obsidian keine Erweiterungen, die nicht von Obsidian selbst stammen.
4. Klicke neben **Installierte Erweiterungen** auf das Ordner-Symbol. Es öffnet den Ordner, in dem Obsidian die Erweiterungen sucht.
5. Lege dort einen Ordner mit dem Namen `classbinder` an und kopiere die drei Dateien hinein.
6. Klicke in Obsidian neben **Installierte Erweiterungen** auf das Symbol zum Neuladen. In der Liste erscheint **Classbinder**.
7. Schalte **Classbinder** mit dem Schalter rechts ein.

Danach siehst du links in der schmalen Leiste ein Symbol mit Doktorhut: **Classbinder öffnen**.

## Datenablage anlegen

Die Datenablage ist ein Ordner in deinem Vault, in dem Classbinder alle Noten speichert. Er heißt zunächst `Classbinder/Daten`: ein Ordner „Classbinder“ im Vault, darin „Daten“. Daneben legt Classbinder später den Ordner „Ausdrucke“ für deine PDFs an, ebenfalls in „Classbinder“. Die Schlüsseldatei mit den Namen liegt bewusst nicht dort, sondern wo du sie hinlegst (siehe unten).

1. Klicke links auf **Classbinder öffnen**. Der Reiter **Noten** öffnet sich und meldet „Noch keine Datenablage“.
2. Klicke auf **Datenablage anlegen**.

![Reiter „Noten“ beim ersten Start mit den Knöpfen „Datenablage anlegen“ und „Anderen Ordner wählen“](bilder/setup.png)

Danach öffnet sich die **Verwaltung** unter **Daten und Sicherung**. Kurz erscheint die Meldung „Datenablage in „Classbinder/Daten“ angelegt. Lege jetzt die erste Klasse an.“ Noch gibt es keine Klassen; die legst du im nächsten Kapitel an.

![Verwaltung › Daten und Sicherung direkt nach dem Anlegen: Ordner der Datenablage, Schlüsseldatei und die erste Sicherung](bilder/created.png)

Möchtest du einen anderen Ordner, klicke statt auf „Datenablage anlegen“ auf **Anderen Ordner wählen**. Das öffnet die Verwaltung unter **Daten und Sicherung**; trage dort bei **Ordner der Datenablage** den Ordner ein oder wähle ihn mit **Auswählen …**.

## Schlüsseldatei festlegen

In den Noten stehen keine Namen, sondern nur Kürzel wie `KX482`. Die Namen stehen in einer eigenen Datei, der **Schlüsseldatei**. So kannst du die Noten zeigen oder sichern, ohne dass Namen daran hängen. Ohne Schlüsseldatei siehst du überall nur Kürzel und kannst keine Namen eintragen.

1. Öffne in Classbinder oben rechts die **Verwaltung** und links **Daten und Sicherung**.
2. Trage bei **Schlüsseldatei** ein, wo die Datei liegen soll, zum Beispiel `Schluessel/klassen.csv`. Beim Tippen schlägt Classbinder Ordner und Dateien deines Vaults vor. Die Datei muss es noch nicht geben: Classbinder legt sie an, sobald du die ersten Namen einträgst.
3. Hast du schon eine passende Datei, klicke auf **Auswählen …** und wähle sie aus.

![Verwaltung › Daten und Sicherung: Ordner der Datenablage und Schlüsseldatei mit dem Knopf „Auswählen …“, darunter die Sicherungen](bilder/settings.png)

Unter dem Feld meldet Classbinder, wie viele Namen es in der Datei gefunden hat. Die Eingabe wird gespeichert, sobald du das Feld verlässt oder die Eingabetaste drückst.

Die Schlüsseldatei darf auch außerhalb des Vaults liegen, etwa in einem verschlüsselten Ordner. Dann siehst du die Namen aber nur am Computer; auf Tablet und Smartphone stehen dort Kürzel.

## Was du danach siehst

Die Datenablage ist angelegt und die Schlüsseldatei festgelegt. Als Nächstes legst du deine erste Klasse an.

## Stolperstellen

- **„Classbinder“ fehlt in der Liste der Erweiterungen.** Prüfe, ob der Ordner genau `classbinder` heißt und die drei Dateien direkt darin liegen, nicht in einem weiteren Unterordner. Danach erneut neu laden.
- **Geändert, aber es steht noch das Alte da.** Hast du Dateien der Datenablage außerhalb von Classbinder geändert, lies sie unter **Verwaltung › Daten und Sicherung › Aktualisieren** mit **Neu laden** ein.
- **Der Ordner `.obsidian` ist nicht zu sehen.** Er ist versteckt. Öffne ihn über das Ordner-Symbol in den Einstellungen (Schritt 4), dann musst du ihn nicht suchen.
- **Nach einer Aktualisierung des Plugins.** Ersetze die drei Dateien im Ordner `classbinder` und starte Obsidian neu. Deine Noten liegen in der Datenablage und bleiben erhalten.
- **Die Schlüsseldatei ist nicht in den Sicherungen.** Classbinder sichert jeden Tag die Noten, aber nie die Namen. Sichere die Schlüsseldatei selbst, zum Beispiel mit der Sicherung deines Computers.
- **„Nur 3 von 24 Kürzeln haben hier einen Namen.“** Die gewählte Schlüsseldatei gehört vermutlich zu einer anderen Datenablage. Wähle die richtige Datei.

---

[← Startseite](README.md) · [Weiter: 2 Klassen und Schülerinnen und Schüler anlegen →](02-klassen-und-schueler.md)
