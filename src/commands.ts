/* The four commands, and the two of them the window's toolbar shows as
 * buttons. Pure: no Obsidian import, so the test reads the same list the
 * plugin registers.
 *
 * The ids of the first three are the ones 0.2 used for the same things, so
 * a hotkey a member bound to one of them in Obsidian's hotkeys page keeps
 * working. Ids are bare (the app prefixes the plugin id) and names are
 * sentence case, both required by the directory's scanner. None carries a
 * default hotkey: the one system-wide shortcut is the member's own, recorded
 * in the settings.
 *
 * The names say what each one does that Obsidian's own "Open today's daily
 * note" does not (release qualification I3, 2026-12-02): the first three
 * work in the floating window, the fourth is the quick capture box that also
 * works on the phone. */

export const COMMAND_TOGGLE = 'toggle-window';
export const COMMAND_DAILY = 'daily-note';
export const COMMAND_SCRATCH = 'new-note';
export const COMMAND_CAPTURE = 'quick-capture';

export interface CommandDef {
  readonly id: string;
  /* Shown in the command palette and the hotkeys page. */
  readonly name: string;
  readonly icon: string;
  /* The toolbar button's tooltip, or null when the command has no button. */
  readonly button: string | null;
  /* True for the commands that need the floating window: they are offered
     only on the computer, and only while the window is switched on. */
  readonly needsWindow: boolean;
}

export const COMMANDS: readonly CommandDef[] = [
  { id: COMMAND_TOGGLE, name: 'Show or hide the floating window', icon: 'lucide-square-pen', button: null, needsWindow: true },
  { id: COMMAND_DAILY, name: "Capture into today's note (floating window)", icon: 'lucide-calendar', button: "Today's daily note", needsWindow: true },
  { id: COMMAND_SCRATCH, name: 'New scratch note (floating window)', icon: 'lucide-file-plus', button: 'New scratch note', needsWindow: true },
  { id: COMMAND_CAPTURE, name: 'Quick capture', icon: 'lucide-pencil-line', button: null, needsWindow: false },
];

/* The toolbar, left to right: the two ways to switch what the window holds. */
export const TOOLBAR_COMMANDS: readonly CommandDef[] = COMMANDS.filter((c) => c.button !== null);

/* The ribbon button and the link use the same words as the command. */
export const CAPTURE_LABEL = 'Quick capture';

/* obsidian://icor-capture?text=... appends the text to today's note. */
export const CAPTURE_ACTION = 'icor-capture';
