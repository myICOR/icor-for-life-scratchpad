/* The scratchpad window: a real Obsidian popout holding a real markdown
 * leaf, with the chrome stripped and a small toolbar of our own on top.
 *
 * The four facts from Flint's read of the 1.13.7 bundle that this file is
 * shaped around, each one load bearing:
 *
 * 1. WorkspaceWindow's constructor clamps the requested size to a minimum
 *    of 600 by 600, and the main process clamps and validates again. The
 *    window is created with show: false and Obsidian calls show() in a
 *    queueMicrotask. So setBounds and setAlwaysOnTop run SYNCHRONOUSLY on
 *    the line after openPopoutLeaf returns: they land before the first
 *    paint, and there is no 600 by 600 flash. Anything that must keep the
 *    window hidden has to run after that microtask instead.
 * 2. getCurrentWindow() answers with the window whose `require` was used.
 *    The popout's BrowserWindow is only reachable through the POPOUT's own
 *    require (src/electron/remote.ts, getRemoteFor).
 * 3. Obsidian only knows close. hide() fires no beforeunload and no close,
 *    so the leaf, the view and the editor state stay alive and a toggle is
 *    free. Cmd-W is a real close and cannot be intercepted; the plugin
 *    listens for window-close and forgets the window. On relaunch Obsidian
 *    restores the popout VISIBLE with no plugin marker on it, so it is
 *    recognised structurally instead.
 * 4. A maximize or a fullscreen entry clears always-on-top, and on macOS
 *    the two cannot coexist at all. The first build answered that by taking
 *    the green button away (setFullScreenable(false) plus
 *    setMaximizable(false)), which cost the member the thing wanted most: a
 *    scratchpad that can own a screen. So both are allowed again and the
 *    clearing is handled instead: the flag is re-applied from the SETTING
 *    on leave-full-screen, on unmaximize and on every show, and while the
 *    window is expanded it is simply off (feedback, 2026-09-09). */
import { MarkdownView, Notice, WorkspaceWindow, debounce } from 'obsidian';
import type { App, TFile, WorkspaceLeaf } from 'obsidian';
import type { BrowserWindow } from 'electron';
import { DEFAULT_WINDOW_SIZE } from '../settings/model';
import type { ScratchpadSettings, WindowBounds } from '../settings/model';
import { WINDOW_CLASS } from '../constants';
import { bringForward, getRemoteFor } from '../electron/remote';
import type { RemoteApi } from '../electron/remote';
import { needsNewLine } from '../notes/capture';
import { mountChrome } from './chrome';
import { escapeAction } from './escape';
import type { Chrome } from './chrome';

export interface WindowCallbacks {
  settings(): ScratchpadSettings;
  /* A toolbar button: one of the commands in src/commands.ts. */
  runCommand(id: string): void;
  /* The window moved or was resized; persist the rectangle. */
  onBounds(bounds: WindowBounds): void;
  /* The window was hidden or lost the focus: the main window must be
     where new views and opened files go again (src/window/guard.ts). */
  onAway(): void;
}

/* Long enough that a drag does not write on every frame, short enough that
   a member who moves the window and quits immediately keeps the position. */
const BOUNDS_SAVE_MS = 400;
const COUNT_PAINT_MS = 100;
/* Obsidian's own editor search, which the member's own Cmd-F opens. Both
   the source-mode and the reading-mode search build this container, and the
   replace variant is the same element with .mod-replace-mode on it, so one
   selector covers all three. */
const SEARCH = '.document-search-container';
const SEARCH_CLOSE = '.document-search-close-button';
/* Everything else in this document that owns Escape already. */
const OVERLAYS = '.modal-container, .suggestion-container, .menu';

export class ScratchpadWindow {
  private leaf: WorkspaceLeaf | null = null;
  private wsWin: WorkspaceWindow | null = null;
  private bw: BrowserWindow | null = null;
  private popoutRemote: RemoteApi | null = null;
  private chrome: Chrome | null = null;
  private cleanups: (() => void)[] = [];
  /* Whether a search bar was in this document when the last key went down.
     It is deliberately read from a MutationObserver rather than from the DOM
     at the moment Escape arrives: Obsidian's popout event relay sits on the
     WINDOW in the capture phase and is registered in the WorkspaceWindow
     constructor, so the clone reaches the Keymap, and the search's own
     Escape, before any listener a plugin can attach. By the time this file
     sees the key the container is already gone. An observer callback is a
     microtask, so through the whole synchronous key dispatch this flag still
     holds the state from before the key, which is the question that has to
     be answered (the live test, 2026-09-09). */
  private searchOpen = false;

  private readonly saveBounds = debounce(() => this.persistBounds(), BOUNDS_SAVE_MS, true);
  private readonly paintCount = debounce(() => this.renderCount(), COUNT_PAINT_MS, true);

  constructor(private readonly app: App, private readonly cb: WindowCallbacks) {}

  /* Keyed on the WINDOW, not on its BrowserWindow. attachSync returns
     early when the popout hands back no remote (a future host that drops
     node integration on popups, which src/electron/remote.ts already plans
     for), and keying this on `bw` would leave isOpen false with a window
     on screen: every press would open another popout, without limit, each
     one without a toolbar because mount() guards on `this.chrome`. Flint
     H-1, 2026-09-09. test/window.test.mjs pins it. */
  get isOpen(): boolean {
    return this.wsWin !== null;
  }

  /* Visible and the window in front: the one state in which the shortcut
     puts the window away rather than bringing it forward. */
  get isFrontmost(): boolean {
    try {
      return this.bw !== null && this.bw.isVisible() && this.bw.isFocused();
    } catch {
      return false;
    }
  }

  get view(): MarkdownView | null {
    const view = this.leaf?.view;
    return view instanceof MarkdownView ? view : null;
  }

  get file(): TFile | null {
    return this.view?.file ?? null;
  }

  /* The popout's WorkspaceWindow, or null while the window is not open. */
  get container(): WorkspaceWindow | null {
    return this.wsWin;
  }

  /* The scratchpad's own leaf in the window, or null. */
  get ownLeaf(): WorkspaceLeaf | null {
    return this.leaf;
  }

  /* Opens the popout on `file`. The synchronous block after openPopoutLeaf
     is the whole trick; see fact 1 at the top. */
  async open(file: TFile): Promise<void> {
    if (this.isOpen) {
      await this.openFile(file);
      this.show();
      return;
    }
    const bounds = this.cb.settings().bounds;
    let leaf: WorkspaceLeaf;
    try {
      leaf = this.app.workspace.openPopoutLeaf(
        bounds
          ? { x: bounds.x, y: bounds.y, size: { width: bounds.width, height: bounds.height } }
          : { size: { ...DEFAULT_WINDOW_SIZE } },
      );
    } catch (err) {
      /* openPopout throws on a host with no desktop window support. */
      new Notice(`The scratchpad window could not be opened: ${err instanceof Error ? err.message : String(err)}`);
      return;
    }
    this.leaf = leaf;
    const container = leaf.getContainer();
    if (container instanceof WorkspaceWindow) this.attachSync(container, bounds);
    await leaf.openFile(file, { active: true });
    this.mount();
    this.focusEditor();
  }

  /* On relaunch Obsidian restores the popout itself, visible, with a fresh
     document and no marker of ours on it. It is found structurally: a leaf
     in a WorkspaceWindow holding a markdown view on a file in the
     scratchpad folder. */
  adopt(leaf: WorkspaceLeaf): boolean {
    if (this.isOpen) return false;
    const container = leaf.getContainer();
    if (!(container instanceof WorkspaceWindow)) return false;
    this.leaf = leaf;
    this.attachSync(container, this.cb.settings().bounds);
    this.mount();
    return true;
  }

  /* Everything that must land before Obsidian's deferred show(). */
  private attachSync(container: WorkspaceWindow, bounds: WindowBounds | null): void {
    this.wsWin = container;
    container.doc.body.classList.add(WINDOW_CLASS);
    const remote = getRemoteFor(container.win);
    if (!remote) {
      new Notice('The scratchpad window is open, but this build does not let a plugin drive it, so the shortcut cannot show and hide it.');
      return;
    }
    this.popoutRemote = remote;
    const bw = remote.getCurrentWindow();
    this.bw = bw;
    try {
      /* Partial bounds keep Obsidian's own placement on the first open and
         only overrule the 600 by 600 clamp. */
      bw.setBounds(bounds ? { ...bounds } : { ...DEFAULT_WINDOW_SIZE });
      this.applyAlwaysOnTop(this.cb.settings().alwaysOnTop);
    } catch (err) {
      new Notice(`The scratchpad window could not be placed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  /* The parts that need a document and a view: the toolbar, the count,
     Escape, the search watch, the window's own listeners. */
  private mount(): void {
    const wsWin = this.wsWin;
    if (!wsWin || this.chrome) return;
    this.chrome = mountChrome(wsWin.doc, (id) => this.cb.runCommand(id));
    this.renderCount();
    this.watchSearch();

    /* Escape. The order lives in ./escape.ts and the test pins it: a search
       bar first, then anything else that already owns the key, then the
       window. defaultPrevented is checked first because a modal's own scope
       returns false, which the Keymap turns into preventDefault on the
       clone, and the clone forwards it to this event (Flint point 8).

       In the CAPTURE phase on the document (release qualification,
       2026-12-02): Obsidian 1.15's editor binds Escape itself, to clear
       search highlights, with preventDefault set whether or not anything
       was highlighted, so by the bubble phase every Escape typed in the note
       arrives already prevented and the window never went away. The
       document's capture phase runs after Obsidian's window-level relay
       (the Keymap, the modals, the search) and before the editor, which is
       exactly the place between the two. */
    const onEscape = (evt: KeyboardEvent): void => {
      if (evt.key !== 'Escape' || evt.defaultPrevented) return;
      const state = {
        searchOpen: this.searchOpen || inside(evt.target, SEARCH),
        overlayOpen: wsWin.doc.querySelector(OVERLAYS) !== null,
      };
      switch (escapeAction(state)) {
        case 'close-search':
          evt.preventDefault();
          this.closeSearch();
          return;
        case 'yield':
          return;
        default:
          evt.preventDefault();
          this.hide();
      }
    };
    wsWin.doc.addEventListener('keydown', onEscape, true);
    this.cleanups.push(() => wsWin.doc.removeEventListener('keydown', onEscape, true));

    /* The member clicked into another app or into the main window: from
       now on, views other plugins open go to the main window (F1). The
       popout's own focus handler makes the scratchpad leaf active again
       when the member comes back. */
    const onBlur = (): void => this.away();
    wsWin.win.addEventListener('blur', onBlur);
    this.cleanups.push(() => wsWin.win.removeEventListener('blur', onBlur));

    const bw = this.bw;
    if (!bw) return;
    const onGeometry = (): void => {
      this.saveBounds();
    };
    /* Fullscreen and maximize clear always-on-top, and on macOS a window
       cannot be both. So the flag is not fought while the window is
       expanded; it is put back from the SETTING the moment it comes back,
       which is also what show() does. Reading the setting rather than the
       window is the point: the window's own answer while expanded is false,
       and restoring false would lose the member's choice. */
    const onRestored = (): void => this.applyAlwaysOnTop(this.cb.settings().alwaysOnTop);
    bw.on('resize', onGeometry);
    bw.on('move', onGeometry);
    bw.on('leave-full-screen', onRestored);
    bw.on('unmaximize', onRestored);
    this.cleanups.push(() => {
      try {
        bw.removeListener('resize', onGeometry);
        bw.removeListener('move', onGeometry);
        bw.removeListener('leave-full-screen', onRestored);
        bw.removeListener('unmaximize', onRestored);
      } catch {
        /* the main side is already gone */
      }
    });
  }

  /* Keeps `searchOpen` true for the whole synchronous dispatch of the key
     that closed the search; see the field's comment. The observer is armed
     on the view's own content element and only reacts to a node that
     carries the search container's class, so typing costs one class test
     per mutation batch and no DOM query at all. */
  private watchSearch(): void {
    const wsWin = this.wsWin;
    const view = this.view;
    if (!wsWin || !view) return;
    const host = view.contentEl;
    const refresh = (): void => {
      this.searchOpen = host.querySelector(SEARCH) !== null;
    };
    /* The popout's own constructor: the nodes it observes live in that
       realm, and a main-window observer on them is not a contract Chromium
       makes (the same reason instanceof is false across windows). */
    const Observer = (wsWin.win as unknown as { MutationObserver: typeof MutationObserver }).MutationObserver;
    const watch = new Observer((records) => {
      for (const record of records) {
        if (mentionsSearch(record.addedNodes) || mentionsSearch(record.removedNodes)) {
          refresh();
          return;
        }
      }
    });
    watch.observe(host, { childList: true, subtree: true });
    refresh();
    this.cleanups.push(() => watch.disconnect());
  }

  /* Obsidian's own close, reached the way a member reaches it. The search
     has no public handle and `editor:open-search` does not toggle: its
     checkCallback calls showSearch every time (read in the 1.13.7 bundle),
     so running the command again would only re-open the bar. The close
     button's click handler is the thing that calls the search's own hide,
     which detaches the container, restores the selection, pops its scope
     and gives the editor its focus back. */
  private closeSearch(): void {
    const button = this.wsWin?.doc.querySelector<HTMLElement>(SEARCH_CLOSE);
    button?.click();
    this.searchOpen = false;
  }

  async openFile(file: TFile): Promise<void> {
    if (!this.leaf) return;
    await this.leaf.openFile(file, { active: true });
    this.renderCount();
    /* A view swap under the same leaf would leave the observer on an
       element that is no longer the one the search mounts into. */
    this.watchSearch();
    this.focusEditor();
  }

  /* `toEnd` is what the shortcut and the toolbar ask for: the caret on a
     fresh empty line at the end of the note, ready to type (release
     qualification, capture at the speed of thought, 2026-12-02). The inline
     title is shown in this window (it is Obsidian's own filename editor,
     and the member renames a note by typing in it), so without an explicit
     caret the first keystroke of a brand new note could land in the title
     instead of in the body (feedback, 2026-09-09). A last line that is already
     empty is that fresh line, so showing the window twice adds nothing. */
  focusEditor(toEnd = false): void {
    const view = this.view;
    if (!view) return;
    const editor = view.editor;
    editor.focus();
    if (!toEnd) return;
    let last = editor.lastLine();
    const text = editor.getLine(last);
    if (needsNewLine(text)) {
      editor.replaceRange('\n', { line: last, ch: text.length });
      last = editor.lastLine();
    }
    editor.setCursor({ line: last, ch: editor.getLine(last).length });
  }

  show(): void {
    const bw = this.bw;
    const remote = this.popoutRemote;
    if (!bw || !remote) {
      /* No main-process handle on this host, so the window cannot be
         raised from outside Obsidian. Focusing the leaf is the most that
         is available and it is better than a control that does nothing. */
      if (this.leaf) this.app.workspace.setActiveLeaf(this.leaf, { focus: true });
      return;
    }
    bringForward(remote, bw);
    /* The level survives hide and show, but a maximize or a fullscreen
       entry clears it, so it is re-asserted on every show. */
    this.applyAlwaysOnTop(this.cb.settings().alwaysOnTop);
  }

  hide(): void {
    try {
      this.bw?.hide();
    } catch {
      /* the window is already gone */
    }
    this.away();
  }

  /* A hidden or unfocused window must not stay Obsidian's active window
     (F1). Obsidian moves activeWindow and the active leaf back itself when
     the main window is focused; hiding a popout focuses nothing, so the
     plugin does it: the globals Obsidian declares for exactly this, and the
     active leaf through the guard. */
  private away(): void {
    const win = this.wsWin?.win;
    if (win && window.activeWindow === win) {
      window.activeWindow = window;
      window.activeDocument = document;
    }
    this.cb.onAway();
  }

  applyAlwaysOnTop(on: boolean): void {
    try {
      const bw = this.bw;
      /* Not while the window is expanded: macOS refuses always-on-top on a
         fullscreen window, and Obsidian's own handlers clear the flag on the
         way in anyway. It is re-applied from the setting on the way out. */
      if (bw && !bw.isFullScreen()) bw.setAlwaysOnTop(on, 'floating');
    } catch {
      /* the main side is already gone */
    }
  }

  /* Called from the plugin's editor-change handler. */
  scheduleCount(): void {
    this.paintCount();
  }

  private renderCount(): void {
    const view = this.view;
    if (!view || !this.chrome) return;
    /* getValue() is one string build off the CodeMirror document, no
       parse; length counts UTF-16 code units, which is what editors show. */
    this.chrome.setCount(view.editor.getValue().length);
  }

  private persistBounds(): void {
    const bw = this.bw;
    if (!bw) return;
    try {
      /* A fullscreen or maximized rectangle is the screen, not a window the
         member placed. Storing it would bring the scratchpad back the size
         of the display on the next launch (feedback, 2026-09-09). */
      if (bw.isFullScreen() || bw.isMaximized()) return;
      const { x, y, width, height } = bw.getBounds();
      this.cb.onBounds({ x, y, width, height });
    } catch {
      /* the window went away between the event and this call */
    }
  }

  /* The leaf can leave the popout without window-close firing at all.
     WorkspaceWindow.removeChild closes the window only when the LAST leaf
     leaves, so dragging a second tab in and the scratchpad tab out leaves
     the popout alive while this.leaf addresses a leaf in another document:
     the toggle, the chords, the toolbar and the count would all point at
     the wrong thing, so the plugin lets go of it and the next press opens
     a fresh one. Called from workspace 'layout-change' (Flint M-1,
     2026-09-09). */
  checkLeaf(): boolean {
    const leaf = this.leaf;
    const wsWin = this.wsWin;
    if (!leaf || !wsWin) return true;
    let container: unknown = null;
    try {
      container = leaf.getContainer();
    } catch {
      /* the leaf was detached; getContainer has nothing to answer with */
    }
    if (container === wsWin) return true;
    this.release();
    return false;
  }

  /* window-close fires after every leaf was detached and after the DOM
     window was already closed; win.win is nulled right after. Nothing here
     may touch that document. */
  forget(container: WorkspaceWindow): boolean {
    if (this.wsWin !== container) return false;
    this.release(false);
    return true;
  }

  /* Closes the floating window for good, the one place this file does
     (release qualification R2-05). Called on unload (a reload, a disable, an
     update) and when the vault's own window goes away, never by the toggle,
     which only hides. A popout outlives the plugin that made it, and a
     hidden one outlived its vault window too: nothing could ever show it
     again, so every reload or closed vault left one more empty, invisible
     480 by 640 window behind (seven after one test vault closed).

     `detachLeaf` true (unload): the leaf goes first, which saves the note
     and takes the window out of Obsidian's layout, and Obsidian starts its
     own close. false (the vault window is going): the layout and the note
     are left to Obsidian's own shutdown, which saves every open note; only
     the native window is removed. Either way the BrowserWindow is then
     destroyed, so a window Obsidian does not close (a hidden one, or one
     whose vault window is already gone) cannot linger. */
  destroy(detachLeaf = true): void {
    const leaf = this.leaf;
    const bw = this.bw;
    if (!this.isOpen) return;
    this.release();
    if (detachLeaf) {
      try {
        leaf?.detach();
      } catch {
        /* the leaf is already gone */
      }
    }
    try {
      if (bw && !bw.isDestroyed()) bw.destroy();
    } catch {
      /* the main side is already gone */
    }
  }

  /* Releases everything this plugin added. `removeChrome` is false when the
     window is already gone. The leaf is not detached here: release() lets
     go of a window the member keeps (Cmd-W, a tab dragged out, the window
     switched off); destroy() is the one that closes it. */
  release(removeChrome = true): void {
    this.saveBounds.cancel();
    this.paintCount.cancel();
    for (const cleanup of this.cleanups.splice(0)) {
      try {
        cleanup();
      } catch {
        /* the window is already gone */
      }
    }
    if (removeChrome) {
      this.chrome?.destroy();
      this.wsWin?.doc.body.classList.remove(WINDOW_CLASS);
    }
    this.chrome = null;
    this.searchOpen = false;
    this.leaf = null;
    this.wsWin = null;
    this.bw = null;
    this.popoutRemote = null;
  }
}

/* True when the event target sits inside `selector`. Written against the
   shape rather than with instanceof, because an element from the popout is
   not an instanceof anything in this realm, and it keeps working on a node
   whose container was already detached, which is exactly the case an Escape
   pressed inside the search bar produces. */
function inside(target: EventTarget | null, selector: string): boolean {
  const el = target as { closest?: (s: string) => unknown } | null;
  return typeof el?.closest === 'function' && el.closest(selector) !== null;
}

function mentionsSearch(nodes: NodeList): boolean {
  for (const node of Array.from(nodes)) {
    const el = node as { className?: unknown };
    if (typeof el.className === 'string' && el.className.includes('document-search-container')) return true;
  }
  return false;
}
