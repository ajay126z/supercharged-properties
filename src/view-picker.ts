// SPDX-License-Identifier: MIT
import { applyTooltips } from './tooltips';
import { usesTouchLayout } from './mobile-layout';
import { fold } from './index';
import { setIcon } from 'obsidian';

export interface ViewChoice { value: string; label: string }

/** A header dropdown with an independently scrolling list. */
export class ViewPicker {
  readonly button: HTMLButtonElement;
  private label: HTMLElement;
  private choices: ViewChoice[] = [];
  private popup: HTMLElement | undefined;
  private list!: HTMLElement;
  private search!: HTMLInputElement;
  private filtered: ViewChoice[] = [];
  private active = 0;
  private removeListeners: (() => void) | undefined;
  private typed = '';
  private typedAt = 0;

  constructor(parent: HTMLElement, private change: (value: string) => void, private showTooltips: () => boolean = () => true, private edit?: (create: boolean) => void, private chooseProperties?: () => void) {
    this.button = parent.createEl('button', { cls: 'pv-profile-select', attr: { type: 'button', 'aria-label': 'Property view', 'aria-haspopup': 'dialog', 'aria-expanded': 'false' } });
    this.label = this.button.createSpan({ cls: 'pv-profile-label' });
    setIcon(this.button.createSpan({ cls: 'pv-profile-chevron' }), 'chevron-down');
    this.button.addEventListener('click', () => this.popup ? this.close() : this.open());
    this.button.addEventListener('keydown', event => {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault(); this.open(event.key === 'ArrowUp');
      }
    });
  }

  setChoices(choices: ViewChoice[], value: string): void {
    this.choices = choices;
    this.button.value = value;
    const fullLabel = choices.find(choice => choice.value === value)?.label ?? 'Choose a view';
    // Only omit the trailing generated count in the compact header.
    this.label.textContent = fullLabel.replace(/ \(\d+\)$/, '');
    this.button.title = fullLabel;
    this.button.setAttribute('aria-description', fullLabel);
    applyTooltips(this.button, this.showTooltips());
    if (this.popup) {
      const focused = this.list.contains(this.button.ownerDocument.activeElement);
      const scroll = this.list.scrollTop;
      this.renderOptions(); this.position();
      if (focused) this.focusOption(false);
      this.list.scrollTop = scroll;
    }
  }

  private open(last = false): void {
    if (this.popup || !this.choices.length) return;
    const doc = this.button.ownerDocument;
    const win = doc.defaultView!;
    const touch = usesTouchLayout(this.button);
    const shade = touch ? doc.body.createDiv({ cls: 'pv-picker-shade' }) : undefined;
    this.popup = doc.body.createDiv({ cls: 'pv-view-menu', attr: { role: 'dialog', 'aria-label': 'Property views' } });
    this.popup.classList.toggle('is-sheet', touch);
    const field = this.popup.createDiv({ cls: 'pv-view-find' });
    setIcon(field.createSpan(), 'search');
    this.search = field.createEl('input', { attr: { type:'search', placeholder:'Find a view…', 'aria-label':'Find a view' } });
    this.list = this.popup.createDiv({ cls:'pv-view-options', attr:{ role:'listbox', 'aria-label':'Views' } });
    this.search.addEventListener('input', () => {
      this.active = 0;
      this.renderOptions();
      this.list.scrollTop = 0;
    });
    if (this.chooseProperties) {
      const choose = this.popup.createEl('button', {cls:'pv-view-choose', attr:{type:'button','aria-label':'Choose properties to show'}});
      setIcon(choose.createSpan(), 'list-checks');
      choose.createSpan({text:'Choose properties to show'});
      choose.addEventListener('click', () => { this.close(); this.chooseProperties?.(); });
    }
    if (this.edit) {
      const footer = this.popup.createDiv({cls:'pv-view-footer'});
      for (const [name, icon, create] of [['New view','plus',true], ['Manage views','settings-2',false]] as const) {
        const action = footer.createEl('button', {attr:{type:'button'}});
        setIcon(action.createSpan(),icon);
        action.createSpan({text:name});
        action.addEventListener('click', () => { this.close(); this.edit?.(create); });
      }
    }
    this.popup.id = `pv-views-${win.crypto.randomUUID()}`;
    this.button.setAttribute('aria-controls', this.popup.id);
    this.button.setAttribute('aria-expanded', 'true');
    this.active = last ? this.choices.length - 1 : 0;
    this.typed = '';
    this.renderOptions();
    this.position();
    this.focusOption();
    const outside = (event: Event) => {
      if (event.target instanceof win.Node && !this.popup?.contains(event.target) && !this.button.contains(event.target)) this.close(false);
    };
    const scroll = (event: Event) => {
      if (event.target !== this.popup && event.target !== this.list) this.position();
    };
    doc.addEventListener('pointerdown', outside, true);
    doc.addEventListener('focusin', outside);
    doc.addEventListener('scroll', scroll, true);
    const resize = () => {
      this.position();
      if (this.list.contains(doc.activeElement)) this.focusOption();
    };
    win.addEventListener('resize', resize);
    win.visualViewport?.addEventListener('resize', resize);
    win.visualViewport?.addEventListener('scroll', this.position);
    this.popup.addEventListener('keydown', this.keydown);
    this.removeListeners = () => {
      shade?.remove();
      doc.removeEventListener('pointerdown', outside, true);
      doc.removeEventListener('focusin', outside);
      doc.removeEventListener('scroll', scroll, true);
      win.removeEventListener('resize', resize);
      win.visualViewport?.removeEventListener('resize', resize);
      win.visualViewport?.removeEventListener('scroll', this.position);
    };
  }

  private renderOptions(): void {
    this.list.replaceChildren();
    const query = fold(this.search.value);
    this.filtered = this.choices.filter(choice => fold(choice.label.replace(/ \(\d+\)$/, '')).includes(query));
    this.active = Math.max(0, Math.min(this.active, this.filtered.length - 1));
    let group: string | undefined;
    for (const [index, choice] of this.filtered.entries()) {
      const inline = choice.value === 'inline' || choice.value.startsWith('inline:');
      const source = inline ? 'Inline properties' : 'YAML properties';
      if (source !== group) {
        group = source;
        this.list.createDiv({cls:'pv-view-group', text:source, attr:{role:'presentation'}});
      }
      const selected = choice.value === this.button.value;
      const option = this.list.createEl('button', { cls:'pv-view-option', attr:{ type:'button', role:'option', 'aria-label':choice.label, 'aria-selected':String(selected), tabindex:'-1' } });
      setIcon(option.createSpan(), selected ? 'check' : choice.value === 'all' ? 'layers' : choice.value === 'inline' ? 'text-quote' : 'panels-top-left');
      const match = /^(.*) \((\d+)\)$/.exec(choice.label);
      const name = match?.[1] ?? choice.label;
      option.createSpan({cls:'pv-option-name', text:inline ? name.replace(/^Inline: /, '') : name});
      if (match) option.createSpan({cls:'pv-option-count',text:match[2]});
      option.dataset.value = choice.value;
      option.addEventListener('click', () => { this.close(); this.change(choice.value); });
      option.addEventListener('focus', () => { this.active = index; });
    }
    if (!this.filtered.length) this.list.createDiv({cls:'pv-view-none',text:'No matching views',attr:{role:'status'}});
    applyTooltips(this.popup!, this.showTooltips());
  }

  private focusOption(scroll = true): void {
    const option = this.list.querySelectorAll<HTMLElement>('.pv-view-option')[this.active];
    option?.focus({ preventScroll: true });
    if (scroll && option && this.popup) {
      if (option.offsetTop < this.list.scrollTop) this.list.scrollTop = option.offsetTop;
      else if (option.offsetTop + option.offsetHeight > this.list.scrollTop + this.list.clientHeight) this.list.scrollTop = option.offsetTop + option.offsetHeight - this.list.clientHeight;
    }
  }

  private keydown = (event: KeyboardEvent): void => {
    if (event.isComposing) return;
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); this.close(); return; }
    if (event.key === 'Tab') {
      if (!this.edit) this.close();
      else if (event.shiftKey && this.list.contains(event.target as Node)) { event.preventDefault(); this.search.focus(); }
      return;
    }
    const last = this.filtered.length - 1;
    if (event.target === this.search) {
      if (last < 0) return;
      if (event.key === 'Enter') {
        event.preventDefault();
        this.list.querySelector<HTMLButtonElement>('.pv-view-option')?.click();
      } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault(); this.active = event.key === 'ArrowDown' ? 0 : last; this.focusOption();
      }
      return;
    }
    if (!this.list.contains(event.target as Node)) return;
    if (event.key === 'ArrowUp' && this.active === 0) { event.preventDefault(); this.search.focus(); return; }
    if (event.key === 'ArrowDown') this.active = Math.min(last, this.active + 1);
    else if (event.key === 'ArrowUp') this.active = Math.max(0, this.active - 1);
    else if (event.key === 'Home') this.active = 0;
    else if (event.key === 'End') this.active = last;
    else if (event.key.length === 1 && event.key !== ' ' && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const now = Date.now();
      this.typed = (now - this.typedAt < 700 ? this.typed : '') + event.key.toLocaleLowerCase(); this.typedAt = now;
      const match = this.filtered.findIndex(choice => choice.label.toLocaleLowerCase().startsWith(this.typed));
      if (match >= 0) this.active = match;
    } else return;
    event.preventDefault(); this.focusOption();
  };

  private position = (): void => {
    if (!this.popup) return;
    const win = this.button.ownerDocument.defaultView!;
    const viewport = win.visualViewport;
    const left = viewport?.offsetLeft ?? 0, top = viewport?.offsetTop ?? 0;
    const width = viewport?.width ?? win.innerWidth, height = viewport?.height ?? win.innerHeight;
    const rect = this.button.getBoundingClientRect();
    const sheet = this.popup.classList.contains('is-sheet');
    const anchor = this.button.closest('.pv-header')?.getBoundingClientRect() ?? rect;
    if (sheet) {
      // The mobile sidebar may end above the viewport or have a navigation bar overlaid on it.
      const pane = this.button.closest('.pv-view')?.getBoundingClientRect();
      const start = Math.max(left, pane?.width ? pane.left : left);
      const end = Math.min(left + width, pane?.width ? pane.right : left + width);
      const popupWidth = Math.max(0, Math.min(440, end - start - 16));
      const bottom = Math.min(top + height, pane?.height ? pane.bottom : win.innerHeight, win.innerHeight - 56);
      // With a keyboard open, keep room for search, a result and the wrapped actions.
      const y = Math.max(top + 8, Math.min(anchor.bottom + 4, bottom - 216));
      this.popup.style.left = `${start + (end - start - popupWidth) / 2}px`;
      this.popup.style.width = `${popupWidth}px`;
      this.popup.style.top = `${y}px`;
      this.popup.style.maxHeight = `${Math.max(0, bottom - y - 8)}px`;
      return;
    }
    const popupWidth = Math.max(0, Math.min(Math.max(anchor.width, 270), width - 16));
    const y = anchor.bottom + 4;
    this.popup.style.left = `${Math.max(left + 8, Math.min(anchor.left, left + width - popupWidth - 8))}px`;
    this.popup.style.top = `${y}px`;
    this.popup.style.width = `${popupWidth}px`;
    this.popup.style.maxHeight = `${Math.max(0, Math.min(540, top + height - y - 8))}px`;
  };

  close(restoreFocus = true): void {
    if (!this.popup) return;
    this.removeListeners?.(); this.removeListeners = undefined;
    this.popup.replaceChildren();
    this.popup.remove(); this.popup = undefined;
    this.button.setAttribute('aria-expanded', 'false');
    this.button.removeAttribute('aria-controls');
    if (restoreFocus) this.button.focus({ preventScroll: true });
  }
}
