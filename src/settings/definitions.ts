/* The settings page's words (1.3.0: the ICOR kit's settings page). Every
 * word a member reads is here, so the tests can hold it to the INKLINER
 * rules: a label of two to four words, a subline of one line (at most 70
 * characters), an "i" of at most 240, and no jargon outside Advanced. The
 * page is drawn by page.ts; the settings tab hands Obsidian's search the
 * same rows (SettingsTab.ts). */
import type { ScratchpadSettings } from './model';
import type { SearchRow } from '../icor-kit';
import { validateAccelerator } from '../hotkey/accelerator';

export interface Row {
  name: string;
  sub: string;
  info?: string;
  /* the stored key it reads and writes, when it has one */
  key?: keyof ScratchpadSettings;
  aliases?: string[];
}

export const PAGE = {
  title: 'Scratchpad',
  lede: 'Catch a thought from anywhere.',
  icon: 'lucide-pencil-line',
  links: [
    { label: 'How it works', href: 'https://myicor.com/obsidian' },
    { label: 'What\'s new', href: 'https://github.com/myICOR/icor-for-life-scratchpad/releases' },
  ],
  advancedSub: 'The shortcut as text, and the window\'s place',
} as const;

export const COPY = {
  shortcut: {
    name: 'Global shortcut',
    sub: 'Opens the floating window from any app.',
    info: 'Press it to bring the window forward, and again to put it away. It works in every app, not only in Obsidian. Nothing is set until you record one.',
    key: 'hotkey',
    aliases: ['hotkey', 'keyboard', 'record'],
  },
  noShortcut: {
    name: 'Global shortcut',
    sub: 'Not available in this version of Obsidian.',
    info: 'A shortcut that works in every app needs a part of the desktop app this Obsidian does not give plugins.',
  },
  capture: {
    name: 'Capture a thought',
    sub: 'One line, added to the end of today\'s daily note.',
    info: 'Open it any time with the pencil in the ribbon or the command Quick capture, on the computer and on the phone. Type, press Enter, done.',
    aliases: ['quick capture', 'capture', 'phone', 'mobile'],
  },
  captureTime: { name: 'Add the time', sub: 'Starts each capture with the time, like 14:30.', key: 'captureTime', aliases: ['timestamp', 'time'] },
  floatingWindow: {
    name: 'Turn on',
    sub: 'A small note window you bring forward from any app.',
    info: 'Off, the plugin sets no shortcut and opens no window.',
    key: 'floatingWindow',
    aliases: ['floating window', 'scratchpad', 'popout'],
  },
  opens: {
    name: 'Shortcut opens',
    sub: 'Today\'s daily note, or a new scratch note beside it.',
    info: 'The two buttons at the top of the window switch between them.',
    key: 'opens',
    aliases: ['daily note', 'scratch note'],
  },
  alwaysOnTop: { name: 'Always on top', sub: 'The window floats above other apps.', key: 'alwaysOnTop' },
  shortcutText: {
    name: 'Shortcut as text',
    sub: 'The same shortcut, typed. Empty means none.',
    info: 'Written the way Electron reads it, for example Shift+CommandOrControl+F. CommandOrControl is ⌘ on a Mac and Ctrl elsewhere.',
    key: 'hotkey',
  },
  bounds: {
    name: 'Window position',
    sub: 'Remembered when you move or resize the window.',
    key: 'bounds',
  },
} as const satisfies Record<string, Row>;

export const OPENS_OPTIONS: Array<[ScratchpadSettings['opens'], string]> = [['daily', 'Today\'s daily note'], ['scratch', 'A new scratch note']];

/* What decides which rows the page shows: a computer (the floating window
   exists only there), the window turned on, and an Obsidian that lets the
   plugin hold a shortcut in every app. */
export interface SearchContext {
  desktop: boolean;
  windowOn: () => boolean;
  canHoldShortcut: boolean;
}

/* Every setting the page shows, as Obsidian 1.13+'s settings search lists it
   (ICOR kit 1.1.4, searchableSettings): the same name and subline as the
   page, its search words, and the control Obsidian draws in a result where
   it has one. A row the page shows only sometimes is visible only then. */
export function searchRows(o: SearchContext): SearchRow[] {
  const desktop = (): boolean => o.desktop;
  const held = (): boolean => o.windowOn() && o.canHoldShortcut;
  const unheld = (): boolean => o.windowOn() && !o.canHoldShortcut;
  return [
    // the two Global shortcut rows (one where this Obsidian can hold the shortcut, one where it cannot) are two
    // settings to Obsidian, so each has its own id (kit 1.1.5: no "duplicate setting key")
    { ...COPY.shortcut, aliases: [...COPY.shortcut.aliases], visible: held, id: 'global-shortcut' },
    { ...COPY.noShortcut, aliases: [...COPY.shortcut.aliases], visible: unheld, id: 'global-shortcut-unavailable' },
    { ...COPY.capture, aliases: [...COPY.capture.aliases] },
    { ...COPY.floatingWindow, aliases: [...COPY.floatingWindow.aliases], visible: desktop, control: { type: 'toggle', key: 'floatingWindow' } },
    { ...COPY.opens, aliases: [...COPY.opens.aliases], visible: o.windowOn, control: { type: 'dropdown', key: 'opens', options: Object.fromEntries(OPENS_OPTIONS) } },
    { ...COPY.alwaysOnTop, aliases: ['floating window'], visible: o.windowOn, control: { type: 'toggle', key: 'alwaysOnTop' } },
    { ...COPY.captureTime, aliases: [...COPY.captureTime.aliases], control: { type: 'toggle', key: 'captureTime' } },
    {
      ...COPY.shortcutText,
      aliases: ['hotkey', 'accelerator'],
      visible: held,
      control: { type: 'text', key: 'hotkey', placeholder: 'Shift+CommandOrControl+F', validate: (value: string) => (value.trim() === '' ? undefined : validateAccelerator(value.trim()) ?? undefined) },
    },
    { ...COPY.bounds, aliases: ['floating window', 'forget'], visible: o.windowOn },
  ];
}
