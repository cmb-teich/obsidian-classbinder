# Eigene Typst-Vorlage für die Benotung

Ohne Einstellung erstellt das Plugin das eingebaute Standard-PDF: schlicht, schwarz/grau, ohne weiteres Programm. Wer ein eigenes Seitenbild will (Hausstil der Schule, Kopfzeile, Schriften), kann eine Vorlage für [Typst](https://typst.app) hinterlegen.

## Einrichten

1. Typst installieren, z. B. am Mac mit Homebrew: `brew install typst`.
2. Einen Ordner anlegen, darin die Datei **`benotung.typ`**. Ein lauffähiges Beispiel liegt in [`typst-vorlage/benotung.typ`](typst-vorlage/benotung.typ).
3. Optional: eigene Schriften in den Unterordner `fonts/` legen; das Plugin gibt ihn Typst mit.
4. In den Einstellungen unter **PDF-Bericht** den Ordner bei *Ordner einer eigenen Typst-Vorlage* eintragen. Die Zeile darunter meldet „Vorlage gefunden“. Findet das Plugin Typst nicht an den üblichen Orten, trage den Pfad bei *Typst-Programm* ein.

Leert man das Feld wieder, gilt das Standard-PDF.

## Schnittstelle

Das Plugin ruft auf:

```
typst compile --root / [--font-path <Ordner>/fonts] --input daten=<Pfad zur JSON-Datei> <Ordner>/benotung.typ <Ziel.pdf>
```

Die Vorlage liest die Daten mit `json(sys.inputs.daten)`. Die JSON-Datei liegt nur während des Aufrufs in einem temporären Ordner und wird danach gelöscht.

```
{
  "school": "Schulname aus den Einstellungen" | null,
  "language": "de" | "en",   // Sprache der Benotung aus den Einstellungen; die Texte der Benotungen sind schon in dieser Sprache
  "sheets": [ eine Benotung je Person, in der Reihenfolge des Exports ]
}
```

Jede Benotung (`plugin/src/data-sheet.ts`, Typ `DataSheet`) enthält fertig formatierte Texte; die Vorlage rechnet nichts:

| Feld | Inhalt |
|---|---|
| `name`, `className`, `subject`, `term`, `teacher`, `exportDate` | Angaben zur Person und zum Kurs; `term` z. B. „1. Halbjahr 2026/27“ |
| `final` | `grade` (Endnote), `label` (in Worten), `decimal`, `decimalLabel`, `isManual`, `suggested` |
| `unit`, `note` | `"grade"` oder `"points"`; bei Punkten ein Hinweis zur Umrechnung, sonst `null` |
| `categories` | je Bereich `name` (mit Zusatz, wenn der Bereich nur eine Leistung hat), `mean`, `weight`, `share`, `counts` und `items` (Einzelleistungen mit `date`, `kind`, `result`) |
| `lines` | Rechenweg als Paare `label`/`value`; die letzte Zeile ist die Endnote |
| `participation` | `null` oder `points` (je Stunde `grade` und `mean`), `summary`, `from`, `to` |
| `entries` | alle Leistungen in zeitlicher Folge (`date`, `category` samt Zusatz wie „Teilleistung 1 (Präsentation)“, `kind` für Klassenarbeit oder Klausur, `topic` nur der Zusatz, `result`) |
| `remarks` | Bemerkungen aus den Stunden (`date`, `note`) |

Was im Export-Dialog abgewählt ist, kommt leer an (`[]` oder `null`). Notizen sind nie enthalten.

Gibt es Typst nicht oder bricht die Vorlage mit einem Fehler ab, nennt das Plugin den Grund und bietet an, stattdessen das Standard-PDF zu erstellen; es wechselt nie stillschweigend.
