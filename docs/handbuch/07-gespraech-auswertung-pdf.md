# 7 Notengespräch, Auswertung und Benotung als PDF

Wenn die Noten stehen, hilft Classbinder beim Gespräch mit der Schülerin oder dem Schüler, gibt dir einen Überblick über den ganzen Kurs und erstellt auf Wunsch eine Benotung als PDF.

## Die Gesprächsansicht

Die Gesprächsansicht zeigt eine einzelne Person in Ruhe, ohne die Noten der anderen. So kannst du den Bildschirm im Gespräch zeigen.

1. Klicke in der Notentabelle auf einen Namen.
2. Klicke in der rechten Spalte auf **Gesprächsansicht**.
3. Mit ← und → oder den Knöpfen oben wechselst du zur vorigen oder nächsten Person.

![Gesprächsansicht: Endnote, Leistungen je Bereich mit Anteil, Verlauf der Mitarbeit und Bemerkungen](../assets/conversation.png)

Zu sehen sind die Endnote, die Leistungen je Bereich mit ihrem Anteil, der Verlauf der Mitarbeit, die Bemerkungen aus den Stunden und unten der Rechenweg. Hat ein Bereich noch keine Note, steht dort, dass die übrigen Bereiche bis dahin mehr zählen.

Auf einem zweiten Bildschirm öffnest du die Ansicht mit **In eigenem Fenster** (nur am Computer).

**Vor dem Beamer:** Der Knopf mit dem durchgestrichenen Auge oben rechts in der Notentabelle blendet alle Namen aus; dann stehen nur Kürzel da, und Notizen und Farbpunkte sind verborgen. Die Mitarbeitsliste als PDF kannst du ebenfalls mit Kürzeln statt Namen erstellen (Seite 4).

## Notizen

Für längere Gedanken, etwa zur Vorbereitung eines Gesprächs, gibt es Notizen. Sie sind gewöhnliche Markdown-Dateien in deinem Vault; du schreibst sie in Obsidian wie jede andere Notiz.

![Reiter Notizen: links die Liste, rechts eine geöffnete Notiz](../assets/notes.png)

**Notiz schreiben**
1. Öffne oben den Reiter **Notizen** und wähle Halbjahr und Klasse.
2. Dort stehen die **Klassennotiz**, die **Fächer** und alle **Schülerinnen und Schüler**. Klicke auf eine Zeile: Die Notiz öffnet sich neben der Ansicht, mit einem neuen Eintrag für heute. Der Cursor steht schon darin.
3. Alternativ: **Notiz** in der rechten Spalte der Notentabelle oder in der Gesprächsansicht, oder der Befehl **Notiz schreiben** (suchen und öffnen).
4. Für eigene Notizen, etwa einen Elternabend, klicke auf **Neue Klassennotiz** und gib einen Titel ein.

**Wie die Dateien heißen und aufgebaut sind**
- Eine Datei je Klasse, Fach und Person und Schuljahr, im Ordner für Notizen (Standard `Classbinder/Notizen`, einstellbar unter **Verwaltung › Datenablage**): zum Beispiel `2026-27/AX23/Fächer/AX23 (D).md`. Die Klassennotiz heißt `AX23 (Allgemein).md`, die Notiz einer Person `AX23 (KX482).md`, nur mit dem Kürzel.
- Jeder Eintrag ist ein Abschnitt mit Datum und Wochentag als Überschrift, der neueste oben, zum Beispiel `## 2026-12-24 (Do)`. Darunter schreibst du frei, mit allem, was Obsidian kann.
- Einen Eintrag, den du anlegst und leer lässt, räumt Classbinder wieder weg. Text, den du geschrieben hast, entfernt es nie.
- Du darfst die Dateien selbst bearbeiten, verschieben und umbenennen. Ändert sich das Kürzel eines Fachs oder wechselt eine Person die Klasse, benennt Classbinder die Notizen mit um. Ist der neue Name schon vergeben, bleibt die Notiz unter ihrem alten Namen liegen und es erscheint ein Hinweis.
- Mit dem Papierkorb in der Liste löschst du eine Notiz (nach einer Rückfrage; sie kommt in den Papierkorb, so wie Obsidian eingestellt ist).

**Neues Schuljahr:** Beim Anlegen des nächsten Halbjahrs fragt Classbinder, ob die Notizen der Klasse ins neue Schuljahr kopiert werden sollen. Die alten bleiben unverändert.

**Gesprächsnotizen früherer Versionen** (bis 1.2) werden beim ersten Start einmal in die Notizen der Personen übernommen, mit einer Zeile, woher sie stammen. Die alten Dateien bleiben liegen.

**Datenschutz**
- Notizen sind nur für dich: Sie kommen nie ins PDF und sind in der Ansicht verborgen, solange die Namen ausgeblendet sind.
- Notizen sind **nicht** in den Sicherungen von Classbinder. Sichere den Notizordner zusammen mit deinem Vault.
- Schreibe in Notizen zu Personen nur das Kürzel, keine Namen. Wie lange du solche Notizen aufbewahren darfst, klärst du mit deiner Schule.

## Die Auswertung

Klicke oben auf **Auswertung**, um den ganzen Kurs zu sehen:

- **Endnoten:** wie viele Einsen, Zweien usw. es gibt.
- **Kursschnitt je Bereich:** wo der Kurs stark oder schwach ist.
- **Mitarbeit im Kurs:** der Kursschnitt je Stunde über das Halbjahr.
- **Verteilung je Leistung:** die Noten jeder Klassenarbeit und Teilleistung.

![Auswertung mit Verteilung der Endnoten, Schnitt je Bereich und Verlauf der Mitarbeit](../assets/stats.png)

Unter jedem Diagramm zeigt **Werte als Tabelle** dieselben Zahlen als Tabelle. **Zurück zur Tabelle** bringt dich zur Notentabelle.

## Benotung als PDF

Die Benotung ist ein schlichtes A4-Blatt mit Endnote, Begründung je Bereich, Verlauf der Mitarbeit, allen Leistungen und einer Zeile für Datum und Unterschrift.

![Benotung als PDF für Testperson 03](../assets/sheet.png)

**Für eine Person:** Klicke auf den Namen und in der rechten Spalte neben **Gesprächsansicht** auf das **Drucker-Symbol**. Das geht auch in der Gesprächsansicht mit dem Drucker-Symbol neben **Notiz**.

![Rechte Spalte zu einer Person: Gesprächsansicht, Benotung als PDF, eigene Endnote, Vornote und Verlauf der Mitarbeit](bilder/panel.png)

**Für die ganze Klasse:** Klicke oben rechts in der Notentabelle auf das **Drucker-Symbol** und wähle **Benotungen**. Ein Druckauftrag bzw. ein PDF enthält dann eine Seite je Person.

Im Dialog wählst du unter **Inhalt der Benotung**, was hinein soll: Einzelleistungen, Verlauf der Mitarbeit, Rechenweg, Bemerkungen aus den Stunden und den Kursschnitt. Die Auswahl gilt nur für diesen Export; die Grundeinstellung steht unter **Verwaltung › Druck**. Deine Notizen kommen nie ins PDF. Der Knopf **Drucken …** ist vorausgewählt; Namen im PDF siehst du im Dialog als Hinweis.

![Dialog „Drucken / PDF“ mit der Auswahl „Was soll gedruckt werden?“, Namen oder Kürzeln auf dem Blatt, dem Ordner zum Speichern und den Knöpfen „Abbrechen“, „Als PDF speichern“ und „Drucken …“](bilder/print-dialog.png)

Die PDFs landen im Ordner **Classbinder/Ausdrucke**, darunter je Schuljahr und Klasse, z. B. `Classbinder/Ausdrucke/2026-27/AX23`. Den Ordner, deinen Namen unter der Unterschrift, Titel, Schulname und Fußzeile stellst du unter **Verwaltung › Druck** ein.

![Verwaltung › Druck: Ordner für PDFs, Name der Lehrkraft und Inhalt der Benotung](bilder/print.png)

## Notenübersicht als PDF

Die Notenübersicht ist ein A4-Blatt im Querformat mit dem ganzen Kurs: je Person die Einzelleistungen je Bereich mit Datum, der Schnitt des Bereichs mit seiner Gewichtung, die Mitarbeit, die Vornote (nur dort, wo sie zählt), die Dezimalnote und die Endnote in Fettdruck. Ein Stern an der Endnote heißt: selbst gesetzt. Die Fußzeile zeigt den Schnitt der Dezimalnoten (bei Notenpunkten den Punktedurchschnitt) neben dem Schnitt der Endnoten und die Verteilung der Endnoten, gelesen als „Anzahl × Note“ (z. B. 8 × 2 = achtmal die Note 2), bei Punkten als „Anzahl × Punkte“ (2 × 9 P.); bei Punkten stehen nur die vergebenen Werte da.

![Notenübersicht als PDF für den ganzen Kurs](../assets/overview.png)

Klicke oben rechts in der Notentabelle auf das **Drucker-Symbol** (links neben dem Auge) und wähle **Notenübersicht**. Im Dialog stehen **Auf dem Blatt**: Namen oder Kürzel, und der Ordner zum Speichern. Sind die Namen gerade ausgeblendet, ist Kürzel vorausgewählt; mit Kürzeln steht kein Name auf dem Blatt. Hat jemand in der Klasse einen Spitznamen und werden Namen gedruckt, gibt es **Spitznamen anzeigen** (zunächst „Nein“); das gilt für Notenübersicht, Mitarbeitslisten und Kürzelliste. Die Benotungen tragen immer nur den offiziellen Namen.

Bis zu 30 Personen passen auf eine Seite. Bei mehr Personen läuft die Tabelle auf weitere Seiten, der Kopf steht auf jeder. Sind es sehr viele Leistungen, lässt Classbinder zuerst die Einzelleistungen der Bereiche mit dem geringsten Gewichtung weg (bei gleichem Gewichtung zuerst im breiteren Bereich; die Schnitte bleiben) und nennt die betroffenen Bereiche in der Fußzeile; die Schrift wird nie kleiner als 7,5 pt. Notizen und Bemerkungen kommen nicht ins PDF. Auch Kurse mit Notenpunkten (Q1/Q2) und abgeschlossene Halbjahre lassen sich so drucken.

## Auswertung als PDF

Auch die Auswertung gibt es als A4-Blatt im Querformat, eine Seite mit demselben Kopf wie die Notenübersicht: oben die Kennzahlen (Personen, Dezimalnoten Ø bzw. Punktedurchschnitt, Endnoten Ø), darunter die Verteilung der Endnoten, der Schnitt je Bereich und die Mitarbeit im Verlauf, unten die Verteilung je Leistung. An den Diagrammen stehen die Werte ausgeschrieben; das Blatt ist schwarz-weiß-tauglich und enthält weder Namen noch Kürzel. Bei sehr vielen Leistungen laufen sie auf einer Folgeseite weiter, die Schrift wird nie kleiner als 7,5 pt.

Klicke in der Auswertung oben rechts auf das **Drucker-Symbol**; **Auswertung** ist schon gewählt. Der Verlauf der Mitarbeit zeigt die Werte unter den Tiefpunkten und sonst über den Punkten; bei vielen Stunden stehen nur so viele Werte, wie ohne Überlappung passen. Bei Notenpunkten steht im Titel „(Noten 1 bis 6)“, denn die Mitarbeit wird immer in Noten bewertet.

![Auswertung als PDF: Kennzahlen, Endnoten, Schnitt je Bereich, Mitarbeit im Verlauf und Verteilung je Leistung, ohne Namen](../assets/evaluation.png)

## Drucken oder als PDF speichern

Alles, was auf Papier oder als PDF geht, liegt hinter einem Symbol: dem **Drucker-Symbol** (Tooltip: „Drucken oder als PDF speichern“) oben rechts in der Notentabelle, in der Auswertung, in der rechten Spalte einer Person, in der Gesprächsansicht und in **Stunde benoten**. Der Dialog fragt, was gedruckt werden soll (Notenübersicht, Auswertung, Benotungen, Mitarbeitslisten, Kürzelliste), und bietet zwei Wege:

- **Drucken …** öffnet den Druckdialog deines Systems, in dem du Drucker, Exemplare und Seiten wählst. Es entsteht keine Datei. Brichst du dort ab, bleibt der Dialog von Classbinder offen; eine Fehlermeldung gibt es dafür nicht.
- **Als PDF speichern** legt das PDF im **Ordner zum Speichern** ab. Der Ordner gilt nur dafür.

Mit einer eigenen Typst-Vorlage für die Benotungen geht nur **Als PDF speichern**, denn Typst erzeugt immer eine Datei; **Drucken …** ist dann ausgeblendet.

## Stolperstellen

- **Kein Drucken und kein PDF auf Tablet oder Handy.** Beides geht nur in Obsidian auf dem Computer; das Drucker-Symbol fehlt dort.
- **Die PDFs enthalten Namen.** Lege den Zielordner so, wie es deine Schule für Notenunterlagen erlaubt, und gib die Blätter nur an die betroffene Person weiter.
- **Bemerkungen im PDF.** Sie kommen nur hinein, wenn du sie beim Export ankreuzt. Lies sie vorher noch einmal.
- **Eigene Vorlage.** Wer das Blatt anders gestalten möchte, kann eine eigene Typst-Vorlage nutzen; das beschreibt [Eigene Typst-Vorlage](../typst-vorlage.md).

---

[← 6 So entsteht die Note](06-so-entsteht-die-note.md) · [Startseite](README.md) · [Weiter: 8 Halbjahr abschließen →](08-halbjahr-vornoten-sicherungen.md)
