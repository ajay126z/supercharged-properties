// SPDX-License-Identifier: MIT
import { FuzzySuggestModal, setIcon, type App } from 'obsidian';
import { FilterDetails, describeFilter } from './filter-details';
import { sameFilter, copyFilter } from './saved-filter';
import { usesTouchLayout } from './mobile-layout';
import { isDateOperator, relativeDateHint, type DateRule } from './date-filter';
import { dateFilterInput } from './date-filter-input';
import { parseNoteNumber } from './note-value-operations';
import { fold, natural, type PropertyIndex } from './index';
import { emptyId, inputKind, needsValue, operatorsFor, type Condition, type Operator, type ValueFilter } from './value-filter';

interface Choice { id: string; label: string; description?: string }
class ChoicePicker extends FuzzySuggestModal<Choice> {
  constructor(app: App, private choices: Choice[], private pick: (choice: Choice) => void) {
    super(app);
  }
  getItems(): Choice[] { return this.choices; }
  getItemText(choice: Choice): string { return choice.description ?? choice.label; }
  onChooseItem(choice: Choice): void { this.pick(choice); }
}


interface Draft { index: number; key?: Choice; operator: Operator; input?: string; dates?: DateRule }
interface Callbacks {
  embedded?: boolean;
  source: () => PropertyIndex;
  propertyIcon: (key: string) => string;
  configuredType: (key: string) => string | undefined;
  change: (index: number, next?: Condition) => void;
  match: (filter: ValueFilter) => void;
  hideNotes: () => void;
}

/** Only complete conditions enter the live filter. A pending edit can be discarded. */
export class FilterEditor {
  private saved?: ValueFilter;
  private reminder?: HTMLElement;
  private day = '';
  private draft?: Draft;
  private filter: ValueFilter | null = null;
  private collapsed = false;
  private revision = 0;
  private list!: HTMLElement;
  constructor(private app: App, private bar: HTMLElement, private controls: HTMLElement,
    private toggle: HTMLButtonElement, private add: HTMLButtonElement, private actions: HTMLElement,
    private callbacks: Callbacks) {
    if (!callbacks.embedded) {
      this.reminder = bar.parentElement!.createDiv({cls:'pv-filter-cleared'});
      bar.after(this.reminder);
    }
    this.bar.setAttribute('role','group');
    this.bar.setAttribute('aria-label','Property filters');
    this.add.textContent = 'Add filter';
    this.icon(this.add,'plus');
    this.bar.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || (this.callbacks.embedded && !this.draft)) return;
      event.preventDefault();
      event.stopPropagation();
      if (this.draft) this.cancel();
      else if (!this.collapsed) this.togglePanel();
      this.toggle.focus();
    });
    this.draw();
  }

  get pending(): boolean { return !!this.draft; }

  restore(filter: ValueFilter | null, saved?:ValueFilter): void {
    this.saved = saved;
    this.draft = undefined;
    this.filter = filter;
    this.collapsed = !!filter;
    this.draw();
  }

  sync(filter: ValueFilter | null, saved?:ValueFilter): void {
    const changed = saved !== this.saved;
    this.saved = saved;
    if (this.filter === filter) {
      if (changed || (this.day && this.day !== new Date().toDateString() && !this.draft)) this.draw();
      return;
    }
    this.filter = filter;
    this.draft = undefined;
    this.collapsed = false;
    this.draw();
  }

  togglePanel(): void {
    if (!this.filter && !this.draft) {
      if (this.saved && usesTouchLayout(this.bar)) this.details();
      else this.addRow();
      return;
    }
    if (this.draft) { this.cancel(); return; }
    this.collapsed = !this.collapsed;
    this.draw();
    if (this.bar.hidden) this.callbacks.hideNotes();
  }

  addRow(): void {
    const conditions = this.filter?.conditions ?? [];
    const last = conditions.at(-1);
    this.collapsed = false;
    this.draft = { index: conditions.length, operator: last ? this.defaultOperator(last.property) : 'is',
      key: last && { id: last.property, label: last.propertyLabel } };
    this.draw();
    this.controls.querySelector<HTMLButtonElement>(last ? '.pv-draft .pv-rule-value' : '.pv-draft .pv-rule-key')?.focus();
  }

  private cancel(): void {
    this.draft = undefined;
    this.draw();
    (this.filter ? this.add : this.toggle).focus();
  }

  private choose(title: string, items: Choice[], apply: (choice: Choice) => void): void {
    const revision = this.revision;
    const picker = new ChoicePicker(this.app, items.sort((a,b) => natural(a.label,b.label)), choice => {
      if (revision === this.revision && this.bar.isConnected) apply(choice);
    });
    picker.setPlaceholder(title);
    picker.open();
  }

  private icon(parent: HTMLElement, name: string): void {
    const icon = parent.createSpan({cls:'pv-icon'});
    icon.setAttribute('aria-hidden','true');
    setIcon(icon,name);
    parent.prepend(icon);
  }

  private button(parent: HTMLElement, text: string, label: string, run: () => void): HTMLButtonElement {
    const button = parent.createEl('button', { text });
    button.type = 'button';
    button.setAttribute('aria-label', label);
    button.onclick = run;
    return button;
  }

  private get temporary(): boolean {
    return this.saved ? !sameFilter(this.saved,this.filter) : !!this.filter;
  }

  private reset(): void {
    if (!this.saved || this.draft) return;
    this.callbacks.match(copyFilter(this.saved));
    this.toggle.focus({preventScroll:true});
  }

  private details(): void {
    const saved = this.saved, current = this.filter;
    const valid = () => this.bar.isConnected && saved === this.saved && current === this.filter;
    new FilterDetails(this.app,saved,!current,
      () => { if (valid()) this.reset(); },
      () => { if (valid()) this.addRow(); }).open();
  }

  private drawState(): void {
    if (!this.reminder) return;
    const cleared = !!this.saved && !this.filter && !this.draft;
    const compact = usesTouchLayout(this.bar);
    this.reminder.hidden = !cleared || compact;
    this.reminder.replaceChildren();
    this.toggle.querySelector('.pv-filter-clock')?.remove();
    if (this.bar.hidden && this.temporary && (compact || !cleared)) {
      const badge = this.toggle.createSpan({cls:'pv-filter-clock',attr:{'aria-hidden':'true'}});
      setIcon(badge,'clock-3');
      this.toggle.setAttribute('aria-description',cleared ? 'Saved filters cleared. Open to restore.' :
        'Temporary filters · ' + this.filter!.conditions.length);
    }
    if (!this.reminder.hidden && this.saved) {
      this.icon(this.reminder,'filter-x');
      const message = this.reminder.createDiv();
      message.createEl('strong',{text:'Filters cleared'});
      message.createDiv({text:this.saved.conditions.length === 1 ? 'Saved filter · ' + describeFilter(this.saved.conditions[0]) :
        this.saved.conditions.length + ' saved filters'});
      this.button(this.reminder,'Restore','Restore saved filters',() => this.reset());
    }
  }

  private status(head: HTMLElement, count:number): void {
    const compact = usesTouchLayout(this.bar);
    const multiple = count > 1;
    const temporary = this.temporary;
    const label = temporary ? 'Temporary' : 'Saved';
    const state = temporary && compact
      ? this.button(head,'','Review temporary filters',() => this.details())
      : head.createSpan({attr:{'aria-label':label + ' filters'}});
    state.classList.add('pv-filter-state');
    if (temporary && compact) {
      state.setAttribute('aria-haspopup','dialog');
      state.toggleAttribute('disabled',!!this.draft);
    }
    state.classList.toggle('is-temporary',temporary);
    this.icon(state,temporary ? 'clock-3' : 'bookmark-check');
    if (!multiple) state.createSpan({text:label});
    if (compact && multiple) head.classList.add('pv-compact-rules');
  }

  private feedback(): void {
    if (usesTouchLayout(this.bar)) return;
    if (!this.callbacks.embedded && this.saved && this.temporary) {
      const saved = this.saved.conditions;
      const current = this.filter?.conditions;
      const one = saved.length === 1 && current?.length === 1 && saved[0].property === current[0].property &&
        saved[0].operator === current[0].operator;
      const text = one && 'label' in saved[0] ? 'Saved value · ' + saved[0].label :
        'Saved · ' + saved.map(describeFilter).join(this.saved.mode === 'all' ? ' AND ' : ' OR ');
      const hint = this.list.createDiv({cls:'pv-filter-original',text});
      this.icon(hint,'bookmark-check');
    }
  }

  private draw(): void {
    this.revision++;
    const filter = this.filter;
    const count = filter?.conditions.length ?? 0;
    const scroll = this.list?.scrollTop ?? 0;
    this.controls.replaceChildren();
    this.bar.hidden = this.collapsed || (!filter && !this.draft);
    if (this.callbacks.embedded) this.toggle.hidden = !this.bar.hidden;
    if (this.collapsed) this.toggle.dataset.filterCount = String(count);
    else delete this.toggle.dataset.filterCount;
    if (filter) this.toggle.setAttribute('aria-description', count + (count === 1 ? ' active filter' : ' active filters'));
    else this.toggle.removeAttribute('aria-description');
    this.toggle.setAttribute('aria-expanded', String(!this.bar.hidden));
    this.toggle.classList.toggle('is-filtered', !!filter);
    this.actions.hidden = !filter;
    this.add.disabled = !!this.draft;
    this.drawState();
    if (this.bar.hidden) return;
    const head = this.controls.createDiv({ cls:'pv-rule-header' });
    const compact = !this.callbacks.embedded && count > 1 && usesTouchLayout(this.bar);
    const title = compact ? String(count) : count ? count + (count === 1 ? ' filter' : ' filters') : 'New filter';
    const collapse = this.button(head, title, 'Toggle filter conditions', () => {
      this.togglePanel();
      (this.controls.querySelector('button') ?? this.toggle).focus();
    });
    this.icon(collapse,'chevron-down');
    if (this.callbacks.embedded) collapse.hidden = true;
    if (filter && !this.callbacks.embedded) this.status(head,count);
    if (filter && count > 1) {
      head.classList.add('pv-with-modes');
      const modes = head.createDiv({ cls:'pv-match-mode' });
      modes.setAttribute('role','group');
      modes.setAttribute('aria-label','Match conditions');
      for (const match of ['any','all'] as const) {
        const label = match === 'any' ? 'Any (OR)' : 'All (AND)';
        const button = this.button(modes, compact ? (match === 'any' ? 'Any' : 'All') : label, 'Match ' + label, () => {
          this.callbacks.match({ ...filter, mode:match, manual:true });
          this.controls.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus();
        });
        button.setAttribute('aria-pressed', String(filter.mode === match));
        button.disabled = !!this.draft;
      }
    }
    if (filter && this.saved && this.temporary) {
      const reset = this.button(head,count > 1 ? '' : 'Reset','Reset to saved filters',() => this.reset());
      this.icon(reset,'rotate-ccw');
      reset.classList.add('pv-filter-reset');
      reset.disabled = !!this.draft;
    }
    this.list = this.controls.createDiv({ cls:'pv-condition-list' });
    filter?.conditions.forEach((condition,i) => this.row(i,condition));
    if (this.draft?.index === count) this.row(count);
    this.feedback();
    this.list.scrollTop = scroll;
    if (this.draft?.index === count) this.list.scrollTop = this.list.scrollHeight;
  }

  private defaultOperator(property: string): Operator {
    const type = this.callbacks.configuredType(property);
    return type === 'date' || type === 'datetime' ? 'is on' : 'is';
  }

  private options(key?: Choice): Operator[] {
    return key ? operatorsFor(this.callbacks.source().properties.get(key.id), this.callbacks.configuredType(key.id))
      : operatorsFor();
  }

  private input(parent: HTMLElement, kind: 'text' | 'number', initial: string, commit: (item: Choice) => void): void {
    const entry = parent.createDiv({cls:'pv-rule-entry'});
    const field = entry.createEl('input', { cls:'pv-rule-value', type:'text' });
    field.placeholder = kind === 'number' ? 'Enter number…' : 'Enter text…';
    field.setAttribute('aria-label', kind === 'number' ? 'Filter number' : 'Filter text');
    field.enterKeyHint = 'done';
    field.value = initial;
    const apply = this.button(entry, 'Apply', 'Apply filter value', () => {
      const label = field.value.trim();
      const id = kind === 'number' ? parseNoteNumber(label)?.toString() : fold(label);
      if (id) commit({ id, label });
    });
    apply.className = 'pv-rule-apply';
    const hint = entry.createEl('small',{text:'Enter a valid number, such as 3.5.'});
    hint.setAttribute('role','status');
    const validate = () => {
      const invalid = kind === 'number' && parseNoteNumber(field.value) === undefined;
      apply.disabled = !field.value.trim() || invalid;
      hint.hidden = !invalid || !field.value.trim();
      field.setAttribute('aria-invalid', String(!!field.value.trim() && invalid));
    };
    field.oninput = validate;
    validate();
    field.onkeydown = event => {
      if (event.key === 'Enter' && !event.isComposing) {
        event.preventDefault();
        event.stopPropagation();
        apply.click();
      }
    };
  }

  private row(i: number, current?: Condition): void {
    const draft = this.draft?.index === i ? this.draft : undefined;
    const key = draft ? draft.key : current && {id:current.property,label:current.propertyLabel};
    const operator = draft?.operator ?? current?.operator ?? 'is';
    const value = !draft && current && 'value' in current ? {id:current.value,label:current.label} : undefined;
    const row = this.list.createDiv({ cls:'pv-condition-row' });
    row.classList.toggle('pv-draft', !!draft);
    const label = row.createDiv({ cls:'pv-filter-label' });
    row.setAttribute('role','group');
    row.setAttribute('aria-label','Filter ' + (i+1));
    const description = [key?.label, operator, value?.label].filter(Boolean).join(' ');
    let readDates: (() => DateRule) | undefined;
    const change = (choice: Choice | undefined, op: Operator, item?: Choice) => {
      if (!choice || (needsValue(op) && !item)) {
        const next: Draft = { index:i, operator:op, key:choice };
        if (draft && choice?.id === key?.id && inputKind(operator) === inputKind(op)) {
          next.input = row.querySelector<HTMLInputElement>('.pv-rule-entry input')?.value;
          if (readDates) {
            const dates = readDates();
            next.dates = {...dates,end:dates.end ?? draft.dates?.end};
          }
        }
        this.draft = next;
        this.draw();
        this.controls.querySelector<HTMLButtonElement>(choice ? '.pv-draft .pv-rule-value' : '.pv-draft .pv-rule-key')?.focus();
        return;
      }
      const property = {property:choice.id, propertyLabel:choice.label};
      if (needsValue(op)) {
        if (item) this.callbacks.change(i,{ ...property, operator:op, value:item.id, label:item.label });
      } else this.callbacks.change(i,{ ...property, operator:op });
      if (row.isConnected) this.draw();
      this.list.querySelectorAll<HTMLButtonElement>('.pv-rule-key')[i]?.focus();
    };
    const name = this.button(label, key?.label ?? 'Choose property…', draft ? 'Choose filter property' : 'Edit filter ' + description, () => {
      this.choose('Find a property…', [...this.callbacks.source().properties.values()], choice => {
        if (choice.id === key?.id) return;
        const keep = operator !== 'is' && this.options(choice).includes(operator);
        change(choice, keep ? operator : this.defaultOperator(choice.id));
      });
    });
    name.className = 'pv-rule-key';
    const remove = () => {
      const button = this.button(row, '', draft ? 'Cancel filter edit' : 'Remove filter ' + description,
        () => draft ? this.cancel() : this.callbacks.change(i));
      button.className = 'pv-rule-remove';
      this.icon(button,'x');
    };
    if (!key) {
      name.classList.add('pv-choose-key');
      this.icon(name,'search');
      remove();
      return;
    }
    this.icon(name,this.callbacks.propertyIcon(key.id));
    const comparison = label.createDiv({cls:'pv-comparison'});
    const caption = comparison.createSpan({text:operator});
    caption.setAttribute('aria-hidden','true');
    this.icon(comparison,'chevron-down');
    const select = comparison.createEl('select');
    select.setAttribute('aria-label', 'Condition ' + (i + 1));
    const options = this.options(key);
    if (!options.includes(operator)) options.push(operator);
    for (const op of options) select.createEl('option',{text:op}).value = op;
    select.value = operator;
    const kind = inputKind(operator);
    select.onchange = () => {
      const next = select.value as Operator;
      const sameShape = (operator === 'is between') === (next === 'is between');
      change(key,next,sameShape && inputKind(next) === kind ? value : undefined);
    };
    let noValues = false;
    if (draft && isDateOperator(operator)) {
      this.list.classList.add('pv-editing-date');
      const initial = current && current.property === key.id && 'value' in current && isDateOperator(current.operator)
        ? JSON.parse(current.value) as DateRule : undefined;
      readDates = dateFilterInput(row,operator,this.callbacks.configuredType(key.id) === 'datetime',draft.dates ?? initial,
        item => change(key,operator,item));
    } else if (kind && kind !== 'date' && draft) {
      const initial = current && current.property === key?.id && 'label' in current &&
        inputKind(current.operator) === kind ? current.label : '';
      this.input(row,kind,draft.input ?? initial,item => change(key,operator,item));
    } else if (needsValue(operator)) {
      const pick = this.button(label, value?.label ?? 'Choose value…', draft ? 'Choose filter value' : 'Edit value for ' + description, () => {
        if (kind) { change(key,operator); return; }
        const values = this.callbacks.source().properties.get(key.id)?.values;
        const choices = [...values?.values() ?? []].filter(v => v.id !== emptyId).map(({id,label}) => {
          const [kind] = JSON.parse(id) as string[];
          return {id,label,description:kind === 'string' ? label : label + ' (' + kind + ')'};
        });
        this.choose('Find a value…',choices,item => change(key,operator,item));
      });
      pick.className = 'pv-rule-value';
      if (value && isDateOperator(operator) && !usesTouchLayout(this.bar)) {
        const text = relativeDateHint(operator,JSON.parse(value.id) as DateRule);
        if (text) {
          this.day = new Date().toDateString();
          const hint = row.createDiv({cls:'pv-date-hint',text});
          this.icon(hint,'calendar-days');
        }
      }
      if (value && value.label.length > 18) pick.classList.add('pv-long-value');
      if (draft) {
        const values = this.callbacks.source().properties.get(key.id)?.values;
        if (!values?.size || (values.size === 1 && values.has(emptyId))) {
          pick.disabled = true;
          noValues = true;
        }
      }
    }
    remove();
    if (noValues) row.createEl('small', {text:'No values to choose. Try “is empty” or “exists”.'});
    if (this.draft && !draft) row.querySelectorAll('button,select').forEach(control => control.setAttribute('disabled',''));
    if (draft && current) {
      const previous = [current.propertyLabel,current.operator,'label' in current ? current.label : ''].join(' ').trim();
      row.createEl('small',{text:'Still applied: ' + previous});
    }
  }
}
