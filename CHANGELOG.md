# Changelog

All notable changes to this project. Versions follow [Semantic Versioning](https://semver.org); a tag carries the plain version (`1.0.0`), as Obsidian expects.

## 1.1.0 – 2026-12-23

- New: printable participation list (PDF, A4) to note grades by hand, from the ··· menu or “Grade lesson”: class, subject, term, an empty date and the names; a lesson sheet with digits to circle, “E” and a remark column, or an overview sheet for up to 16 lessons with an empty column each for own marks or grades and the dates written upright. Up to 32 names on one page. Before printing you choose names or codes for the sheet (covered sheets follow the order of the codes), and a third template, the code list, shows number, code and name to keep apart.
- German interface: “Bereich” everywhere instead of a mix of “Bereich” and “Kategorie” (e.g. „Kursschnitt je Bereich“); English uses “category” throughout.
- Backups: the notice after “Back up now” names the backup as the list does, e.g. „22.12.2026 (2)“.
- Changed: a new setup puts the data store into `Classbinder/Daten` and the PDFs into `Classbinder/Ausdrucke` (English interface: `Classbinder/Data` and `Classbinder/Printouts`) and saves both folders in the settings. Setups of 1.0.0 keep their folders (data in `Classbinder`, PDFs in `Benotungen`, or the ones you set); nothing is moved.
- New: user manual in `docs/handbuch/` (German), from setting up to the participation list.

## 1.0.0 – 2026-12-23

First public version. See [`release-notes/1.0.0.md`](release-notes/1.0.0.md).
