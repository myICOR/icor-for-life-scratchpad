/* ICOR Scratchpad. A floating note window and a system-wide
 * shortcut the member records themselves: pressing it brings the window
 * forward, pressing it again puts it away. The window opens today's daily
 * note or a new scratch note beside it, whichever the member chose, and one
 * setting turns the window and the shortcut off together (feedback, 2026-11-23).
 * The window and the shortcut are desktop only: they live in Electron's
 * main process, reached through @electron/remote, which Obsidian enables on
 * every vault window and on every popout it creates, and every line that
 * reaches them is behind Platform.isDesktopApp.
 *
 * Since 1.1.0 the plugin also loads on the phone, for the quick capture: a
 * command, a ribbon button and an obsidian://icor-capture link that add a
 * line to today's daily note (release qualification I6, 2026-12-02).
 *
 * The window is a real Obsidian popout holding a real markdown leaf, which
 * is the whole point: the Outliner, the hover preview and every other
 * editing plugin work inside it. src/window/ScratchpadWindow.ts carries the
 * Electron sequencing.
 *
 * Where the daily notes are comes from the ICOR kit (src/icor-kit, an
 * unedited copy of kit/ in ICOR Objects): the daily notes folder and the
 * schema's path for a daily note. The plugin names no folder of its own.
 *
 * What this plugin deliberately does not touch: app.dock, the activation
 * policy, window close, login items, any file outside the vault, and every
 * private field of the app. test/hygiene.test.mjs pins all of it. The
 * kit's copy is checked as a whole by test/icor-kit.verify.mjs instead. */
import { MarkdownView, Notice, Platform, Plugin, View, WorkspaceWindow, moment } from 'obsidian';
import type { Editor, MarkdownFileInfo, ObsidianProtocolData, WorkspaceLeaf } from 'obsidian';
import { QuickCaptureBox } from './capture/QuickCaptureBox';
import { CAPTURE_ACTION, CAPTURE_LABEL, COMMANDS, COMMAND_CAPTURE, COMMAND_DAILY, COMMAND_SCRATCH, COMMAND_TOGGLE } from './commands';
import { PLUGIN_NAME } from './constants';
import { GlobalHotkey } from './electron/globalHotkey';
import { kitFor, updateGuard } from './icor-kit';
import type { BreakingChange, UpdateGuard } from './icor-kit';
import { HotkeyPrompt } from './hotkey/HotkeyPrompt';
import { getRemote } from './electron/remote';
import type { RemoteApi } from './electron/remote';
import { isUnder, showsTarget } from './notes/daily';
import type { OpenChoice } from './notes/daily';
import { NoteStore } from './notes/store';
import { DEFAULT_SETTINGS, normaliseSettings, shouldPromptForHotkey, wantedChord } from './settings/model';
import type { ScratchpadSettings, WindowBounds } from './settings/model';
import { ScratchpadSettingsTab } from './settings/SettingsTab';
import { LeafGuard } from './window/guard';
import { ScratchpadWindow } from './window/ScratchpadWindow';
import { withoutWindow } from './window/layout';
import { makeApi } from './api/api';
import type { ScratchpadApi } from './api/api';

/** Breaking changes, oldest first (ICOR kit 1.12.0, the update guard): each says what changes in plain words, names the
 *  files its migration touches (only those are backed up) and migrates only after the person's Continue. Empty: no
 *  release has broken anything yet. */
export const BREAKING_CHANGES: BreakingChange[] = [];

const NO_REMOTE = 'The scratchpad window and its shortcut need the desktop process, which this build does not expose.';

export default class ScratchpadPlugin extends Plugin {
  /** the update guard (kit 1.12.0): while it is `waiting`, keep the old behaviour and never write the new format.
   *  (`guard` is the floating window's LeafGuard.) */
  updates!: UpdateGuard;
  override settings: ScratchpadSettings = { ...DEFAULT_SETTINGS };
  private notes!: NoteStore;
  private window!: ScratchpadWindow;
  private remote: RemoteApi | null = null;
  private hotkey: GlobalHotkey | null = null;
  private guard: LeafGuard | null = null;
  /* The chord last handed to apply(), taken or not, so an unrelated
     settings change does not re-run register and re-show the notice. */
  private appliedChord = '';
  /* The day (YYYY-MM-DD) the window was last brought forward, '' before
     the first time. Memory only: after a relaunch the first press opens
     the chosen note again. */
  private shownOn = '';
  /* The search for a window Obsidian restored, while it runs. The shortcut
     waits for it, so a press during startup adopts that window instead of
     opening a second one beside it. */
  private adopting: Promise<void> = Promise.resolve();
  /* For the other ICOR for Life plugins: src/api/api.ts. Set first thing
     in onload, so a caller that finds the plugin finds its API. */
  api: ScratchpadApi = makeApi({
    version: this.manifest.version,
    capture: (text, quiet) => this.captureText(text, quiet),
    open: () => this.open(),
  });

  override async onload(): Promise<void> {
    // 1.4.0: the update guard (kit 1.12.0), first: a breaking update tells what changes, backs up and waits for an OK
    // before it touches a note.
    this.updates = updateGuard(this, { changes: BREAKING_CHANGES, views: [] });
    await this.updates.check();
    this.settings = normaliseSettings(await this.loadData());
    /* The ICOR kit, bound to this vault; the schema is read again the
       moment it changes, until the plugin unloads. */
    this.notes = new NoteStore(this.app, kitFor(this.app, this));
    this.window = new ScratchpadWindow(this.app, {
      settings: () => this.settings,
      runCommand: (id) => void this.run(id),
      onBounds: (bounds) => void this.rememberBounds(bounds),
      onAway: () => this.guard?.handBack(),
    });

    /* One loop over the one list. The window's commands are offered only
       on the computer and only while the window is switched on, so with it
       off nothing can open a window; the quick capture is always there. */
    for (const command of COMMANDS) {
      this.addCommand({
        id: command.id,
        name: command.name,
        icon: command.icon,
        checkCallback: (checking) => {
          if (command.needsWindow && !this.windowAvailable()) return false;
          if (!checking) void this.run(command.id);
          return true;
        },
      });
    }

    /* The quick capture, for the mouse and for the phone: a ribbon button,
       and a link a phone shortcut or a share sheet can open. The link adds
       the text and opens nothing else. */
    this.addRibbonIcon('lucide-pencil-line', CAPTURE_LABEL, () => this.openCaptureBox());
    this.registerObsidianProtocolHandler(CAPTURE_ACTION, (params) => void this.captureFromLink(params));

    /* The count follows every keystroke, debounced, and scoped to the
       window's own view, so typing anywhere else in the vault costs
       nothing. */
    this.registerEvent(this.app.workspace.on('editor-change', (_editor: Editor, info: MarkdownFileInfo) => this.onEditorChange(info)));
    /* Cmd-W, a tab drag out and a quit all close the popout for real; the
       plugin cannot intercept any of them, so it forgets the window. */
    this.registerEvent(this.app.workspace.on('window-close', (win: WorkspaceWindow) => this.window.forget(win)));
    /* And the other half: the leaf can leave the popout WITHOUT the window
       closing, when a second tab was dragged in first. window-close fires
       only for the last leaf out, so the layout itself is the signal
       (Flint M-1). */
    this.registerEvent(this.app.workspace.on('layout-change', () => this.onLayoutChange()));

    if (Platform.isDesktopApp) {
      this.keepWindowOutOfLayout();
      /* The floating window holds the scratchpad's note and nothing else:
         views other plugins open, and files opened from anywhere, go to the
         main window (release qualification F1). */
      this.guard = new LeafGuard(this.app.workspace, {
        ownContainer: () => this.window.container,
        ownLeaf: () => this.window.ownLeaf,
        activeLeaf: () => this.app.workspace.getActiveViewOfType(View)?.leaf ?? null,
      });
      this.register(this.guard.install());

      this.remote = getRemote();
      if (this.remote) {
        this.hotkey = new GlobalHotkey(this.remote);
        /* Cmd-R ("Reload app without saving") tears the renderer down
           without onunload. The chord lives outside this renderer and
           would outlive it. */
        /* And the vault's window closing or reloading takes the floating
           window with it, or it lingers as an empty hidden window with no
           vault behind it (release qualification R2-05). */
        this.registerDomEvent(window, 'beforeunload', () => {
          this.hotkey?.release();
          this.window.destroy(false);
        });
      } else if (this.settings.floatingWindow && this.settings.hotkey) {
        new Notice(NO_REMOTE);
      }
    }

    /* After getRemote(): the settings page reads hasRemote() when it is
       indexed, and it is indexed at registration. */
    this.addSettingTab(new ScratchpadSettingsTab(this.app, this));

    this.app.workspace.onLayoutReady(() => {
      this.adopting = this.adoptRestoredWindow();
      this.applySettings();
      this.offerShortcut();
    });
  }

  /* The window's parts exist only on the computer, and only while the
     member has the window switched on. */
  private windowAvailable(): boolean {
    return Platform.isDesktopApp && this.settings.floatingWindow;
  }

  /* The leaf can leave the popout, and another view can arrive in it. Both
     are read from the layout; the move is deferred out of the event, so a
     view that is still being opened is not moved under its own feet. */
  private onLayoutChange(): void {
    if (!this.window.checkLeaf() || !this.guard || !this.window.isOpen) return;
    const guard = this.guard;
    window.setTimeout(() => void guard.evict(), 0);
  }

  /* Once, on a computer that can hold a system-wide shortcut, with none
     recorded: a plain-words prompt that offers one. It registers nothing by
     itself (no default hotkeys); the member clicks. */
  private offerShortcut(): void {
    if (!shouldPromptForHotkey(this.settings, this.hotkey !== null)) return;
    new HotkeyPrompt(this.app, {
      current: () => this.settings.hotkey,
      use: (chord) => this.useShortcut(chord),
      done: async () => {
        this.settings = { ...this.settings, hotkeyPrompted: true };
        await this.saveSettings();
      },
    }).open();
  }

  /* Saves `chord` and registers it; true when this vault now holds it. A
     chord another app already holds is not kept, so the settings never show
     a shortcut that does nothing. */
  async useShortcut(chord: string): Promise<boolean> {
    const before = this.settings.hotkey;
    this.settings = normaliseSettings({ ...this.settings, hotkey: chord });
    this.applySettings();
    const held = this.hotkey !== null && this.hotkey.chord !== '' && this.hotkey.chord === this.settings.hotkey;
    if (!held) {
      this.settings = { ...this.settings, hotkey: before };
      this.applySettings();
    }
    await this.saveSettings();
    return held;
  }

  /* The quick capture box: one line, added to today's daily note. */
  openCaptureBox(): void {
    new QuickCaptureBox(this.app, (text) => this.capture(text)).open();
  }

  private async capture(text: string): Promise<boolean> {
    try {
      return (await this.captureText(text, false)) !== null;
    } catch (err) {
      new Notice(`${PLUGIN_NAME}: ${err instanceof Error ? err.message : String(err)}`);
      return false;
    }
  }

  /* The one capture: the box, the link and api.capture() all land here.
     The note's path, or null when there was nothing to add; a failed write
     throws, so an API caller can fall back. */
  private async captureText(text: string, quiet: boolean): Promise<string | null> {
    const file = await this.notes.capture(text, this.settings.captureTime);
    if (!file) return null;
    if (!quiet) {
      const fragment = createFragment();
      fragment.append('Saved to Today in ' + this.app.vault.getName() + '. ');
      const open = fragment.createEl('button', { text: 'Open daily note' });
      open.addEventListener('click', () => { void this.app.workspace.getLeaf('tab').openFile(file); });
      new Notice(fragment, 6000);
    }
    return file.path;
  }

  /* api.open(): the floating window, as the shortcut brings it forward,
     where there is one; the quick capture box everywhere else (the phone,
     the window switched off). */
  private async open(): Promise<void> {
    if (!this.windowAvailable()) {
      this.openCaptureBox();
      return;
    }
    try {
      await this.showWindow();
    } catch (err) {
      new Notice(`${PLUGIN_NAME}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  /* Obsidian saves every popout into workspace.json, so the floating
     window came back on the next launch even with this plugin off, as a
     bare popout (independence audit, 2 Dec 2026). Workspace.saveLayout()
     writes what the public getLayout() answers; the wrapper drops the
     scratchpad's window from that answer (src/window/layout.ts). On unload
     the method is given back, unless something wrapped it after us, in
     which case ours stays as a pass-through. */
  private keepWindowOutOfLayout(): void {
    const workspace = this.app.workspace;
    const original = workspace.getLayout.bind(workspace);
    /* What sat on the instance before us: nothing (the method lives on the
       prototype) or another wrapper, given back as it was. */
    const before = Object.getOwnPropertyDescriptor(workspace, 'getLayout');
    let active = true;
    const wrapped = (): Record<string, unknown> => {
      const layout = original();
      if (!active || !this.window.isOpen) return layout;
      return withoutWindow(layout, this.window.file?.path ?? null);
    };
    workspace.getLayout = wrapped;
    this.register(() => {
      active = false;
      if (workspace.getLayout !== wrapped) return;
      if (before) Object.defineProperty(workspace, 'getLayout', before);
      else delete (workspace as { getLayout?: unknown }).getLayout;
    });
  }

  /* obsidian://icor-capture?text=... adds the text and opens nothing else.
     Without text, the box opens, so a phone shortcut can also just ask. */
  private async captureFromLink(params: ObsidianProtocolData): Promise<void> {
    const text = typeof params.text === 'string' ? params.text : '';
    if (text.trim() === '') {
      this.openCaptureBox();
      return;
    }
    await this.capture(text);
  }

  override onunload(): void {
    this.hotkey?.release();
    /* The floating window goes with the plugin: a reload, a disable or an
       update closes it, the note saved, and the next press opens a fresh
       one. Left behind, a hidden one could never be shown again and stayed
       as an empty window for as long as Obsidian ran (release qualification
       R2-05). */
    this.window.destroy();
  }

  hasRemote(): boolean {
    return this.remote !== null;
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
  }

  /* Makes the main process match the settings: register the chord, or
     release it. Called on load and after every settings change. */
  applySettings(): void {
    if (!this.hotkey) return;
    const chord = wantedChord(this.settings);
    /* Re-applying the same chord would re-show the "taken" notice on
       every unrelated settings change; only a changed chord goes back
       through register. */
    if (chord !== this.appliedChord) {
      this.appliedChord = chord;
      this.hotkey.apply(chord, () => void this.toggleWindow());
    }
  }

  /* The window switch went off. The plugin lets go of the window it holds:
     a hidden one is brought back first, because once released nothing
     could show it again, and the note in it is the member's. */
  releaseWindow(): void {
    if (!this.window.isOpen) return;
    this.window.show();
    this.window.release();
    this.shownOn = '';
  }

  /* The settings toggle and the window are one state. */
  applyAlwaysOnTop(): void {
    this.window.applyAlwaysOnTop(this.settings.alwaysOnTop);
  }

  /* Obsidian restores its popouts itself on relaunch, visible, with a fresh
     document and no marker of ours on it. The window is found structurally:
     a leaf in a WorkspaceWindow holding a markdown view on a note under the
     daily notes folder. It is then hidden, because a window that reappears
     over the member's screen at every launch is a window they did not ask
     for; the shortcut brings it back. */
  private async adoptRestoredWindow(): Promise<void> {
    if (!this.windowAvailable()) return;
    const folder = (await this.notes.dailyOptions()).folder;
    let found: WorkspaceLeaf | null = null;
    this.app.workspace.iterateAllLeaves((leaf) => {
      if (found || !(leaf.getContainer() instanceof WorkspaceWindow)) return;
      const view = leaf.view;
      if (view instanceof MarkdownView && view.file && isUnder(view.file.path, folder)) found = leaf;
    });
    if (found && this.window.adopt(found)) this.window.hide();
  }

  private onEditorChange(info: MarkdownFileInfo): void {
    const view = this.window.view;
    if (!view || info !== view) return;
    this.window.scheduleCount();
  }

  private async rememberBounds(bounds: WindowBounds): Promise<void> {
    this.settings = { ...this.settings, bounds };
    await this.saveSettings();
  }

  /* The toolbar and the commands both land here, so the two can never
     drift apart. */
  private async run(id: string): Promise<void> {
    try {
      if (id === COMMAND_TOGGLE) await this.toggleWindow();
      else if (id === COMMAND_DAILY) await this.openInWindow('daily');
      else if (id === COMMAND_SCRATCH) await this.openInWindow('scratch');
      else if (id === COMMAND_CAPTURE) this.openCaptureBox();
    } catch (err) {
      new Notice(`${PLUGIN_NAME}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  async toggleWindow(): Promise<void> {
    if (this.window.isOpen && this.window.isFrontmost) {
      this.window.hide();
      return;
    }
    await this.showWindow();
  }

  /* Every way the window comes forward ends with the caret on a fresh line
     at the end of the note, ready to type. */
  private async showWindow(): Promise<void> {
    if (!this.windowAvailable()) return;
    await this.adopting;
    const today = moment().format('YYYY-MM-DD');
    if (showsTarget(this.window.isOpen, this.shownOn, today)) {
      await this.openInWindow(this.settings.opens);
      return;
    }
    this.window.show();
    this.window.focusEditor(true);
  }

  /* Today's daily note or a new scratch note, in the window, with the
     caret past the end of whatever is already there. */
  private async openInWindow(choice: OpenChoice): Promise<void> {
    if (!this.windowAvailable()) return;
    await this.adopting;
    const file = await this.notes.note(choice);
    if (this.window.isOpen) await this.window.openFile(file);
    else await this.window.open(file);
    this.window.show();
    this.window.focusEditor(true);
    this.shownOn = moment().format('YYYY-MM-DD');
  }
}
