// SPDX-License-Identifier: MIT
import { FuzzySuggestModal, Modal, type App } from 'obsidian';
import { natural, type PropertyIndex } from './index';
import { fitModalViewport } from './modal-layout';
import { emptyId, operators, type Condition, type Operator } from './value-filter';

interface Choice { id: string; label: string; description?: string }
class ChoicePicker extends FuzzySuggestModal<Choice> {
  constructor(app: App, private choices: Choice[], private pick: (choice: Choice) => void) {
    super(app);
  }
  getItems(): Choice[] { return this.choices; }
  getItemText(choice: Choice): string { return choice.description ?? choice.label; }
  onChooseItem(choice: Choice): void { this.pick(choice); }
}

export class ValueFilterDialog extends Modal {
  private dispose?: () => void;
  constructor(app: App, private index: PropertyIndex, private initial: Condition | undefined,
    private apply: (condition: Condition) => void) { super(app); }

  onOpen(): void {
    const initial = this.initial;
    const title = initial ? 'Edit filter' : 'Add filter';
    this.titleEl.textContent = title;
    this.containerEl.classList.add('pv-note-modal-container');
    this.modalEl.classList.add('pv-note-value-modal', 'pv-condition-modal');
    this.dispose = fitModalViewport(this.containerEl);
    this.contentEl.classList.add('pv-note-edit');
    const fields = this.contentEl.createDiv({ cls: 'pv-note-edit-scroll pv-condition-fields' });
    let property = initial && { id: initial.property, label: initial.propertyLabel };
    let value: Choice | undefined = initial && 'value' in initial ? { id: initial.value, label: initial.label } : undefined;
    const propertyButton = fields.createEl('button');
    propertyButton.setAttribute('aria-label', 'Choose filter property');
    const operator = fields.createEl('select');
    operator.setAttribute('aria-label', 'Condition');
    for (const name of operators) operator.createEl('option', { text: name }).value = name;
    operator.value = initial?.operator ?? 'is';
    const valueButton = fields.createEl('button');
    valueButton.setAttribute('aria-label', 'Choose filter value');
    const hint = fields.createEl('p', { cls: 'pv-hint' });
    const actions = this.contentEl.createDiv({ cls: 'pv-edit-actions' });
    actions.createEl('button', { text: 'Cancel' }).onclick = () => this.close();
    const save = actions.createEl('button', { text: initial ? 'Save filter' : title, cls: 'mod-cta' });
    const refresh = () => {
      const needsValue = operator.value === 'is' || operator.value === 'is not';
      propertyButton.textContent = property?.label ?? 'Choose property…';
      valueButton.hidden = !needsValue;
      valueButton.disabled = !property;
      valueButton.textContent = value?.description ?? value?.label ?? 'Choose value…';
      hint.textContent = operator.value === 'is not' ? 'Requires the property and excludes notes containing this value.'
        : operator.value === 'does not exist' ? 'Includes notes without this property.'
        : needsValue && property && ![...this.index.properties.get(property.id)?.values.keys() ?? []].some(id => id !== emptyId)
          ? 'No values available. Try an empty or existence condition.' : '';
      save.disabled = !property || (needsValue && !value);
    };
    propertyButton.onclick = () => {
      const choices = [...this.index.properties.values()].sort((a,b) => natural(a.label, b.label));
      const picker = new ChoicePicker(this.app, choices, choice => {
        if (property?.id !== choice.id) value = undefined;
        property = choice;
        refresh();
      });
      picker.setPlaceholder('Find a property…');
      picker.open();
    };
    operator.onchange = refresh;
    valueButton.onclick = () => {
      if (!property) return;
      const nodes = [...this.index.properties.get(property.id)?.values.values() ?? []].filter(item => item.id !== emptyId);
      const choices = nodes.map(({id,label}) => {
        const [kind] = JSON.parse(id) as string[];
        return { id, label, description: kind === 'string' ? label : label + ' (' + kind + ')' };
      }).sort((a,b) => natural(a.label,b.label));
      const picker = new ChoicePicker(this.app, choices, choice => { value = choice; refresh(); });
      picker.setPlaceholder('Find a value…');
      picker.open();
    };
    save.onclick = () => {
      if (!property) return;
      const key = { property: property.id, propertyLabel: property.label };
      const op = operator.value as Operator;
      if (op === 'is' || op === 'is not') {
        if (!value) return;
        this.apply({ ...key, operator: op, value: value.id, label: value.label });
      } else this.apply({ ...key, operator: op });
      this.close();
    };
    refresh();
  }
  onClose(): void { this.dispose?.(); this.contentEl.replaceChildren(); }
}
