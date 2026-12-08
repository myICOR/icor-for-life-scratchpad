/* The first-run prompt: once, in plain words, mouse first, it offers to set
 * the system-wide shortcut that brings the floating window forward. A new
 * member never had to find the settings page to discover that the shortcut
 * exists (release qualification, capture at the speed of thought,
 * 2026-12-02).
 *
 * It only ever OFFERS. Nothing is registered until the member clicks "Use"
 * or records a chord of their own; "Not now" registers nothing. However it
 * is closed, it is not shown again: the settings page keeps the same two
 * buttons for later. */
import { ButtonComponent, Modal, Notice, Platform, Setting } from 'obsidian';
import type { App } from 'obsidian';
import { CLASS_PREFIX, PLUGIN_NAME } from '../constants';
import { SUGGESTED_CHORD, chordKeys, describeChord } from './accelerator';
import { calmButton } from '../ui/keys';
import { renderHotkeyRecorder } from './recorder';

export interface PromptHost {
  /* The chord in force, '' for none. */
  current(): string;
  /* Saves and registers `chord`; true when the system now holds it for
     this vault, false when another app already has it. */
  use(chord: string): Promise<boolean>;
  /* Called once, however the prompt is closed. */
  done(): Promise<void>;
}

export class HotkeyPrompt extends Modal {
  private stopRecorder: (() => void) | null = null;

  constructor(app: App, private readonly host: PromptHost) {
    super(app);
  }

  override onOpen(): void {
    const suggested = describeChord(SUGGESTED_CHORD, Platform.isMacOS);
    this.setTitle('Catch a thought from any app');
    this.modalEl.addClass(`${CLASS_PREFIX}prompt`);
    const { contentEl } = this;
    contentEl.createEl('p', { text: "Pick a keyboard shortcut. Press it in any app and a small window opens with today's daily note, ready to type. The same shortcut, or the escape key, puts it away again." });
    contentEl.createEl('p', { text: `We suggest ${suggested}. You can change it any time in Settings, ${PLUGIN_NAME}.` });
    const status = contentEl.createEl('p', { cls: `${CLASS_PREFIX}prompt-status`, attr: { 'aria-live': 'polite' } });

    const recorderSlot = contentEl.createDiv();
    /* The buttons in the dialog's own button row, not a settings row: no box
       inside the dialog, one divider above them, right-aligned (run 3, #13). */
    const buttons = contentEl.createDiv({ cls: `modal-button-container ${CLASS_PREFIX}prompt-buttons` });
    /* The one thing to do here, calm (INKLINER): it shows the keys it
       sets instead of a filled colour, and it holds the focus, so Enter
       takes it and Tab walks on to the others. */
    const use = new ButtonComponent(buttons);
    calmButton(use.buttonEl, 'Use', chordKeys(SUGGESTED_CHORD, Platform.isMacOS), `Use ${suggested}`);
    use.onClick(async () => {
      if (await this.host.use(SUGGESTED_CHORD)) {
        new Notice(`Done. Press ${suggested} in any app to catch a thought.`);
        this.close();
      } else {
        status.setText(`Another app already uses ${suggested}. Record a shortcut of your own instead.`);
      }
    });
    new ButtonComponent(buttons)
      .setButtonText('Record my own').onClick(() => {
        if (this.stopRecorder) return;
        const row = new Setting(recorderSlot).setName('Your shortcut').setDesc('Press the keys together now, or the escape key to stop.');
        const recorder = renderHotkeyRecorder(row, {
          current: () => this.host.current(),
          commit: async (chord) => {
            if (chord === '') return;
            if (await this.host.use(chord)) {
              new Notice(`Done. Press ${describeChord(chord, Platform.isMacOS)} in any app to catch a thought.`);
              this.close();
            } else {
              status.setText('Another app already uses that one. Try a different shortcut.');
            }
          },
        });
        this.stopRecorder = () => recorder.stop();
        recorder.begin();
      });
    new ButtonComponent(buttons).setButtonText('Not now').onClick(() => this.close());
    use.buttonEl.focus();
  }

  override onClose(): void {
    this.stopRecorder?.();
    this.stopRecorder = null;
    this.contentEl.empty();
    void this.host.done();
  }
}
