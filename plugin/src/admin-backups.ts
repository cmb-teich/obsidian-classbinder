import type { AdminContext } from "./admin-view.js";
import { ConfirmModal } from "./form-modal.js";
import { Notice, Setting } from "obsidian";
import { REMOVED_FOLDER, restoreChanges, snapshotsOf, takeSnapshot } from "./backup.js";
import { admin } from "./admin-shared.js";
import { group, pageHead, styleButton } from "./admin-rows.js";

async function backupNow(ctx: AdminContext): Promise<void> {
  const name = await freeSnapshotName(ctx);
  await takeSnapshot(ctx.files, ctx.store.root, name);
  new Notice(admin.backupTaken(shownSnapshot(ctx, name)));
  ctx.rerender();
}

/** One backup as a row with its restore button. */
function backupRow(box: HTMLElement, ctx: AdminContext, snapshot: { name: string; fileCount: number }): void {
  const shown = shownSnapshot(ctx, snapshot.name);
  new Setting(box)
    .setName(shown)
    .setDesc(admin.backupFiles(snapshot.fileCount))
    .addButton((button) => (styleButton(button.buttonEl, admin.restore, "history"), button).setTooltip(admin.restoreOf(shown)).onClick(() => void restoreForm(ctx, snapshot.name)));
}

const sortedSnapshots = async (ctx: AdminContext) =>
  (await snapshotsOf(ctx.files, ctx.store.root)).filter((s) => s.name !== REMOVED_FOLDER).sort((a, b) => b.name.localeCompare(a.name));

/** The page "Sicherung": every backup with its restore button; "Back up now" is the main action. */
export async function renderBackups(main: HTMLElement, ctx: AdminContext): Promise<void> {
  pageHead(main, admin.areas.backup, admin.backupsDescription);
  const box = group(main, admin.backupsGroup, { label: admin.backupNow, icon: "save", onClick: () => void backupNow(ctx) });
  const snapshots = await sortedSnapshots(ctx);
  if (snapshots.length === 0) new Setting(box).setName(admin.lastBackup).setDesc(admin.noBackups);
  for (const snapshot of snapshots) backupRow(box, ctx, snapshot);
}

/** "2026-12-20" → "20.12.2026"; a suffix (before a restore) stays. */
const shownSnapshot = (ctx: AdminContext, name: string) => {
  const date = name.slice(0, ISO_DATE_LENGTH);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return name;
  const rest = name.slice(ISO_DATE_LENGTH);
  const number = /-(\d+)$/.exec(rest)?.[1];
  const before = rest.startsWith(BEFORE_RESTORE) ? admin.beforeRestore : "";
  return [ctx.shownDate(date), before, number ? `(${number})` : ""].filter(Boolean).join(" ");
};

const ISO_DATE_LENGTH = 10;

/** The date, or the date with a number when there is a snapshot of the day already. */
async function freeSnapshotName(ctx: AdminContext, suffix = ""): Promise<string> {
  const taken = new Set((await snapshotsOf(ctx.files, ctx.store.root)).map((s) => s.name));
  const base = `${ctx.today}${suffix}`;
  let name = base;
  for (let i = 2; taken.has(name); i++) name = `${base}-${i}`;
  return name;
}

async function restoreForm(ctx: AdminContext, name: string): Promise<void> {
  const changes = await restoreChanges(ctx.files, ctx.store.root, name);
  const shown = shownSnapshot(ctx, name);
  if (changes.length === 0) return void new Notice(admin.restoreNothing(shown));
  new ConfirmModal(ctx.app, admin.restoreTitle(shown), admin.restoreLines(changes.length), admin.restore, async () => {
    await takeSnapshot(ctx.files, ctx.store.root, await freeSnapshotName(ctx, BEFORE_RESTORE));
    await ctx.write(changes, admin.restored(shown));
  }).open();
}

const BEFORE_RESTORE = "-vor-wiederherstellen";
