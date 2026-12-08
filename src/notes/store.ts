/* The two notes the scratchpad opens, found or created where they belong:
 * today's daily note in the daily notes folder the ICOR kit finds, at the
 * path the schema gives a daily note, and a scratch note beside it named
 * from the minute. Opening an existing
 * note never changes a byte of it, and nothing here moves, renames, marks
 * or deletes a note: a scratch note stays where it was made until the
 * member does something with it (feedback, 2026-11-23). */
import { MarkdownView, TFile, TFolder, moment, normalizePath } from 'obsidian';
import type { App, Editor } from 'obsidian';
import { CAPTURE_TIME_FORMAT, appendLine, captureLine } from './capture';
import type { Kit } from '../icor-kit';
import { dailyOptionsIn, openTargetPath } from './daily';
import type { DailyNoteOptions, OpenChoice } from './daily';
import { joinPath } from './naming';

export class NoteStore {
  constructor(
    private readonly app: App,
    private readonly kit: Kit,
  ) {}

  /* Today's note for `choice`. An existing one is OPENED and never touched;
     a missing one is created empty, with its folders. A second scratch note
     inside the same minute is the one already there, because the name IS
     the minute and a member asking again inside it means the note they just
     made. The daily-note template is deliberately NOT applied: rendering it
     here would write a second, subtly different daily note beside the core
     plugin's own (feedback, 2026-09-09 evening). */
  async note(choice: OpenChoice, at: Date = new Date()): Promise<TFile> {
    const path = normalizePath(openTargetPath(choice, await this.dailyOptions(), (format) => moment(at).format(format)));
    const found = this.app.vault.getAbstractFileByPath(path);
    if (found instanceof TFile) return found;
    if (found instanceof TFolder) throw new Error(`${path} is a folder, not a note.`);
    await this.ensureFolder(path.slice(0, Math.max(0, path.lastIndexOf('/'))));
    return this.app.vault.create(path, '');
  }

  /* A quick capture: `text` as a new line at the end of today's daily note,
     with the time in front when `withTime` is on. The note is found or
     created exactly as the floating window finds it, and the line is ADDED:
     what is already in the note stays byte for byte. Returns the note, or
     null when there was nothing to add. A quick capture never makes a loose
     file: it always lands in today's daily note (release qualification I6,
     2026-12-02).

     Where the line is added matters. When the note is open in an editor,
     the editor holds the truth, including words typed in the last two
     seconds that are not saved yet; a write to the file underneath it would
     have to be merged with them, and a merge of two additions at the same
     end can glue them onto one line (seen in the qualification vault). So
     an open note gets the line through its editor, at the end, and a closed
     one through vault.process. */
  async capture(text: string, withTime: boolean, at: Date = new Date()): Promise<TFile | null> {
    const line = captureLine(text, withTime ? moment(at).format(CAPTURE_TIME_FORMAT) : null);
    if (line === '') return null;
    const file = await this.note('daily', at);
    const editor = this.openEditor(file);
    if (editor) {
      const content = editor.getValue();
      const last = editor.lastLine();
      editor.replaceRange(appendLine(content, line).slice(content.length), { line: last, ch: editor.getLine(last).length });
    } else {
      await this.app.vault.process(file, (data) => appendLine(data, line));
    }
    return file;
  }

  /* The editor of a leaf that has `file` open, or null. */
  private openEditor(file: TFile): Editor | null {
    for (const leaf of this.app.workspace.getLeavesOfType('markdown')) {
      const view = leaf.view;
      if (view instanceof MarkdownView && view.file === file) return view.editor;
    }
    return null;
  }

  /* Creates every missing segment, top down. vault.createFolder does not
     promise to make intermediates, and a dated folder is two levels deep on
     the first note of a new month. */
  private async ensureFolder(folder: string): Promise<void> {
    let sofar = '';
    for (const segment of folder.split('/')) {
      if (segment === '') continue;
      sofar = joinPath(sofar, segment);
      const existing = this.app.vault.getAbstractFileByPath(sofar);
      if (existing instanceof TFolder) continue;
      if (existing instanceof TFile) throw new Error(`${sofar} is a file, not a folder.`);
      try {
        await this.app.vault.createFolder(sofar);
      } catch {
        /* another window of the same vault created it in between */
      }
    }
  }

  /* Where today's notes go, asked of the ICOR kit each time: the daily
     notes folder (Obsidian's own Daily notes setting, then the schema, then
     the names that folder had) and the schema's path for a daily note. The
     schema is read again only when its file has changed since, and the
     member can change the folder in Obsidian's settings at any time. */
  async dailyOptions(): Promise<DailyNoteOptions> {
    const schema = await this.kit.load();
    return dailyOptionsIn(schema, this.kit.dailyFolder());
  }
}
