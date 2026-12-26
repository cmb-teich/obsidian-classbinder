# Classbinder

**English** · [Deutsch](README.de.md)

A local-first grade book for teachers, built as an [Obsidian](https://obsidian.md) plugin with an exact grading core covered by automated tests.

**Classbinder is set up for vocational schools (Berufskollegs) in North Rhine-Westphalia and works there straight away. Grading keys, weightings and the names of the categories can be changed freely, so that other vocational schools and school types can work with it as well.** What stays fixed: four categories per subject (written work, two partial assessments, participation), half-years, and grades 1–6 or points 0–15. Everything else, from the grading key to the weights and the names, is yours to set; a key can even calculate in percent (such as the IHK key) and give the grade only at the end. More school types are planned ([roadmap](#roadmap)).

**New: [User manual](docs/handbuch/README.md)** (in German) – step by step from setup to the grade talk with students, with many screenshots. Read it right here on GitHub.

[![CI](https://github.com/niklasteich/obsidian-classbinder/actions/workflows/ci.yml/badge.svg)](https://github.com/niklasteich/obsidian-classbinder/actions/workflows/ci.yml)
![Obsidian](https://img.shields.io/badge/Obsidian-%E2%89%A5%201.8.7-7c3aed)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6)
![Version](https://img.shields.io/github/v/release/niklasteich/obsidian-classbinder)
![License](https://img.shields.io/badge/license-MIT-blue)

> **Languages:** German and English. The plugin follows the language set in Obsidian (*Settings → General → Language*); there is nothing to configure.

Classbinder keeps grades per class and subject, calculates term grades with exact fractions instead of floating point, and explains every grade step by step. All data stays on your machine as plain JSON files in your vault; student names live in a separate key file and never in the grade data.

> **Before you enter real grades:** check with your school whether and where you may keep grade data with your own software. Notes on this are in [`docs/datenschutz.md`](docs/datenschutz.md) (German).

![Grade table of a course with single assessments per category, weights, decimal and final grade](docs/assets/en/table.png)

The user interface is German or English, following Obsidian's language. Code, identifiers and comments are English; data formats and glossary are in [`docs/`](docs/).

---

## Contents

- [Features](#features)
- [How grading works](#how-grading-works)
- [Installation](#installation)
- [Quick start](#quick-start)
- [Desktop and mobile](#desktop-and-mobile)
- [Settings](#settings)
- [Data storage and privacy](#data-storage-and-privacy)
- [Development](#development)
- [Quality and tests](#quality-and-tests)
- [Project structure](#project-structure)
- [Roadmap](#roadmap)
- [Contributing](#contributing)
- [Responsibility and liability](#responsibility-and-liability)
- [License](#license)

---

## Features

**Grade table**
- Interface in German and English, following Obsidian's language. The shipped category names are shown translated; grade words (e.g. *befriedigend*) and names you give yourself stay German.
- One table per class and subject: category columns (exams, participation, partial assessments) with weights; participation last, then the grade (with decimals) and the final grade.
- Every single assessment as its own column ("E 1 · 18/11", "PA1.2 · open"), collapsible per category.
- Click any cell to enter, change, add a missing result or mark it as excused; click a column header to change the date or delete the assessment.
- A participation grade you set yourself and a final grade you set yourself, always recognisable as such; the other categories are calculated from the assessments.
- Optional coloured dot before the final grade, like a traffic light: only the notable ones (4 orange, 5–6 red) or the full scale (green, yellow, orange, red; checked for red-green colour blindness); none while names are hidden.
- Sorting by name (last name first) or by any column; names can be hidden with one click.
- Undo for every change instead of confirmation dialogs.

**Lesson grading**

![Grading a lesson: one participation grade per student, running average and remark](docs/assets/en/lesson.png)

- Participation grade per lesson in at most two steps, with a short remark per student.
- **Printable participation list** (PDF, A4) for noting grades by hand: class, subject and term, an empty date field and the names; as a lesson sheet with grade digits to circle, an "E" box and a remark column, or as an overview sheet for up to 16 lessons with one empty column each for your own marks or grades. No grades or codes beside the names; enter them later under *Grade lesson*.
- Participation trend per student as a small chart.
- Conversation view for talks with a student: the grade sheet as a calm screen page with the final grade, every assessment, the participation trend and the derivation, for this one person only. Category grades stand out on cards with their set weight; the course average is always shown next to the decimal grade; lesson remarks fold out on demand; arrow keys move to the next student; the page can be moved to its own window (e.g. a second screen). The button *Note* leads to the note of this person (see below). Notes are never printed and stay hidden while names are hidden. Works on mobile, where no PDF can be made.

![Conversation view: one student's grades, participation trend and derivation](docs/assets/en/conversation.png)

**Notes**

![Notes: list of the class, subjects and students on the left, a note with entries on the right](docs/assets/en/notes.png)

- A *Notes* tab next to *Grades* lists, for the class and school year you choose, the class note, the subjects and every student. Click a row to write an entry for today; the trash can deletes a note (after a question; it goes to the trash as Obsidian is set up). *New class note* makes an own note with a title of your choice, for example for a parents' evening.
- Notes are ordinary Markdown files in your vault, one per class, subject and person and school year (`Classbinder/Notes/2026-27/AX23/AX23 (D).md`; students: `AX23 (KX482).md`). You can edit them with everything Obsidian offers (formatting, checkboxes, links, other plugins) and move or rename them in the file explorer.
- Each entry is a section with the date and weekday as heading (`## 2026-12-24 (Thu)`), newest on top. The cursor lands at the end of the newest entry. An entry you start and leave empty disappears again; text you wrote is never removed by Classbinder.
- The command *Write note* searches all classes, subjects and people and opens today's entry. *Copy notes to the new school year* is offered when you start the next term; older conversation notes of earlier versions are taken over once into the person notes (the old files stay).
- If you change a subject's code or move a student to another class, the notes are renamed or moved with them; a note whose new name is taken keeps its old name and stays untouched.
- Notes are not part of Classbinder's backups: back the folder up with your vault. Write only the code, no names, in notes about people.

**Planning**
- Planned number of assessments per category, set per subject (single number or range such as 2–3); left empty, the table shows the number held without "of".
- Planned but not yet written assessments appear as open columns that can be filled directly.

**Overview and analysis**
- Hints per student (missing assessments, unusual results) and per course.
- Statistics view: grade distribution, averages, participation over time.

![Statistics view: final grades, course average per category, participation over time, distribution per assessment](docs/assets/en/stats.png)

**Administration**
- Classes, students, subjects and weights inside Obsidian; default settings and per-subject deviations. Categories can be renamed, for all subjects or for a single one (*Administration › Grades › Weighting*).
- Folders and files (data store, key file, PDF folder) are typed into a field with a list of suggestions or chosen with *Choose …*. *Reload data* picks up changes made to the files outside Classbinder.
- Editable grading keys: create, copy, edit (grade from … percent; the names of the grades are set once for all keys) and delete keys, and choose the key of each class, and for a single subject if it differs; export a key as a file and import it elsewhere to share it. Keys are included for the Anlagen A, B/C and AV, D (EF), D (Q1/Q2, points) and for the IHK (percent), so nothing needs to be set up. A key can calculate with grades or in percent (the grade comes only at the end, as with the IHK); every key has the switch *Exactly x.5 counts to the better grade*: on for grades and points (2.5 becomes a 2), off for percent (2.5 is 80 %, as in the IHK table; on gives 81 %). When a key already in use changes, existing subjects either keep the previous version or are recalculated, as you choose.
- Student import from CSV (e.g. the Untis report "Schüler*innen im Unterricht"), with a preview before anything is written.
- School years in the administration: close terms and create the next term for all classes at once, carrying final grades over as previous-term grades.
- Pseudonymous student IDs with a check digit, issued once and never reused.
- First start: if the data folder is empty, the view offers to create a new data store with sensible defaults.

![Administration: grading keys with what they calculate with and who uses them](docs/assets/en/grading-keys.png)

**Export**
- **Grade overview** (printer icon, then *Grade overview*): one A4 landscape sheet for the whole course. Per person the single assessments by category with date, the category averages with their weight, participation, the previous term (only where it counts), the decimal grade and the final grade in bold; a star marks a final grade you set. The foot shows the average of the decimal grades next to the average of the final grades, and the distribution of the final grades, read as count × grade (count × points for points). Up to 30 people fit on one page; more continue on further pages with the head repeated. Names or codes, as chosen in the dialog; works for points (Q1/Q2). No notes or remarks.

![Grade overview as PDF: all students with single assessments, category averages and final grade](docs/assets/en/overview.png)

- **Statistics as a sheet**: the charts of the statistics on one A4 landscape page (key figures, final grades, average per category, participation over time, distribution per assessment, all values written out, no names or codes); many assessments continue on a further page.

![Statistics as PDF: key figures, final grades, average per category, participation over time and distribution per assessment](docs/assets/en/evaluation.png)
- **One dialog for paper and PDF** (the printer icon at the top right of the grade table and the statistics, left of the eye; the same icon in the side panel, the conversation view and *Grade lesson*): choose what to print, then *Print …* opens the print dialog of your system (no file is made) or *Save as PDF* writes the file into your folder. With your own Typst template only saving works.
- Grade sheet per student (side panel, conversation view) or for the whole course (printer icon, then *Grade sheets*) as PDF (A4), plain black and grey, without any extra program. What it shows besides name, final grade and category grades is chosen per export (single assessments, participation trend, calculation, remarks from lessons, course average); the default is set under *Administration › Print*. Notes never go into the PDF. The sheet is printed in German or English (setting); grades in words stay German.
- Title, school name, footer and signature lines can be set, with a preview. For more control, use your own Typst template ([`docs/typst-vorlage.md`](docs/typst-vorlage.md)).

![Grade sheet as PDF with final grade, category grades, participation trend and all assessments](docs/assets/en/sheet.png)

**Backups**
- Daily snapshot of the grade data, restorable from the administration; removed subjects are kept as copies.

**Command line**
- `calculate`, `check` and `explain` on a data folder, producing a Markdown report and an exact JSON result.

## How grading works

1. **Entry → grade.** Points are converted to percent exactly, percent to a grade through the grading key of the course. Grades are used as entered.
2. **Category value.** Weighted mean of the graded entries of a category. For participation, a grade you set yourself replaces it; the final grade can be set yourself as well.
3. **Current mean.** Weighted mean of all active, graded categories; weights of empty categories are redistributed.
4. **Previous term (optional).** Either as a share (e.g. 20 %) or as an extra weight; a lenient mode takes the better of both results.
5. **Rounding.** No intermediate rounding. The final step follows the rule set for the course (default: truncate to one decimal, then the school's grade bands; for the upper secondary Q phase: points 15–0, half points rounded in the student's favour).

Every class has a **grading key**, and a single subject may use another one. Included are the keys of the NRW vocational school (APO-BK): **Anlage A**, **Anlage B/C and AV**, **Anlage D (EF)**, **Anlage D (Q1/Q2) (points 0–15)**, and **IHK** (percent). You can copy, change or add keys in *Administration › Grades › Grading keys*; weightings and category names are set per subject.

A key that calculates in percent (IHK) works differently: the grades of a category are averaged, cut to one decimal and turned into percent through the key; the categories and the total are then shown in percent, a participation grade reads "2,0 (85 %)", and only the final step gives the grade.

All arithmetic uses fractions with `BigInt` numerators and denominators, so results such as 2.45 never turn into 2.4499999. Rules, edge cases and hand-calculated reference cases are checked by the tests in [`tests/core/`](tests/core/) and the independent cross-check [`scripts/crosscheck.py`](scripts/crosscheck.py).

## Installation

The easiest way is the Obsidian community catalogue: open *Settings → Community plugins → Browse*, search for **Classbinder**, then choose *Install* and *Enable*.

To install it by hand instead:

1. Download `main.js`, `manifest.json` and `styles.css` from the [latest release](https://github.com/niklasteich/obsidian-classbinder/releases/latest).
2. Put them into `<your vault>/.obsidian/plugins/classbinder/`.
3. Enable **Classbinder** under *Settings → Community plugins*.

Or build it from source:

```bash
git clone https://github.com/niklasteich/obsidian-classbinder.git
cd obsidian-classbinder
npm ci
npm run build
```

and copy the contents of `dist/plugin/` into the plugin folder as above.

PDF export runs on desktop only and needs no other program. Your own template additionally needs [Typst](https://typst.app), see [`docs/typst-vorlage.md`](docs/typst-vorlage.md) (German).

### Updating from version 1.4

On first opening, Classbinder 1.5 converts the data store to a new format. It first makes a complete, verified backup in `.backups/vor-1-5`; your grades do not change. **After that, version 1.4 can no longer read the data:** update every device that uses the same data store (OneDrive, Obsidian Sync) before you keep working there.

### First start

On first start in a vault without data Classbinder shows the administration and offers **Create data store** under *Data storage*: it creates `courses.json` (no subjects yet) and `settings.json` with the default weights; then you add your subjects and the first class.

## Quick start

To try everything with invented data:

```bash
npm ci
npm run test-vault
```

1. In Obsidian choose *Open folder as vault* and select `out/test-vault`.
2. Enable the plugin when asked; the view **Grades** (*Noten*) opens from the ribbon or the command *Classbinder: Open view*.
3. Pick term, class and subject in the toolbar.
4. *Grade lesson* (*Stunde benoten*) grades a lesson; *Add assessment* (*Leistung hinzufügen*) enters a class test or partial assessment, optionally with an addition such as "Presentation", shown as "Partial assessment 1 (Presentation)" in the table, talk view, statistics and PDF.
5. *Administration* (top right, next to *Grades*) manages classes, students, subjects, weights and grading keys; folders and key file are under *Data storage*, backups under *Backup*, PDF settings under *Print*.

`npm run test-vault -- --reset` restores the invented data.

## Desktop and mobile

The plugin runs on desktop and on phones and tablets (`isDesktopOnly: false`); it loads no Node or Electron module at start, so nothing breaks on mobile. Grading works everywhere, and the lesson view has touch-sized grade buttons (44 px) on mobile.

| Function | Desktop | Mobile |
|---|---|---|
| Table, lesson grading, assessments, statistics, administration, editable grading keys, conversation view | ✓ | ✓ |
| Conversation view in its own window | ✓ | – |
| Student import from CSV (file picker of the system) | ✓ | ✓ |
| Key file **inside** the vault (names on screen) | ✓ | ✓ |
| Key file **outside** the vault (`/…`, `~/…`) and the *Choose …* button | ✓ | – (only IDs are shown) |
| Grade sheets, grade overview and participation list as PDF | ✓ | – |
| PDF folder outside the vault | ✓ | – |
| Import and export of grading keys as files | ✓ | – |

Notes for using several devices:
- Put the key file inside the vault if names should appear on a tablet or phone; otherwise the mobile device shows student IDs only.
- The data is plain JSON synchronised by whatever syncs the vault. Avoid entering grades for the same subject on two devices at the same time: a sync conflict copy of a JSON file is not merged automatically.

## Settings

These settings are in the administration: data store folder and key file under *Data storage*, backups under *Backup*, everything about the PDF under *Print*, the colour dot under *Grades*. (On Obsidian's own settings page Classbinder has only a button that leads there.)

| Setting | Default | Description |
|---|---|---|
| Data store folder | `Classbinder/Data` (German interface: `Classbinder/Daten`) | Vault folder with the grade data (`courses.json`, `settings.json`, `classes/`, `courses/`, own grading keys in `grade-keys/`, old conversation notes in `notes/`). Suggests folders while typing and checks that the folder is a data store. |
| Key file | empty | CSV file with ID, last name, first name and e-mail, in the vault or anywhere on the disk (`/…`, `~/…`, desktop only); *Choose …* opens the system file dialog. Reports how many IDs of the data store have a name. Not part of the backups. Empty: only IDs are shown. |
| Folder for notes | `Classbinder/Notes` (German: `Classbinder/Notizen`) | Vault folder for the notes of classes, subjects and students, one subfolder per school year and class. Suggests folders while typing. Not part of the backups. |
| Teacher's name | empty | Printed under the signature on every grade sheet. |
| Folder for PDFs | `Classbinder/Printouts` (German: `Classbinder/Ausdrucke`) | Target folder in or outside the vault; one subfolder per school year and class. |
| Content of the grade sheet (PDF) | single assessments, participation trend, calculation | Default for every export; remarks and course average can be added, each export can change it once. |
| Language of the grade sheet | interface language | German or English, independent of the interface; grades in words stay German. |
| Title, school name, footer | empty | Heading (empty: "Benotung"), school name at the top (empty: left out), small text at the end. *Open preview* shows the result. |
| Signature lines | on | Date and teacher's signature at the end of every grade sheet. |
| Folder of your own Typst template | empty | *Choose …* opens the folder dialog, ✕ clears the field. Empty: the built-in standard PDF. With a folder: Typst typesets the grade sheet with `benotung.typ` from that folder. |
| Typst program | empty | Only for your own template; empty: the plugin looks in the usual places. |
| Colour dot for final grades | *Notable only* | Puts a coloured dot before the final grade, like a traffic light: off, only 4–6 (orange, red) or the full scale. |

Grading settings live in the data store and are edited in the administration:

| Level | What can be set |
|---|---|
| Default | Category weights and names (default 50 / 20 / 20 / 10), previous-term share and whether it is included by default. |
| Class | Grading key. |
| Subject in a class | Grading key if it differs from the class, deviating weights, subject with exams yes/no, hint on missing performances (one switch, on/off), planned number of assessments (number or range). |
| Student | Previous-term grade included or not (tick in the table). |

## Data storage and privacy

- **Local only.** No network access, no telemetry. Everything is plain, versionable JSON in a vault folder; a file format description is in [`docs/schema.md`](docs/schema.md) and [`docs/data-storage.md`](docs/data-storage.md).
- **Files outside the vault (desktop only).** Only where you set a path yourself: the key file (names), the folder for PDFs and the folder of your own Typst template can lie outside the vault, because names should not sit in the synchronised vault and PDFs belong in a school folder. Nothing else outside the vault is read or written. On mobile these functions are off.
- **Folder and file suggestions.** When you click a folder or file field in the administration, Classbinder lists the folders and files of your vault to suggest them. The list exists only in memory while the suggestions are open; it is not saved, analysed or sent anywhere.
- **External program (optional).** Only with your own template, the plugin starts the program [Typst](https://typst.app) on your computer to typeset the PDF (it runs `typst compile` on a temporary data file, with no network access of the plugin). Without such a template no program is started. The plugin has no account, no payment and no advertising.
- **Pseudonymous IDs.** Grade data contains only random student IDs with a check digit (e.g. `KX482`), never names. Free texts (remarks, notes) contain names only if you write them in yourself. A register keeps every ID ever issued so none is reused.
- **Separate key file.** Names and e-mail addresses are only in the key file, which lies outside the data folder. Hiding names shows IDs throughout the view.
- **Minimal import.** The CSV import reads the file in memory, keeps name, class, joining and leaving date and e-mail, and never stores gender or phone numbers.
- **No real data in this repository.** All test data is generated from fixed seeds on every test run and ignored by git. A privacy guard test fails if PDF, Excel or Word files enter the tree.
- **Before real data:** school approval, storage location and retention are up to you; see [`docs/datenschutz.md`](docs/datenschutz.md) (German).

## Development

Requirements: Node.js 22.12+ or 24+, Python 3 (for the independent cross-check, run automatically by the tests).

| Command | Purpose |
|---|---|
| `npm test` | Generates the invented data, runs the Python cross-check and all tests. |
| `npm run typecheck` | Strict type check of core, command line and plugin. |
| `npm run lint` | Obsidian's lint rules ([`eslint-plugin-obsidianmd`](https://github.com/obsidianmd/eslint-plugin), installed separately under `lint/`) for the plugin code; errors fail, warnings are listed. |
| `npm run coverage` | Tests with a coverage report. |
| `npm run build` | Builds the plugin: `main.js` in the root folder (not committed) and the three release files in `dist/plugin/`. The result is the same on every machine. |
| `npm run build:cli` | Compiles the command line tool into `dist/`. |
| `npm run test-vault` | Builds the plugin and sets up `out/test-vault` with invented data (`-- --reset` to restore). |
| `npm run demo` | Calculates an example course on the command line and writes `out/AX23-D/result.md` and `result.json`. |
| `npm run grades -- --help` | Command line: `calculate`, `check`, `explain --student <ID>` on a data folder. |

Principles:
- **Pure core.** `src/core` has no file access, clock, randomness or Obsidian dependency; the same code runs in Node and in Obsidian.
- **Deterministic.** Same input, byte-identical output.
- **Few dependencies.** Runtime: `zod` only.
- **English code, translated texts.** All user-facing strings are in [`src/core/messages.ts`](src/core/messages.ts) (German) and [`src/core/messages-en.ts`](src/core/messages-en.ts) (English); terms are mapped in [`docs/glossary.md`](docs/glossary.md) and [`docs/glossary-en.md`](docs/glossary-en.md).
- **Native Obsidian UI.** Standard components and Obsidian CSS variables only, light and dark theme, full keyboard use.
- **Obsidian guidelines.** The plugin follows the [plugin guidelines](https://docs.obsidian.md/Plugins/Releasing/Plugin+guidelines), the [developer policies](https://docs.obsidian.md/Developer+policies) and the [submission requirements](https://docs.obsidian.md/Plugins/Releasing/Submission+requirements+for+plugins) of Obsidian.

## Quality and tests

- **Continuous integration.** Every push runs the type check, all tests, the Python cross-check and the privacy guard on GitHub Actions, and builds the plugin.
- **More than 1,000 tests** (Vitest) covering the grading core, command line, data store, migration, plugin logic and import.
- **Property-based tests** (fast-check): the result lies between the input grades, order and scaling of weights do not matter, student IDs stay unique, and more.
- **Independent reference.** [`scripts/crosscheck.py`](scripts/crosscheck.py) re-implements the grading rules independently in Python, without looking at the TypeScript code. Every test run compares both on the reference cases and on 60 random courses (more than 600 students).
- **Coverage.** Measured by statements, the grading core, course logic, migration and reports reach 99–100 %, the command line 94 %, and the plugin logic (data store, table model, import, next term) 93–100 %. The Obsidian views and dialogs are checked in the test vault before every release.
- **Privacy guard.** [`tests/guard.test.ts`](tests/guard.test.ts) blocks office documents and real data from the tree.

## Project structure

```
src/core/      grading core: exact fractions, schemas, grading, course, reports, messages
src/cli/       command line on top of the core
plugin/        Obsidian plugin: views, dialogs, data store, import, PDF export
scripts/       invented data, test vault, plugin build, Python cross-check
tests/         Vitest tests for core, command line and plugin
fixtures/      grading keys and reference cases (generated data is not committed)
docs/          data formats, privacy, glossary, guide for your own Typst templates
```

## Roadmap

Planned, in this order and without fixed dates:

1. **Import of results, tick lists per class (also for printing) and an automatic make-up list.** For the import, a CSV file with abbreviation or name and value fills the table of the dialog for new results; nothing is saved before you confirm, and rows that match no student are shown, never guessed.
2. **Forming groups:** random groups that respect wishes and exclusions, printable table cards.
3. **Weekly planner** linked to the timetable.
4. **Further grading systems**, for example letter grades A to F.
5. **Phone and tablet:** further polish after tests on real devices.
6. **More school types:** free categories instead of the four fixed ones, other scales, and a first-start choice of the school type. On demand, so feedback from teachers at other school types is especially welcome.

Later idea: the grade sheet as a mail draft with the PDF. The plugin never sends anything itself.

Feedback and wishes are welcome as a GitHub issue.

## Contributing

Classbinder grew out of everyday teaching and is developed with the help of AI. Every version is reviewed and approved by a human only.

It is published to be useful to other teachers and to gather feedback. Suggestions and ideas are welcome, and if you find a bug, please report it, ideally as an [issue](https://github.com/niklasteich/obsidian-classbinder/issues/new/choose). Issues and pull requests are not assessed or merged automatically. Every contribution is reviewed in person, so a reply may take a while.

**Please never post real student data in issues, screenshots or files.**

## Responsibility and liability

> This translation is provided for convenience. The [German version](README.de.md#verantwortung-und-haftung) prevails.

**Responsibility of the teacher.** Classbinder is a tool to support teachers. Marking, determining and awarding grades remain the sole responsibility of the teacher. All calculated values, displays, evaluations and printouts are suggestions. Check them carefully for correctness and plausibility before every use. The applicable regulations and your school's assessment policy are authoritative.

**Liability.** Classbinder is provided free of charge and without warranty as to correctness, completeness or freedom from errors. The author is not liable for damage caused by calculation errors, incorrect displays or evaluations, or data loss. This does not apply in cases of intent or gross negligence, injury to life, body or health, or wherever liability is mandatory by law.

## License

[MIT](LICENSE). Bundled third-party software: [`THIRD-PARTY-NOTICES.md`](THIRD-PARTY-NOTICES.md). The section [Responsibility and liability](#responsibility-and-liability) applies in addition.

Author: Niklas Teich ([@niklasteich](https://github.com/niklasteich)).
