# 2 Klassen und Schülerinnen und Schüler anlegen

Bevor du Noten einträgst, legst du deine Klassen an und füllst sie mit Namen. Das geht von Hand oder mit einer Klassenliste aus Untis. Alles dazu findest du in der **Verwaltung**: der Reiter oben rechts neben **Noten**. Links wählst du den Bereich, hier **Klassen**.

![Verwaltung › Klassen: die Klassen mit Zahl der Schüler und Fächern](bilder/classes.png)

## Eine Klasse anlegen

1. Öffne die **Verwaltung** und klicke bei **Klassen** auf **Klasse anlegen**.
2. Trage den **Klassennamen** ein, wie er im Stundenplan steht, z. B. „AX24“.
3. Wähle den **Notenschlüssel** der Klasse. Er bestimmt, wie gerechnet wird, z. B. ob Noten, Notenpunkte oder Prozent gelten. Vorgabe ist „Anlage A“; mitgeliefert sind außerdem „Anlage B/C und AV“, „Anlage D (EF)“, „Anlage D (Q1/Q2)“ und „IHK“.
4. Hake die **Fächer** an, die die Klasse hat. Fehlt eins, legst du es vorher unter **Verwaltung › Fächer** an und weist es der Klasse danach zu (Seite 3); der Dialog sagt das unter den Haken.
5. Klicke auf **Anlegen**.

![Dialog „Klasse anlegen“ mit Klassenname, Notenschlüssel und den Fächern zum Anhaken](bilder/class-new.png)

Weitere Fächer weist du später auf der Seite der Klasse zu; das beschreibt Seite 3.

## Namen von Hand eintragen

1. Klicke in der Liste auf die Klasse. Ihre Seite zeigt die Fächer und darunter die Schülerinnen und Schüler. Klicke bei **Schüler** auf **Schüler hinzufügen**.

![Seite der Klasse AX23: Fächer mit Gewichtung, darunter die Schülerinnen und Schüler mit Kürzel und Zugangsdatum](bilder/admin-class.png)
2. Schreibe einen Namen je Zeile, als „Vorname Nachname“ oder „Nachname, Vorname“.
3. Prüfe das Datum unter **Zugang ab**.
4. Klicke auf **Schüler hinzufügen**.

![Dialog „Schüler hinzufügen“ mit zwei Namen und dem Zugangsdatum](bilder/students-add.png)

Jede Person bekommt ein zufälliges **Kürzel** wie „GV390“. In den Notendaten steht nur dieses Kürzel; der Name steht allein in der Schlüsseldatei (siehe [Seite 1](01-einrichten.md)). Ohne Schlüsseldatei kannst du keine Namen eintragen.

## Klassenliste aus Untis übernehmen

1. Exportiere in Untis die Klassenliste als CSV: *Unterricht › Klasse › Berichte › „Schüler\*innen im Unterricht“*.
2. Öffne in der Verwaltung die Klasse und klicke bei **Schüler** auf **Aus CSV importieren**.
3. Klicke auf **Datei wählen** und wähle die exportierte Datei. Noch wird nichts gespeichert.
4. Classbinder zeigt dir, was sich ändern würde:
   - **Neu in der Klasse:** Namen, die noch fehlen.
   - **Schon in der Klasse:** Namen, die es schon gibt. Fehlende E-Mail-Adressen werden ergänzt.
   - **Ausgetreten laut Untis:** Namen mit Austrittsdatum. Sie bekommen dieses Datum als Abgang.
   - **Andere Klasse, nicht übernommen:** Zeilen einer anderen Klasse. Steht hier fast alles, hast du vermutlich die falsche Datei gewählt.
5. Klicke auf **Änderungen übernehmen**.

Übernommen werden nur Name, Vorname, Klasse, Eintritt, Austritt und E-Mail. Geschlecht und Telefonnummern bleiben außen vor. Die Datei selbst wird nicht gespeichert; lösche sie nach dem Import aus deinem Download-Ordner.

Du kannst den Import später mit einer neueren Liste wiederholen. Er ergänzt dann nur, was neu ist.

## Wenn jemand geht oder wechselt

Klicke in der Liste der Schülerinnen und Schüler auf ··· neben dem Namen:

- **Abgang eintragen:** Wähle den letzten Tag in der Klasse. Noten und Kürzel bleiben erhalten.
- **In andere Klasse wechseln:** Das Kürzel bleibt gleich; in der alten Klasse endet die Zugehörigkeit am Tag vor dem Wechsel.
- **Name, E-Mail und Spitzname ändern:** etwa nach einer Namensänderung. Die Noten bleiben beim Kürzel. Das Feld **Spitzname (optional)** ist für alle, die lieber so angesprochen werden: Er steht dann in Klammern hinter dem Namen („Alexander Beispiel (Alex)“), solange Namen angezeigt werden; mit dem Auge ausgeblendet verschwindet auch er. Sortiert wird weiter nach dem offiziellen Namen. Er steht nur in der Schlüsseldatei (höchstens 30 Zeichen).

![Dialog „Name und E-Mail“ mit Vorname, Nachname, E-Mail und dem Feld „Spitzname (optional)“](bilder/person-edit.png)

Eine Klasse, die du nicht mehr unterrichtest, kannst du mit dem Knopf **Archivieren** oben auf ihrer Seite ablegen. Sie wandert in der Klassenliste in den eingeklappten Abschnitt **Archiviert (n)**, ihre Noten und Kürzel bleiben erhalten, und du kannst sie jederzeit mit **Wieder aktivieren** zurückholen. In den Auswahlen der Noten und der Notizen steht sie hinter den anderen Klassen mit dem Zusatz „(archiviert)“, damit du ihre alten Noten ansehen kannst; beim Start wird nie eine archivierte Klasse vorgewählt.

## Stolperstellen

- **„Für Namen brauchst du eine Schlüsseldatei.“** Lege sie zuerst unter **Verwaltung › Datenablage** fest ([Seite 1](01-einrichten.md)).
- **Spalten fehlen beim Import.** Die Datei braucht die Spalten Langname (oder Nachname), Vorname und Klasse. Aus Untis passt der Bericht „Schüler\*innen im Unterricht“.
- **Zeilen werden übersprungen.** Die Hinweise unter „Hinweise zur Datei“ nennen die Zeile und den Grund, z. B. ein Datum nicht im Format TT.MM.JJJJ.

---

[← 1 Einrichten](01-einrichten.md) · [Startseite](README.md) · [Weiter: 3 Fächer, Gewichtung und Notenschlüssel →](03-faecher-gewichtung-notenschluessel.md)
