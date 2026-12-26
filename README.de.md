# Classbinder

[English](README.md) · **Deutsch**

Eine lokale Notenverwaltung für Lehrkräfte, gebaut als [Obsidian](https://obsidian.md)-Plugin mit einem exakt rechnenden Notenkern, den automatische Tests abdecken.

**Classbinder ist für Berufskollegs in NRW eingerichtet und dort sofort nutzbar. Notenschlüssel, Gewichtungen und die Namen der Bereiche lassen sich frei anpassen, sodass auch andere berufliche Schulen und Schulformen damit arbeiten können.** Fest sind vier Bereiche je Fach (Schriftliches, zwei Teilleistungen, Mitarbeit), Halbjahre sowie Noten 1–6 oder Punkte 0–15. Alles andere, vom Notenschlüssel über die Gewichtungen bis zu den Namen, stellst du selbst ein; ein Schlüssel kann sogar in Prozent rechnen (wie der IHK-Schlüssel) und die Note erst am Ende geben. Weitere Schulformen sind geplant ([Ausblick](#ausblick)).

**Neu: [Handbuch](docs/handbuch/README.md)** – Schritt für Schritt von der Einrichtung bis zum Notengespräch, mit vielen Bildern. Du liest es direkt hier auf GitHub.

[![CI](https://github.com/niklasteich/obsidian-classbinder/actions/workflows/ci.yml/badge.svg)](https://github.com/niklasteich/obsidian-classbinder/actions/workflows/ci.yml)
![Obsidian](https://img.shields.io/badge/Obsidian-%E2%89%A5%201.8.7-7c3aed)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6)
![Version](https://img.shields.io/github/v/release/niklasteich/obsidian-classbinder)
![License](https://img.shields.io/badge/license-MIT-blue)

> **Sprachen:** Deutsch und Englisch. Das Plugin folgt der Sprache, die in Obsidian eingestellt ist (*Einstellungen → Allgemein → Sprache*); einzustellen ist nichts.

Classbinder führt Noten je Klasse und Fach, berechnet Halbjahresnoten mit exakten Brüchen statt Gleitkommazahlen und erklärt jede Note Schritt für Schritt. Alle Daten bleiben als einfache JSON-Dateien in deinem Vault auf deinem Rechner; die Namen der Schülerinnen und Schüler stehen in einer eigenen Schlüsseldatei und nie in den Notendaten.

> **Bevor du echte Noten einträgst:** Kläre mit deiner Schule, ob und wo du Notendaten mit eigener Software führen darfst. Hinweise dazu stehen in [`docs/datenschutz.md`](docs/datenschutz.md).

![Notentabelle eines Kurses mit Einzelleistungen je Bereich, Gewichtungen, Dezimal- und Endnote](docs/assets/table.png)

Die Oberfläche ist deutsch oder englisch, je nach Sprache von Obsidian. Code, Bezeichner und Kommentare sind englisch; Datenformate und Glossar liegen in [`docs/`](docs/).

---

## Inhalt

- [Funktionen](#funktionen)
- [So wird gerechnet](#so-wird-gerechnet)
- [Installation](#installation)
- [Schnellstart](#schnellstart)
- [Computer und Mobilgeräte](#computer-und-mobilgeräte)
- [Einstellungen](#einstellungen)
- [Datenablage und Datenschutz](#datenablage-und-datenschutz)
- [Entwicklung](#entwicklung)
- [Qualität und Tests](#qualität-und-tests)
- [Aufbau des Repositorys](#aufbau-des-repositorys)
- [Ausblick](#ausblick)
- [Mitmachen](#mitmachen)
- [Verantwortung und Haftung](#verantwortung-und-haftung)
- [Lizenz](#lizenz)

---

## Funktionen

**Notentabelle**
- Oberfläche auf Deutsch und Englisch, je nach Sprache von Obsidian. Die mitgelieferten Bereichsnamen erscheinen übersetzt; Notenwörter (z. B. *befriedigend*) und selbst vergebene Namen bleiben deutsch.
- Eine Tabelle je Klasse und Fach: Spalten für die Bereiche (schriftliche Leistung, Mitarbeit, Teilleistungen) mit Gewichtungen; Mitarbeit zuletzt, dann die Note (mit Nachkommastellen) und die Endnote.
- Jede Einzelleistung als eigene Spalte („SL 1 · 18.11.“, „T1.2 · offen“), je Bereich einklappbar.
- Klick in eine Zelle: Ergebnis eintragen, ändern, nachtragen oder als entschuldigt markieren; Klick auf einen Spaltenkopf: Datum ändern oder Leistung löschen.
- Selbst gesetzte Mitarbeitsnote und selbst gesetzte Endnote, immer als solche erkennbar; die übrigen Bereiche rechnet Classbinder aus den Leistungen.
- Wahlweise ein Farbpunkt vor der Endnote, wie eine Ampel: nur Auffälliges (4 orange, 5–6 rot) oder die ganze Skala (grün, gelb, orange, rot; für Rot-Grün-Schwäche geprüft); keiner, solange Namen ausgeblendet sind.
- Sortieren nach Name (Nachname zuerst) oder nach jeder Spalte; Namen mit einem Klick ausblenden.
- Rückgängig für jede Änderung statt Rückfragen.

**Stunde benoten**

![Stunde benoten: eine Mitarbeitsnote je Person, laufender Schnitt und Bemerkung](docs/assets/lesson.png)

- Mitarbeitsnote je Stunde in höchstens zwei Schritten, mit kurzer Bemerkung je Person.
- Mitarbeitsverlauf je Person als kleines Diagramm.
- **Mitarbeitsliste zum Ausdrucken** (PDF, A4): Klasse, Fach und Halbjahr, ein leeres Datumsfeld und die Namen; als Stundenblatt mit Notenziffern zum Einkreisen, „E“ und Bemerkung oder als Sammelblatt für bis zu 16 Stunden mit je einer leeren Spalte für eigene Zeichen oder Noten. Ohne Noten oder Kürzel neben den Namen; zum Nachtragen unter „Stunde benoten“.
- Gesprächsansicht für Gespräche mit einer Schülerin oder einem Schüler: die Benotung als ruhige Bildschirmseite mit Endnote, allen Leistungen, Mitarbeitsverlauf und Herleitung, nur für diese eine Person. Bereichsnoten stehen gut sichtbar auf Karten mit ihrer eingestellten Gewichtung; der Kursschnitt steht immer neben der Dezimalnote; Bemerkungen aus den Stunden klappen bei Bedarf auf; Pfeiltasten wechseln zur nächsten Person; die Seite lässt sich in ein eigenes Fenster verschieben (z. B. auf einen zweiten Bildschirm). Der Knopf *Notiz* führt zur Notiz dieser Person (siehe unten). Notizen werden nie gedruckt und sind verborgen, solange Namen ausgeblendet sind. Funktioniert auch mobil, dort ohne PDF.

![Gesprächsansicht: Noten einer Person, Mitarbeitsverlauf und Herleitung](docs/assets/conversation.png)

**Notizen**

![Notizen: Liste der Klasse, der Fächer und der Schüler links, eine Notiz mit Einträgen rechts](docs/assets/notes.png)

- Der Reiter *Notizen* neben *Noten* listet für die gewählte Klasse und das Schuljahr die Klassennotiz, die Fächer und alle Schülerinnen und Schüler. Ein Klick auf eine Zeile schreibt einen Eintrag für heute; der Papierkorb löscht eine Notiz (nach einer Rückfrage; sie landet im Papierkorb, so wie Obsidian eingestellt ist). *Neue Klassennotiz* legt eine eigene Notiz mit frei gewähltem Titel an, zum Beispiel für einen Elternabend.
- Notizen sind gewöhnliche Markdown-Dateien in deinem Vault, je eine pro Klasse, Fach und Person und Schuljahr (`Classbinder/Notizen/2026-27/AX23/Fächer/AX23 (D).md`; Schüler: `AX23 (KX482).md`). Du kannst sie mit allem bearbeiten, was Obsidian bietet (Formatierung, Aufgabenlisten, Links, andere Plugins), und im Datei-Explorer verschieben oder umbenennen.
- Jeder Eintrag ist ein Abschnitt mit Datum und Wochentag als Überschrift (`## 2026-12-24 (Do)`), der neueste oben. Der Cursor steht am Ende des neuesten Eintrags. Ein begonnener, aber leer gelassener Eintrag verschwindet wieder; Text, den du geschrieben hast, entfernt Classbinder nie.
- Der Befehl *Notiz schreiben* durchsucht alle Klassen, Fächer und Personen und öffnet den heutigen Eintrag. *Notizen ins neue Schuljahr kopieren* wird beim Anlegen des nächsten Halbjahrs angeboten; ältere Gesprächsnotizen früherer Versionen werden einmalig in die Personennotizen übernommen (die alten Dateien bleiben).
- Änderst du das Kürzel eines Fachs oder wechselt eine Person die Klasse, werden die Notizen umbenannt bzw. mitgenommen; eine Notiz, deren neuer Name schon vergeben ist, behält ihren alten Namen und bleibt unangetastet.
- Notizen sind nicht in den Sicherungen von Classbinder: Sichere den Ordner mit dem Vault. Schreibe in Notizen zu Personen nur das Kürzel, keine Namen.

**Planung**
- Geplante Zahl der Leistungen je Bereich, je Fach selbst festgelegt (eine Zahl oder ein Bereich wie 2–3); bleibt sie leer, zeigt die Tabelle die gehaltene Zahl ohne „von“.
- Geplante, noch nicht geschriebene Leistungen erscheinen als offene Spalten und lassen sich direkt füllen.

**Überblick und Auswertung**
- Hinweise je Person (fehlende Leistungen, auffällige Ergebnisse) und je Kurs.
- Auswertung: Notenverteilung, Schnitte, Mitarbeit im Zeitverlauf.

![Auswertung: Endnoten, Kursschnitt je Bereich, Mitarbeit im Verlauf, Verteilung je Leistung](docs/assets/stats.png)

**Verwaltung**
- Klassen, Schülerinnen und Schüler, Fächer und Gewichtungen direkt in Obsidian; Grundeinstellung und Abweichungen je Fach. Bereiche lassen sich umbenennen, für alle Fächer oder nur für eines (*Verwaltung › Noten › Gewichtung*).
- Ordner und Dateien (Datenablage, Schlüsseldatei, PDF-Ordner) trägst du in ein Feld mit Vorschlagsliste ein oder wählst sie mit *Auswählen …*. *Daten neu laden* liest Änderungen ein, die außerhalb von Classbinder an den Dateien passiert sind.
- Änderbare Notenschlüssel: anlegen, kopieren, bearbeiten (Note ab … Prozent; die Bezeichnungen der Noten stellst du einmal für alle Schlüssel ein) und löschen, und den Schlüssel jeder Klasse festlegen, für ein einzelnes Fach auch einen abweichenden; einen Schlüssel als Datei exportieren und anderswo importieren, um ihn weiterzugeben. Schlüssel für die Anlagen A, B/C und AV, D (EF), D (Q1/Q2, Punkte) und für die IHK (Prozent) sind dabei, es muss also nichts eingerichtet werden. Ein Schlüssel kann mit Noten oder in Prozent rechnen (die Note kommt erst am Ende, wie bei der IHK); jeder Schlüssel hat den Schalter *Genau x,5 zählt zur besseren Note*: bei Noten und Punkten an (2,5 wird 2), bei Prozent aus (2,5 sind 80 %, wie in der IHK-Tabelle; an ergibt 81 %). Ändert sich ein Schlüssel, der schon genutzt wird, behalten bestehende Fächer wahlweise die alte Fassung oder werden neu berechnet.
- Import der Schülerinnen und Schüler aus einer CSV-Datei (z. B. der Untis-Bericht „Schüler*innen im Unterricht“), mit Vorschau, bevor etwas geschrieben wird.
- Schuljahre in der Verwaltung: Halbjahre abschließen und das nächste Halbjahr für alle Klassen auf einmal anlegen, Endnoten als Vornoten übernehmen.
- Pseudonyme Kürzel mit Prüfziffer, nur einmal vergeben und nie wiederverwendet.
- Erster Start: Ist der Datenordner leer, bietet die Ansicht an, eine neue Datenablage mit sinnvollen Grundeinstellungen anzulegen.

![Verwaltung: Notenschlüssel mit dem, womit sie rechnen, und wer sie nutzt](docs/assets/grading-keys.png)

**Export**
- **Notenübersicht** (Drucker-Symbol, dann *Notenübersicht*): ein A4-Blatt quer für den ganzen Kurs. Je Person die Einzelleistungen je Bereich mit Datum, der Bereichsschnitt mit Gewichtung, Mitarbeit, die Vornote (nur wo sie zählt), die Dezimalnote und die Endnote fett; ein Stern kennzeichnet eine selbst gesetzte Endnote. Die Fußzeile zeigt den Schnitt der Dezimalnoten neben dem Schnitt der Endnoten und die Verteilung der Endnoten, gelesen als Anzahl × Note (bei Punkten Anzahl × Punkte). Bis zu 30 Personen passen auf eine Seite; mehr laufen mit wiederholtem Kopf auf weitere Seiten. Namen oder Kürzel, wie im Dialog gewählt; auch für Notenpunkte (Q1/Q2). Keine Notizen, keine Bemerkungen.

![Notenübersicht als PDF: alle Personen mit Einzelleistungen, Bereichsschnitten und Endnote](docs/assets/overview.png)

- **Auswertung als Blatt**: die Diagramme der Auswertung auf einer A4-Seite quer (Kennzahlen, Endnoten, Schnitt je Bereich, Mitarbeit im Verlauf, Verteilung je Leistung, alle Werte ausgeschrieben, ohne Namen und Kürzel); viele Leistungen laufen auf einer Folgeseite weiter.

![Auswertung als PDF: Kennzahlen, Endnoten, Schnitt je Bereich, Mitarbeit im Verlauf und Verteilung je Leistung](docs/assets/evaluation.png)
- **Ein Dialog für Papier und PDF** (das Drucker-Symbol oben rechts in Notentabelle und Auswertung, links neben dem Auge; dasselbe Symbol in Seitenleiste, Gesprächsansicht und *Stunde benoten*): Du wählst, was gedruckt werden soll; *Drucken …* öffnet den Druckdialog deines Systems (es entsteht keine Datei), *Als PDF speichern* legt die Datei in deinen Ordner. Mit eigener Typst-Vorlage geht nur das Speichern.
- Benotung je Person (Seitenleiste, Gesprächsansicht) oder für den ganzen Kurs (Drucker-Symbol, dann *Benotungen*) als PDF (A4), schlicht in Schwarz und Grau, ohne Zusatzprogramm. Was außer Name, Endnote und Bereichsnoten draufsteht, wählst du je Export (Einzelleistungen, Verlauf der Mitarbeit, Rechenweg, Bemerkungen aus den Stunden, Kursschnitt); die Grundeinstellung steht unter *Verwaltung › Druck*. Notizen kommen nie ins PDF. Das PDF gibt es auf Deutsch oder Englisch (Einstellung); die Noten in Worten bleiben deutsch.
- Titel, Schulname, Fußzeile und Unterschriftszeilen sind einstellbar, mit Vorschau. Wer mehr will, nutzt eine eigene Typst-Vorlage ([`docs/typst-vorlage.md`](docs/typst-vorlage.md)).

![Benotung als PDF mit Endnote, Bereichsnoten, Verlauf der Mitarbeit und allen Leistungen](docs/assets/sheet.png)

**Sicherungen**
- Tägliche Sicherung der Notendaten, wiederherstellbar aus der Verwaltung; entfernte Fächer bleiben als Kopie erhalten.

**Kommandozeile**
- `calculate`, `check` und `explain` für einen Datenordner; Ergebnis als Markdown-Bericht und exaktes JSON.

## So wird gerechnet

1. **Eintrag → Note.** Punkte werden exakt in Prozent umgerechnet, Prozent über den Notenschlüssel des Kurses in eine Note. Noten werden so übernommen, wie sie sind.
2. **Wert eines Bereichs.** Gewichteter Schnitt der benoteten Einträge eines Bereichs. Bei der Mitarbeit ersetzt eine selbst gesetzte Note ihn; auch die Endnote lässt sich selbst setzen.
3. **Aktueller Schnitt.** Gewichteter Schnitt aller aktiven, benoteten Bereiche; die Gewichtungen leerer Bereiche werden umverteilt.
4. **Vorhalbjahr (wahlweise).** Entweder als Anteil (z. B. 20 %) oder als zusätzliche Gewichtung; eine wohlwollende Variante nimmt das bessere der beiden Ergebnisse.
5. **Rundung.** Keine Zwischenrundung. Der letzte Schritt folgt der Regel des Kurses (Standard: auf eine Nachkommastelle abschneiden, dann die Notenstufen der Schule; in der Qualifikationsphase der gymnasialen Oberstufe: Punkte 15–0, halbe Punkte zugunsten der Schülerin oder des Schülers).

Jede Klasse hat einen **Notenschlüssel**, ein einzelnes Fach darf einen anderen nutzen. Mitgeliefert sind die Schlüssel des Berufskollegs in NRW (APO-BK): **Anlage A**, **Anlage B/C und AV**, **Anlage D (EF)**, **Anlage D (Q1/Q2)** (Punkte 0–15) und **IHK** (Prozent). Schlüssel kopierst, änderst oder legst du unter *Verwaltung › Noten › Notenschlüssel* an; Gewichtungen und Bereichsnamen stellst du je Fach ein.

Ein Schlüssel, der in Prozent rechnet (IHK), arbeitet anders: Die Noten eines Bereichs werden gemittelt, auf eine Stelle gekürzt und über den Schlüssel in Prozent verwandelt; Bereiche und Gesamtwert stehen dann in Prozent, eine Mitarbeitsnote liest sich „2,0 (85 %)“, und erst der letzte Schritt ergibt die Note.

Alle Rechnungen nutzen Brüche mit `BigInt`-Zähler und -Nenner, so wird aus 2,45 nie 2,4499999. Regeln, Grenzfälle und von Hand gerechnete Referenzfälle prüfen die Tests in [`tests/core/`](tests/core/) und die unabhängige Gegenrechnung [`scripts/crosscheck.py`](scripts/crosscheck.py).

## Installation

Am einfachsten über den Katalog von Obsidian: Öffne *Einstellungen → Externe Erweiterungen* (in älteren Versionen *Community-Plugins*), klicke auf *Durchsuchen*, suche **Classbinder**, dann *Installieren* und *Aktivieren*.

Alternativ von Hand:

1. Lade `main.js`, `manifest.json` und `styles.css` aus dem [neuesten Release](https://github.com/niklasteich/obsidian-classbinder/releases/latest).
2. Lege sie in `<dein Vault>/.obsidian/plugins/classbinder/`.
3. Aktiviere **Classbinder** unter *Einstellungen → Externe Erweiterungen* (in älteren Obsidian-Versionen *Community-Plugins*).

Oder baue es aus dem Quellcode:

```bash
git clone https://github.com/niklasteich/obsidian-classbinder.git
cd obsidian-classbinder
npm ci
npm run build
```

und kopiere den Inhalt von `dist/plugin/` wie oben in den Plugin-Ordner.

Der PDF-Export läuft nur am Computer und braucht kein weiteres Programm. Wer eine eigene Vorlage nutzen will, braucht zusätzlich [Typst](https://typst.app), siehe [`docs/typst-vorlage.md`](docs/typst-vorlage.md).

### Von Version 1.4 aktualisieren

Classbinder 1.5 stellt die Datenablage beim ersten Öffnen auf ein neues Format um. Vorher legt es eine vollständige, geprüfte Sicherung in `.backups/vor-1-5` an; deine Noten ändern sich nicht. **Danach kann Version 1.4 die Daten nicht mehr lesen:** Aktualisiere alle Geräte, die dieselbe Datenablage nutzen (OneDrive, Obsidian Sync), bevor du dort weiterarbeitest.

### Erster Start

Beim ersten Start in einem Vault ohne Daten zeigt Classbinder die Verwaltung und bietet unter *Datenablage* **Datenablage anlegen** an: Das legt `courses.json` (noch ohne Fächer) und `settings.json` mit den Standardgewichten an; danach legst du deine Fächer und die erste Klasse an.

## Schnellstart

Alles mit erfundenen Daten ausprobieren:

```bash
npm ci
npm run test-vault
```

1. In Obsidian *Ordner als Vault öffnen* wählen und `out/test-vault` auswählen.
2. Das Plugin aktivieren, wenn gefragt; die Ansicht **Noten** öffnet sich über die Seitenleiste oder den Befehl *Classbinder: Ansicht öffnen*.
3. Halbjahr, Klasse und Fach in der Kopfleiste wählen.
4. *Stunde benoten* benotet eine Stunde; *Leistung hinzufügen* trägt eine Klassenarbeit oder Teilleistung ein, auf Wunsch mit Zusatz wie „Präsentation“: Er steht dann als „Teilleistung 1 (Präsentation)“ in Tabelle, Gespräch, Auswertung und PDF.
5. *Verwaltung* (oben rechts neben *Noten*) verwaltet Klassen, Schülerinnen und Schüler, Fächer, Gewichtungen und Notenschlüssel; Ordner und Schlüsseldatei stehen unter *Datenablage*, Sicherungen unter *Sicherung*, PDF-Einstellungen unter *Druck*.

`npm run test-vault -- --reset` stellt die erfundenen Daten wieder her.

## Computer und Mobilgeräte

Das Plugin läuft am Computer und auf Smartphone und Tablet (`isDesktopOnly: false`); beim Start lädt es kein Node- oder Electron-Modul, mobil bricht also nichts. Benoten geht überall, und die Ansicht *Stunde benoten* hat mobil fingergroße Notenknöpfe (44 px).

| Funktion | Computer | Mobil |
|---|---|---|
| Tabelle, Stunde benoten, Leistungen, Auswertung, Verwaltung, änderbare Notenschlüssel, Gesprächsansicht | ✓ | ✓ |
| Gesprächsansicht im eigenen Fenster | ✓ | – |
| Import aus CSV (Dateiauswahl des Systems) | ✓ | ✓ |
| Schlüsseldatei **im** Vault (Namen am Bildschirm) | ✓ | ✓ |
| Schlüsseldatei **außerhalb** des Vaults (`/…`, `~/…`) und der Knopf *Auswählen …* | ✓ | – (nur Kürzel) |
| Benotungen, Notenübersicht und Mitarbeitsliste als PDF | ✓ | – |
| PDF-Ordner außerhalb des Vaults | ✓ | – |
| Import und Export von Notenschlüsseln als Datei | ✓ | – |

Hinweise für mehrere Geräte:
- Lege die Schlüsseldatei in den Vault, wenn auf Tablet oder Smartphone Namen erscheinen sollen; sonst zeigt das Mobilgerät nur Kürzel.
- Die Daten sind einfaches JSON und werden mit dem synchronisiert, was den Vault synchronisiert. Trage nicht gleichzeitig auf zwei Geräten Noten für dasselbe Fach ein: Eine Konfliktkopie einer JSON-Datei wird nicht automatisch zusammengeführt.

## Einstellungen

Diese Einstellungen stehen in der Verwaltung: Ordner der Datenablage und Schlüsseldatei unter *Datenablage*, Sicherungen unter *Sicherung*, alles zum PDF unter *Druck*, der Farbpunkt unter *Noten*. (Auf Obsidians eigener Einstellungsseite hat Classbinder nur einen Knopf, der dorthin führt.)

| Einstellung | Standard | Beschreibung |
|---|---|---|
| Ordner der Datenablage | `Classbinder/Daten` | Ordner im Vault mit den Notendaten (`courses.json`, `settings.json`, `classes/`, `courses/`, eigene Notenschlüssel in `grade-keys/`, alte Gesprächsnotizen in `notes/`). Schlägt beim Tippen Ordner vor und prüft, ob der Ordner eine Datenablage ist. |
| Schlüsseldatei | leer | CSV-Datei mit Kürzel, Nachname, Vorname und E-Mail, im Vault oder irgendwo auf der Festplatte (`/…`, `~/…`, nur am Computer); *Auswählen …* öffnet die Dateiauswahl des Systems. Meldet, wie viele Kürzel der Datenablage einen Namen haben. Nicht Teil der Sicherungen. Leer: nur Kürzel. |
| Ordner für Notizen | `Classbinder/Notizen` | Ordner im Vault für die Notizen zu Klassen, Fächern und Personen, je Schuljahr und Klasse ein Unterordner. Schlägt beim Tippen Ordner vor. Nicht in den Sicherungen. |
| Name der Lehrkraft | leer | Steht auf jeder Benotung unter der Unterschrift. |
| Ordner für PDFs | `Classbinder/Ausdrucke` | Zielordner im Vault oder außerhalb; je Schuljahr und Klasse ein Unterordner. |
| Inhalt der Benotung (PDF) | Einzelleistungen, Verlauf der Mitarbeit, Rechenweg | Grundeinstellung für jeden Export; Bemerkungen und Kursschnitt lassen sich dazunehmen, jeder Export kann es einmalig ändern. |
| Sprache der Benotung | Sprache der Oberfläche | Deutsch oder Englisch, unabhängig von der Oberfläche; Noten in Worten bleiben deutsch. |
| Titel, Schulname, Fußzeile | leer | Überschrift (leer: „Benotung“), Schulname oben (leer: weggelassen), kleiner Text am Ende. *Vorschau öffnen* zeigt das Ergebnis. |
| Unterschriftszeilen | an | Datum und Unterschrift der Lehrkraft am Ende jeder Benotung. |
| Ordner einer eigenen Typst-Vorlage | leer | *Auswählen …* öffnet die Ordnerauswahl, ✕ leert das Feld. Leer: das eingebaute Standard-PDF. Mit Ordner: Typst setzt die Benotung mit `benotung.typ` aus diesem Ordner. |
| Typst-Programm | leer | Nur für eine eigene Vorlage; leer: übliche Orte. |
| Endnoten mit Farbpunkt | *Nur Auffälliges* | Setzt einen farbigen Punkt vor die Endnote, wie eine Ampel: aus, nur 4–6 (orange, rot) oder die ganze Skala. |

Die Einstellungen zur Notenberechnung liegen in der Datenablage und werden in der Verwaltung bearbeitet:

| Ebene | Was sich einstellen lässt |
|---|---|
| Grundeinstellung | Gewichtungen und Namen der Bereiche (Standard 50 / 20 / 20 / 10), Anteil des Vorhalbjahrs und ob es standardmäßig einbezogen wird. |
| Klasse | Notenschlüssel. |
| Fach in einer Klasse | Notenschlüssel, falls er von der Klasse abweicht, abweichende Gewichtungen, schriftliches Fach ja/nein, Hinweis auf fehlende Leistungen (ein Schalter, Ein/Aus), geplante Zahl der Leistungen (Zahl oder Bereich). |
| Schülerin oder Schüler | Vornote einbeziehen oder nicht (Häkchen in der Tabelle). |

## Datenablage und Datenschutz

- **Nur lokal.** Kein Netzzugriff, keine Telemetrie. Alles ist einfaches, versionierbares JSON in einem Ordner des Vaults; das Dateiformat beschreiben [`docs/schema.md`](docs/schema.md) und [`docs/data-storage.md`](docs/data-storage.md).
- **Dateien außerhalb des Vaults (nur am Computer).** Nur dort, wo du den Pfad selbst einträgst: Die Schlüsseldatei (Namen), der PDF-Ordner und der Ordner einer eigenen Typst-Vorlage dürfen außerhalb des Vaults liegen, weil Namen nicht im synchronisierten Vault stehen sollen und PDFs in einen Schulordner gehören. Sonst wird nichts außerhalb des Vaults gelesen oder geschrieben. Am Handy sind diese Funktionen aus.
- **Ordner- und Dateivorschläge.** Klickst du in der Verwaltung auf ein Ordner- oder Dateifeld, listet Classbinder die Ordner und Dateien deines Vaults auf, um sie vorzuschlagen. Die Liste gibt es nur im Arbeitsspeicher, solange die Vorschläge offen sind; sie wird nicht gespeichert, ausgewertet oder irgendwohin gesendet.
- **Externes Programm (optional).** Nur mit eigener Vorlage startet das Plugin auf deinem Computer das Programm [Typst](https://typst.app), um das PDF zu setzen (es ruft `typst compile` mit einer temporären Datendatei auf; das Plugin greift dabei nicht auf das Netz zu). Ohne solche Vorlage wird kein Programm gestartet. Das Plugin hat kein Konto, keine Bezahlfunktion und keine Werbung.
- **Pseudonyme Kürzel.** Die Notendaten enthalten nur zufällige Kürzel mit Prüfziffer (z. B. `KX482`), nie Namen. Freitexte (Bemerkungen, Notizen) enthalten Namen nur, wenn du sie selbst hineinschreibst. Ein Verzeichnis hält jedes je vergebene Kürzel fest, damit keines wiederverwendet wird.
- **Eigene Schlüsseldatei.** Namen und E-Mail-Adressen stehen nur in der Schlüsseldatei, die außerhalb des Datenordners liegt. Namen ausblenden zeigt die ganze Ansicht mit Kürzeln.
- **Import ohne Rückstände.** Der CSV-Import liest die Datei im Speicher, übernimmt Name, Klasse, Ein- und Austrittsdatum und E-Mail und speichert nie Geschlecht oder Telefonnummern.
- **Keine Echtdaten in diesem Repository.** Alle Testdaten entstehen bei jedem Testlauf aus festen Startwerten und werden von git ignoriert. Ein Datenschutz-Wächter schlägt fehl, wenn PDF-, Excel- oder Word-Dateien ins Repository geraten.
- **Vor Echtdaten:** Freigabe der Schule, Speicherort und Aufbewahrung klärst du selbst; Hinweise in [`docs/datenschutz.md`](docs/datenschutz.md).

## Entwicklung

Voraussetzungen: Node.js 22.12+ oder 24+, Python 3 (für die unabhängige Gegenrechnung, die die Tests automatisch starten).

| Befehl | Zweck |
|---|---|
| `npm test` | Erzeugt die erfundenen Daten, startet die Python-Gegenrechnung und alle Tests. |
| `npm run typecheck` | Strenge Typprüfung von Kern, Kommandozeile und Plugin. |
| `npm run lint` | Obsidians Lint-Regeln ([`eslint-plugin-obsidianmd`](https://github.com/obsidianmd/eslint-plugin), getrennt unter `lint/` installiert) für den Plugin-Code; Fehler brechen ab, Warnungen werden aufgelistet. |
| `npm run coverage` | Tests mit Abdeckungsbericht. |
| `npm run build` | Baut das Plugin: `main.js` im Hauptordner (nicht eingecheckt) und die drei Release-Dateien in `dist/plugin/`. Das Ergebnis ist auf jedem Rechner gleich. |
| `npm run build:cli` | Übersetzt das Kommandozeilenwerkzeug nach `dist/`. |
| `npm run test-vault` | Baut das Plugin und richtet `out/test-vault` mit erfundenen Daten ein (`-- --reset` stellt sie wieder her). |
| `npm run demo` | Berechnet einen Beispielkurs auf der Kommandozeile und schreibt `out/AX23-D/result.md` und `result.json`. |
| `npm run grades -- --help` | Kommandozeile: `calculate`, `check`, `explain --student <Kürzel>` für einen Datenordner. |

Grundsätze:
- **Reiner Kern.** `src/core` hat keinen Dateizugriff, keine Uhrzeit, keinen Zufall und keine Abhängigkeit von Obsidian; derselbe Code läuft in Node und in Obsidian.
- **Deterministisch.** Gleiche Eingabe, byteweise gleiche Ausgabe.
- **Wenige Abhängigkeiten.** Zur Laufzeit nur `zod`.
- **Englischer Code, übersetzte Texte.** Alle Texte der Oberfläche stehen in [`src/core/messages.ts`](src/core/messages.ts) (deutsch) und [`src/core/messages-en.ts`](src/core/messages-en.ts) (englisch); die Begriffe ordnen [`docs/glossary.md`](docs/glossary.md) und [`docs/glossary-en.md`](docs/glossary-en.md) zu.
- **Obsidian-eigene Oberfläche.** Nur Standardbausteine und CSS-Variablen von Obsidian, helles und dunkles Design, voll per Tastatur bedienbar.
- **Obsidian-Richtlinien.** Das Plugin folgt den [Plugin-Richtlinien](https://docs.obsidian.md/Plugins/Releasing/Plugin+guidelines), den [Entwicklerrichtlinien](https://docs.obsidian.md/Developer+policies) und den [Anforderungen für die Einreichung](https://docs.obsidian.md/Plugins/Releasing/Submission+requirements+for+plugins) von Obsidian (englisch).

## Qualität und Tests

- **Laufende Integration.** Jeder Push startet auf GitHub Actions Typprüfung, alle Tests, die Python-Gegenrechnung und den Datenschutz-Wächter und baut das Plugin.
- **Mehr als 1000 Tests** (Vitest) für Notenkern, Kommandozeile, Datenablage, Umstellung, Plugin-Logik und Import.
- **Eigenschaftsbasierte Tests** (fast-check): Das Ergebnis liegt zwischen den Eingangsnoten, Reihenfolge und Skalierung der Gewichtungen spielen keine Rolle, Kürzel bleiben eindeutig, und mehr.
- **Unabhängige Referenz.** [`scripts/crosscheck.py`](scripts/crosscheck.py) setzt die Rechenregeln unabhängig in Python um, ohne den TypeScript-Code anzusehen. Jeder Testlauf vergleicht beide an den Referenzfällen und an 60 zufälligen Kursen (mehr als 600 Personen).
- **Abdeckung.** Gemessen an den Anweisungen liegen Notenkern, Kurslogik, Umstellung und Berichte bei 99–100 %, die Kommandozeile bei 94 %, die Plugin-Logik (Datenablage, Tabellenmodell, Import, nächstes Halbjahr) bei 93–100 %. Die Ansichten und Dialoge in Obsidian werden vor jeder Veröffentlichung im Test-Vault geprüft.
- **Datenschutz-Wächter.** [`tests/guard.test.ts`](tests/guard.test.ts) hält Office-Dokumente und Echtdaten aus dem Repository.

## Aufbau des Repositorys

```
src/core/      Notenkern: exakte Brüche, Schemas, Benotung, Kurs, Berichte, Texte
src/cli/       Kommandozeile auf Basis des Kerns
plugin/        Obsidian-Plugin: Ansichten, Dialoge, Datenablage, Import, PDF-Export
scripts/       erfundene Daten, Test-Vault, Plugin-Build, Python-Gegenrechnung
tests/         Vitest-Tests für Kern, Kommandozeile und Plugin
fixtures/      Notenschlüssel und Referenzfälle (erzeugte Daten werden nicht eingecheckt)
docs/          Datenformate, Datenschutz, Glossar, Anleitung für eigene Typst-Vorlagen
```

## Ausblick

Geplant, in dieser Reihenfolge und ohne feste Termine:

1. **Import von Leistungen, Abhaklisten je Klasse (auch zum Ausdrucken) und eine automatische Nachschreibliste.** Beim Import füllt eine CSV-Datei mit Kürzel oder Name und Wert die Tabelle im Dialog für neue Leistungen vor; gespeichert wird erst nach deiner Bestätigung, nicht zuordenbare Zeilen werden angezeigt und nie geraten.
2. **Gruppen bilden:** Gruppen zufällig zusammenstellen, dabei Wünsche und Ausschlüsse beachten, Tischkarten drucken.
3. **Wochenplaner** mit Anbindung an den Stundenplan.
4. **Weitere Notensysteme**, zum Beispiel die Buchstabennoten A bis F.
5. **Handy und Tablet:** weiterer Feinschliff nach Tests auf echten Geräten.
6. **Weitere Schulformen:** freie Bereiche statt der vier festen, andere Skalen und eine Auswahl der Schulform beim ersten Start. Nach Bedarf, deshalb sind Rückmeldungen von Lehrkräften anderer Schulformen besonders willkommen.

Spätere Idee: die Benotung als E-Mail-Entwurf mit PDF. Das Plugin verschickt nie selbst etwas.

Rückmeldungen und Wünsche sind als GitHub-Issue willkommen.

## Mitmachen

Classbinder ist aus dem eigenen Schulalltag entstanden und wird mit Unterstützung von KI entwickelt. Abgenommen wird jede Version ausschließlich von einem Menschen.

Die Veröffentlichung soll anderen Lehrkräften nützen und zugleich Rückmeldungen einholen. Anregungen und Ideen sind willkommen, und wer einen Fehler findet, meldet ihn bitte. Am besten geht beides als [Issue](https://github.com/niklasteich/obsidian-classbinder/issues/new/choose). Issues und Pull Requests werden nicht automatisiert bewertet oder übernommen. Jeder Beitrag wird persönlich geprüft, daher kann eine Antwort etwas dauern.

**Bitte niemals echte Schülerdaten in Issues, Screenshots oder Dateien einstellen.**

## Verantwortung und Haftung

**Verantwortung der Lehrkraft.** Classbinder ist ein Hilfsmittel. Bepunktung, Notenfindung und Notengebung liegen allein in der Verantwortung der Lehrkraft. Alle berechneten Werte, Darstellungen, Auswertungen und Ausdrucke sind Vorschläge. Prüfen Sie sie vor jeder Verwendung sorgfältig auf Richtigkeit und Plausibilität. Maßgeblich sind die geltenden Vorschriften und das Leistungskonzept Ihrer Schule.

**Haftung.** Classbinder wird kostenlos und ohne Gewähr für Richtigkeit, Vollständigkeit und Fehlerfreiheit bereitgestellt. Der Autor haftet nicht für Schäden, die durch Rechenfehler, fehlerhafte Darstellungen oder Auswertungen oder durch Datenverlust entstehen. Dies gilt nicht bei Vorsatz und grober Fahrlässigkeit, bei der Verletzung von Leben, Körper oder Gesundheit sowie in allen Fällen, in denen das Gesetz eine Haftung zwingend vorschreibt.

Diese Fassung ist maßgeblich; die englische Fassung in [README.md](README.md#responsibility-and-liability) ist eine Übersetzung.

## Lizenz

[MIT](LICENSE). Mitgelieferte Fremdsoftware: [`THIRD-PARTY-NOTICES.md`](THIRD-PARTY-NOTICES.md). Zusätzlich gilt der Abschnitt [Verantwortung und Haftung](#verantwortung-und-haftung).

Autor: Niklas Teich ([@niklasteich](https://github.com/niklasteich)).
