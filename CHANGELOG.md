# Changelog

All notable changes to this project. Versions follow [Semantic Versioning](https://semver.org); a tag carries the plain version (`1.0.0`), as Obsidian expects.

## 1.2.2 – 2026-12-24

Maintenance release in answer to the checks of the community directory. Nothing changes in how the plugin works or in your data.

- Changed: the release now builds the same `main.js` on every machine (`npm run build`, fixed Node version, no timestamps or paths in the bundle); all three release files carry a GitHub provenance attestation.
- Fixed: in the statistics, long category names no longer run out of the “Course average per category” card; the name column grows with the longest name.
- Changed: internal clean-up from the lint rules for Obsidian plugins (type casts, promise handlers), the style sheet no longer uses `all: unset` and `:has`.
- Docs: the readme says why the files of the vault are listed for folder and file suggestions.

## 1.2.1 – 2026-12-24

Maintenance release. Nothing changes in how the plugin works or in your data.

- Changed: `manifest.json` now lies in the root of the repository, where the Obsidian community directory looks for it.
- Changed: internal clean-up after a check with the lint rules for Obsidian plugins (unneeded type casts, promise handlers, checks that also hold in pop-out windows, `activeDocument` instead of `document`). No change in behaviour.
- Docs: the readme now says which files outside the vault the plugin may read and write (only paths you set yourself, desktop only) and that your own PDF template starts the program Typst.

## 1.2.0 – 2026-12-23

- New: the view has two tabs, **Grades** and **Administration**. The administration collects everything that used to be spread over the ··· menu and the settings page: an area list (Classes, Subjects and grades, Printing and PDF, Data and backup, About) with pages built from the same groups, buttons and rows. Classes have one page each (subjects and students, no sub tabs).
- New: every folder and file (data store, key file, PDF folder, Typst template and program) is a text field with a list of suggestions on click and a *Choose …* button; it is saved when you leave the field. In the print dialogs the list opens over the dialog and Esc closes only the list.
- New: *Reload data* (Administration › Data and backup) reads in changes made to the files outside Classbinder; the data page also shows the latest backup and leads to all backups.
- Changed: the ··· menu of the table is shorter and named alike: *Grade sheets as PDF …*, *Participation list as PDF …*, *Include previous term where it helps*, close term. The participation list also has a command and a button in “Grade lesson” (*Participation list as PDF*).
- Changed: Obsidian's own settings page only leads to the administration. The colour dot for final grades is set under Subjects and grades.
- Changed: the calculation steps name changed settings in words (“Include previous term”) instead of data paths such as `previousTerm.isActive`.
- Fixed: a damaged data file no longer crashes the error message (file values that cannot be turned into text).
- Manual and README: new screenshots and texts for the administration.

## 1.1.0 – 2026-12-23

- New: printable participation list (PDF, A4) to note grades by hand, from the ··· menu or “Grade lesson”: class, subject, term, an empty date and the names; a lesson sheet with digits to circle, “E” and a remark column, or an overview sheet for up to 16 lessons with an empty column each for own marks or grades and the dates written upright. Up to 32 names on one page. Before printing you choose names or codes for the sheet (covered sheets follow the order of the codes), and a third template, the code list, shows number, code and name to keep apart.
- German interface: “Bereich” everywhere instead of a mix of “Bereich” and “Kategorie” (e.g. „Kursschnitt je Bereich“); English uses “category” throughout.
- Backups: the notice after “Back up now” names the backup as the list does, e.g. „22.12.2026 (2)“.
- Changed: a new setup puts the data store into `Classbinder/Daten` and the PDFs into `Classbinder/Ausdrucke` (English interface: `Classbinder/Data` and `Classbinder/Printouts`) and saves both folders in the settings. Setups of 1.0.0 keep their folders (data in `Classbinder`, PDFs in `Benotungen`, or the ones you set); nothing is moved.
- New: user manual in `docs/handbuch/` (German), from setting up to the participation list.

## 1.0.0 – 2026-12-23

First public version. See [`release-notes/1.0.0.md`](release-notes/1.0.0.md).
