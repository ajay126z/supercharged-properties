// SPDX-License-Identifier: MIT
import { reviewLayout, editDetails, reviewScope, type EditScope, reviewChanges, notes, currentField } from './edit-review';
import { Modal, Notice, type App } from 'obsidian';
import type { PropertyRenamePreview } from './value-editor';

interface Options {
  scope?: EditScope;
  property: string;
  preview: (target: string) => PropertyRenamePreview;
  apply: (preview: PropertyRenamePreview) => Promise<void>;
}

export class PropertyRenameModal extends Modal {
  private displayed?: PropertyRenamePreview;
  private busy = false;
  private dispose?: () => void;

  constructor(app: App, private readonly options: Options) { super(app); }

  onOpen(): void {
    this.titleEl.textContent = 'Rename property';
    const layout = reviewLayout(this, 'text-cursor-input');
    this.dispose = layout.dispose;
    const content = layout.fields;
    reviewScope(content, this.options.scope, this.options.property);
    const pair = currentField(content, 'Current property', this.options.property);
    const label = pair.createEl('label', { cls: 'pv-edit-field' });
    label.createSpan({ text: 'New property name' });
    const input = label.createEl('input', { cls: 'pv-edit-input' });
    input.type = 'text'; input.value = this.options.property;
    input.setAttribute('aria-label', 'New property name');
    const previewEl = content.createDiv({ cls: 'pv-edit-preview' });
    previewEl.setAttribute('aria-live', 'polite');
    editDetails(content, 'Values and their stored types are preserved. Check the new property type in Obsidian. Type configuration is not renamed. Saved views retain both names for skipped notes and undo.');
    const actions = this.contentEl.createDiv({ cls: 'pv-edit-actions' });
    const cancel = actions.createEl('button', { text: 'Cancel' });
    cancel.type = 'button'; cancel.addEventListener('click', () => this.close());
    const apply = actions.createEl('button', { text: 'Rename', cls: 'mod-cta' });
    apply.type = 'button';
    const render = () => {
      this.displayed = this.options.preview(input.value);
      const plan = this.displayed;
      previewEl.replaceChildren();
      apply.textContent = `Rename in ${notes(plan.total)}`;
      apply.disabled = this.busy || !!plan.error || plan.total === 0;
      if (plan.error) { previewEl.createEl('p', { text: plan.error }); return; }
      reviewChanges(previewEl, plan, this.options.scope);
    };
    input.addEventListener('input', render);
    apply.addEventListener('click', () => {
      if (this.busy || apply.disabled || !this.displayed) return;
      this.busy = true; input.disabled = true; apply.disabled = true; cancel.disabled = true;
      apply.textContent = 'Renaming…';
      void this.options.apply(this.displayed).then(() => this.close()).catch(() => {
        this.busy = false; input.disabled = false; cancel.disabled = false; render();
        new Notice('Could not rename properties.');
      });
    });
    render();
    input.focus(); input.select();
  }

  onClose(): void { this.dispose?.(); this.contentEl.replaceChildren(); }
}
