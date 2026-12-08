/* Calm buttons that show their key (INKLINER, 2 Dec 2026). A button is
 * primary because it shows the key that runs it, not because it is painted
 * in the marker colour: the filled "Use Control + Option + N" and "Add to
 * today's note" buttons were the loudest things on screen in a plugin whose
 * whole job is to be quiet. The plain words stay the button's accessible
 * name; the key chips are drawn for the eye and hidden from screen readers. */
import { CLASS_PREFIX } from '../constants';
import { chordCap } from '../hotkey/accelerator';

/* The chord as ONE key cap at the end of `parent` (run 3, #12: three round
   chips read as three buttons; a chord is one cap, radius 5). The cap is
   INKLINE's kit cap (.ik-key, vendor/ik-kit.css), not one of the plugin's
   own (1.3.3, ICOR-33): a primary button keeps its one key inside it. */
export function addKeys(parent: HTMLElement, keys: readonly string[]): HTMLElement {
  const wrap = parent.createSpan({ cls: 'ik-keys', attr: { 'aria-hidden': 'true' } });
  const cap = chordCap(keys);
  if (cap !== '') wrap.createEl('kbd', { cls: 'ik-key', text: cap });
  return wrap;
}

/* Turns an Obsidian button into the calm one: its label, then its key cap.
   `name` is what a screen reader and the hover tooltip say. */
export function calmButton(button: HTMLElement, label: string, keys: readonly string[], name: string): void {
  button.empty();
  button.addClass(`${CLASS_PREFIX}btn`);
  button.createSpan({ cls: `${CLASS_PREFIX}btn-label`, text: label });
  addKeys(button, keys);
  button.setAttr('aria-label', name);
}
