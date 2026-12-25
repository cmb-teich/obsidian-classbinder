# Glossar: Fachbegriff (deutsch) → Code (englisch)

## Begriffe
| Begriff | Code |
|---|---|
| Eintrag | entry |
| Kategorie | category |
| Grundeinstellung / Kurs / Schüler | default / course / student |
| Herkunft (der Einstellung) | origins |
| Herkunft (eines Eintrags) | origin |
| Kürzel | studentId |
| Schlüsseldatei (Kürzel, Nachname, Vorname, E-Mail) | key file (`studentId;lastName;firstName;email[;nickname]`), `Person` |
| Schülerimport aus Untis, Eintritt, Austritt | Untis import, `from`, `to` |
| Nachtragen (einer Leistung) | late result (`addLateResult`) |
| Klasse / Fach | className / subject |
| Bildungsgang (optional) | program |
| Zeitraum | term |
| Notenschlüssel / Stufe / „ab“ | gradeKey / step / minPercent |
| gesetzte Note / Ebene | manualGrade / level |
| Vorschlag / Endnote | suggestedGrade / finalGrade |
| Vorhalbjahr / wohlwollend | previousTerm / isLenient |
| Zugehörigkeit | membership |
| Hinweis | hint |
| Gegenrechnung | crosscheck |

## Werte und Kategorie-IDs
| Begriff | Code |
|---|---|
| ka · mitarbeit · tl1 · tl2 · gesamt | written · participation · assessment1 · assessment2 · overall |
| note · prozent · punkte | grade · percent · points |
| benotet · nicht_bewertet · entschuldigt · nachzuschreiben | graded · notGraded · excused · pending |
| anteil · gewicht | share · weight |
| gesetzt · berechnet (basis) | final · calculated |
| dezimal_abschneiden · halb_besser · kaufmaennisch · besser · schlechter | truncateDecimal · halfToBetter · commercial · alwaysBetter · alwaysWorse |
| grundeinstellung · kurs · schueler (Herkunft) | default · course · student |
| Anlage A · B/C und AV · D (EF) · D (Q1/Q2) (Punkte) · IHK (Prozent) (Notenschlüssel) | anlage-a · anlage-b-c · anlage-d-ef · anlage-d-q · ihk |
| Rechnen mit Noten / in Prozent | calc: marks / percent |
| x,5 zur besseren / schlechteren Note | percentHalf: better / worse |

## Dateien
| Begriff | Code |
|---|---|
| einstellungen.json · kurse.json · eintraege.json · gesetzte-noten.json | settings.json · courses.json · entries.json · manual-grades.json |
| vorhalbjahr.json · zugehoerigkeit.json | previous-grades.json · memberships.json |
| ergebnis.json · ergebnis.md | result.json · result.md |
| schluessel/ · faelle/ · gegenrechnung/ · gegenrechnung.py | grade-keys/ · cases/ · crosscheck/ · crosscheck.py |

## Kommandozeile
| Begriff | Code |
|---|---|
| `noten berechne` · `noten pruefe` · `noten erklaere` | `npm run grades -- calculate` · `check` · `explain` |
| `--einstellungen` · `--eintraege` · `--gesetzte` · `--vorhalbjahr` · `--zugehoerigkeit` | `--settings` · `--entries` · `--manual-grades` · `--previous-grades` · `--memberships` |
| `--kurs` · `--zeitraum` · `--schluessel-dir` · `--ausgabe-dir` · `--schueler` | `--course` · `--term` · `--grade-keys` · `--out` · `--student` |
| Schrittliste | steps (`explainStudent`) |

Nicht übersetzt: die Schlüssel `anlage-a` und `anlage-b-c`, Anlagen- und Bildungsgang-Kürzel, die Fehlercodes (E.., W..) sowie alle Texte, die die Lehrkraft zu sehen bekommt.
