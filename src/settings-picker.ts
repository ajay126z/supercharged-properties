// SPDX-License-Identifier: MIT
import { Modal, Notice, setIcon, type App } from 'obsidian';
import { fold, natural } from './index';
import { excludedFolders, isFolderExcluded } from './folder-exclusions';
import { normalizeFolders } from './folder-filter';
import { fitModalViewport } from './modal-layout';
import { usesTouchLayout } from './mobile-layout';

export type ListKind = 'folders' | 'yaml' | 'inline';
export interface Choice {
  label: string;
  icon: string;
  type?: string;
}

export function entries(kind: ListKind, raw: string): string[] {
  if (kind === 'folders') return excludedFolders(raw);
  const names = new Map<string, string>();
  for (const line of raw.split('\n')) if (fold(line)) names.set(fold(line), line.trim());
  return [...names.values()];
}

export function chips(parent: HTMLElement, values: string[], remove: (value: string) => void): void {
  parent.replaceChildren();
  values.forEach((value) => {
    const chip = parent.createSpan({ cls: 'pv-pref-chip' });
    chip.createSpan({ text: value });
    const button = chip.createEl('button', { attr: { type: 'button', 'aria-label': 'Remove ' + value } });
    setIcon(button, 'x');
    button.onclick = () => remove(value);
  });
}

export function findField(parent: HTMLElement, placeholder: string): HTMLInputElement {
  const box = parent.createDiv({ cls: 'pv-pref-find' });
  setIcon(box.createSpan(), 'search');
  return box.createEl('input', { attr: { type: 'search', placeholder, 'aria-label': placeholder } });
}

export class SettingsPicker extends Modal {
  private dispose?: () => void;
  constructor(
    app: App,
    private kind: ListKind,
    private heading: string,
    private choices: Choice[],
    private initial: string,
    private read: () => string,
    private apply: (values: string[]) => void
  ) {
    super(app);
  }
  onOpen(): void {
    this.containerEl.classList.add('pv-pref-container');
    this.modalEl.classList.add('pv-pref-modal');
    this.dispose = fitModalViewport(this.containerEl);
    this.titleEl.textContent = this.heading;
    const body = this.contentEl;
    const folders = this.kind === 'folders';
    const id = (name: string) => (folders ? name : fold(name));
    const selected = new Map(entries(this.kind, this.initial).map((value) => [id(value), value]));
    const search = findField(body, folders ? 'Find a folder…' : 'Find a property…');
    const tags = body.createDiv({ cls: 'pv-pref-chips' });
    const list = body.createDiv({ cls: 'pv-pref-options' });
    const footer = body.createDiv({ cls: 'pv-pref-footer' });
    const count = footer.createSpan({ attr: { role: 'status' } });
    footer.createEl('button', { text: 'Cancel' }).onclick = () => this.close();
    footer.createEl('button', { text: 'Apply', cls: 'mod-cta' }).onclick = () => {
      if (this.read() !== this.initial) {
        new Notice('These settings changed. Reopen the picker to see the latest choices.');
        return;
      }
      this.apply([...selected.values()]);
      this.close();
    };
    const options = this.choices.sort((a, b) => natural(a.label, b.label));
    let limit = 100;
    const draw = (focus?: string) => {
      const top = list.scrollTop;
      list.replaceChildren();
      const values = [...selected.values()];
      count.textContent = values.length + ' selected';
      chips(tags, values, (value) => {
        selected.delete(id(value));
        draw(value);
      });
      const query = fold(search.value);
      const matches = options.filter(
        (o) =>
          fold(o.label).includes(query) && !(folders && isFolderExcluded(o.label, values) && !selected.has(o.label))
      );
      // Keep the previous ability to enter future folders or currently unindexed fields.
      const custom = entries(this.kind, search.value)[0];
      if (
        custom &&
        !selected.has(id(custom)) &&
        !options.some((o) => id(o.label) === id(custom)) &&
        !(folders && isFolderExcluded(custom, values))
      ) {
        matches.push({ label: custom, icon: 'plus', type: 'Add by name' });
      }
      let target: HTMLButtonElement | undefined;
      for (const option of matches.slice(0, limit)) {
        const key = id(option.label);
        const checked = selected.has(key);
        const button = list.createEl('button', {
          cls: 'pv-pref-option',
          attr: {
            type: 'button',
            'aria-pressed': String(checked),
            'aria-label': option.label + (option.type ? ', ' + option.type : '')
          }
        });
        setIcon(button.createSpan(), option.icon);
        button.createSpan({ text: option.label, cls: 'pv-pref-label' });
        if (option.type) button.createEl('small', { text: option.type });
        if (checked) setIcon(button.createSpan(), 'check');
        if (focus === option.label) target = button;
        button.onclick = () => {
          if (checked) selected.delete(key);
          else if (folders) {
            const paths = normalizeFolders([...values, option.label]);
            selected.clear();
            for (const path of paths) selected.set(path, path);
          } else selected.set(key, option.label);
          draw(option.label);
        };
      }
      if (!matches.length)
        list.createDiv({
          cls: 'pv-pref-help',
          text: folders ? 'No matching folders.' : 'No matching properties. You can also type a name.'
        });
      if (matches.length > limit)
        list.createEl('button', { text: 'Show more' }).onclick = () => {
          const next = matches[limit].label;
          limit += 100;
          draw(next);
        };
      list.scrollTop = top;
      if (focus) (target ?? search).focus({ preventScroll: true });
    };
    search.oninput = () => {
      limit = 100;
      list.scrollTop = 0;
      draw();
    };
    search.onkeydown = (event) => {
      if (event.isComposing) return;
      if (event.key === 'ArrowDown' || event.key === 'Enter') {
        event.preventDefault();
        const first = list.querySelector('button');
        if (event.key === 'Enter') first?.click();
        else first?.focus();
      }
    };
    list.onkeydown = (event) => {
      const button = event.target as HTMLButtonElement;
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
      event.preventDefault();
      const next =
        event.key === 'ArrowDown' ? button.nextElementSibling : (button.previousElementSibling ?? search);
      (next as HTMLElement | null)?.focus();
    };
    draw();
    if (!usesTouchLayout(body)) search.focus();
    else {
      this.titleEl.tabIndex = -1;
      this.titleEl.focus();
    }
  }
  onClose(): void {
    this.dispose?.();
    this.contentEl.replaceChildren();
  }
}
