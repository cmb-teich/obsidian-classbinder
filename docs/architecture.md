# Aufbau des Codes

Drei Schichten; Abhängigkeiten zeigen nur nach innen.

| Schicht | Ordner | Aufgabe |
|---|---|---|
| Kern | `src/core` | Reine Funktionen: exaktes Rechnen (`math`), Datenformen (`schemas`), Notenbildung (`grading`), Kurse (`course`), Auswertungen (`report`), Umstellung der Datenform (`migrate`), alle Texte (`messages.ts`, `messages-en.ts`). Kein Obsidian, kein Dateizugriff. |
| CLI | `src/cli` | Liest und schreibt Dateien, nutzt nur `src/core/index.ts`. Dient der Gegenrechnung mit der Python-Referenz. |
| Plugin | `plugin/src` | Obsidian: Dateizugriff, Ansichten, Dialoge, Einstellungen, Sicherung, Export. Entscheidungen und Rechnungen stehen in einfachen Modulen neben den Ansichten und werden ohne Obsidian getestet. |

Im Kern gilt `report` → `course` → `grading` → `schemas` / `math`, nie umgekehrt. Noten und Prozent teilen sich einen Weg (`grading/calculate-student.ts`); der Unterschied ist eine kleine Strategie (`grading/way.ts`).

## Die Ansichten

Die Ansichtsklassen halten nur den Zustand und schalten zwischen den Modi um. Was zeichnet oder entscheidet, ist eine Funktion in einem eigenen Modul, die die Ansicht als ersten Parameter bekommt.

| Modul | Zeichnet / entscheidet |
|---|---|
| `view.ts` | Gerüst der Notenansicht: Zustand, Laden, Speichern mit Rückgängig, Modi, Tastatur |
| `view-table.ts`, `view-details.ts` | Die Notentabelle und ihre Leistungsspalten |
| `view-panel.ts` | Das Seitenfeld einer Person: Note, Hinweise, Bemerkungen, Herleitung |
| `view-lesson.ts`, `view-assessment.ts` | Die beiden Eingabemodi |
| `view-toolbar.ts`, `view-widgets.ts`, `view-stats.ts` | Werkzeugleiste, gemeinsame Knöpfe und Auswahlen, Auswertung |
| `view-start.ts`, `view-notes.ts`, `view-print.ts` | Erster Start und Einrichtung, Tab Notizen, Drucken |
| `admin-view.ts` und `admin-*.ts` | Verwaltung: Bereiche Noten (Schlüssel, Gewichte), Fächer, Klassen, Druck, Datenablage, Sicherung; `admin-areas.ts` kennt Reihenfolge und Startseite |

Regeln: eine Datei bleibt unter etwa 400 Zeilen, eine Funktion unter etwa 40 (Ausnahmen werden vor jedem Release begründet); keine zirkulären Importe; neue Logik beginnt als einfaches Modul mit Test und wird danach an die Ansicht angeschlossen.

## Schreiben

Jede Änderung läuft über `view.write` (Rückgängig, Prüfung, dass sich keine Datei zwischenzeitlich geändert hat, Zurücksetzen bereits geschriebener Dateien, wenn ein Schreibzugriff fehlschlägt). Umstellung, Sicherung und Wiederherstellung haben eigene Tests, auch mit Abbruch an jedem einzelnen Schreibzugriff.
