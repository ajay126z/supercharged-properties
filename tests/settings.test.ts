// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { Setting } from 'obsidian';
import { PropertyIndex } from '../src/index';
import { PreferencesTab } from '../src/settings-tab';

vi.mock('obsidian', () => ({
  Notice: class {},
  setIcon() {},
  normalizePath: (path: string) => path,
  PluginSettingTab: class {
    containerEl = document.body.createDiv();
  },
  Modal: class {
    containerEl = document.body.createDiv();
    modalEl = this.containerEl.createDiv();
    titleEl = this.modalEl.createDiv();
    contentEl = this.modalEl.createDiv();
    open() {
      this.onOpen();
    }
    close() {
      this.onClose();
      this.containerEl.remove();
    }
  },
  Setting: class {
    constructor(parent) {
      this.settingEl = parent.createDiv({ cls: 'setting-item' });
      this.infoEl = this.settingEl.createDiv({ cls: 'setting-item-info' });
      this.controlEl = this.settingEl.createDiv({ cls: 'setting-item-control' });
    }
    setName(s) {
      this.infoEl.createDiv({ cls: 'setting-item-name', text: s });
      return this;
    }
    setDesc(s) {
      this.infoEl.createDiv({ cls: 'setting-item-description', text: s });
      return this;
    }
    control(tag, cb) {
      const input = this.controlEl.createEl(tag === 'check' ? 'input' : tag);
      if (tag === 'check') input.type = 'checkbox';
      const api = {
        inputEl: input,
        setValue: (v) => {
          if (tag === 'check') input.checked = v;
          else input.value = v;
          return api;
        },
        addOptions: (o) => {
          for (const [k, v] of Object.entries(o)) input.createEl('option', { text: v }).value = k;
          return api;
        },
        onChange: (fn) => {
          input.oninput = () => fn(tag === 'check' ? input.checked : input.value);
          return api;
        },
        setButtonText: (v) => {
          input.textContent = v;
          return api;
        },
        onClick: (fn) => (input.onclick = fn)
      };
      cb(api);
      return this;
    }
    addText(cb) {
      return this.control('input', cb);
    }
    addToggle(cb) {
      return this.control('check', cb);
    }
    addDropdown(cb) {
      return this.control('select', cb);
    }
    addButton(cb) {
      return this.control('button', cb);
    }
  }
}));

function setup(modern = false) {
  const prefs = {
    counts: true,
    showInlineProperties: true,
    hidden: 'missing',
    excludedFolders: 'Templates',
    inlineViews: { hidden: '' },
    bulkIncludeSubfolders: true,
    bulkListDelimiter: ',',
    bulkExistsMode: 'skip'
  };
  const counts = {
    enabled: false,
    mode: 'direct',
    skipExcludedFolders: true,
    hideZero: true,
    countAllFiles: false
  };
  const plugin = {
    prefs,
    app: {
      vault: {
        getAllFolders: () =>
          ['/', 'Atlas', 'Atlas/Maps', 'Templates', 'Templates/Books', 'Templates Archive'].map((path) => ({
            path
          }))
      }
    },
    index: new PropertyIndex(),
    inline: { index: new PropertyIndex() },
    typeResolver: { typeFor: () => 'date', iconFor: () => 'calendar' },
    save: vi.fn(async () => {}),
    setExcludedFolders: vi.fn(async (value: string) => {
      prefs.excludedFolders = value;
    }),
    explorerCountsSettings: () => counts,
    updateExplorerCounts: vi.fn(async (patch) => Object.assign(counts, patch))
  };
  plugin.index.update('Book.md', { due: '2026-12-01' });
  plugin.inline.index.update('Book.md', { author: 'AJ' });
  const tab = new PreferencesTab(plugin as any);
  if (modern)
    for (const row of tab.getSettingDefinitions()) row.render(new Setting(tab.containerEl).setName(row.name));
  else tab.display();
  return plugin;
}
afterEach(() => document.body.replaceChildren());
const button = (label: string) => document.querySelector<HTMLButtonElement>('button[aria-label="' + label + '"]')!;
const click = (selector: string) => document.querySelector<HTMLElement>(selector)!.click();
function input(selector: string, value: string) {
  const field = document.querySelector<HTMLInputElement>(selector)!;
  field.value = value;
  field.dispatchEvent(new Event('input'));
}
const visible = () => document.querySelectorAll('.pv-pref-row:not([hidden])');
it.each([true, false])('groups and searches all settings (definitions = %s)', (modern) => {
  setup(modern);
  expect(document.querySelectorAll('.pv-pref-row')).toHaveLength(16);
  expect(document.querySelectorAll('.pv-pref-heading')).toHaveLength(5);
  expect(visible()).toHaveLength(3);
  expect(document.querySelectorAll('.pv-pref-dropdown select')).toHaveLength(3);
  input('.pv-pref-search input', 'ATTACHMENTS');
  expect(visible()).toHaveLength(2);
  expect(button('Note counts').getAttribute('aria-expanded')).toBe('true');
  input('.pv-pref-search input', 'xyzxyz');
  expect(visible()).toHaveLength(0);
  input('.pv-pref-search input', '');
  expect(button('Sidebar').getAttribute('aria-expanded')).toBe('true');
});
it('keeps count previews independent and reveals explorer options on enable', () => {
  const plugin = setup();
  button('Note counts').click();
  const [sidebar, explorer] = document.querySelectorAll<HTMLInputElement>('.pv-pref-count input');
  explorer.click();
  expect(visible()).toHaveLength(6);
  input('.pv-pref-dependent select', 'both');
  sidebar.click();
  expect(plugin.prefs.counts).toBe(false);
  expect(plugin.explorerCountsSettings()).toMatchObject({ enabled: true, mode: 'both' });
  const [a, b] = document.querySelectorAll('.pv-pref-example');
  expect(a.querySelector('strong')).toBeNull();
  expect(b.querySelector('strong')?.textContent).toMatch(/3.*8/);
});
it('stages folder edits, respects path boundaries and absorbs descendants', () => {
  const plugin = setup();
  button('Folders & visibility').click();
  const add = button('Add to Excluded folders');
  add.click();
  expect(button('Templates/Books')).toBeNull();
  expect(button('Templates Archive')).toBeTruthy();
  button('Atlas').click();
  click('.pv-pref-footer button');
  expect(plugin.setExcludedFolders).not.toHaveBeenCalled();
  add.click();
  button('Atlas/Maps').click();
  button('Atlas').click();
  click('.pv-pref-footer .mod-cta');
  expect(plugin.prefs.excludedFolders).toBe('Atlas\nTemplates');
  button('Remove Templates').click();
  expect(plugin.prefs.excludedFolders).toBe('Atlas');
});
it('preserves unindexed keys, separates sources and checks for concurrent edits on mobile', () => {
  document.body.classList.add('is-mobile');
  const plugin = setup();
  button('Folders & visibility').click();
  button('Add to Hidden YAML properties').click();
  expect(button('author, Text')).toBeNull();
  input('.pv-pref-modal input', 'DU');
  button('due, Date').click();
  click('.pv-pref-footer .mod-cta');
  expect(plugin.prefs.hidden).toBe('missing\ndue');
  button('Add to Hidden inline properties').click();
  button('author, Text').click();
  input('.pv-pref-modal input', 'future');
  button('future, Add by name').click();
  click('.pv-pref-footer .mod-cta');
  expect(plugin.prefs.inlineViews.hidden).toBe('author\nfuture');
  button('Add to Hidden YAML properties').click();
  button('due, Date').click();
  plugin.prefs.hidden = 'external';
  click('.pv-pref-footer .mod-cta');
  expect(plugin.prefs.hidden).toBe('external');
  document.body.classList.remove('is-mobile');
});

it('restores the saved delimiter when the input loses focus after clearing', () => {
  const plugin = setup();
  button('Bulk editing').click();
  input('.pv-pref-delimiter', '|');
  input('.pv-pref-delimiter', '');
  const field = document.querySelector<HTMLInputElement>('.pv-pref-delimiter')!;
  field.dispatchEvent(new Event('blur'));
  expect(field.value).toBe('|');
  expect(plugin.prefs.bulkListDelimiter).toBe('|');
});
