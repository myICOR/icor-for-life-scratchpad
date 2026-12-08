/* The floating window holds the scratchpad's own note and nothing else
 * (release qualification F1, 2026-12-02).
 *
 * The defect: Obsidian picks where a new view or an opened file goes from
 * the ACTIVE leaf and from the most recently active one (read in the 1.15.1
 * bundle: getLeaf(false) is getUnpinnedLeaf, which takes the active leaf
 * when it can navigate; getLeaf('tab') is createLeafInTabGroup, which takes
 * the tab group of getMostRecentLeaf over the main area and the popouts).
 * Once the floating window had been brought forward, its leaf was both, and
 * it stayed both after the window was hidden, because a hidden window fires
 * no event that would hand the focus back. So a new terminal, a database
 * opened in the SQLite viewer and a file opened from search all landed in a
 * 480-pixel window the member could not even see.
 *
 * Three parts, each small:
 *
 * 1. handBack(): when the window is hidden or loses focus, the most recent
 *    leaf of the MAIN window becomes the active leaf again, without taking
 *    the keyboard focus. Obsidian does the same thing itself when the main
 *    window is focused; a hidden popout simply never gives it the chance.
 * 2. The getLeaf guard: while a leaf of the floating window is active (the
 *    member is typing in it and runs a command, or a link is clicked in the
 *    note), every getLeaf except an explicit new window hands back first, so
 *    the new view opens in the main window. The toolbar's own buttons do not
 *    go through getLeaf: they open the note in the window's own leaf.
 * 3. evict(): a safety net for anything that reaches the window without
 *    getLeaf (Obsidian's internals open some files through
 *    getUnpinnedLeaf directly). A leaf in the floating window that is not
 *    the scratchpad's own is re-opened in the main window from its view
 *    state and closed in the floating window.
 *
 * Only type imports from 'obsidian', so test/guard.test.mjs runs the whole
 * logic against a fake workspace with no Obsidian runtime. */
import type { PaneType, SplitDirection, ViewState, Workspace, WorkspaceLeaf } from 'obsidian';

export interface GuardHost {
  /* The floating window's container (its WorkspaceWindow), or null while
     the window is not open. */
  ownContainer(): unknown;
  /* The scratchpad's own leaf in that window, or null. */
  ownLeaf(): WorkspaceLeaf | null;
  /* The active leaf, read through the public getActiveViewOfType. */
  activeLeaf(): WorkspaceLeaf | null;
}

/* The slice of Workspace the guard uses. */
export type GuardWorkspace = Pick<Workspace, 'getLeaf' | 'getMostRecentLeaf' | 'setActiveLeaf' | 'iterateAllLeaves' | 'rootSplit'>;

type GetLeaf = (newLeaf?: PaneType | boolean | 'split', direction?: SplitDirection) => WorkspaceLeaf;

/* Whether a getLeaf call is redirected to the main window. A new window is
   asked for by name and is never the floating one, so it goes through. */
export function redirects(newLeaf: unknown, ownWindowActive: boolean): boolean {
  return ownWindowActive && newLeaf !== 'window';
}

/* True when `leaf` lives in `container`. getContainer throws on a leaf that
   was just detached, which is not in anything. */
export function isIn(leaf: WorkspaceLeaf | null, container: unknown): boolean {
  if (!leaf || !container) return false;
  try {
    return leaf.getContainer() === container;
  } catch {
    return false;
  }
}

export class LeafGuard {
  /* Off once uninstalled while another plugin's wrapper still sits on top
     of this one: the wrapper then passes every call straight through. */
  private on = false;
  private evicting = false;

  constructor(private readonly ws: GuardWorkspace, private readonly host: GuardHost) {}

  /* A leaf of the floating window is the active one. */
  ownWindowActive(): boolean {
    return isIn(this.host.activeLeaf(), this.host.ownContainer());
  }

  /* The leaf of the main window that was active last, or null when the main
     area holds no leaf at all. */
  mainLeaf(): WorkspaceLeaf | null {
    const leaf = this.ws.getMostRecentLeaf(this.ws.rootSplit);
    return leaf && !isIn(leaf, this.host.ownContainer()) ? leaf : null;
  }

  /* Makes the main window's most recent leaf the active one again, without
     moving the keyboard focus, when a leaf of the floating window holds
     that place. Returns true when it handed back. */
  handBack(): boolean {
    if (!this.ownWindowActive()) return false;
    const main = this.mainLeaf();
    if (!main) return false;
    this.ws.setActiveLeaf(main, { focus: false });
    return true;
  }

  /* Wraps workspace.getLeaf and returns the function that takes the wrapper
     off again. The wrapper is an own property on the workspace object, the
     method itself stays on the prototype; uninstall deletes the property
     when nothing wrapped it after us, and otherwise turns the wrapper into a
     pass-through, so a later wrapper by another plugin keeps working. */
  install(): () => void {
    const ws = this.ws as { getLeaf: GetLeaf };
    const hadOwn = Object.prototype.hasOwnProperty.call(ws, 'getLeaf');
    const original = ws.getLeaf;
    const steer = (newLeaf: unknown): void => {
      if (this.on && redirects(newLeaf, this.ownWindowActive())) this.handBack();
    };
    const wrapped: GetLeaf = function (this: unknown, newLeaf, direction) {
      steer(newLeaf);
      return original.call(this, newLeaf, direction);
    };
    ws.getLeaf = wrapped;
    this.on = true;
    return () => {
      this.on = false;
      if (ws.getLeaf !== wrapped) return;
      if (hadOwn) ws.getLeaf = original;
      else delete (ws as Partial<typeof ws>).getLeaf;
    };
  }

  /* The leaves in the floating window that are not the scratchpad's own. */
  strays(): WorkspaceLeaf[] {
    const container = this.host.ownContainer();
    const own = this.host.ownLeaf();
    const out: WorkspaceLeaf[] = [];
    if (!container || !own) return out;
    this.ws.iterateAllLeaves((leaf) => {
      if (leaf !== own && isIn(leaf, container)) out.push(leaf);
    });
    return out;
  }

  /* Moves every stray with a view in it to the main window and closes it in
     the floating window. An empty stray is left alone: it is a leaf some
     code has just made and is about to fill, and the layout change that
     filling it causes brings it back here. Returns how many moved. */
  async evict(): Promise<number> {
    if (this.evicting) return 0;
    this.evicting = true;
    let moved = 0;
    try {
      for (const stray of this.strays()) {
        const state: ViewState = stray.getViewState();
        if (!state.type || state.type === 'empty') continue;
        this.handBack();
        const main = this.mainLeaf();
        if (!main) break;
        this.ws.setActiveLeaf(main, { focus: false });
        const target = this.ws.getLeaf('tab');
        if (isIn(target, this.host.ownContainer())) break;
        await target.setViewState({ ...state, active: true });
        stray.detach();
        moved += 1;
      }
    } finally {
      this.evicting = false;
    }
    return moved;
  }
}
