/* Keeps the floating window out of the saved layout (independence audit,
 * 2 Dec 2026). Obsidian writes every popout into `workspace.json` under
 * `floating`, so the scratchpad's window came back on the next launch even
 * with ICOR Scratchpad turned off, as a bare popout holding the daily note.
 * The window is the plugin's, made on demand by its shortcut: it does not
 * belong in the member's layout.
 *
 * Workspace.saveLayout() writes what the public Workspace.getLayout()
 * answers, so main.ts wraps that one method and passes its answer through
 * withoutWindow(). The window is recognised in the serialized layout by
 * what it holds: a popout whose only leaves show the note the scratchpad
 * window has open. Pure, so the test feeds it real layouts. */

type Json = Record<string, unknown>;

function isObject(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/* Every leaf below `node`, depth first. */
function leavesOf(node: unknown, out: Json[] = []): Json[] {
  if (!isObject(node)) return out;
  if (node.type === 'leaf') {
    out.push(node);
    return out;
  }
  const children = node.children;
  if (Array.isArray(children)) for (const child of children) leavesOf(child, out);
  return out;
}

/* The file a serialized leaf shows, or null. */
function fileOf(leaf: Json): string | null {
  const state = leaf.state;
  if (!isObject(state)) return null;
  const inner = state.state;
  return isObject(inner) && typeof inner.file === 'string' ? inner.file : null;
}

/* True for a serialized popout that holds the scratchpad's note and
   nothing else. A popout of the member's own with another note beside it
   is theirs and stays. */
export function isScratchpadWindow(node: unknown, file: string): boolean {
  if (!isObject(node) || node.type !== 'window') return false;
  const leaves = leavesOf(node);
  return leaves.length > 0 && leaves.every((leaf) => fileOf(leaf) === file);
}

/* `layout` without the scratchpad's window. `file` is the note the window
   shows, or null when no window is open (then nothing changes). The input
   is never modified; `active`, when it pointed at a leaf in the dropped
   window, is dropped too, so Obsidian picks a leaf of the main window. */
export function withoutWindow(layout: Json, file: string | null): Json {
  if (file === null || !isObject(layout.floating)) return layout;
  const floating = layout.floating;
  const windows = Array.isArray(floating.children) ? floating.children : [];
  const dropped = windows.filter((w) => isScratchpadWindow(w, file));
  if (dropped.length === 0) return layout;
  const kept = windows.filter((w) => !dropped.includes(w));
  const droppedIds = new Set(dropped.flatMap((w) => leavesOf(w)).map((leaf) => leaf.id));
  const out: Json = { ...layout };
  if (kept.length > 0) out.floating = { ...floating, children: kept };
  else delete out.floating;
  if (droppedIds.has(out.active)) delete out.active;
  return out;
}
