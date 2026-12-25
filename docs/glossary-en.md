# Glossar Deutsch–Englisch der Oberfläche

Gilt für `src/core/messages-en.ts`. Die deutsche Fassung (`src/core/messages.ts`) ist die Quelle; jede Sprache hat dieselben Schlüssel und Platzhalter (Test `tests/core/languages.test.ts`).

## Entscheidungen

- **Sprache folgt Obsidian:** Obsidian auf Deutsch → Deutsch, jede andere Sprache → Englisch. Keine eigene Spracheinstellung.
- **Notenwörter bleiben deutsch**: „befriedigend (3)“, auch die Tendenzen in Q-Kursen („befriedigend minus“). Sie stammen aus den Notenschlüsseln und sind Daten.
- **Mitgelieferte Bereichsnamen werden übersetzt angezeigt**: Schriftliche Leistung und Klausuren → Exams (SL → E, einzelne: „E 1“), Mitarbeit → Participation, Teilleistung 1/2 → Partial assessment 1/2 (T1 → PA1). Nur Anzeige (`categoryLabel`): Die Datenablage behält die deutschen Namen, nichts wird umgeschrieben. Hat jemand einen Bereich umbenannt, bleibt sein Name in jeder Sprache.
- **Selbst benannte Dinge werden nicht übersetzt:** umbenannte Bereiche, Notenschlüssel („Anlage A“), Fächer, Klassen.
- **NRW-Begriffe bleiben deutsch oder werden kurz erläutert:** „Anlage A (vocational school)“, „Programme (Bildungsgang)“. „Anlage“ wird nicht übersetzt.
- **Benotungs-PDF:** Sprache wählbar in der Verwaltung unter „Druck“ („Sprache der Benotung“); die Notenwörter bleiben deutsch.
- **Zahlen und Daten:** Deutsch 2,75 und 17.11.2026; Englisch 2.75 und 17/11/2026. Eingaben akzeptieren Komma und Punkt.
- **Kommandozeile (`npm run grades`)** bleibt deutsch; sie schaltet die Sprache nie um.

## Begriffe

| Deutsch | Englisch |
|---|---|
| Endnote | final grade |
| Vorschlag | suggestion |
| selbst gesetzt | set by teacher |
| Dezimalnote | decimal grade |
| Punktedurchschnitt | points average |
| Vornote, Vorhalbjahr | previous term (Spalte: Previous) |
| Halbjahr | term (1. Halbjahr 2026/27 → Term 1 2026/27, kurz T1 26/27) |
| Mitarbeit | participation |
| Stunde benoten | grade lesson |
| Leistung | assessment |
| Klassenarbeit / Klausur | class test / exam |
| Bereich, Kategorie | category |
| Gewicht, Gewichtung | weight, weighting |
| Grundeinstellung | default |
| Kursschnitt | course average |
| Schnitt / Mittel | average / mean |
| Notenschlüssel | grading key |
| Anlage (Notenschlüssel der Klasse) | Anlage (grading key of the class) |
| Bildungsgang | programme (Bildungsgang) |
| Kürzel | code |
| Schlüsseldatei | key file |
| Datenablage | data store |
| Verwaltung | administration |
| Sicherung | backup |
| Bemerkung | remark |
| Notiz | note |
| Hinweis | note (Hinweise in der Tabelle) |
| Gesprächsansicht | conversation view |
| Benotung (PDF) | grade sheet |
| entschuldigt / nicht bewertet / steht aus | excused / not graded / outstanding |
| Abgang | leaving |
| Auswertung | statistics |
| Rückgängig | undo |
