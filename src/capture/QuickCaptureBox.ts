/* The quick capture box: one line, Enter adds it to today's daily note,
 * Escape closes it. It works on the phone as well as on the computer, which
 * is why it is a plain Obsidian modal and not the floating window (release
 * qualification I6, 2026-12-02). Mouse first as much as keyboard first: the
 * box has a visible "Add to today's note" button beside the field. */
import { Modal } from 'obsidian';
import type { App } from 'obsidian';
import { CLASS_PREFIX } from '../constants';
import { calmButton } from '../ui/keys';

export class QuickCaptureBox extends Modal {
  private busy = false;

  constructor(app: App, private readonly save: (text: string) => Promise<boolean>) {
    super(app);
  }

  override onOpen(): void {
    this.setTitle('Quick capture');
    this.modalEl.addClass(`${CLASS_PREFIX}capture`);
    const row = this.contentEl.createDiv({ cls: `${CLASS_PREFIX}capture-row` });
    const input = row.createEl('input', {
      cls: `${CLASS_PREFIX}capture-input`,
      attr: { type: 'text', placeholder: 'One thought for Today', 'aria-label': 'Your thought', enterkeyhint: 'done', autocomplete: 'off' },
    });
    /* Calm, with its key (INKLINER): Enter in the field does the same. */
    const add = row.createEl('button', { attr: { type: 'button' } });
    calmButton(add, "Add to today's note", ['↵'], "Add to today's note");
    this.contentEl.createDiv({ cls: `${CLASS_PREFIX}capture-hint`, text: "It goes on a new line at the end of today's daily note." });

    const submit = async (): Promise<void> => {
      if (this.busy) return;
      if (input.value.trim() === '') {
        input.focus();
        return;
      }
      this.busy = true;
      add.disabled = true;
      try {
        if (await this.save(input.value)) this.close();
      } finally {
        this.busy = false;
        add.disabled = false;
      }
    };
    input.addEventListener('keydown', (evt) => {
      if (evt.key !== 'Enter' || evt.isComposing) return;
      evt.preventDefault();
      void submit();
    });
    add.addEventListener('click', () => void submit());
    input.focus();
  }

  override onClose(): void {
    this.contentEl.empty();
  }
}
