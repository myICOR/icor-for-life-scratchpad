/* The settings page, drawn with the ICOR kit (1.3.0): the header; Start here
 * (the global shortcut, and Try it for quick capture); the floating window;
 * quick capture; and the folded Advanced last (the shortcut as text, the
 * window's position). No Obsidian import: Obsidian's classes reach the kit
 * through useObsidian (the settings tab calls it), so the tests draw this
 * page in plain Node. Draws through the element (el.doc, el.win), never the
 * global document or window. */
import { advanced, chordCaps, confirmInPlace, group, header, hotkeyField, select, setRow, settingsPage, toggleRow } from '../icor-kit';
import type { HotkeyField } from '../icor-kit';
import { acceleratorOf, kitChordOf } from '../hotkey/kitChord';
import { SUGGESTED_CHORD, normaliseAccelerator, validateAccelerator } from '../hotkey/accelerator';
import { COPY, OPENS_OPTIONS, PAGE } from './definitions';
import type { ScratchpadSettings } from './model';

export interface PageContext {
  pluginId: string;
  version: string;
  settings: ScratchpadSettings;
  mac: boolean;
  /* a computer (the floating window and its shortcut exist only there) */
  desktop: boolean;
  /* this Obsidian lets the plugin hold a shortcut in every app */
  canHoldShortcut: boolean;
  /* writes one setting, saves and applies it */
  set: (key: keyof ScratchpadSettings, value: unknown) => unknown;
  /* saves and registers a shortcut; false when another app holds it (it is
     then not kept) */
  useShortcut: (accelerator: string) => Promise<boolean>;
  tryCapture: () => unknown;
  /* draws the page again (the floating window rows come and go) */
  redraw: () => unknown;
}

export const PAGE_CLASS = 'icor-scr-settings-page';

/* The shortcut as the kit's one field (K1): record, clear, a taken chord
   said inline, and "Use ⌃⌥N" while none is set. A chord another app holds
   is shown with its message and not kept, so the page never shows a
   shortcut that does nothing. */
function shortcutRow(body: HTMLElement, ctx: PageContext): HotkeyField {
  const suggest = kitChordOf(SUGGESTED_CHORD, ctx.mac);
  let taken: string | null = null;
  let field: HotkeyField | null = null;
  const s = setRow(body, COPY.shortcut);
  field = hotkeyField(s, {
    value: kitChordOf(ctx.settings.hotkey, ctx.mac),
    label: COPY.shortcut.name,
    ...(suggest ? { suggest } : {}),
    conflict: (c) => (c === taken ? 'another app' : null),
    onChange: async (chord) => {
      if (chord === null) { taken = null; await ctx.set('hotkey', ''); return; }
      if (chord === taken) return;
      /* the suggestion keeps its own spelling, so the same keys mean ⌃⌥N on
         every computer the vault opens on */
      const acc = chord === suggest ? SUGGESTED_CHORD : acceleratorOf(chord);
      if (!acc) { field?.set(kitChordOf(ctx.settings.hotkey, ctx.mac)); return; }
      if (await ctx.useShortcut(acc)) { taken = null; return; }
      taken = chord;
      field?.set(chord);
    },
  });
  return field;
}

/* Draws the whole page into the tab's container and returns its root. */
export function drawSettingsPage(containerEl: HTMLElement, ctx: PageContext): HTMLElement {
  const st = ctx.settings;
  const windowOn = ctx.desktop && st.floatingWindow;
  const page = settingsPage(containerEl, ctx.pluginId);
  page.classList.add(PAGE_CLASS);
  header(page, { title: PAGE.title, lede: PAGE.lede, icon: PAGE.icon, version: ctx.version, links: [...PAGE.links] });

  const start = group(page, { name: 'Start here' });
  if (windowOn) {
    if (ctx.canHoldShortcut) shortcutRow(start.body, ctx);
    else setRow(start.body, COPY.noShortcut);
  }
  setRow(start.body, COPY.capture).addButton((b) => {
    b.setButtonText('Try it');
    b.buttonEl.classList.add('ik-btn');
    b.onClick(() => { void ctx.tryCapture(); });
  });

  if (ctx.desktop) {
    const win = group(page, { name: 'Floating window' });
    toggleRow(win.body, { ...COPY.floatingWindow, value: st.floatingWindow, onChange: async (v) => { await ctx.set('floatingWindow', v); await ctx.redraw(); } });
    if (windowOn) {
      select(setRow(win.body, COPY.opens), { options: OPENS_OPTIONS, value: st.opens, label: COPY.opens.name, onChange: (v) => ctx.set('opens', v) });
      toggleRow(win.body, { ...COPY.alwaysOnTop, value: st.alwaysOnTop, onChange: (v) => ctx.set('alwaysOnTop', v) });
    }
  }

  const capture = group(page, { name: 'Quick capture' });
  toggleRow(capture.body, { ...COPY.captureTime, value: st.captureTime, onChange: (v) => ctx.set('captureTime', v) });

  if (windowOn) {
    const adv = advanced(page, { pluginId: ctx.pluginId, sub: PAGE.advancedSub });
    const more = group(adv.body, { name: 'Floating window' });
    if (ctx.canHoldShortcut) {
      /* K2: the shortcut typed, for those who prefer it; checked when the
         field is left, never while typing (a half-typed chord is a chord) */
      const text = setRow(more.body, COPY.shortcutText);
      text.addText((t) => {
        t.setPlaceholder('Shift+CommandOrControl+F');
        t.setValue(st.hotkey);
        t.inputEl.setAttribute('aria-label', COPY.shortcutText.name);
        t.inputEl.addEventListener('change', () => {
          const v = t.getValue().trim();
          const bad = v === '' ? null : validateAccelerator(v);
          text.descEl.textContent = bad ?? COPY.shortcutText.sub;
          text.descEl.classList.toggle('is-bad', bad !== null);
          if (bad) return;
          if (v === '') { void ctx.set('hotkey', ''); return; }
          void ctx.useShortcut(normaliseAccelerator(v)).then((held) => {
            if (held) { t.setValue(normaliseAccelerator(v)); return; }
            const caps = chordCaps(kitChordOf(v, ctx.mac) ?? v, ctx.mac);
            text.descEl.textContent = `${caps} is taken by another app. Pick another.`;
            text.descEl.classList.add('is-bad');
          });
        });
      });
    }
    const where = setRow(more.body, COPY.bounds);
    where.addButton((b) => {
      b.setButtonText('Forget the position');
      b.buttonEl.classList.add('ik-btn', 'ik-btn--ghost', 'ik-btn--sm');
      confirmInPlace(b.buttonEl, { ask: 'Open it in the middle again next time?', confirm: 'Forget', run: () => ctx.set('bounds', null) });
    });
  }
  return page;
}
