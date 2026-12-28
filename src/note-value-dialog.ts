// SPDX-License-Identifier: MIT
import { reviewLayout, editDetails, reviewScope, type EditScope, reviewChanges, warning } from './edit-review';
import { Modal, Notice, type App } from 'obsidian';
import type { NoteValuePreview } from './value-editor';
import { createNoteValueInput } from './note-value-input';
import type { ListItem, NoteEditType, NoteValueEdit } from './note-value-operations';

interface Options {
  scope?: EditScope;
  property: string;
  count: number;
  type: NoteEditType;
  values: readonly ListItem[];
  preview: (edit: NoteValueEdit) => NoteValuePreview;
  apply: (preview: NoteValuePreview) => Promise<void>;
}

export class NoteValueModal extends Modal {
  private disposeViewport?: () => void;
  private displayed?: NoteValuePreview;
  private busy = false;

  constructor(app: App, private readonly options: Options) { super(app); }

  onOpen(): void {
    this.titleEl.textContent = `Change ${this.options.property}`;
    const content = this.contentEl;
    const { fields, dispose } = reviewLayout(this, 'pencil');
    this.disposeViewport = dispose;
    reviewScope(fields, this.options.scope ?? {label:this.options.count + ' selected notes'});
    const editor = createNoteValueInput(fields, this.options, () => render());
    const previewEl = fields.createDiv({ cls: 'pv-edit-preview' });
    previewEl.setAttribute('aria-live', 'polite');
    editDetails(fields, 'Only the selected notes change. Incompatible stored values are skipped.');
    const actions = content.createDiv({ cls: 'pv-edit-actions' });
    const cancel = actions.createEl('button', { text: 'Cancel' });
    cancel.type = 'button';
    cancel.addEventListener('click', () => this.close());
    const apply = actions.createEl('button', { text: 'Apply', cls: 'mod-cta' });
    apply.type = 'button';
    const render = () => {
      previewEl.replaceChildren();
      this.displayed = undefined;
      apply.disabled = true;
      apply.textContent = 'Apply';
      apply.classList.remove('mod-warning');
      const result = editor.read();
      if (result.error) { previewEl.createEl('p', { text: result.error }); return; }
      if (!result.edit) return;
      const preview = this.options.preview(result.edit);
      this.displayed = preview;
      apply.disabled = this.busy || preview.total === 0;
      const removingProperty = result.edit.mode === 'delete';
      apply.classList.toggle('mod-warning', removingProperty);
      apply.textContent = `${removingProperty ? 'Remove property from' : 'Apply to'} ${preview.total} note${preview.total === 1 ? '' : 's'}`;
      if (removingProperty) warning(previewEl, 'The entire ' + this.options.property + ' property and all its values will be removed from the selected notes.', true);
      reviewChanges(previewEl, preview);
    };
    apply.addEventListener('click', () => {
      if (this.busy || apply.disabled || !this.displayed) return;
      this.busy = true;
      editor.setDisabled(true);
      cancel.disabled = apply.disabled = true;
      apply.textContent = this.displayed.changes.some(change => change.remove) ? 'Removing…' : 'Updating…';
      editor.blur();
      void this.options.apply(this.displayed).then(() => this.close()).catch(() => {
        this.busy = false;
        editor.setDisabled(false);
        cancel.disabled = false;
        render();
        new Notice('Could not change property values. Review the preview before retrying.');
      });
    });
    render();
  }

  onClose(): void {
    this.disposeViewport?.();
    this.disposeViewport = undefined;
    this.contentEl.replaceChildren();
  }
}
