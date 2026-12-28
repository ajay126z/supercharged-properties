// SPDX-License-Identifier: MIT
import { reviewLayout, editDetails, reviewScope, type EditScope, reviewChanges, notes, warning } from './edit-review';
import { Modal, Notice, type App } from 'obsidian';
import type { PropertyDeletePreview } from './value-editor';

interface Options {
  scope?: EditScope;
  property: string;
  preview: () => PropertyDeletePreview;
  apply: (preview: PropertyDeletePreview) => Promise<void>;
}

export class PropertyDeleteModal extends Modal {
  private displayed?: PropertyDeletePreview;
  private busy = false;
  private dispose?: () => void;

  constructor(app: App, private readonly options: Options) { super(app); }

  onOpen(): void {
    this.titleEl.textContent = 'Delete property';
    const layout = reviewLayout(this, 'trash-2');
    this.dispose = layout.dispose;
    const content = layout.fields;
    reviewScope(content, this.options.scope, this.options.property);
    warning(content, 'Remove ' + this.options.property + ' and its values from the notes below. The notes themselves will remain.', true);
    const previewEl = content.createDiv({ cls: 'pv-edit-preview' });
    previewEl.setAttribute('aria-live', 'polite');
    editDetails(content, 'Notes with ambiguous keys or unavailable metadata are skipped. Excluded folders stay untouched.');
    const actions = this.contentEl.createDiv({ cls: 'pv-edit-actions' });
    const cancel = actions.createEl('button', { text: 'Cancel' });
    cancel.type = 'button';
    cancel.addEventListener('click', () => this.close());
    const apply = actions.createEl('button', { text: 'Delete', cls: 'mod-warning' });
    apply.type = 'button';
    const render = () => {
      this.displayed = this.options.preview();
      const plan = this.displayed;
      previewEl.replaceChildren();
      apply.textContent = `Delete from ${notes(plan.total)}`;
      apply.disabled = this.busy || plan.total === 0;
      reviewChanges(previewEl, plan, this.options.scope, true);
    };
    apply.addEventListener('click', () => {
      if (this.busy || apply.disabled || !this.displayed) return;
      this.busy = true;
      cancel.disabled = true;
      apply.disabled = true;
      apply.textContent = 'Deleting…';
      void this.options.apply(this.displayed).then(() => this.close()).catch(() => {
        this.busy = false;
        cancel.disabled = false;
        new Notice('Could not delete properties.');
        render();
      });
    });
    render();
    cancel.focus();
  }

  onClose(): void { this.dispose?.(); this.contentEl.replaceChildren(); }
}
