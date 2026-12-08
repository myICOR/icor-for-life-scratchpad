/* What the scratchpad opens: today's daily note, in the daily notes
 * folder, or a new scratch note in the same folder.
 *
 * WHERE THE DAILY NOTE IS COMES FROM THE ICOR KIT (2 Dec 2026). The folder
 * is the kit's dailyFolder(): Obsidian's own Daily notes setting, then the
 * schema's daily-note type, then the names that folder had. The nesting and
 * the name are the `path` the schema gives that same type
 * (`YYYY/MM/YYYY-MM-DD.md` in the ICOR for Life vault), as a moment format
 * without the extension; a schema whose daily-note type has no usable path
 * falls back to the path in the schema the kit was built with. This plugin
 * reads no settings file and names no folder of its own: both answers are
 * the kit's. A format may carry slashes, and the ICOR vault's does:
 * `YYYY/MM/YYYY-MM-DD` under the daily notes folder means two folders and a
 * file.
 *
 * Pure: the date formatter is handed in, so the test can render a fixed
 * day without a moment runtime, and the schema is handed in, so it can be
 * any schema. */
import { DAILY_TYPE, defaultSchema } from '../icor-kit';
import type { KitSchema } from '../icor-kit';
import { UNTITLED, joinPath, sanitiseName, sanitisePath } from './naming';

export interface DailyNoteOptions {
  /* Vault-relative folder, '' for the vault root. */
  readonly folder: string;
  /* A moment format. Slashes in it are folder levels. */
  readonly format: string;
}

export const DAILY_DEFAULT_FORMAT = 'YYYY-MM-DD';

/* The two things the shortcut can open (feedback, 2026-11-23). */
export const OPEN_CHOICES = ['daily', 'scratch'] as const;

export type OpenChoice = (typeof OPEN_CHOICES)[number];

/* A scratch note is named from the minute, the way the core Unique note
   creator names one, so a note made here and a note made there look alike. */
export const SCRATCH_NAME_FORMAT = 'YYYYMMDDHHmm';

/* A type's schema `path` as a date format: the extension off. Null for a
   path that is no date format (missing, empty, or one with a <placeholder>
   in it, the way a journal entry's <slug> is). */
export function formatOfPath(path: unknown): string | null {
  if (typeof path !== 'string') return null;
  const format = path.trim().replace(/\.md$/i, '').trim();
  return format === '' || /[<>]/.test(format) ? null : format;
}

let builtIn: string | null | undefined;

/* Where the daily note goes, from the kit's daily folder and the schema in
   use: the daily-note type's own path, else the built-in schema's, else
   YYYY-MM-DD. */
export function dailyOptionsIn(schema: KitSchema, folder: string): DailyNoteOptions {
  if (builtIn === undefined) builtIn = formatOfPath(defaultSchema().types[DAILY_TYPE]?.path);
  const format = formatOfPath(schema.types?.[DAILY_TYPE]?.path) ?? builtIn ?? DAILY_DEFAULT_FORMAT;
  return { folder: sanitisePath(folder), format };
}

/* The vault path of the daily note for the day `render` renders, with the
   .md extension. Every segment goes through the sanitiser, so no date
   format can write outside the folder. A format that renders to nothing
   usable falls back to the default one, and then to Untitled, rather than
   to a file called ".md". */
export function dailyNotePath(options: DailyNoteOptions, render: (format: string) => string): string {
  const name = sanitisePath(render(options.format).trim()) || sanitisePath(render(DAILY_DEFAULT_FORMAT).trim()) || UNTITLED;
  return `${joinPath(sanitisePath(options.folder), name)}.md`;
}

/* A new scratch note sits beside today's daily note, in the same dated
   folder, so the day's loose notes are where the day is. Nothing else is
   done to it: it stays there until the member moves it. */
export function scratchNotePath(options: DailyNoteOptions, render: (format: string) => string): string {
  const daily = dailyNotePath(options, render);
  const folder = daily.slice(0, Math.max(0, daily.lastIndexOf('/')));
  return `${joinPath(folder, sanitiseName(render(SCRATCH_NAME_FORMAT)) || UNTITLED)}.md`;
}

export function openTargetPath(choice: OpenChoice, options: DailyNoteOptions, render: (format: string) => string): string {
  return choice === 'scratch' ? scratchNotePath(options, render) : dailyNotePath(options, render);
}

/* Whether bringing the window forward opens the chosen note, or shows the
   window with what is already in it. A closed window opens the choice. A
   hidden one comes back as the member left it, the same day: a note they
   switched to, or were halfway through, is still there. On a new day, and
   the first time after a relaunch ('' for never shown), it opens the choice
   again, so yesterday's daily note is not where today starts. Days are
   compared as YYYY-MM-DD strings. */
export function showsTarget(windowOpen: boolean, shownOn: string, today: string): boolean {
  return !windowOpen || shownOn !== today;
}

/* True for a markdown path under `folder` ('' is the whole vault). Used to
   recognise the scratchpad's own popout after a relaunch. */
export function isUnder(path: string, folder: string): boolean {
  return path.endsWith('.md') && (folder === '' || path.startsWith(`${folder}/`));
}
