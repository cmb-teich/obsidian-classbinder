# Datenformate (Schema-Version 3)

Alle Dateien sind JSON. Maßgeblich sind die zod-Schemas in `src/core/schemas/` (Eingaben) und `src/core/report/json-report.ts` (Ausgabe); diese Seite beschreibt sie für Menschen. Unbekannte Felder sind überall ein Fehler (Schutz vor Tippfehlern). Zuordnung deutscher Begriffe: `docs/glossary.md`.

Gemeinsame Regeln:
- **Kürzel** (`studentId`) passen zum Muster `^[A-Z]{1,2}[0-9]{2,4}$` (z. B. `S01`, `AB123`), sonst Fehler `E01`. Keine Namen, keine Initialen.
- **Ganze Note** = ganze Zahl 1 bis 6. **Datum** = `JJJJ-MM-TT`.
- **IDs** (`id`, `courseId`, `categoryId`, `term` …) sind nicht leere Texte. `overall` ist als Kategorie-ID reserviert. Die IDs von Kursen, Klassen und Notenschlüsseln werden Datei- oder Ordnernamen: kein `/`, kein `\`, nicht `.` oder `..`.
- Dateien mit Hülle tragen `"schema": 3`; die drei Listen (gesetzte Noten, Vorhalbjahr, Zugehörigkeit) sind reine Listen ohne Hülle.

## Eingaben im Datenordner (`--data`)

| Datei | Pflicht | Inhalt |
|---|---|---|
| `settings.json` | ja | Grundeinstellung und Patches je Kurs und Schüler |
| `courses.json` | ja | Kurse mit Notenschlüssel (`gradeKeyId`) |
| `classes/<Klasse>/class.json` | nein | `{"gradeKeyId", "isArchived"?}`: Notenschlüssel der Klasse (neue Fächer übernehmen ihn) |
| `subjects.json` | nein | `{"schema": 3, "subjects": [{"code", "name"?}]}`: Fächerliste; Klassen wählen Fächer daraus. `code` steht als `subject` im Kurs; ändert sich das Kürzel, ändert die Verwaltung `subject` in allen Kursen, die Kurs-ID bleibt. Fehlt die Datei, entsteht die Liste aus den Kursen. |
| `student-ids.json` | nein | Register aller je vergebenen Kürzel: `[{"studentId", "issuedOn"}]`, jedes Kürzel einmal, keine Namen |
| `entries.json` | ja | Einträge (Leistungen) |
| `manual-grades.json` | nein | gesetzte Noten |
| `previous-grades.json` | nein | Noten des Vorhalbjahres |
| `remarks.json` | nein | Bemerkung je Schüler und Stunde (`studentId`, `courseId`, `date`, `note` bis 500 Zeichen); nur lokal, nie in Ausgaben an Schülerinnen und Schüler |
| `notes/<studentId>.json` (Datenablage oben) | nein | Notiz je Schüler und Kurs (`courseId`, `updatedOn`, `text` bis 20 000 Zeichen); unter dem Kürzel abgelegt, damit sie über Klassen- und Schuljahreswechsel erhalten bleibt; **personenbezogener Freitext**, nur lokal, nie im PDF, verborgen bei ausgeblendeten Namen |
| `lesson-notes.json` | nein | Notiz je Kurs und Tag (`courseId`, `date`, `note` bis 2000 Zeichen); nur lokal, nie in Ausgaben an Schülerinnen und Schüler |
| `memberships.json` | nein | Zugehörigkeit zum Kurs; in der Datenablage sonst die Klassenliste |

### `settings.json`
```json
{"schema": 3, "defaults": { …Profil… }, "gradeLabels"?: {"1": "sehr gut", …, "6": "ungenügend"}, "courses": {"<Kurs-ID>": { …Patch… }}, "students": {"<Kurs-ID>": {"<Kürzel>": { …Patch… }}}}
```
`courses`, `students` und `gradeLabels` dürfen fehlen. `gradeLabels` sind die Bezeichnungen der Noten 1 bis 6, einmal für alle Schlüssel (alle sechs, nicht leer); fehlt das Feld, gelten „sehr gut“ bis „ungenügend“. Punkte werden daraus abgeleitet: 15/14/13 sind die 1 plus/glatt/minus, 12/11/10 die 2, 9/8/7 die 3, 6/5/4 die 4, 3/2/1 die 5, 0 die 6. Je Note heißen die drei Punkte „plus“, glatt und „minus“; eine Ausnahme ist 4 Punkte: Sie heißen „schwach “ plus Bezeichnung der 4 (Vorgabe „schwach ausreichend“), wie in APO-BK Anlage D § 11 und APO-GOSt § 16 Absatz 2, in denen 6–5 Punkte „ausreichend“ und 4 Punkte „schwach ausreichend“ sind. Die Bezeichnungen sind reine Beschriftung und gelten auch in abgeschlossenen Halbjahren.

**Profil** (`defaults`, vollständig):

| Feld | Typ | Regel |
|---|---|---|
| `schema` | `2` | |
| `name` | Text | nicht leer |
| `gradeKeyId` | ID | Notenschlüssel; im Kurs-Patch oder am Kurs selbst gesetzt (Klasse oder Fach), nicht in der Grundeinstellung nötig |
| `allowsDecimalGrades` | ja/nein | erlaubt Noten wie 2,3 in Einträgen mit `scale: grade` und 10,5 bei `mark`; Grundeinstellung ja |
| `categories` | Liste von Kategorien | mindestens eine, IDs eindeutig |
| `previousTerm` | Objekt | siehe unten |
| `rounding.gradeFromAverage` | `truncateDecimal` · `halfToBetter` · `commercial` · `alwaysBetter` · `alwaysWorse` | Standard `truncateDecimal` |

**Kategorie:** `id`, `name`, `weight` (≥ 0), `scale` (`grade` · `percent` · `points`, Standardskala), `aggregation` (nur `mean`), `isActive` (ja/nein), `isRequired` (optional, ja/nein; ohne Note → `W07`), `plannedCount` (optional, ganze Zahl ab 1: geplante Anzahl im Halbjahr, nur Anzeige „1 von 2“ im Plugin; die Rechnung beachtet es nicht), `plannedMax` (optional, obere Grenze einer Spanne wie „2–3“, nur Anzeige).

**Profil:** „Schriftliches Fach: Nein“ ist `categories.written.isActive: false` im Kurs; „Hinweis bei fehlender schriftlicher Note“ ist `categories.written.isRequired`. Wochenstunden gibt es seit 1.5 nicht mehr; die geplante Zahl je Bereich (`plannedCount`, `plannedMax`) stellt man je Fach selbst ein.

**Vorhalbjahr** (`previousTerm`): `isActive` (ja/nein), `mode` (`share` = Anteil in % der Gesamtnote, 0 bis 100 · `weight` = weitere Kategorie mit dieser Gewichtung, ≥ 0), `value`, `basis` (`final` = gesetzte, sonst berechnete Note · `calculated` = nur berechnete), `isLenient` (optional, Standard nein; zählt nur, wenn es die Note verbessert).

**Patch** (Kurs und Schüler): dieselben Felder, alle optional; Objekte werden feldweise zusammengeführt. `categories` als Objekt nach ID (`{"assessment2": {"weight": 0}}`) oder als Liste mit `id`; eine neue Kategorie braucht alle Pflichtfelder. Das Ergebnis nennt je Feld die Herkunft (`default` · `course` · `student`).

### `courses.json`
```json
{"schema": 3, "courses": [{"id": "AX23-D", "className": "AX23", "subject": "D", "term": "2026/27-1", "gradeKeyId": "anlage-b-c"}]}
```
`gradeKeyId` ist die ID eines Notenschlüssels (mitgeliefert: `anlage-a`, `anlage-b-c`, `anlage-d-ef`, `anlage-d-q`, `ihk`). Fehlt der Schlüssel: Fehler `E05`. Kurs-IDs eindeutig.

### `entries.json`
```json
{"schema": 3, "term": "2026/27-1", "entries": [
  {"id": "e001", "studentId": "S01", "courseId": "AX23-D", "categoryId": "written", "scale": "percent", "value": 74}]}
```

| Feld | Pflicht | Regel |
|---|---|---|
| `id` | ja | eindeutig in der Datei, sonst `E03` |
| `studentId`, `courseId`, `categoryId` | ja | Kurs muss in `courses.json` stehen, Kategorie im Profil |
| `scale` | ja | `grade` (1 bis 6, ganz; Dezimal nur mit `allowsDecimalGrades`) · `percent` (0 bis 100) · `points` (0 bis `max`) · `mark` (Notenpunkte 0 bis 15, nur in Kursen mit Punkten; Dezimal nur mit `allowsDecimalGrades`) |
| `value` | ja, außer bei `notGraded`, `excused`, `pending` | Zahl im Bereich der Skala |
| `max` | bei `points` | > 0 |
| `weight` | nein | > 0, Standard 1 |
| `status` | nein | `graded` (Standard) · `notGraded` · `excused` · `pending` (`W04`); nur `graded` zählt |
| `term` | nein | Zeitraum dieses Eintrags, sonst der der Datei; anderer Zeitraum als der Lauf → zählt nicht, `W05` |
| `gradeKeyId` | nein | Schlüssel nur für diesen Eintrag |
| `origin` | nein | `{"courseId", "note"?}` für mitgebrachte Leistungen |
| `kind`, `date`, `lessonId` | nein | Zusatz der Leistung (frei, höchstens 40 Zeichen im Plugin, z. B. „Präsentation“; „Klassenarbeit“ bzw. „Klausur“ setzt das Plugin selbst), Datum, Stunden-ID. Alle Einträge einer Leistung tragen denselben Zusatz; hat ein Bereich nur eine Leistung, zeigt das Plugin ihn am Bereichsnamen: „Teilleistung 1 (Präsentation)“ |
| `addition` | nein | Nur wenn ein getippter Zusatz genau wie ein vom Plugin gesetztes Wort lautet („Klausur“, „Klassenarbeit“, „Exam“, „Class test“): Der Zusatz steht dann hier, das automatische Wort bleibt in `kind`. Sonst steht der Zusatz in `kind` und `addition` fehlt. Beim Lesen gilt `addition`, wenn vorhanden. Unsichtbare Zeichen werden beim Lesen entfernt und beim Speichern nicht geschrieben. Plugin-Version 1.3.x kennt das Feld nicht und lehnt eine Datei damit ab (strenges Schema); deshalb wird es nur in diesem Sonderfall geschrieben. |

Kein Freitextfeld für Bemerkungen.

### `manual-grades.json`
`[{"studentId", "courseId", "term", "level", "grade", "reason"?, "setOn"}]` – `level` ist `overall` (Endnote) oder eine Kategorie-ID (ersetzt den Kategoriewert); `grade` bei `overall` ganze Note, bei einer Kategorie 1 bis 6 mit höchstens einer Nachkommastelle (z. B. 2,3); `reason` höchstens 200 Zeichen, nur Stichworte, steht nur in `result.json`; je Schüler, Kurs, Zeitraum und Ebene höchstens eine.

### `previous-grades.json`
`[{"studentId", "suggested"?, "manual"?}]` – mindestens eine der beiden Noten, je Kürzel höchstens ein Eintrag. Gehört immer zum berechneten Kurs.

### `memberships.json`
`[{"studentId", "courseId", "from", "to"?}]` – `from ≤ to`, keine überlappenden Zeitscheiben je Schüler und Kurs; Einträge mit Datum außerhalb → `W06`. Jedes Kürzel bekommt eine Zeile im Ergebnis, auch ohne Note; für die Note selbst ohne Bedeutung.

### `classes/<Klasse>/members.json` (nur Datenablage, `--store`)
`[{"studentId", "from", "to"?}]` – Schülerliste der Klasse, gleiche Regeln wie oben, ohne `courseId`. Gilt für jeden Kurs der Klasse ohne eigene `memberships.json` (`docs/data-storage.md`).

### Notenschlüssel (`fixtures/grade-keys/*.json`, sonst `--grade-keys`)
`{"schema": 3, "id", "name", "type": "percentSteps", "calc"?, "halfToBetter"?, "rounding"?, "writtenName"?, "steps": [{"grade": 1, "minPercent": 90}, …] }` – genau die Noten 1 bis 6 in Reihenfolge, Grenzen streng fallend, letzte 0; Grenze „ab, einschließlich“, nicht gerundet. Ungültig → `E05`. Weitere Felder: `rounding` und `writtenName` (was ein Fach mit diesem Schlüssel nutzt, wenn es nichts Eigenes einstellt, z. B. Q1/Q2: `halfToBetter`, „Klausuren“); `calc` (`marks` = Rechnen mit Noten, Standard · `percent` = Rechnen in Prozent, die Note erst am Ende, nur bei Noten 1 bis 6, wie der IHK-Schlüssel); `halfToBetter` (Schalter „Genau x,5 zählt zur besseren Note“; fehlt das Feld, gilt bei Noten und Punkten **an**, bei `percent` **aus**; gespeichert wird nur, was davon abweicht). Bei Noten: ein auf eine Stelle abgeschnittener Gesamtwert x,5 gehört bei an zur besseren Note (Bänder bis x,5), bei aus zur schlechteren (Bänder bis x,4); bei Punkten gilt für exakt x,5: an der bessere Punkt, aus der schlechtere; bei `percent` wirkt der Schalter beim Umrechnen Note → Prozent: an gibt 1,5/2,5/3,5/4,5/5,5 die untere Grenze der besseren Note, aus folgt die IHK-Tabelle. Er wirkt auch bei der Vorhalbjahr-Variante „wohlwollend“. Beim Rechnen in Prozent werden Noten eines Bereichs gemittelt, auf eine Stelle gekürzt und über den Schlüssel in Prozent verwandelt; Bereiche und Gesamtwert sind dann Prozent (`basis: "percent"` im Ergebnis), `decimalGrade` bleibt die Gesamtprozent auf eine Stelle gekürzt.

## Ausgabe `result.json`

```json
{"schema": 3, "courseId": "AX23-D", "term": "2026/27-1", "hints": [ … ], "students": [ … ]}
```
Exakte Werte stehen als `{"exact": "13/5", "decimal": "2.60"}` (Bruch und zwei Stellen nur zur Anzeige). Schüler sind nach Kürzel sortiert; gleiche Eingabe gibt byteweise gleiche Ausgabe.

| Feld je Schüler | Bedeutung |
|---|---|
| `studentId` | Kürzel |
| `categories[]` | `categoryId`, `name`, `nominalWeight`, `effectiveWeight` (Anteil am Mittel in % nach Renormierung, sonst `null`), `entryCount`, `entries[]` (`entryId`, `grade`), `value`, `calculatedValue`, `isManual` |
| `currentAverage` | Mittel der Kategorien oder `null` |
| `previousTerm` | `null` oder `grade`, `mode`, `share` (Anteil am Gesamtwert in %), `path` (`included` · `excluded`), `variants` (nur wohlwollend: beide Wege mit `total` und `grade`). Bei `W03` steht die Note mit `path: excluded` und Anteil 0 da. |
| `total` | Gesamtwert oder `null` |
| `decimalGrade` | Dezimalnote mit einer Stelle, abgeschnitten |
| `suggestedGrade`, `suggestedGradeLabel` | Vorschlag nach der Rundungsregel |
| `manualGrade` | gesetzte Endnote oder `null` |
| `finalGrade`, `finalGradeLabel` | Endnote = gesetzt, sonst Vorschlag |
| `manualReasons` | Begründung je Ebene (nur hier, nie in `result.md`) |
| `excludedCounts` | Anzahl `notGraded`, `excused`, `pending` |
| `origins` | Herkunft jeder Einstellung (`default` · `course` · `student`) |
| `steps` | „Wie kommt die Note zustande?“ in Sätzen |
| `hints[]` | `code` und `message` |

## Hinweise und Fehler

| Kennung | Bedeutung |
|---|---|
| `W01` | Summe der aktiven Gewichtungen ≠ 100, wird umgerechnet |
| `W02` | keine Kategorie mit Gewichtung belegt, keine Note |
| `W03` | nur das Vorhalbjahr ist belegt, keine Note |
| `W04` | Leistung steht aus (`pending`) |
| `W05` | Einträge aus anderen Zeiträumen nicht berücksichtigt (im Lauf, mit Anzahl) |
| `W06` | Eintrag außerhalb der Zugehörigkeit |
| `W07` | Pflichtkategorie ohne Note |
| `W08` | Eintrag oder gesetzte Note in abgeschalteter Kategorie zählt nicht |
| `E00` | sonstiger Eingabefehler |
| `E01` | Kürzel passt nicht zum Muster |
| `E03` | doppelte Eintrags-ID |
| `E05` | Notenschlüssel fehlt oder ist ungültig |
| `E06` | Kurs fehlt |

Fehler stoppen den Lauf vor jeder Berechnung (Exit-Code 1, Meldung mit Datei, Eintrag und Feld, keine Ausgabedatei). Hinweise stehen im Ergebnis (Exit-Code 0).

## Umstellung von 1.4 (Schema 2) auf 1.5 (Schema 3)

Beim ersten Öffnen mit 1.5 stellt das Plugin eine Datenablage mit Schema 2 selbst um, nachdem es alles geprüft und eine vollständige Sicherung in `.backups/vor-1-5` angelegt hat (bei Wiederholung `vor-1-5-2` usw.). Zuletzt wird `settings.json` geschrieben; eine unterbrochene Umstellung setzt beim nächsten Öffnen aus der Sicherung fort. Eine neuere Fassung der Dateien (Schema über 3) wird nicht angefasst.

| Vorher (Schema 2) | Nachher (Schema 3) |
|---|---|
| Kurs: `track`, `profileId`, `program` | Kurs: `gradeKeyId` |
| Klasse: `track`, `program` | Klasse: `gradeKeyId` (der Bildungsgang entfällt) |
| `settings.json`: `trackGradeKeys` (Schlüssel je Anlage) | entfällt; der Schlüssel steht an Klasse und Kurs |
| Profil: `hoursPerWeek` | entfällt; die daraus vorgeschlagene geplante Zahl wird einmal als `plannedCount`/`plannedMax` je Fach festgeschrieben |
| Notenschlüssel: `labels` (Bezeichnungen der Noten, je Schlüssel) | entfällt; die Bezeichnungen stehen einmal in `settings.json` (`gradeLabels`), übernommen vom ersten benutzten Schlüssel, dessen Bezeichnungen vom Üblichen abweichen. Beim Lesen wird ein `labels` im Schlüssel (auch in Exportdateien aus 1.4) übergangen |
| Profile je Anlage (`track-a` …) | entfallen; was sie anders machten (Gewichtungen, schriftliches Fach, Rundung, Name „Klausuren“) steht als Patch im Kurs bzw. im Schlüssel |

Die Noten ändern sich dabei nicht; ein Test rechnet jede Kombination vor und nach der Umstellung und vergleicht.
