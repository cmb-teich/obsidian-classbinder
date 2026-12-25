# Architecture

Three layers; dependencies point inwards only.

| Layer | Folder | Knows |
|---|---|---|
| Core | `src/core` | Pure functions: exact arithmetic (`math`), data forms (`schemas`), grading (`grading`), courses (`course`), reports (`report`), migration of the data form (`migrate`), all texts (`messages.ts`, `messages-en.ts`). No Obsidian, no file access. |
| CLI | `src/cli` | Reads and writes files, calls only `src/core/index.ts`. Used for the cross-check against the Python reference. |
| Plugin | `plugin/src` | Obsidian: file access, the views, dialogs, settings, backup, export. Decisions and calculations live in plain modules next to the views and are tested without Obsidian. |

Inside the core: `report` → `course` → `grading` → `schemas` / `math`, never the other way round. Grades and percent share one path (`grading/calculate-student.ts`); what differs is a small strategy (`grading/way.ts`).

## The views

The view classes only keep state and switch modes; everything that draws or decides is a function in a module of its own, called with the view as its first argument.

| Module | Draws / decides |
|---|---|
| `view.ts` | Shell of the grades view: state, loading, saving with undo, mode switching, key handling |
| `view-table.ts`, `view-details.ts` | The grade table and its assessment columns |
| `view-panel.ts` | The panel of one student: grade, hints, remarks, derivation |
| `view-lesson.ts`, `view-assessment.ts` | The two entry modes |
| `view-toolbar.ts`, `view-widgets.ts`, `view-stats.ts` | Toolbar, shared buttons and selects, evaluation |
| `view-start.ts`, `view-notes.ts`, `view-print.ts` | First start and set-up, the notes tab, printing |
| `admin-view.ts` and `admin-*.ts` | Administration: classes, subjects, weights, grading keys, backups |

Rules: a file stays below about 400 lines and a function below about 40 (exceptions are named in the review before a release); no circular imports between modules; a new piece of logic starts as a plain module with a test and is connected to the view afterwards.

## Writing data

Every change goes through `view.write` (undo, check that no file changed meanwhile, rollback of already written files if one write fails). Migration, backup and restore have their own tests, including interruption at every single write.
