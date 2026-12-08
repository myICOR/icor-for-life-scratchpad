# ICOR Scratchpad

**Beta.** ICOR for Life 3.0 is in beta: it shows how the ICOR methodology works in Obsidian, and it will change as we learn. An update can bring breaking changes; before a breaking update touches your notes, ICOR for Life tells you what changes, makes a backup and waits for your OK.

**Works best with the ICOR for Life folder.** ICOR Scratchpad is part of the ICOR for Life suite, and it is built for the free ICOR for Life folder: the scaffold with the folders, the schema, the templates and the AI instructions the plugins share. Get it at [myicor.com/obsidian](https://myicor.com/obsidian). In a vault without that folder, some features won't find what they expect, and things may not work as this README describes.

**Catch a thought without losing what you were doing.**

On your computer, press your shortcut in any app. A small note window comes
forward with today's daily note in it, the cursor on a new line at the end,
ready to type. Press Escape (or the shortcut again) and it is gone. On your
phone, tap **Quick capture**, type one line, press Enter. Either way the
thought is in today's daily note, and you never left what you were doing.

Part of the [ICOR for Life](https://myicor.com/obsidian) suite.

## What it is for

The gap between having a thought and writing it down is where most thoughts
die. Finding the Obsidian window, finding the right note, deciding where it
belongs: by the time you have done that, the thought has moved on.

This removes the gap. One key, anywhere, and you are typing.

- **In a meeting**, catch the thing you must not forget without opening
  another app on the shared screen.
- **Mid-task**, park the unrelated idea so it stops circling.
- **Out and about**, add a line from your phone, or from a phone shortcut,
  without opening a note at all.

It is a scratchpad, not a second inbox: what you write goes into your daily
note, an ordinary markdown file, and your other plugins work inside the
window like in any other note.

## Getting started on the computer

1. Turn the plugin on under **Settings, Community plugins**.
2. A small window asks: **Catch a thought from any app.** Click **Use
   Control + Option + N** (Ctrl + Alt + N on Windows and Linux), or **Record
   my own** and press the keys you want. Nothing is set until you click.
   Clicked **Not now**? The same buttons are in **Settings, ICOR Scratchpad,
   Global shortcut**.
3. Press it. Type. Press Escape.

That is the whole setup. Everything below is optional.

## Getting started on the phone

The plugin also runs on the phone, for the quick capture (the floating
window is a computer thing and is not there).

- Tap the **pencil** button in the ribbon, or run **Quick capture** from the
  command palette.
- Type your thought and press Enter, or tap **Add to today's note**.

### A one-tap capture with an iPhone Shortcut

You can capture without opening a note at all, straight from the home
screen, the share sheet or the Action button.

1. Open the **Shortcuts** app and tap **+** to make a new shortcut.
2. Add the action **Ask for Input**. Set the question to "What's on your
   mind?".
3. Add the action **URL Encode** and give it the **Provided Input**.
4. Add the action **Open URLs** with this address, where the last part is
   the **URL Encoded Text** from step 3:
   `obsidian://icor-capture?text=` followed by **URL Encoded Text**.
   If you have more than one vault, add your vault's name first:
   `obsidian://icor-capture?vault=My%20Vault&text=` (a space is written
   `%20`).
5. Name the shortcut "Capture", and add it to your home screen or the
   Action button.

Run it, type, tap Done: Obsidian comes forward, adds the line at the end of
today's daily note, says "Added to today's note" and opens nothing else. A
link with no text opens the Quick capture box instead.

On Android, any app that can open a link (an automation app, a home-screen
link) can use the same `obsidian://icor-capture?text=...` address.

## Where your captures go

| How you capture | Where it lands | What kind of note |
| --- | --- | --- |
| The shortcut, the floating window | today's daily note in your daily notes folder, as `YYYY/MM/YYYY-MM-DD.md` in the ICOR for Life vault | the daily note, type `scratchpad` |
| Quick capture (box, ribbon, command, link) | a new line at the end of today's daily note, the same file | the same note |
| **New scratch note** (the second button in the window) | a new note beside today's daily note, named from the minute: `YYYY/MM/202612021430.md` in the daily notes folder | type `scratchpad`, by its folder |

A quick capture never makes a loose file: it always goes into today's daily
note, and the daily note is created (empty) if it is not there yet. In the
ICOR for Life vault, the daily notes folder is the folder of the
`scratchpad` type, and its notes start blank on purpose, so the plugin writes no
properties into them; the folder is what makes them scratchpad notes.

Nothing marks a note processed and nothing moves it. Carry a line on later
however you like, or leave it where it is.

## The window

A narrow window that floats above other applications if you want it to, and
remembers where you left it. Escape puts it away, like a second press of the
shortcut. It holds your note and nothing else: views other plugins open
(a terminal, a database, a file from search) open in the main window, even
while the floating window is open or hidden.

Two small buttons at the top switch what it holds:

- **Today's daily note**, in your daily notes folder. An existing note is
  opened as it is; a missing one is created empty.
- **New scratch note**, in the same folder as today's daily note, named from
  the minute (`202611231430`). Give it a title by typing in the title line at
  the top, or leave it as it is.

## Settings

- **Start here**: the **Global shortcut** (computer only), one field: click
  it and press the keys, × clears it, and while none is set **Use ⌃⌥N**
  (Ctrl+Alt+N on Windows and Linux) sets the suggested one. A shortcut
  another app already holds is said right there, and not kept. Then
  **Capture a thought** with a **Try it** button.
- **Floating window** (computer only): **Turn on** (off means the plugin sets
  no shortcut and opens no window), **Shortcut opens** today's daily note
  (the default) or a new scratch note, and **Always on top**. Brought back
  the same day, the window shows what you left in it; on a new day it opens
  your choice again.
- **Quick capture**: **Add the time**, which starts each quick capture with
  the time (for example `14:30`). Off by default.
- **Advanced** (folded): **Shortcut as text**, the same shortcut typed (for
  example `Shift+CommandOrControl+F`), and **Window position**, remembered,
  with a button to forget it.

Every change applies at once, and the settings appear in Obsidian's own
settings search. The commands are in the command palette and can be given
hotkeys of their own:

- **Show or hide the floating window**
- **Capture into today's note (floating window)**
- **New scratch note (floating window)**
- **Quick capture**

## What it touches

Stated plainly, because you should not have to take a plugin's word for it:

- **One system-wide shortcut** (computer only), the one you pick. Nothing is
  registered until you click, and nothing at all while the floating window
  is off.
- **One extra Obsidian window** (computer only).
- **Today's daily note and the scratch notes you ask for**, in your daily
  notes folder. The plugin finds that folder the way every ICOR for Life
  plugin does: the folder Obsidian's own Daily notes settings name, else the
  one your vault's note types name. It writes into a note in one way only: a quick capture adds a
  line at the end of today's daily note, and everything already there stays
  as it is. Opening the window starts a new empty line at the end of the
  note for your cursor.
- **One link**, `obsidian://icor-capture`, which adds its text to today's
  daily note.

**Nothing outside your vault.** No menu bar icon, no file outside the vault,
no network connection, no process started. `SECURITY.md` names the exact file
behind every claim above.

## Good to know

- **The floating window is computer only.** On the phone you get the quick
  capture.
- **A system-wide shortcut cannot be stolen.** If another application already
  holds the chord, the plugin says so and leaves it alone.
- **Several vaults open?** The shortcut belongs to the vault that set it
  last. Turn the floating window off in the vaults that should not answer it.
- **The window is not part of your layout.** Obsidian does not reopen it
  when it starts, and with the plugin turned off it does not come back as
  an empty window. Your shortcut opens it when you want it.
- **With the "native" window frame setting**, Obsidian gives the window an
  operating-system title bar that a plugin cannot remove. Everything else
  works.
- **Beta.** If something looks off, open an issue.

## For other plugins

The other ICOR for Life plugins hand their quick notes to this one, through
`app.plugins.plugins["icor-for-life-scratchpad"]?.api`:

- `api.version`: this plugin's version.
- `api.capture({ text, quiet? })`: adds the text as a new line at the end of
  today's daily note, exactly like Quick capture. Resolves with the note's
  path (or `null` for empty text); `quiet: true` leaves the notice to the
  caller.
- `api.open()`: brings the floating window forward the way the shortcut does,
  or opens the Quick capture box on the phone or with the window off.

A caller checks each method before using it and works without this plugin.

## Support

What myICOR supports: the plugin as published in a tagged release, on the
current version, installed from that release. Bugs go to this repo's issues,
security reports to the process in `SECURITY.md`.

What the community maintains: anything marked community-maintained, including
community source adapters. We review it before it is merged. We do not support
it, we cannot promise it keeps working, and it can be disabled or removed in
any release.

What is yours: your own changes, your fork, your local patch. Please reproduce
the problem on a clean install of the current release before reporting it.

## Part of the ICOR for Life suite

ICOR Scratchpad is one of the plugins of [ICOR for Life](https://myicor.com/obsidian): your life and work in Obsidian as plain markdown, organised by ICOR (Input, Control, Output, Refine). Each plugin works on its own. Together they work best, because they share one structure for your notes, one look and one place for your AI.

- [ICOR Objects](https://github.com/myICOR/icor-for-life-objects): your notes as connected objects, each of the right type in its folder.
- [ICOR Journal](https://github.com/myICOR/icor-for-life-journal): your journal entries as a calm journal you can browse.
- [ICOR Planner](https://community.obsidian.md/plugins/icor-for-life-planner): your week on one board, with tasks, starred email and calendars.
- [ICOR Agents](https://community.obsidian.md/plugins/icor-for-life-chat): a chat panel and bots that work from your vault.
- [ICOR Connect](https://community.obsidian.md/plugins/icor-for-life-connect): your myICOR membership inside your vault.
- [ICOR Canvases](https://community.obsidian.md/plugins/icor-for-life-canvases): ink, nested canvases, and where every note sits on them.
- [ICOR Focus](https://community.obsidian.md/plugins/icor-for-life-focus): a map of where your attention goes.
- [ICOR Outliner](https://community.obsidian.md/plugins/icor-for-life-outliner): lists that behave like an outline.
- [ICOR PDF Annotation](https://community.obsidian.md/plugins/icor-for-life-pdf-annotation): highlights on a PDF as notes in your vault.
- **ICOR Scratchpad** (this plugin): a floating scratchpad behind a shortcut you pick.
- [ICOR SQLite Viewer](https://github.com/myICOR/icor-for-life-sqlite-viewer): the SQLite databases in your vault, read-only, with dashboards.
- [ICOR Terminal](https://community.obsidian.md/plugins/icor-for-life-terminal): a real terminal inside your vault.
- [ICOR Interface](https://community.obsidian.md/plugins/icor-for-life-interface): the vault's look in one place, drawn by the INKLINE theme.

They are made for the ICOR for Life vault, which sets up the folders, the note types and the AI they share. Get it, and learn the ICOR way, at [myicor.com/obsidian](https://myicor.com/obsidian).

## Licence

Source available, not open source: this plugin is under the [PolyForm Shield License 1.0.0](LICENSE), held by Paperless Movement, S.L. (myICOR).

In plain words:

- **Use it for anything**: privately, at work, in your business, free of charge.
- **Change it** for your own use, and share your changes with the people you help.
- **Don't build a competing product or service on it**: no plugin, app, suite, course or coaching service, free or paid, that does what ICOR for Life or myICOR does. Coaching and setting up ICOR for Life for others is part of the myICOR membership.

Versions released before 0.3.2 stay under the licence they were published with: the MIT License, and for releases before 0.2.0 the ICOR for Life Source-Available License (Code) v1.0.

The licence covers the code only. "ICOR", "ICOR for Life", "myICOR" and
"Paperless Movement" are trademarks of Paperless Movement, S.L.; a fork needs
its own plugin id and name. See `TRADEMARK.md`.

Contributions are welcome as pull requests under the same terms, the PolyForm Shield License 1.0.0, with a DCO sign-off on every commit. See `CONTRIBUTING.md`.

Bundled third-party components keep their own licences and are not under this licence; see `THIRD-PARTY-NOTICES.md`.
