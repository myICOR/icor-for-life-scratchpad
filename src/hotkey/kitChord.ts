/* The stored shortcut (an Electron accelerator, "Shift+CommandOrControl+F")
 * and the ICOR kit's shortcut field (1.3.0), which records and shows chords
 * the way Obsidian writes them ("Mod+Shift+F": Mod is ⌘ on a Mac, Ctrl
 * elsewhere). These two turn one into the other; data.json keeps the
 * accelerator, as before. Pure: no Obsidian or DOM import. */
import { canonicalKey, normaliseAccelerator, validateAccelerator } from './accelerator';

/* The accelerator as the kit's chord on this platform, or null for none. */
export function kitChordOf(accelerator: string, isMac: boolean): string | null {
  const parts = accelerator.split('+').map((p) => p.trim()).filter((p) => p !== '');
  if (parts.length === 0) return null;
  const mods: string[] = [];
  let key = '';
  for (const part of parts) {
    switch (part.toLowerCase()) {
      case 'commandorcontrol': case 'cmdorctrl': mods.push('Mod'); break;
      case 'command': case 'cmd': mods.push(isMac ? 'Mod' : 'Meta'); break;
      case 'control': case 'ctrl': mods.push(isMac ? 'Ctrl' : 'Mod'); break;
      case 'super': case 'meta': mods.push(isMac ? 'Mod' : 'Meta'); break;
      case 'alt': case 'option': case 'altgr': mods.push('Alt'); break;
      case 'shift': mods.push('Shift'); break;
      case 'return': case 'enter': key = 'Enter'; break;
      case 'esc': case 'escape': key = 'Escape'; break;
      default: key = canonicalKey(part) ?? part;
    }
  }
  /* in the kit's order (Mod, Ctrl, Meta, Alt, Shift), so a stored chord and
     the same keys pressed are the same string */
  const order = ['Mod', 'Ctrl', 'Meta', 'Alt', 'Shift'];
  return key ? [...new Set(mods)].sort((a, b) => order.indexOf(a) - order.indexOf(b)).concat(key).join('+') : null;
}

/* The kit's chord as the accelerator data.json keeps, canonical, or null
   when Electron cannot hold it (a bare key, a key it has no name for). */
export function acceleratorOf(chord: string): string | null {
  const parts = chord.split('+').filter((p) => p !== '');
  const key = parts.pop();
  if (!key) return null;
  const mods = parts.map((m) => ({ Mod: 'CommandOrControl', Ctrl: 'Control', Meta: 'Super', Alt: 'Alt', Shift: 'Shift' } as Record<string, string>)[m] ?? m);
  const k = key === 'Enter' ? 'Return' : canonicalKey(key);
  if (!k) return null;
  const acc = [...mods, k].join('+');
  return validateAccelerator(acc) === null ? normaliseAccelerator(acc) : null;
}
