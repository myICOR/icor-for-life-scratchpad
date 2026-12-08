# Security Policy

ICOR Scratchpad holds one system-wide keyboard shortcut, opens
one extra Obsidian window, creates empty notes in your daily notes folder,
and adds the lines you capture to the end of today's daily note. To do the first two it reaches into Obsidian's Electron main
process through `@electron/remote`, which Obsidian itself enables on every
vault window. That is the whole capability, and this document says so with
the file to read behind each claim.

If you find a way to make this plugin do something its user did not ask
for, we want to hear about it before anyone else does.

## Reporting a vulnerability

**Please do not open a public GitHub issue for a security problem.**

Two channels, in order of preference:

1. **GitHub private security advisory** (preferred). Open a draft advisory
   on the Security tab of this repository. It stays private between you
   and the maintainer until a fix ships.
2. **Email** `support@myicor.com` with `SECURITY` and
   `icor-for-life-scratchpad` in the subject line. This is a monitored
   mailbox.

A useful report contains the plugin version (`manifest.json`), your
Obsidian version and operating system, what an attacker can do and what
they need in order to do it, and steps to reproduce against a throwaway
vault.

## What to expect

| Stage | Target |
| --- | --- |
| We acknowledge your report | within 5 business days |
| We tell you whether we agree it is a vulnerability, and how severe | within 10 business days |
| We ship a fix for a confirmed critical or high issue | we aim for 30 days |
| We ask you to hold public disclosure until | a fix ships, or 90 days from your report, whichever comes first |

Only the most recent release is supported. One branch, no backports.

## What it touches

**It reaches the Electron main process through one door.**
`src/electron/remote.ts` tries `window.require('@electron/remote')` and
then `window.electron.remote`, once each, and caches the result. The
surface it uses is typed as exactly three members: `globalShortcut`, `app`
(for `app.focus`), and `getCurrentWindow` (for `show`, `hide`, `restore`,
`focus`, `setBounds`, `setAlwaysOnTop` and their readers). Its second entry
point, `getRemoteFor(win)`, obtains the remote through the scratchpad
window's own `require`, which is the only way to reach that window's
`BrowserWindow` with documented Electron API. `test/hygiene.test.mjs`
refuses `app.dock`, `setActivationPolicy`, `setLoginItemSettings`,
`unregisterAll`, `app.internalPlugins` and any window `close` handler in
the plugin's own code. The one exception is the ICOR kit (`src/icor-kit`,
an unedited copy of `kit/` in ICOR Objects, shared by every ICOR for Life
plugin and checked byte for byte by `test/icor-kit.verify.mjs`): to find the
daily notes folder it reads the `folder` option of Obsidian's core Daily
notes plugin through `app.internalPlugins`, and only reads it.

**It registers one global shortcut, the one you recorded, and none while
the floating window is off.** `src/electron/globalHotkey.ts` unregisters
before every register, reads the boolean and shows a false as a notice, and
`src/main.ts` releases the chord in `onunload` and on the window's
`beforeunload`. Which chord to hold is one pure function, `wantedChord` in
`src/settings/model.ts`: empty when the switch is off or nothing is
recorded. The stored chord is validated (`src/hotkey/accelerator.ts`) and a
chord with no modifier is refused, so plain typing can never be captured.
The recorder (`src/hotkey/recorder.ts`) listens for keys on the settings
window's document for the length of one recording only.

**It opens one extra Obsidian window and changes only that window.**
`src/window/ScratchpadWindow.ts` calls `app.workspace.openPopoutLeaf()`,
sets the remembered bounds and the always-on-top level on that window's own
`BrowserWindow`, and shows and hides it. It never closes it, never detaches
its own leaf, and never touches the main window. Its one key listener is
Escape, on that window's own document in the capture phase, which yields to a find bar, a modal, a
suggestion popup or a menu before it hides the window. It reads five of
Obsidian's CSS classes there (`.document-search-container`,
`.document-search-close-button`, `.modal-container`, `.suggestion-container`,
`.menu`) to decide that; if a future version renames them, Escape hides the
window when it should have closed a find bar. `styles.css` has no selector
that is not anchored on `body.icor-scr-window` or an `icor-scr-` class.

**It keeps the floating window for its own note.** `src/window/guard.ts`
wraps `workspace.getLeaf` (a public method) so that, while a leaf of the
floating window is the active one, a new view or an opened file goes to the
main window instead; an explicit new window passes through untouched. The
wrapper is taken off on unload, or becomes a pass-through when another
plugin wrapped the same method after it. When the window is hidden or loses
focus the plugin makes the main window's last leaf active again (without
moving the keyboard focus) and sets Obsidian's `activeWindow` and
`activeDocument` back to the main window, as Obsidian does itself when the
main window is focused. A view that reaches the floating window by another
route is re-opened in the main window from its view state and closed in the
floating window; the scratchpad's own leaf is never moved.

**It creates empty notes in your daily notes folder, and adds the lines you
capture to today's daily note.** `src/notes/store.ts` is the only module that creates a file:
today's daily note in the daily notes folder, or a scratch note beside it
named from the minute, each created empty with `Vault.create` and
`Vault.createFolder` only when it does not exist yet. To find the path it
asks the ICOR kit for the daily notes folder (the core Daily notes plugin's
`folder` setting, then the vault's `_System/schema.json`, which the kit
reads through the public `Vault.adapter`) and for the schema's path for a
daily note (`YYYY/MM/YYYY-MM-DD.md`). Every path is sanitised segment by segment (`src/notes/naming.ts`),
so no date format can make it write elsewhere. The daily-note
template is never rendered, and nothing is renamed, moved, marked or
deleted. The one write into an existing note is the quick capture
(`NoteStore.capture`): the line from `appendLine` (`src/notes/capture.ts`),
which only ever adds at the end, through the open editor when the note is
open and through `Vault.process` when it is not. Opening the floating window
starts one empty line at the end of the note for the cursor, through the
editor. `test/hygiene.test.mjs` and `test/slim.test.mjs` refuse
`vault.modify`, `vault.append`, `insertIntoFile`, `renameFile`, `trashFile`
and `processFrontMatter` anywhere in `src/`, and `vault.process` anywhere but
that one call.

**It answers one link.** `obsidian://icor-capture?text=...` adds `text` to
today's daily note the same way; without text it opens the quick capture
box. It reads no other parameter and opens no file.

**It stores seven settings** in `data.json` (`src/settings/model.ts`): the
window switch, the chord, what the shortcut opens, always on top, the
window rectangle, whether a quick capture starts with the time, and whether
the first-run shortcut prompt was shown. No note text is ever written there.

**It reads nothing outside the vault and reaches no private field of the
app.** No Node module, no `fs`, no `process`, no `app.setting`,
`app.commands` or `app.plugins`, no network (`fetch`, `requestUrl`,
`XMLHttpRequest`, `WebSocket`), and no `innerHTML`. `test/hygiene.test.mjs`
pins each of these with no exception.

## What a review should look at

1. That `src/electron/remote.ts` is the only module that obtains `remote`
   and that its `RemoteApi` interface lists everything used.
2. That `src/electron/globalHotkey.ts` unregisters before it registers,
   reads the boolean, and never calls `unregisterAll`, and that
   `src/main.ts` asks `wantedChord` which chord to hold.
3. That `src/notes/store.ts` is the only module that writes a vault file:
   it creates empty ones, and its `capture` only appends a line.
4. That `src/window/guard.ts` only ever redirects a `getLeaf` call to the
   main window and restores `getLeaf` on unload.
5. That the built `main.js` requires `obsidian` and nothing else, and
   reaches Electron through `window.require` at runtime
   (`test/hygiene.test.mjs`).

## Obsidian's own guidance

This plugin declares `isDesktopOnly: false` since 1.1.0, for the quick
capture on the phone. The global shortcut, the popout window and the
`getLeaf` guard exist only in the desktop process, and every line that
reaches them is behind `Platform.isDesktopApp` in `src/main.ts`
(`test/manifest.test.mjs` pins it). It makes no network
connection and accesses no file outside the vault. Access to Electron's main
process through `@electron/remote` is the one capability beyond the plugin
API, disclosed above and in the README.
