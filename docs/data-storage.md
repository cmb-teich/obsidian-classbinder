# Datenablage

So legt Classbinder seine Daten ab. Alle Dateien sind JSON und liegen in einem Ordner deiner Wahl im Vault; Formate in `docs/schema.md`, Hinweise zum Datenschutz in `docs/datenschutz.md`.

## Aufbau
```
<Ablage>/
  settings.json            Grundeinstellung, Patches je Kurs und Schüler
  subjects.json            Fächerliste (Kürzel, Name); Klassen wählen daraus
  courses.json             alle Kurse mit Notenschlüssel
  student-ids.json         Register aller je vergebenen Kürzel (ohne Namen)
  grade-keys/              optional: eigene Notenschlüssel; sonst die mitgelieferten Beispielschlüssel
  notes/<Kürzel>.json      alte Gesprächsnotizen aus Version 1.2 und früher (werden einmal in die Markdown-Notizen übernommen; die Dateien bleiben)
  classes/
    AX23/
      class.json           Notenschlüssel, Bildungsgang (optional), archiviert (Verwaltung)
      members.json         Schülerliste der Klasse (seit wann, bis wann), gilt für alle ihre Fächer
  courses/
    AX23-D/               Kurs = Klasse + Fach
      entries.json         Einträge dieses Kurses
      manual-grades.json   gesetzte Noten
      previous-grades.json Vorhalbjahr
      lesson-notes.json    Notizen zur Stunde (später im Wochenplaner)
      remarks.json         Bemerkungen je Schüler und Stunde (nur lokal)
    AX23-E/           Förderkurs „E“: nur ein Teil der Klasse
      memberships.json     eigene Liste, ersetzt die Klassenliste für diesen Kurs
      …
```
- **Ein Ordner je Kurs:** Ein Kurs lässt sich für sich sichern, weitergeben oder archivieren; das Plugin liest später nur den gewählten Kurs. Der Ordnername ist die Kurs-ID (Buchstaben, Ziffern, Bindestrich).
- **Kurs = Klasse + Fach** (+ Halbjahr), wie eine Stunde in WebUntis. In der Oberfläche wählst du erst die Klasse, dann das Fach. Die Kurs-ID ist der Ordnername ohne Leerzeichen und Umlaute (`AX23-E`), angezeigt wird das Fach wie in `courses.json` („E“).
- **Schülerliste je Klasse:** `classes/<Klasse>/members.json` gilt für alle Fächer der Klasse; Zu- und Abgänge werden einmal gepflegt. Hat ein Kurs eine eigene `memberships.json` (Förderkurs, Teilungsgruppe), gilt für ihn nur diese.
- **Zugehörigkeit = Kursliste:** Jedes Kürzel der geltenden Liste bekommt eine Zeile, auch vor der ersten Note.
- **Profile und Schlüssel als Daten:** Gewichtungen, Rundung und Vorhalbjahr stehen in `settings.json` (Grundeinstellung, Kurs- und Schüler-Patches), der Notenschlüssel je Kurs in `courses.json` (neue Fächer übernehmen den der Klasse aus `class.json`), eigene Schlüssel in `grade-keys/`.
- **Umstellung auf 1.5:** Eine Ablage aus 1.4 wird beim ersten Öffnen umgestellt, nach einer vollständigen Sicherung in `.backups/vor-1-5` (Näheres in `docs/schema.md`).
- Formate der Dateien: `docs/schema.md`.

## Kommandozeile
`npm run grades -- calculate --store <Ablage> --course AX23-D` (statt `--data`). Beispiel mit erfundenen Daten: `--store fixtures/store`.

## Kürzel und Schlüsseldatei
- **Neue Kürzel sind zufällig:** zwei Buchstaben, zwei Ziffern und eine Prüfziffer (z. B. `KX487`), nie aus dem Namen abgeleitet, nie doppelt (`createStudentIds` im Core; die Zufallsquelle kommt von außen, der Core bleibt ohne Zufall). Die Prüfziffer ist die gewichtete Summe (Gewichtungen 1 bis 4, A=0 … Z=25) modulo 31; nur Summen unter 10 werden vergeben (rund 21 800 Kürzel). So fällt jedes einzelne falsche Zeichen und jeder Dreher zweier Nachbarn auf.
- **Register `student-ids.json`:** jedes je vergebene Kürzel mit Ausgabedatum, ohne Namen. Kürzel werden nie gelöscht und nie neu vergeben, auch nicht nach Abgang oder Archiv. Neue Kürzel meiden Register, alle Listen und die Schlüsseldatei (`takenStudentIds`). Beim Laden meldet das Plugin Kürzel, die in einer Liste stehen, aber nicht im Register, und Kürzel mit falscher Prüfziffer.
- **Schlüsseldatei** `Kürzel;Nachname;Vorname;E-Mail` (CSV, UTF-8, Kopfzeile `studentId;lastName;firstName;email`; die E-Mail darf leer sein). Hat jemand einen Spitznamen, bekommt die Datei eine fünfte Spalte `nickname` (Kopfzeile `studentId;lastName;firstName;email;nickname`); ohne Spitznamen bleibt es bei vier Spalten. Version 1.3.0 liest die fünfte Spalte nicht und schreibt sie beim nächsten Speichern der Schlüsseldatei nicht zurück. Ältere Dateien `studentId;name[;email]` bleiben lesbar: der Name wird beim Lesen am letzten Wort geteilt und beim nächsten Speichern im neuen Format geschrieben. Angezeigt wird „Vorname Nachname“, sortiert nach Nachname. Die Datei liegt **außerhalb der Ablage**; weder Core noch Kommandozeile lesen sie, nur das Plugin zeigt die Namen an. Wo sie liegt, entscheidest du (siehe `docs/datenschutz.md`).
- **Dummy:** `npm run dummy` (und jeder Testlauf) erzeugt die Ablage `fixtures/store/` (nicht im Repository) (3 Klassen, 4 Kurse mit Förderkurs und Q1-Kurs in Punkten, 60 zufällige Kürzel) und die Schlüsseldatei `out/dummy-key.csv` mit „Testperson 01“ usw. (von git ignoriert: Namen kommen nie ins Repository, auch keine erfundenen).

## Schülerimport aus Untis (Plugin)

Verwaltung › Klassen › Klasse › „Aus CSV importieren“ liest den Untis-Bericht „Schüler*innen im Unterricht“ als CSV nur im Speicher. Übernommen werden Langname, Vorname, Klasse, Eintritts- und Austrittsdatum und die E-Mail-Adresse; Geschlecht und Telefonnummern nie. Kürzel, Klassenliste und Register erhalten nur Kürzel und Daten; Namen und E-Mail-Adressen stehen ausschließlich in der Schlüsseldatei. Die CSV-Datei selbst wird nicht kopiert.
