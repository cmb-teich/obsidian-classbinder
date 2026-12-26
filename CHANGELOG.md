# Changelog

All notable changes to this project. Versions follow [Semantic Versioning](https://semver.org); a tag carries the plain version (`1.0.0`), as Obsidian expects.

## 1.5.0 – 2026-12-26

- Changed: an own grade for an area can be set for **participation** only; the final grade stays adjustable in the side panel. An own grade set earlier for another area keeps counting, is marked with a pencil and can only be removed. In the percent way the field shows the calculated grade with its percent, e.g. 2,3 (81 %).
- Changed: in the percent way every area reads *grade (percent)*, e.g. 1 (92 %), 3,0 (73 %); the grey line under an area with a single result is gone.
- Changed: on the printed grade sheet *All results* is one table over the full width; it is split into two columns only when the list is long.
- Changed: in the dialog of an area every row starts with the name of its column ("SL 1 · Klausur", or just "SL 1"), with the date before the result below; the bin stands at the same place in every row.
- Changed: new administration area **School years** (after Classes): each school year is a group with its terms and a switch *Closed*; *Create next term* moved here from the subject list of a class and works for all active classes at once, in one dialog where their subjects are ticked and can be unticked. Settings come along, grades and existing subjects are left alone, archived classes are not offered. The area *Grades* has the rosette icon.
- Changed: in *Grade a lesson*, an excused student's grade buttons 1 to 6 are faded and struck through; they stay clickable, and a click sets the grade and ends the excuse.
- Changed: the names of the grades 1 to 6 are set **once** (*Administration › Grades › Names of the grades*) instead of in every key; points take them with plus and minus (15 points = *sehr gut plus*; 4 points are *schwach ausreichend*, as in the NRW ordinances). They are plain labels and apply to past terms too. A 1.4 store takes the names of the first key in use whose names differ from the usual wording; key files with `labels` (also exports from 1.4) are still read, the names in them are ignored.
- New: **grading key per class and per subject** instead of the Anlage. A class has one key, a single subject may use another. Included keys: Anlage A, Anlage B/C and AV, Anlage D (EF), Anlage D (Q1/Q2) and IHK. The administration lists each key with what it calculates with and who uses it; the assignment of Anlagen to keys is gone.
- New: **calculating in percent** (IHK): a key can calculate in percent and give the grade only at the end. Grades of an area are averaged, cut to one decimal and turned into percent; table, side panel, conversation view, data sheet, grade overview, statistics sheet and the derivation show areas and total in percent ("2,0 (85 %)"). Every key has the switch *Exactly x.5 counts to the better grade* (grades and points: on, as it always was; percent, as with the IHK: off, 2.5 is 80 %); off sends x.5 of a total to the worse grade, in percent mode it turns a grade into percent by the table without the lower limit of the better grade.
- New: creating a class takes the key and the subjects (tick); a subject that is missing is created under *Administration › Subjects* first, the dialog says so. The subject dialog has the key (*as class* first) and the hint for a missing written grade.
- Changed: the administration has the areas **Grades** (keys, weightings, look), **Subjects**, **Classes**, Print, Data storage, Backup, About. *Subjects and grades* is split in two; the first start asks for the first subject, then the first class (the notice after creating the data store names both in that order). Archiving a class is a visible button on its page; archived classes sit in a closed section *Archived (n)*, stay in the choices of grades and notes behind the active ones (marked) and are never preselected.
- Changed: an error in a form stands under its field and the field is focused; the notice about the conversion is two sentences and closes after 15 seconds; the final grade column stays at the right edge at every width.
- Fixed: Classbinder no longer saves over a file that another device changed in the meantime (OneDrive, Obsidian Sync); it says so, reloads, and you enter the last change again. A change of several files is undone as a whole if one write fails, and a backup that could not be completed is not kept as the backup of the day.
- Fixed: a migration interrupted after its first file could not be continued; key files exported by 1.4 can be imported again.
- Fixed: changing the general settings (weights, previous term, rounding, note on a missing written grade) no longer changes subjects of closed terms; they keep their values, also when the term is opened again, until you change them at the subject. Area names still follow.
- Fixed: changing a grading key for "all subjects" no longer changes subjects of closed terms; they keep the version of the key their grades were given with.
- Changed: the **data format is now schema 3**. Opening a 1.4 data store migrates it after a full, checked backup in `.backups/vor-1-5`; grades do not change (a test calculates every combination before and after). Newer data is refused.
- Removed: the programme (Bildungsgang) of a class; it was only a label.
- Removed: lessons per week. The planned number of assessments is set per subject; the migration keeps the numbers that were suggested until now.
- Docs: readme, manual and description say that Classbinder is set up for vocational schools in NRW and can be adapted to other schools; the roadmap puts other school types last, on demand.

## 1.4.1 – 2026-12-25

- Changed: the links in the plugin and in the documentation point to the new GitHub address `github.com/niklasteich/obsidian-classbinder`. The old address keeps forwarding. Nothing else changed.

## 1.4.0 – 2026-12-25

- New: **Grade overview as PDF** (printer icon of the grade table, command *Grade overview as PDF*): one A4 landscape sheet with everybody: single assessments by area with date, area averages with weight, participation, previous term (only where it counts), decimal grade and final grade (bold, a star marks a grade you set). The foot shows the average of the decimal grades (for points: the points average) next to the average of the final grades, and the distribution of the final grades (for points only the values that were given). Up to 30 people fit on one page; more people continue on further pages with the head repeated; with very many assessments the single assessments are left out before the font drops below 7.5 pt, starting in the areas with the least weight (the broader area first among equals), and the foot names the areas concerned; nothing is ever cut off. Names or codes can be chosen; works for points 0–15 in Q1/Q2 and for closed terms. No notes or remarks. On phones and tablets all PDF entries (grade overview, data sheet, conversation sheet) stay hidden from the ··· menu, as the PDF export needs the desktop.
- New: **Statistics as a sheet**: one A4 landscape page with the same head as the grade overview: key figures (people, decimal grades or points average, final grades average), final grades, average per area, participation over time and the distribution of every assessment, all values written out, grey only, no names or codes; many assessments continue on a further page instead of shrinking the text below 7.5 pt.
- New: **Nickname (optional)** for each person (administration → edit person). It is shown in brackets behind the name (*Alexander Beispiel (Alex)*) wherever names are shown and disappears with the eye; sorting stays by the official name. It is stored only in the key file, in an optional fifth column `nickname` that exists only while somebody has one; files without nicknames stay as they are. The print dialog has *Show nicknames* (off at first; only offered when someone has a nickname and names are printed) for grade overview, participation lists and code list; grade sheets always carry the official name. Note: version 1.3.0 ignores the fifth column and drops nicknames the next time it saves the key file; it does not report an error.
- Changed: **“Grade lesson”: the ··· menu of each row is gone.** Excused is a switch button *E* right after the 6 (outlined, accent fill when on; tooltip *Excused (key E)* / *Take back excuse (key E)*, `aria-pressed`) and replaces the menu entry and the text *excused*. Taking back a grade works as before: click it again or press Delete.
- Changed: **one printer icon** (tooltip *Print or save as PDF*, no text, left of the eye in the grade table, last in the statistics, hidden on phones and tablets) replaces the three PDF entries of the ··· menu; in the side panel it is a single icon button next to *Conversation view*; the conversation view (next to *Note*, with the window button as a grey icon button too) and *Grade lesson* show the same icon, so there is no *Print / PDF* text button any more. One dialog covers grade overview, statistics, grade sheets, participation lists and the code list: *Print …* opens the print dialog of the system and creates no file (cancelling is not an error), *Save as PDF* writes into the folder as before. Several grade sheets are one print job with a page break per person. With an own Typst template only saving is offered. The commands are now *Print / PDF: …*.
- Changed: **the ··· menu of the grade table is gone**: printer and eye are single grey icon buttons, and a new archive icon (tooltip *Close … (read only)*, asks first; afterwards *Reopen …*) closes and reopens the term. *Include previous term where it improves* is now a small icon in the column head *Previous term*. At narrow widths all buttons stay visible as icons instead of moving into the menu.
- Changed: the foot of the grade overview reads the distribution as *count × grade* (*count × points* for points, e.g. *2 × 9 pts*); the statistics sheet keeps its labels clear of the participation line, uses one bar scale for all assessments and spreads its content over the page.
- Changed: the foot of the grade overview says *Points average* (German: *Punktedurchschnitt*) instead of *Punktschnitt*.
- Changed: on an empty start every page offers exactly one sentence and one button for the next missing step: data store, class, subject, students. The button opens the right page and its dialog at once, for the class that needs it. Empty lists say *No … yet* in the same way.
- Changed: narrow views and phones: the side panel of the table opens as a sheet at the bottom and the table keeps room to scroll past it; column heads break instead of being cut off; the name column stays narrow; in *Grade lesson* the six marks sit on their own row over the full width; icon buttons have a touch size of 44 px on mobile; buttons next to a heading wrap instead of being cut off; the keyboard hint in *Grade lesson* is hidden on phones. A test makes sure the plugin needs no Node module when it loads. On phones the grade table keeps the name and the final grade in view while the grades in between scroll, and the single assessments start folded; the rows of *Notes* keep the trash and "+" symbols on the line of the text; the subjects of a class in the administration are cards instead of a table that scrolls sideways.
- Changed: the administration page *Data and backup* is split into *Data storage* (folders, key file, notes, reload) and *Backup* (back up now, all backups, restore).
- Changed: the row *Previous term* under *Subjects and grades › Weighting* shows its share ("20 %") and says in one sentence that the categories share the rest. The group *Assignment to the Anlagen* is now *Grading key for each Anlage*.
- Changed: German texts say *Gewichtungen* (weightings) instead of *Gewichte*; the first-start text names the defaults as "weightings 50/20/20/10, previous grade not included at first". The tooltip of the eye reads *Hide names* / *Show names* (German *Namen ausblenden* / *Namen einblenden*); the button no longer announces itself as a toggle in addition, because its label already changes. In the English interface the grade sheet files are named *Grade sheet … .pdf* (the target folder stays as set).
- Docs: the roadmap is reordered (other school types, forming groups, weekly planner, further grading systems, phone and tablet); the installation section names the community catalogue first and the manual installation second. All images of readme and manual are redone; the PDF images are rendered with anti-aliasing at double resolution.
- Fixed: a new data store starts with the previous term not included (it is ticked per student), as agreed; existing data stores are not changed.
- Fixed: an addition typed for an assessment that reads exactly like the word the plugin writes itself (*Klausur*, *Klassenarbeit*, *Exam*, *Class test*) was swallowed: the field stayed empty and nothing showed in the column head. It is kept and shown now; the automatic words themselves still stay hidden. Nothing was written wrongly before, the word was just not recognised as an addition (older data is unchanged).
- Changed: in the column heads of the grade table the addition wraps to two lines before it is cut (full text in the tooltip), so *Hausaufgabe* is readable.

## 1.3.0 – 2026-12-24

- New: **Notes.** A *Notes* tab next to *Grades* lists the class note, the subjects and every student of a class and school year; a click writes an entry for today. The notes are ordinary Markdown files in your vault (`Classbinder/Notes/2026-27/AX23/AX23 (D).md`, students `AX23 (KX482).md`), so formatting, checkboxes, links and other plugins work in them. Each entry is a section headed by date and weekday, newest on top; the cursor lands at the end of the newest entry. Own class notes (for example for a parents' evening) have a title of your choice.
- New: the command *Write note* searches classes, subjects and people. The *Note* button in the side panel and the conversation view opens the note of that person. The folder is set under *Administration › Data and backup* (*Folder for notes*).
- New: notes can be deleted from the list (after a question, to the trash as Obsidian is set up). An entry that was started and left empty disappears again, together with a file and folders made only for it; text you wrote is never removed.
- New: notes follow the data. A changed subject code renames the subject's notes; a student who changes the class takes the note of the school year along; a note whose new name is taken keeps its name and is reported. When you start the next term, Classbinder offers to copy the notes of the class into the new school year.
- Changed: older conversation notes (version 1.2 and before) are taken over once into the notes of the people; the old files stay.
- Changed: the administration area *Printing and PDF* is now called *Print*; the short hints in boxes of the administration share one look.
- Docs: readme and manual describe the notes; the notes are not part of Classbinder's backups, so back up the notes folder with your vault.
- Internal: file operations of the notes are tested against a small stand-in for the vault; the cursor is placed with Obsidian's open state instead of timers.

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
