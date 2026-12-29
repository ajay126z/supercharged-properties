// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
vi.mock('obsidian', () => ({
  AbstractInputSuggest: class {close(){}}, TFolder: class {},
  Modal: class {
    containerEl=document.createElement('div');modalEl=document.createElement('div');contentEl=document.createElement('div');titleEl=document.createElement('h1');
    constructor(public app:any){}
    open(){this.containerEl.append(this.modalEl);this.modalEl.append(this.titleEl,this.contentEl);document.body.append(this.containerEl);(this as any).onOpen();}
    close(){(this as any).onClose();this.containerEl.remove();}
  },
  FuzzySuggestModal: class { static last:any; constructor(){(this.constructor as any).last=this;} setPlaceholder(){} open(){(globalThis as any).folderSuggester=this;} },
  ItemView: class { contentEl = document.createElement('div'); app: unknown; constructor(leaf: any) { this.app = leaf.app; } },
  Menu: class {
    static items: any[] = [];
    constructor() { (this.constructor as any).items = []; }
    addItem(callback: any) {
      const item: any = { setIsLabel(){this.label=true;return this},setWarning(){this.warning=true;return this},setTitle(title: string) { this.title = title; return this; }, setIcon() { return this; }, setChecked() { return this; }, setDisabled(disabled: boolean) { this.disabled = disabled; return this; }, onClick(run: any) { this.run = run; return this; } };
      callback(item); (this.constructor as any).items.push(item); return this;
    }
    addSeparator() { return this; }
    showAtMouseEvent() {}
    showAtPosition() {}
  },
  Plugin: class {}, PluginSettingTab: class {}, Setting: class {},
  TFile: class {},
  Notice: class { static messages: string[] = []; constructor(message: string) { (this.constructor as any).messages.push(message); } },
  normalizePath: (path: string) => path.replaceAll('\\', '/'),
  setIcon: (element: HTMLElement, icon: string) => element.dataset.icon = icon
}));
import { PropertiesView } from '../src/main';
import { PropertyIndex } from '../src/index';
import { TFile, Menu, Notice } from 'obsidian';
let plugin: any;
let view: PropertiesView;
let openFile: ReturnType<typeof vi.fn>;
beforeEach(async () => {
  document.body.replaceChildren();
  (Notice as any).messages = [];
  const index = new PropertyIndex();
  index.update('Projects/One.md', { status: 'Done', tags: ['work', 'personal'] });
  index.update('Two.md', { status: 'Pending' });
  plugin = {
    index,
    prefs: { counts: true, sort: 'name', hidden: '', expanded: [], pinned: [], scope: null, profiles: [], activeProfile: null },
    typeResolver: {
      typeFor: (property: { id: string }) => property.id === 'tags' ? 'tags' : 'text',
      iconFor: (property: { id: string }) => property.id === 'tags' ? 'tags' : 'text'
    },
    refresh: vi.fn(), rebuild: vi.fn(), save: vi.fn()
  };
  openFile = vi.fn().mockResolvedValue(undefined);
  const app = { vault: { getAbstractFileByPath: () => new TFile(), getFolderByPath: (path:string) => ['Projects','Books','Books/Sub','Other'].includes(path)?{path}:null, getAllFolders: () => ['/', 'Projects', 'Books', 'Books/Sub', 'Other', 'Templates', 'Templates/Sub'].map(path=>({path})) }, workspace: { getLeaf: () => ({ openFile }) } };
  view = new PropertiesView({ app } as any, plugin);
  document.body.appendChild(view.contentEl);
  await view.onOpen();
});
afterEach(async () => { await view.onClose(); document.body.classList.remove('is-mobile'); });
const click = (label: string) => {
  if (label === 'Choose properties to show' && !document.querySelector('.pv-view-menu')) click('Property view');
  document.querySelector<HTMLElement>(`[aria-label="${label}"]`)!.click();
};
it('uses a single property tree and expands notes inline', () => {
  expect(document.querySelector('.pv-results')).toBeNull();
  click('Expand status'); click('Show notes with status: Done (1)');
  expect(document.querySelector('.pv-values .pv-notes .pv-file')!.textContent).toContain('One');
  (document.querySelector('.pv-file') as HTMLElement).click(); expect(openFile).toHaveBeenCalledOnce();
});
it('shows a type icon before each property label but not value rows', () => {
  const tags = document.querySelector('[aria-label="Toggle tags (1)"]') as HTMLElement;
  const icon = tags.querySelector('.pv-type-icon') as HTMLElement;
  expect(tags.firstElementChild).toBe(icon);
  expect(icon.dataset.icon).toBe('tags');
  expect(icon.title).toBe('Type: tags');
  expect(icon.getAttribute('aria-hidden')).toBe('true');
  const status = document.querySelector('[aria-label="Toggle status (2)"]') as HTMLElement;
  expect((status.querySelector('.pv-type-icon') as HTMLElement).dataset.icon).toBe('text');
  click('Expand status');
  expect(document.querySelectorAll('.pv-value-group .pv-type-icon')).toHaveLength(0);
});
it('scopes the browser to selected properties, including none and all', () => {
  click('Choose properties to show'); click('Clear property selection');
  expect(document.querySelector('.pv-tree')!.textContent).toContain('Choose properties');
  click('Include status'); expect(plugin.prefs.scope).toEqual(['status']);
  expect(document.querySelector('.pv-tree')!.textContent).not.toContain('tags');
  click('Show all properties'); expect(plugin.prefs.scope).toBeNull();
  expect(document.querySelector('.pv-tree')!.textContent).toContain('tags');
});
it('restores the last search mode in a new pane without restoring text or changing other panes', async () => {
  click('Toggle search'); click('Search in: Search everything');
  (Menu as any).items.find((item:any) => item.title === 'Property names').run();
  const input = view.contentEl.querySelector<HTMLInputElement>('.pv-filter')!;
  input.value = 'status'; input.dispatchEvent(new Event('input'));
  expect(plugin.save).toHaveBeenCalledOnce();
  expect(plugin.prefs.searchScope).toBe('key');
  const other = new PropertiesView({app:view.app} as any, plugin);
  document.body.append(other.contentEl);
  await other.onOpen();
  try {
    const search = other.contentEl.querySelector<HTMLInputElement>('.pv-filter')!;
    expect(search.value).toBe('');
    const button = other.contentEl.querySelector<HTMLButtonElement>('[aria-label="Search in: Property names"]')!;
    expect(button.dataset.filtered).toBe('true');
    other.contentEl.querySelector<HTMLButtonElement>('[aria-label="Toggle search"]')!.click();
    search.value = 'Done'; search.dispatchEvent(new Event('input'));
    expect(other.contentEl.querySelectorAll('.pv-property-row')).toHaveLength(0);
    button.click();
    (Menu as any).items.find((item:any) => item.title === 'Search everything').run();
    expect(plugin.prefs.searchScope).toBe('any');
    expect(other.contentEl.querySelectorAll('.pv-property-row')).toHaveLength(1);
    view.render();
    expect(view.contentEl.querySelector('[aria-label="Search in: Property names"]')).not.toBeNull();
    expect(input.value).toBe('status');
  } finally { await other.onClose(); other.contentEl.remove(); }
});
it('filters notes by path and automatically reveals the matching branch', () => {
  click('Toggle search'); click('Search in: Search everything');
  (Menu as any).items.find((item: any) => item.title === 'Note names / paths').run();
  const input = document.querySelector('input')!; input.value = 'Projects/'; input.dispatchEvent(new Event('input'));
  expect(document.querySelector('.pv-tree')!.textContent).toContain('One');
  expect(document.querySelector('.pv-tree')!.textContent).not.toContain('Pending');
  expect(document.querySelectorAll('.pv-file').length).toBeGreaterThan(0);
});
it('updates the expanded note branch after edits/deletion', () => {
  click('Expand status'); click('Show notes with status: Pending (1)');
  plugin.index.remove('Two.md'); view.render();
  expect(document.querySelector('.pv-tree')!.textContent).not.toContain('Pending');
  expect(document.querySelectorAll('.pv-file')).toHaveLength(0);
});
it('keeps pinning, hiding, and keyboard menus usable', () => {
  const button = document.querySelector('[aria-label="Toggle tags (1)"]') as HTMLElement;
  button.dispatchEvent(new KeyboardEvent('keydown', { key: 'F10', shiftKey: true }));
  (Menu as any).items.find((item: any) => item.title === 'Pin property').run();
  expect(document.querySelector('.pv-node')!.textContent).toContain('tags');
  (document.querySelector('.pv-node') as HTMLElement).dispatchEvent(new MouseEvent('contextmenu'));
  (Menu as any).items.find((item: any) => item.title === 'Hide property').run();
  expect(document.querySelector('.pv-tree')!.textContent).not.toContain('tags');
});
it('opens native Search from a row menu', async () => {
  const setQuery = vi.fn(); const leaf = { view: { setQuery } };
  (view as any).app.workspace = { getLeavesOfType: () => [leaf], revealLeaf: vi.fn() };
  (document.querySelector('[aria-label="Toggle status (2)"]') as HTMLElement).dispatchEvent(new MouseEvent('contextmenu'));
  (Menu as any).items.find((item: any) => item.title === 'Open in Search').run();
  await Promise.resolve(); expect(setQuery).toHaveBeenCalledWith('["status"]');
});
it('removes a new leaf and explains when Search is unavailable', async () => {
  const detach = vi.fn();
  const leaf = { view: {}, setViewState: vi.fn().mockRejectedValue(new Error('missing view')), detach };
  (view as any).app.workspace = { getLeavesOfType: () => [], getLeftLeaf: () => leaf, revealLeaf: vi.fn() };
  (document.querySelector('[aria-label="Toggle status (2)"]') as HTMLElement).dispatchEvent(new MouseEvent('contextmenu'));
  (Menu as any).items.find((item: any) => item.title === 'Open in Search').run();
  await vi.waitFor(() => expect(detach).toHaveBeenCalledOnce());
  expect((Notice as any).messages).toContain('Enable the Search core plugin to use Open in Search.');
});
it.each([
  ['Search everything', 'Done'], ['Property names', 'status'],
  ['Values', 'Done'], ['Note names / paths', 'Projects/']
])('preserves YAML search and saved view on collapse/expand: %s', (mode, query) => {
  plugin.prefs.scope=['status'];plugin.prefs.activeProfile='saved';
  plugin.prefs.profiles=[{id:'saved',name:'Saved',keys:['status']}];
  plugin.prefs.expanded=['status','tags'];view.render();
  checkSearchCollapse(mode,query);
  expect(plugin.prefs.scope).toEqual(['status']);expect(plugin.prefs.activeProfile).toBe('saved');
  expect(plugin.prefs.expanded).toEqual(['status','tags']);
});
it.each([
  ['Search everything', 'AJ'], ['Property names', 'author'],
  ['Values', 'AJ'], ['Note names / paths', 'Inline']
])('preserves inline search and saved view on collapse/expand: %s', (mode, query) => {
  enableInlineView();click('Choose properties to show');click('Clear property selection');click('Include author');
  nameProfile('Authors');click('Save selection as new profile');
  const saved=structuredClone(plugin.prefs.inlineViews);
  checkSearchCollapse(mode,query);
  expect(plugin.prefs.inlineViews).toEqual(saved);
});
function checkSearchCollapse(mode: string, query: string) {
  click('Toggle search');click('Search in: Search everything');
  (Menu as any).items.find((item:any)=>item.title===mode).run();
  const input=document.querySelector<HTMLInputElement>('[aria-label="Filter properties and values"]')!;
  input.value=query;input.dispatchEvent(new Event('input'));
  const before=document.querySelector('.pv-tree')!.textContent;
  expect(document.querySelectorAll('.pv-values')).toHaveLength(1);
  click('Collapse all properties');
  expect(input.value).toBe(query);expect(document.querySelectorAll('.pv-values')).toHaveLength(0);
  expect(document.querySelectorAll('.pv-property-row')).toHaveLength(1);
  view.render();expect(document.querySelectorAll('.pv-values')).toHaveLength(0);
  click('Expand all properties');
  if (mode !== 'Note names / paths') expect(document.querySelector('.pv-tree')!.textContent).toBe(before);
  else { expect(document.querySelectorAll('.pv-values')).toHaveLength(1); expect(document.querySelectorAll('.pv-file')).toHaveLength(0); }
  click('Collapse all properties');input.value=query.slice(0,-1);input.dispatchEvent(new Event('input'));
  expect(document.querySelectorAll('.pv-values')).toHaveLength(1);
}
it('keeps value filters and hidden branch expansion when collapsing', () => {
  plugin.prefs.expanded=['status','tags'];plugin.prefs.scope=['status'];view.render();
  click('Collapse all properties');expect(plugin.prefs.expanded).toEqual(['tags']);
  chooseView('all');click('Expand status');filterValue('Show notes with status: Done (1)');
  click('Toggle search');const input=document.querySelector<HTMLInputElement>('[aria-label="Filter properties and values"]')!;
  input.value='work';input.dispatchEvent(new Event('input'));
  const label=document.querySelector('.pv-filter-label')!.textContent;
  click('Collapse all properties');expect(input.value).toBe('work');
  click('Expand all properties');expect(document.querySelector('.pv-filter-label')!.textContent).toBe(label);
  expect(document.querySelector('.pv-summary')!.textContent).toContain('1 matching note');
});
it('renders property text without interpreting HTML', () => {
  plugin.index.update('x.md', { '<img src=x>': '<script>bad</script>' }); view.render();
  expect(document.querySelector('img')).toBeNull();
  expect(document.querySelector('.pv-tree')!.textContent).toContain('<img');
});

it('renders the layout fixture when requested', async () => {
  if (!process.env.PV_PREVIEW) return;
  const { writeFileSync, readFileSync } = await import('node:fs');
  plugin.index.update('Projects/Launch plan.md', { status: 'In progress', due: '2026-11-20', topics: ['Design', 'Product'], effort: 8, published: false });
  plugin.index.update('Projects/Research.md', { status: 'In progress', due: '2026-11-18', topics: ['Research'], effort: 3, published: true });
  plugin.prefs.expanded = ['status', 'topics']; view.render();
  click('Show notes with status: In progress (2)');
  if (process.env.PV_FOLDERS) {
    setFolders(['Projects', 'A long unavailable folder/With nested sections']);
    click('Choose properties to show'); nameProfile('Project notes');
  }
  // Standalone host fixture for CSS QA; actual Obsidian supplies Lucide SVG icons.
  for (const icon of document.querySelectorAll<HTMLElement>('[data-icon]')) {
    icon.textContent = ({ 'chevron-down': '⌄', 'chevron-right': '›', 'calendar': '▦', 'calendar-clock': '◷', 'list': '☷', 'tags': '⌗', 'search': '⌕', 'text': 'T', 'hash': '#', 'check-square': '☑', 'file-text': '▤', 'list-tree': '☷', 'chevrons-up-down': '↕', 'chevrons-down-up': '⇵', 'filter': '▽' } as Record<string, string>)[icon.dataset.icon!] ?? '◇';
  }
  writeFileSync(process.env.PV_PREVIEW, `<!doctype html><html><head><meta charset="utf-8"><style>
  :root{--text-normal:#dadbe3;--text-muted:#9396a8;--text-faint:#707488;--text-accent:#b4a1ff;--interactive-accent:#9b85ee;--background-primary:#202128;--background-secondary:#292b34;--background-modifier-border:#363843;--background-modifier-hover:#2e303b;--background-modifier-active-hover:#343044;--font-ui-small:13px}*{box-sizing:border-box}html,body{height:100%}body{margin:0;background:#202128;font-family:system-ui}button,input,select{font:inherit;color:inherit}button,select{border:1px solid #363843;border-radius:5px;background:#292b34;padding:4px 8px}input{color:#dadbe3}button{cursor:pointer}.pv-view{height:100vh;width:100%;max-width:480px;border-right:1px solid #363843}
  ${readFileSync('styles.css', 'utf8')}</style></head><body>${view.contentEl.outerHTML}</body></html>`);
});

it('puts value expanders first and renders compact inline note names and folders', () => {
  click('Expand status');
  const toggle = document.querySelector('[aria-label="Expand notes for status: Done"]') as HTMLElement;
  expect(toggle.parentElement!.firstElementChild).toBe(toggle);
  toggle.click();
  expect(document.querySelector('.pv-end-chevron')).toBeNull();
  expect(document.querySelector('.pv-note-name')!.textContent).toBe('One');
  expect(document.querySelector('.pv-note-path')!.textContent).toBe('Projects');
  click('Collapse notes for status: Done');
  expect(document.querySelector('.pv-notes')).toBeNull();
});

it('uses one expand/collapse toggle that follows the current scoped expansion', () => {
  const toggle = document.querySelector('[aria-label="Expand all properties"]') as HTMLButtonElement;
  expect(document.querySelector('[aria-label="Collapse all properties"]')).toBeNull();
  toggle.click();
  expect(toggle.getAttribute('aria-label')).toBe('Collapse all properties');
  expect(toggle.getAttribute('aria-pressed')).toBe('true');
  expect(document.querySelectorAll('.pv-values')).toHaveLength(2);
  toggle.click();
  expect(toggle.getAttribute('aria-label')).toBe('Expand all properties');
  expect(document.querySelectorAll('.pv-values')).toHaveLength(0);
  plugin.prefs.scope = ['status']; view.render(); toggle.click();
  expect(plugin.prefs.expanded).toEqual(['status']);
  expect(toggle.getAttribute('aria-label')).toBe('Collapse all properties');
  click('Collapse status');
  expect(toggle.getAttribute('aria-label')).toBe('Expand all properties');
});

it('searches property choices without changing selection or the tree query', () => {
  click('Choose properties to show'); click('Clear property selection');
  const input = document.querySelector('[aria-label="Search properties to select"]') as HTMLInputElement;
  input.value = 'sta'; input.dispatchEvent(new Event('input'));
  expect(document.querySelector('[aria-label="Include tags"]')).toBeNull();
  click('Include status'); expect(plugin.prefs.scope).toEqual(['status']);
  expect((document.querySelector('[aria-label="Filter properties and values"]') as HTMLInputElement).value).toBe('');
  input.value = ''; input.dispatchEvent(new Event('input'));
  expect((document.querySelector('[aria-label="Include status"]') as HTMLInputElement).checked).toBe(true);
  expect((document.querySelector('[aria-label="Include tags"]') as HTMLInputElement).checked).toBe(false);
});
it('updates an open property picker without replacing its search field', () => {
  click('Choose properties to show');
  const input = document.querySelector('[aria-label="Search properties to select"]') as HTMLInputElement;
  input.value = 'due'; input.dispatchEvent(new Event('input')); input.focus();
  expect(document.querySelector('.pv-scope-choices')!.textContent).toContain('No matching');
  plugin.index.update('New.md', { due: 'tomorrow' }); view.render();
  expect(document.querySelector('[aria-label="Search properties to select"]')).toBe(input);
  expect(document.activeElement).toBe(input);
  expect(document.querySelector('[aria-label="Include due"]')).not.toBeNull();
});

function availableViews(): string[] {
  click('Property view');
  const values = [...document.querySelectorAll<HTMLElement>('.pv-view-option')].map(option => option.dataset.value!);
  click('Property view');
  return values;
}
function chooseView(value: string) {
  click('Property view');
  const option = [...document.querySelectorAll<HTMLButtonElement>('.pv-view-option')].find(option => option.dataset.value === value);
  expect(option, `View ${value} should exist`).toBeDefined();
  option!.click();
}
function nameProfile(name: string) {
  (document.querySelector('[aria-label="Profile name"]') as HTMLInputElement).value = name;
}
it('creates and switches named selections without overwriting saved profiles', () => {
  click('Choose properties to show'); click('Clear property selection'); click('Include status');
  nameProfile('Writing'); click('Save selection as new profile');
  const writing = plugin.prefs.profiles[0];
  expect(writing.keys).toEqual(['status']); expect(plugin.prefs.activeProfile).toBe(writing.id);
  click('Include tags');
  expect(writing.keys).toEqual(['status']);
  expect(document.querySelector('[aria-label="Property view"]')!.textContent).toContain('Writing (modified)');
  click('Include status');
  nameProfile('Publishing'); click('Save selection as new profile');
  const publishing = plugin.prefs.profiles[1];
  chooseView(`profile:${writing.id}`);
  expect(document.querySelector('.pv-tree')!.textContent).not.toContain('tags');
  expect(plugin.prefs.scope).toEqual(['status']);
  chooseView(`profile:${publishing.id}`);
  expect(document.querySelector('.pv-tree')!.textContent).toContain('tags');
  expect(plugin.save).toHaveBeenCalled();
});
it('updates, renames and deletes a profile without touching notes', () => {
  plugin.index.update('Three.md', { priority: 'High' }); view.render();
  click('Choose properties to show'); click('Clear property selection'); click('Include status');
  nameProfile('Writing'); click('Save selection as new profile');
  click('Include tags'); click('Update active profile selection');
  expect(plugin.prefs.profiles[0].keys).toEqual(['status', 'tags']);
  nameProfile('Editing'); click('Rename active profile');
  expect(plugin.prefs.profiles[0].name).toBe('Editing');
  click('Delete active profile');
  expect(plugin.prefs.profiles).toEqual([]); expect(plugin.prefs.activeProfile).toBeNull();
  expect(plugin.prefs.scope).toEqual(['status', 'tags']);
  expect(plugin.index.properties.size).toBe(3);
});
it('rejects empty/duplicate names and preserves currently absent property keys', () => {
  click('Choose properties to show'); click('Clear property selection'); click('Include status'); nameProfile(' '); click('Save selection as new profile');
  expect(plugin.prefs.profiles).toEqual([]);
  plugin.prefs.scope = ['future_property']; view.render();
  nameProfile('Writing'); click('Save selection as new profile');
  nameProfile(' writing '); click('Save selection as new profile');
  expect(plugin.prefs.profiles).toHaveLength(1);
  expect(plugin.prefs.profiles[0].keys).toEqual(['future_property']);
  expect(document.querySelector('[aria-label="Include future_property"]')).not.toBeNull();
  plugin.index.update('Future.md', { future_property: 'yes' }); view.render();
  expect(document.querySelector('.pv-tree')!.textContent).toContain('future_property');
});

it('keeps the default header to action/profile rows and toggles search without hidden filtering', () => {
  const header = document.querySelector('.pv-search-header') as HTMLElement;
  expect(header.hidden).toBe(true);
  expect(document.querySelector('.pv-controls')).toBeNull();
  expect(Array.from(document.querySelectorAll('.pv-nav-actions button'), button => button.getAttribute('aria-label')))
    .toEqual(['Sort properties', 'Expand all properties', 'Filters', 'Toggle search']);
  const picker = document.querySelector('[aria-label="New view"]')!;
  expect(picker.parentElement).toBe(document.querySelector('[aria-label="Property view"]')!.parentElement);
  click('Toggle search'); expect(header.hidden).toBe(false);
  const input = document.querySelector('[aria-label="Filter properties and values"]') as HTMLInputElement;
  input.value = 'Pending'; input.dispatchEvent(new Event('input'));
  expect(document.querySelector('.pv-tree')!.textContent).not.toContain('tags');
  click('Toggle search'); expect(header.hidden).toBe(true); expect(input.value).toBe('');
  expect(document.querySelector('.pv-tree')!.textContent).toContain('tags');
  click('Toggle search'); input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  expect(header.hidden).toBe(true);
});
it('displays available property counts alongside profile labels and updates them live', () => {
  const dropdown = document.querySelector('[aria-label="Property view"]') as HTMLSelectElement;
  expect(dropdown.getAttribute('aria-description')).toBe('All properties (2)');
  plugin.prefs.profiles = [{ id: 'writing', name: 'Writing', keys: ['status', 'future'] }];
  chooseView('all');
  chooseView('profile:writing');
  expect(dropdown.getAttribute('aria-description')).toBe('Writing (1)');
  plugin.index.update('Future.md', { future: 'yes' }); view.render();
  expect(dropdown.getAttribute('aria-description')).toBe('Writing (2)');
});

it('opens the five-option sort menu and applies and saves the chosen order', () => {
  const button = document.querySelector('[aria-label="Sort properties"]') as HTMLElement;
  expect(button.dataset.icon).toBe('arrow-up-narrow-wide');
  button.click();
  expect((Menu as any).items.map((item: any) => item.title)).toEqual([
    'Property name (A to Z)', 'Property name (Z to A)', 'Frequency (high to low)', 'Frequency (low to high)', 'Manual'
  ]);
  (Menu as any).items[1].run();
  expect(plugin.prefs.sort).toBe('name-desc');
  expect(document.querySelector('.pv-property-row .pv-label')!.textContent).toBe('tags');
  button.click(); (Menu as any).items[2].run();
  expect(document.querySelector('.pv-property-row .pv-label')!.textContent).toBe('status');
  expect(plugin.save).toHaveBeenCalled();
});
it('writes only generated text on explicit Copy actions and never reads the clipboard', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  const readText = vi.fn();
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText, readText } });
  view.render();
  expect(writeText).not.toHaveBeenCalled();
  const row = document.querySelector('[aria-label="Toggle status (2)"]')!;
  row.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true }));
  expect(writeText).not.toHaveBeenCalled();
  (Menu as any).items.find((item: any) => item.title === 'Copy search query').run();
  await Promise.resolve();
  expect(writeText).toHaveBeenLastCalledWith('["status"]');
  (Menu as any).items.find((item: any) => item.title === 'Copy matching note links').run();
  await Promise.resolve();
  expect(writeText).toHaveBeenLastCalledWith('[[Projects/One]]\n[[Two]]');
  expect(readText).not.toHaveBeenCalled();
  Reflect.deleteProperty(navigator, 'clipboard');
});
it('offers property-name renaming from the property row keyboard menu', () => {
  plugin.renameProperty = vi.fn();
  const row = document.querySelector('[aria-label="Toggle status (2)"]')!;
  row.dispatchEvent(new KeyboardEvent('keydown', { key: 'F10', shiftKey: true, bubbles: true }));
  (Menu as any).items.find((item: any) => item.title === 'Rename property…').run();
  expect(plugin.renameProperty).toHaveBeenCalledWith(plugin.index.properties.get('status'), expect.objectContaining({label:expect.any(String)}));
});
it('offers property deletion from the property row keyboard menu', () => {
  plugin.deleteProperty = vi.fn();
  const row = document.querySelector('[aria-label="Toggle status (2)"]')!;
  row.dispatchEvent(new KeyboardEvent('keydown', { key: 'F10', shiftKey: true, bubbles: true }));
  (Menu as any).items.find((item: any) => item.title === 'Delete property…').run();
  expect(plugin.deleteProperty).toHaveBeenCalledWith(plugin.index.properties.get('status'), expect.objectContaining({label:expect.any(String)}));
});
it('offers value deletion from the value row keyboard menu', () => {
  plugin.editValue = vi.fn();
  click('Expand status');
  const row = document.querySelector('[aria-label="Show notes with status: Done (1)"]')!;
  row.dispatchEvent(new KeyboardEvent('keydown', { key: 'F10', shiftKey: true, bubbles: true }));
  (Menu as any).items.find((item: any) => item.title === 'Delete value…').run();
  const status = plugin.index.properties.get('status');
  const done = [...status.values.values()].find((value: { label: string }) => value.label === 'Done');
  expect(plugin.editValue).toHaveBeenCalledWith(status, done, 'delete', expect.objectContaining({label:expect.any(String)}));
});
it('does not offer value deletion for empty rows', () => {
  plugin.index.update('Empty.md', { blank: null }); view.render();
  click('Expand blank');
  const row = Array.from(document.querySelectorAll('[aria-label]')).find(element => element.getAttribute('aria-label')?.startsWith('Show notes with blank:'))!;
  row.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true }));
  expect((Menu as any).items.some((item: any) => item.title === 'Delete value…')).toBe(false);
});
it.each(['text', 'multitext', 'list', 'number', 'checkbox', 'date', 'datetime', 'tags', 'aliases', 'cssclasses'])('offers Split into list only for configured text properties (%s)', (type) => {
  plugin.typeResolver.typeFor = () => type;
  click('Expand status');
  document.querySelector('[aria-label="Show notes with status: Done (1)"]')!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true }));
  const titles = (Menu as any).items.map((item: any) => item.title);
  expect(titles.includes('Split into list…')).toBe(type === 'text');
  expect(titles).toContain('Rename value…');
});
it.each(['tags', 'aliases', 'cssclasses'])('never offers split for built-in %s even with a text override', (key) => {
  plugin.index.update('Special.md', { [key]: 'one, two' });
  plugin.typeResolver.typeFor = () => 'text'; view.render();
  click(`Expand ${key}`);
  document.querySelector(`[aria-label="Show notes with ${key}: one, two (1)"]`)!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true }));
  expect((Menu as any).items.some((item: any) => item.title === 'Split into list…')).toBe(false);
});
it.each([12, true, null])('does not offer split for non-text values stored under a text property (%s)', (value) => {
  plugin.index.update('Special.md', { example: value });
  plugin.typeResolver.typeFor = () => 'text'; view.render(); click('Expand example');
  const row = Array.from(document.querySelectorAll('[aria-label]')).find(el => el.getAttribute('aria-label')?.startsWith('Show notes with example:'))!;
  row.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true }));
  expect((Menu as any).items.some((item: any) => item.title === 'Split into list…')).toBe(false);
});

it('does not summon the mobile keyboard when opening the property picker', () => {
  document.body.classList.add('is-mobile');
  click('Choose properties to show');
  expect(document.activeElement).not.toBe(document.querySelector('[aria-label="Search properties to select"]'));
});
it('saves a new view with Enter and dismisses the mobile name keyboard after success', () => {
  document.body.classList.add('is-mobile'); click('Choose properties to show');
  click('Clear property selection'); click('Include status');
  const input = document.querySelector('[aria-label="Profile name"]') as HTMLInputElement;
  input.value = 'Mobile view'; input.focus();
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
  expect(plugin.prefs.profiles[0].name).toBe('Mobile view');
  expect(input.value).toBe(''); expect(document.activeElement).not.toBe(input);
});
it('does not save on IME composition or dismiss invalid name input', () => {
  document.body.classList.add('is-mobile'); click('Choose properties to show');
  click('Clear property selection'); click('Include status');
  const input = document.querySelector('[aria-label="Profile name"]') as HTMLInputElement;
  input.value = '名前'; input.focus();
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true }));
  expect(plugin.prefs.profiles).toHaveLength(0);
  input.value = ' '; input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  expect(plugin.prefs.profiles).toHaveLength(0); expect(document.activeElement).toBe(input);
});

it.each(['mobile', 'desktop'])('preserves the same draft input across All/None and rejected saves on %s', (platform) => {
  if (platform === 'mobile') document.body.classList.add('is-mobile');
  click('Choose properties to show'); nameProfile('My project');
  const input = document.querySelector('[aria-label="Profile name"]') as HTMLInputElement;
  click('Clear property selection');
  expect(document.querySelector('[aria-label="Profile name"]')).toBe(input);
  expect(input.value).toBe('My project');
  click('Save selection as new profile');
  expect((Notice as any).messages.at(-1)).toBe('Please select at least one property.');
  expect(plugin.prefs.profiles).toHaveLength(0); expect(input.value).toBe('My project');
  click('Show all properties');
  expect(document.querySelector('[aria-label="Profile name"]')).toBe(input);
  expect(input.value).toBe('My project');
  click('Save selection as new profile');
  expect((Notice as any).messages.at(-1)).toBe('All properties View already exists.');
  expect(plugin.prefs.profiles).toHaveLength(0); expect(input.value).toBe('My project');
  click('Clear property selection'); click('Include status'); click('Save selection as new profile');
  expect(plugin.prefs.profiles[0]).toMatchObject({ name: 'My project', keys: ['status'] });
  expect(input.value).toBe('');
});
it('switches All to the protected default without deleting the previously active saved view', () => {
  click('Choose properties to show'); click('Clear property selection'); click('Include status');
  nameProfile('Writing'); click('Save selection as new profile');
  const saved = structuredClone(plugin.prefs.profiles);
  click('Show all properties');
  expect(plugin.prefs.activeProfile).toBeNull();
  expect((document.querySelector('[aria-label="Property view"]') as HTMLSelectElement).value).toBe('all');
  for (const label of ['Delete active profile','Rename active profile','Update active profile selection']) {
    expect((document.querySelector(`[aria-label="${label}"]`) as HTMLButtonElement).disabled).toBe(true);
    click(label);
  }
  expect(plugin.prefs.profiles).toEqual(saved);
});
it('rejects selecting every property manually and reserves the default view name', () => {
  click('Choose properties to show'); click('Clear property selection'); click('Include status'); click('Include tags');
  nameProfile('Everything'); click('Save selection as new profile');
  expect((Notice as any).messages.at(-1)).toBe('All properties View already exists.');
  click('Include tags'); nameProfile(' All Properties '); click('Save selection as new profile');
  expect((Notice as any).messages.at(-1)).toBe('All properties View already exists.');
  expect(plugin.prefs.profiles).toHaveLength(0);
});
it('rejects empty and all-property updates without changing an existing saved selection', () => {
  click('Choose properties to show'); click('Clear property selection'); click('Include status');
  nameProfile('Writing'); click('Save selection as new profile');
  click('Clear property selection'); click('Update active profile selection');
  expect((Notice as any).messages.at(-1)).toBe('Please select at least one property.');
  expect(plugin.prefs.profiles[0].keys).toEqual(['status']);
  click('Include status'); click('Include tags'); click('Update active profile selection');
  expect((Notice as any).messages.at(-1)).toBe('All properties View already exists.');
  expect(plugin.prefs.profiles[0].keys).toEqual(['status']);
});
it('uses the same selection validation for Done/Enter', () => {
  click('Choose properties to show'); nameProfile('Draft');
  const input = document.querySelector('[aria-label="Profile name"]') as HTMLInputElement;
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  expect((Notice as any).messages.at(-1)).toBe('All properties View already exists.');
  click('Clear property selection');
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  expect((Notice as any).messages.at(-1)).toBe('Please select at least one property.');
  expect(input.value).toBe('Draft'); expect(plugin.prefs.profiles).toHaveLength(0);
});

function noteMenu(path: string) {
  const row = document.querySelector(`button.pv-file[aria-label="${path}"]`) as HTMLElement;
  row.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
  return (Menu as any).items;
}
it('changes one note in its parent property and selects notes across that property only', () => {
  document.body.classList.add('is-mobile');
  plugin.changeNoteValue = vi.fn();
  click('Expand status'); click('Show notes with status: Done (1)'); click('Show notes with status: Pending (1)');
  noteMenu('Projects/One.md').find((item: any) => item.title === 'Change status…').run();
  expect(plugin.changeNoteValue).toHaveBeenLastCalledWith(plugin.index.properties.get('status'), ['Projects/One.md'], expect.any(Function));
  noteMenu('Projects/One.md').find((item: any) => item.title === 'Select notes…').run();
  const second = document.querySelector('[aria-label="Select Two.md for status"]') as HTMLInputElement;
  second.click();
  click('Change status for selected notes');
  expect(plugin.changeNoteValue).toHaveBeenLastCalledWith(plugin.index.properties.get('status'), ['Projects/One.md', 'Two.md'], expect.any(Function));
  expect(openFile).not.toHaveBeenCalled();
  expect(document.querySelector('.pv-note-selection')!.textContent).toContain('2 selected');
  click('Cancel note selection'); expect((document.querySelector('.pv-note-selection') as HTMLElement).hidden).toBe(true);
});
it('clears selected notes on filter changes and removes deleted paths on refresh', () => {
  click('Expand status'); click('Show notes with status: Done (1)');
  noteMenu('Projects/One.md').find((item: any) => item.title === 'Select notes…').run();
  plugin.index.remove('Projects/One.md'); view.render();
  expect(document.querySelector('.pv-note-selection')!.textContent).toContain('0 selected');
  expect((document.querySelector('[aria-label="Change status for selected notes"]') as HTMLButtonElement).disabled).toBe(true);
  click('Toggle search');
  const search = document.querySelector('[aria-label="Filter properties and values"]') as HTMLInputElement;
  search.value = 'Pending'; search.dispatchEvent(new Event('input'));
  expect((document.querySelector('.pv-note-selection') as HTMLElement).hidden).toBe(true);
});
it('does not expose note changes for unsupported property types', () => {
  click('Expand tags'); click('Show notes with tags: work (1)');
  expect(document.querySelector('button.pv-file')!.hasAttribute('aria-haspopup')).toBe(false);
});
it('uses long press on mobile without opening the note', () => {
  vi.useFakeTimers(); document.body.classList.add('is-mobile');
  click('Expand status'); click('Show notes with status: Done (1)');
  const note = document.querySelector('button.pv-file')!;
  note.dispatchEvent(Object.assign(new Event('pointerdown'), { pointerType: 'touch', pointerId: 1, clientX: 10, clientY: 20 }));
  vi.advanceTimersByTime(500);
  note.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  expect((Menu as any).items.map((item: any) => item.title)).toEqual(['Change status…', 'Select notes…']);
  expect(openFile).not.toHaveBeenCalled(); vi.useRealTimers();
});
it('uses only an unselected note for its context action and replaces selection when switching properties', () => {
  document.body.classList.add('is-mobile');
  plugin.changeNoteValue = vi.fn();
  plugin.index.update('Third.md', { author: 'Ada' }); view.render();
  click('Expand status'); click('Show notes with status: Done (1)'); click('Show notes with status: Pending (1)');
  noteMenu('Projects/One.md').find((item: any) => item.title === 'Select notes…').run();
  noteMenu('Two.md').find((item: any) => item.title === 'Change status…').run();
  expect(plugin.changeNoteValue).toHaveBeenLastCalledWith(plugin.index.properties.get('status'), ['Two.md'], expect.any(Function));
  click('Expand author'); click('Show notes with author: Ada (1)');
  noteMenu('Third.md').find((item: any) => item.title === 'Select notes…').run();
  expect(document.querySelectorAll('.pv-note-checkbox')).toHaveLength(1);
  click('Change author for selected notes');
  expect(plugin.changeNoteValue).toHaveBeenLastCalledWith(plugin.index.properties.get('author'), ['Third.md'], expect.any(Function));
});
it('clears note selection after changing the visible property scope', () => {
  click('Expand status'); click('Show notes with status: Done (1)');
  noteMenu('Projects/One.md').find((item: any) => item.title === 'Select notes…').run();
  click('Choose properties to show'); click('Clear property selection');
  expect((document.querySelector('.pv-note-selection') as HTMLElement).hidden).toBe(true);
});

function rangeNotes() {
  plugin.index = new PropertyIndex();
  for (const [path, status] of [['A.md', 'active'], ['B.md', 'active'], ['C.md', 'active'], ['D.md', 'done'], ['E.md', 'done']]) plugin.index.update(path, { status });
  view.render();
  click('Expand status'); click('Show notes with status: active (3)'); click('Show notes with status: done (2)');
}
function shiftNote(path: string) {
  document.querySelector(`button.pv-file[aria-label="${path}"]`)!.dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true, cancelable: true }));
}
function checkedNotes() {
  return [...document.querySelectorAll<HTMLElement>('.pv-file.is-selected')].map(note => `Select ${note.dataset.notePath} for ${JSON.parse(note.dataset.pvFocus!)[1]}`);
}
it('Shift-click selects a visible range across value groups and adds to the selection in either direction', () => {
  rangeNotes(); click('B.md'); expect(openFile).toHaveBeenCalledOnce();
  shiftNote('D.md');
  expect(checkedNotes()).toEqual(['Select B.md for status', 'Select C.md for status', 'Select D.md for status']);
  shiftNote('C.md'); expect(checkedNotes()).toEqual(['Select B.md for status', 'Select C.md for status', 'Select D.md for status']);
  shiftNote('A.md'); expect(checkedNotes()).toEqual(['Select A.md for status', 'Select B.md for status', 'Select C.md for status', 'Select D.md for status']);
  expect(openFile).toHaveBeenCalledOnce();
});
it('Shift-click starts selection without an anchor and Cancel clears the anchor', () => {
  rangeNotes(); shiftNote('C.md'); expect(checkedNotes()).toEqual(['Select C.md for status']);
  shiftNote('E.md'); expect(checkedNotes()).toHaveLength(3);
  click('Cancel note selection'); shiftNote('A.md');
  expect(checkedNotes()).toEqual(['Select A.md for status']); expect(openFile).not.toHaveBeenCalled();
});
it.each([false, true])('supports Shift-click and ordinary checkbox selection on touch=%s', touch => {
  if (touch) document.body.classList.add('is-mobile');
  rangeNotes(); noteMenu('B.md').find((item: any) => item.title === 'Select notes…').run();
  document.querySelector('[aria-label="Select D.md for status"]')!.dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true, cancelable: true }));
  expect(checkedNotes()).toEqual(['Select B.md for status', 'Select C.md for status', 'Select D.md for status']);
  (document.querySelector('[aria-label="Select A.md for status"]') as HTMLInputElement).click();
  shiftNote('C.md'); expect(checkedNotes()).toEqual(['Select A.md for status', 'Select B.md for status', 'Select C.md for status', 'Select D.md for status']);
  expect(openFile).not.toHaveBeenCalled();
});
it('does not extend a range into another property or a collapsed branch', () => {
  rangeNotes(); click('B.md'); click('Collapse notes for status: active');
  shiftNote('E.md'); expect(checkedNotes()).toEqual(['Select E.md for status']);
  plugin.index.update('F.md', { author: 'Ada' }); plugin.index.update('G.md', { author: 'Ada' }); view.render();
  click('Expand author'); click('Show notes with author: Ada (2)');
  shiftNote('F.md'); expect(checkedNotes()).toEqual(['Select F.md for author']);
  shiftNote('G.md'); expect(checkedNotes()).toEqual(['Select F.md for author', 'Select G.md for author']);
});
it('drops the range anchor when search changes', () => {
  rangeNotes(); click('B.md'); click('Toggle search');
  const search = document.querySelector('[aria-label="Filter properties and values"]') as HTMLInputElement;
  search.value = 'E.md'; search.dispatchEvent(new Event('input'));
  shiftNote('E.md'); expect(checkedNotes()).toEqual(['Select E.md for status']);
});

function modifiedNote(path: string, modifiers: MouseEventInit) {
  document.querySelector(`button.pv-file[aria-label="${path}"]`)!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ...modifiers }));
}
it('Alt/Option-click keeps desktop checkboxes synchronized with highlighted notes without opening them', () => {
  rangeNotes(); modifiedNote('B.md', { altKey: true }); modifiedNote('E.md', { altKey: true });
  expect(checkedNotes()).toEqual(['Select B.md for status', 'Select E.md for status']);
  expect(document.querySelectorAll('.pv-note-checkbox')).toHaveLength(5);
  expect(document.querySelectorAll('.pv-note-checkbox:checked')).toHaveLength(2);
  expect(document.querySelectorAll('.pv-note-selected .pv-note-checkbox:checked')).toHaveLength(2);
  modifiedNote('B.md', { altKey: true });
  expect(checkedNotes()).toEqual(['Select E.md for status']);
  expect(document.querySelectorAll('.pv-note-selected')).toHaveLength(1);
  expect(openFile).not.toHaveBeenCalled();
});
it('preserves separate Alt-selected notes when adding a Shift range', () => {
  rangeNotes(); modifiedNote('A.md', { altKey: true }); modifiedNote('D.md', { altKey: true });
  shiftNote('E.md'); expect(checkedNotes()).toEqual(['Select A.md for status', 'Select D.md for status', 'Select E.md for status']);
  shiftNote('C.md'); expect(checkedNotes()).toEqual(['Select A.md for status', 'Select C.md for status', 'Select D.md for status', 'Select E.md for status']);
});
it.each([{}, { ctrlKey: true }, { metaKey: true }, { ctrlKey: true, shiftKey: true }])('normal and new-tab clicks open a note and clear the multi-selection: %j', modifiers => {
  rangeNotes(); modifiedNote('A.md', { altKey: true }); modifiedNote('D.md', { altKey: true });
  modifiedNote('D.md', modifiers);
  expect(openFile).toHaveBeenCalledOnce(); expect(checkedNotes()).toEqual([]);
  expect((document.querySelector('.pv-note-selection') as HTMLElement).hidden).toBe(true);
});
it('supports Shift-arrow selection, preserves it on reverse movement, and clears it with Escape', () => {
  rangeNotes();
  const key = (path: string, name: string, shiftKey = false) => document.querySelector(`button.pv-file[aria-label="${path}"]`)!.dispatchEvent(new KeyboardEvent('keydown', { key: name, shiftKey, bubbles: true, cancelable: true }));
  key('B.md', 'ArrowDown', true);
  expect(checkedNotes()).toEqual(['Select B.md for status', 'Select C.md for status']);
  expect(document.activeElement?.getAttribute('aria-label')).toBe('C.md');
  key('C.md', 'ArrowUp', true); expect(checkedNotes()).toEqual(['Select B.md for status', 'Select C.md for status']);
  key('B.md', 'Escape'); expect(checkedNotes()).toEqual([]); expect(openFile).not.toHaveBeenCalled();
});
it('keeps plain mobile taps toggling notes in the long-press selection flow', () => {
  document.body.classList.add('is-mobile'); rangeNotes();
  noteMenu('B.md').find((item: any) => item.title === 'Select notes…').run();
  click('D.md'); expect(checkedNotes()).toEqual(['Select B.md for status', 'Select D.md for status']);
  click('B.md'); expect(checkedNotes()).toEqual(['Select D.md for status']);
  expect(openFile).not.toHaveBeenCalled(); expect(document.querySelectorAll('.pv-note-checkbox')).toHaveLength(5);
});
it.each(['number', 'checkbox', 'date', 'datetime', 'multitext'])('exposes note editing and selection for %s properties', type => {
  plugin.typeResolver.typeFor = () => type; plugin.changeNoteValue = vi.fn(); view.render();
  click('Expand status'); click('Show notes with status: Done (1)');
  noteMenu('Projects/One.md').find((item: any) => item.title === 'Change status…').run();
  expect(plugin.changeNoteValue).toHaveBeenLastCalledWith(plugin.index.properties.get('status'), ['Projects/One.md'], expect.any(Function));
  noteMenu('Projects/One.md').find((item: any) => item.title === 'Select notes…').run();
  expect(document.querySelector('.pv-note-checkbox')).not.toBeNull();
});

function filterValue(label: string) {
  const button = document.querySelector(`[aria-label="${label}"]`) as HTMLElement;
  button.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true }));
  (Menu as any).items.find((item: any) => item.title === 'Filter by value').run();
}
it('filters counts, picker and links, preserves profiles, and clears with focus restoration', async () => {
  plugin.index.update('Two.md', { status: 'Pending', tags: ['work'] });
  plugin.prefs.scope = ['status', 'tags'];
  plugin.prefs.profiles = [{ id: 'test', name: 'Test', keys: ['status', 'tags'] }];
  plugin.prefs.activeProfile = 'test';
  view.render(); click('Expand status'); filterValue('Show notes with status: Done (1)');
  expect(document.querySelector('[aria-label="Edit filter status is Done"]')).not.toBeNull();
  expect(document.querySelector('.pv-summary')!.textContent).toBe('1 property · 1 matching note');
  expect(document.querySelector('[aria-label="Toggle status (1)"]')).toBeNull();
  expect(document.querySelector('[aria-label="Toggle tags (1)"]')).not.toBeNull();
  expect(document.querySelector('.pv-profile-select')!.textContent).not.toContain('(modified)');
  click('Choose properties to show'); expect(document.querySelector('[aria-label="Include status"]')).toBeNull();
  click('Expand tags');
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
  document.querySelector('[aria-label="Show notes with tags: work (1)"]')!.dispatchEvent(new MouseEvent('contextmenu'));
  (Menu as any).items.find((item: any) => item.title === 'Copy matching note links').run();
  expect(writeText).toHaveBeenCalledWith('[[Projects/One]]');
  click('Clear property filter');
  expect((document.querySelector('.pv-filter-bar') as HTMLElement).hidden).toBe(true);
  expect(document.querySelector('[aria-label="Toggle tags (2)"]')).not.toBeNull();
  expect(document.activeElement?.getAttribute('aria-label')).toBe('Property view');
});
it('keeps a missing filter clearable and distinguishes no other visible properties', () => {
  click('Expand status'); filterValue('Show notes with status: Done (1)');
  plugin.prefs.hidden = 'tags'; view.render();
  expect(document.querySelector('.pv-empty')!.textContent).toContain('No matching properties');
  plugin.index.remove('Projects/One.md'); view.render();
  expect(document.querySelector('.pv-empty strong')!.textContent).toBe('No notes match this filter.');
  expect(document.querySelector('.pv-filter-bar')!.textContent).toContain('0 notes');
});
it('combines value menu filters and searches only the subset', () => {
  plugin.index.update('Two.md', { status: 'Pending', tags: ['work'] }); view.render();
  click('Expand status'); filterValue('Show notes with status: Done (1)');
  click('Toggle search'); const input = document.querySelector('.pv-filter') as HTMLInputElement;
  input.value = 'Two.md'; input.dispatchEvent(new Event('input'));
  expect(document.querySelector('.pv-empty')).not.toBeNull();
  input.value = ''; input.dispatchEvent(new Event('input'));
  click('Expand tags'); filterValue('Show notes with tags: work (1)');
  expect(document.querySelector('[aria-label="Edit filter tags is work"]')).not.toBeNull();
  expect(document.querySelector('.pv-filter-toggle')!.textContent).toBe('1 note');
  click('Remove filter status is Done');
  expect(document.querySelector('[aria-label="Toggle status (2)"]')).not.toBeNull();
});
it('offers keyboard filtering on empty values but not property rows, independently per view', async () => {
  document.querySelector('[aria-label="Toggle status (2)"]')!.dispatchEvent(new MouseEvent('contextmenu'));
  expect((Menu as any).items.some((item: any) => item.title === 'Filter by value')).toBe(false);
  plugin.index.update('Empty.md', { status: null }); view.render(); click('Expand status');
  const button = document.querySelector('[aria-label="Show notes with status: (empty) (1)"]') as HTMLElement;
  button.dispatchEvent(new KeyboardEvent('keydown', { key: 'F10', shiftKey: true }));
  (Menu as any).items.find((item: any) => item.title === 'Filter by value').run();
  expect(document.querySelector('.pv-filter-bar')!.textContent).toContain('is empty');
  const other = new PropertiesView({ app: view.app } as any, plugin); await other.onOpen();
  expect((other.contentEl.querySelector('.pv-filter-bar') as HTMLElement).hidden).toBe(true);
  await other.onClose();
});
it('opens the value filter menu on long-press without expanding notes', () => {
  vi.useFakeTimers();
  try {
    click('Expand status');
    const row = document.querySelector('[aria-label="Show notes with status: Done (1)"]') as HTMLElement;
    row.dispatchEvent(Object.assign(new Event('pointerdown'), { pointerType: 'touch', pointerId: 1, clientX: 10, clientY: 20 }));
    vi.advanceTimersByTime(500);
    expect((Menu as any).items.some((item: any) => item.title === 'Filter by value')).toBe(true);
    row.dispatchEvent(new Event('pointerup')); row.click();
    expect(document.querySelector('.pv-notes')).toBeNull();
  } finally { vi.useRealTimers(); }
});
it('prunes selected notes that leave the live filter and clears selection when filtering changes', () => {
  plugin.index.update('Two.md', { status: 'Done', topic: 'work' });
  plugin.index.update('Projects/One.md', { status: 'Done', topic: 'work' });
  view.render(); click('Expand status'); filterValue('Show notes with status: Done (2)');
  click('Expand topic'); click('Show notes with topic: work (2)');
  const note = document.querySelector('.pv-file') as HTMLElement;
  note.dispatchEvent(new MouseEvent('contextmenu'));
  (Menu as any).items.find((item: any) => item.title === 'Select notes…').run();
  plugin.index.update('Projects/One.md', { status: 'Pending', topic: 'work' }); view.render();
  expect(document.querySelector('.pv-note-selection')!.textContent).toContain('0 selected');
  click('Clear property filter');
  expect((document.querySelector('.pv-note-selection') as HTMLElement).hidden).toBe(true);
});


it('shows one filtered note, separately from its two remaining properties', () => {
  plugin.index = new PropertyIndex();
  const fm = { author: 'AJ', rating: 4, topic: 'design' };
  plugin.index.update('Note-A.md', fm);
  plugin.index.update('Note-A.md', fm);
  view.render(); click('Expand author');
  expect(document.querySelector('[aria-label="Show notes with author: AJ (1)"]')).not.toBeNull();
  filterValue('Show notes with author: AJ (1)');
  expect(document.querySelector('[aria-label="Edit filter author is AJ"]')).not.toBeNull();
  expect(document.querySelector('.pv-summary')!.textContent).toBe('2 properties · 1 matching note');
  expect(document.querySelector('[aria-label="Toggle rating (1)"]')).not.toBeNull();
  expect(document.querySelector('[aria-label="Toggle topic (1)"]')).not.toBeNull();
  plugin.index.remove('Note-A.md'); plugin.index.update('Renamed.md', fm); view.render();
  expect(document.querySelector('[aria-label="Edit filter author is AJ"]')).not.toBeNull();
  expect(document.querySelector('.pv-summary')!.textContent).toBe('2 properties · 1 matching note');
  // A genuinely different matching path counts once, even if its author is a list.
  plugin.index.update('Note-B.md', { ...fm, author: ['AJ', 'AJ'] }); view.render();
  expect(document.querySelector('.pv-filter-toggle')!.textContent).toBe('2 notes');
});

it('narrows the filter note list with tree search and resets disclosure on clear', () => {
  click('Expand status'); filterValue('Show notes with status: Done (1)');
  click('Show 1 filtered note');
  expect(document.querySelectorAll('.pv-filter-note')).toHaveLength(1);
  expect(document.querySelector('.pv-filter-note')!.textContent).toContain('One');
  click('Toggle search'); const input=document.querySelector('.pv-filter') as HTMLInputElement;
  input.value='no match'; input.dispatchEvent(new Event('input'));
  expect(document.querySelectorAll('.pv-filter-note')).toHaveLength(0);
  expect(document.querySelector('.pv-empty')).not.toBeNull();
  click('Clear property filter'); expect((document.querySelector('.pv-filter-notes') as HTMLElement).hidden).toBe(true);
  input.value='';input.dispatchEvent(new Event('input'));
  filterValue('Show notes with status: Done (1)');
  expect(document.querySelector('.pv-filter-toggle')!.getAttribute('aria-expanded')).toBe('false');
});
it('collapses the note list when replacing the filter and keeps counts visible with row counts off', () => {
  click('Expand status'); filterValue('Show notes with status: Done (1)'); click('Show 1 filtered note');
  plugin.prefs.counts=false;view.render();
  expect(document.querySelector('.pv-filter-toggle')!.textContent).toBe('1 note');
  click('Expand tags');filterValue('Show notes with tags: work (1)');
  expect((document.querySelector('.pv-filter-notes') as HTMLElement).hidden).toBe(true);
});

it.each(['all', 'custom', 'filtered'])('opens a note on a mobile tap in the %s view after touch pointerleave', mode => {
  document.body.classList.add('is-mobile');
  if (mode === 'custom') {
    plugin.prefs.scope=['status'];plugin.prefs.profiles=[{id:'tasks',name:'Tasks',keys:['status']}];plugin.prefs.activeProfile='tasks';
  }
  view.render();
  if (mode === 'filtered') {
    click('Expand tags');filterValue('Show notes with tags: work (1)');
  }
  click('Expand status');click('Show notes with status: Done (1)');
  const note=document.querySelector<HTMLButtonElement>('.pv-file')!;
  for(const type of ['pointerdown','pointerup','pointerleave']) {
    note.dispatchEvent(Object.assign(new Event(type),{pointerType:'touch',pointerId:1,isPrimary:true,clientX:10,clientY:20}));
  }
  note.click();expect(openFile).toHaveBeenCalledOnce();
});

it.each([false, true])('waits for a deferred Search view before setting the query (existing=%s)', async existing => {
  const setQuery = vi.fn(), detach = vi.fn();
  const leaf = { view: {} as { setQuery?: typeof setQuery }, setViewState: vi.fn().mockResolvedValue(undefined), detach };
  let loaded!: () => void;
  const ready = new Promise<void>(resolve => { loaded = resolve; });
  const revealLeaf = vi.fn(async () => { await ready; leaf.view = { setQuery }; });
  (view as any).app.workspace = { getLeavesOfType: () => existing ? [leaf] : [], getLeftLeaf: () => leaf, revealLeaf };
  const property = plugin.index.properties.get('status');
  const value = [...property.values.values()].find((node: any) => node.label === 'Done');
  const pending = (view as any).search(property, value);
  await vi.waitFor(() => expect(revealLeaf).toHaveBeenCalledWith(leaf));
  expect(setQuery).not.toHaveBeenCalled(); expect(detach).not.toHaveBeenCalled();
  expect((Notice as any).messages).not.toContain('Enable the Search core plugin to use Open in Search.');
  loaded(); await pending;
  expect(setQuery).toHaveBeenCalledWith('["status":"Done"]');
  expect(detach).not.toHaveBeenCalled();
});
it('does not detach an existing Search leaf when its loaded view is unavailable', async () => {
  const leaf = { view: {}, detach: vi.fn() };
  (view as any).app.workspace = { getLeavesOfType: () => [leaf], revealLeaf: vi.fn().mockResolvedValue(undefined) };
  const property = plugin.index.properties.get('status');
  await (view as any).search(property, property);
  expect(leaf.detach).not.toHaveBeenCalled();
  expect((Notice as any).messages).toContain('Enable the Search core plugin to use Open in Search.');
});

function enableInlineView() {
  plugin.prefs.showInlineProperties=true;
  const index=new PropertyIndex();index.update('Inline.md',{status:['inline only'],author:['AJ'],rating:['4']});
  plugin.inline={index,pending:0,failures:new Set()};view.render();
  chooseView('inline');
}
it('offers separate inline search and edit actions without YAML note editing', () => {
  expect(availableViews()).not.toContain('inline');enableInlineView();
  expect(document.querySelector('.pv-summary')!.textContent).toContain('Inline properties');
  click('Property view');
  expect(document.querySelector('[aria-label="Choose properties to show"]')!.hasAttribute('disabled')).toBe(false);
  click('Property view');
  click('Expand status');expect(document.querySelector('.pv-tree')!.textContent).toContain('inline only');expect(document.querySelector('.pv-tree')!.textContent).not.toContain('Done');
  document.querySelector('[aria-label="Toggle status (1)"]')!.dispatchEvent(new MouseEvent('contextmenu'));
  expect((Menu as any).items.map((i:any)=>i.title)).toEqual(['status · 1 note','Open in Search','Copy search query','Copy matching note links','Rename property…','Pin property','Hide property','Convert to YAML property…','Replace selected values…','Delete property…']);
  document.querySelector('[aria-label="Show notes with status: inline only (1)"]')!.dispatchEvent(new MouseEvent('contextmenu'));
  expect((Menu as any).items.map((i:any)=>i.title)).toEqual(['status = inline only · 1 note','Filter by value','Exclude this value','Open in Search','Copy search query','Copy matching note links','Convert to YAML property…','Rename value…']);
  view.render(); click('Show notes with status: inline only (1)');
  const note=document.querySelector<HTMLButtonElement>('.pv-file')!;expect(note.hasAttribute('aria-haspopup')).toBe(false);note.click();expect(openFile).toHaveBeenCalledOnce();
});
it('preserves YAML saved views and expansion, keeps inline filters separate, and falls back to All on disable', () => {
  plugin.prefs.scope=['status'];plugin.prefs.profiles=[{id:'custom',name:'Custom',keys:['status']}];plugin.prefs.activeProfile='custom';plugin.prefs.expanded=['status'];
  const original=structuredClone(plugin.prefs);enableInlineView();
  expect(plugin.prefs.scope).toEqual(original.scope);expect(plugin.prefs.activeProfile).toBe('custom');
  click('Expand status');filterValue('Show notes with status: inline only (1)');expect(document.querySelector('.pv-summary')!.textContent).toContain('2 properties');
  expect(plugin.prefs.expanded).toEqual(['status']);
  chooseView('profile:custom');
  expect(document.querySelector('.pv-tree')!.textContent).toContain('Done');expect((document.querySelector('.pv-filter-bar') as HTMLElement).hidden).toBe(true);
  chooseView('inline');plugin.prefs.showInlineProperties=false;view.render();
  expect(document.querySelector<HTMLButtonElement>('.pv-profile-select')!.value).toBe('all');expect(availableViews()).not.toContain('inline');expect(plugin.prefs.profiles).toEqual(original.profiles);
});
it('shows inline indexing and read-failure status instead of silently presenting missing results', () => {
 enableInlineView();plugin.inline.index=new PropertyIndex();plugin.inline.pending=2;view.render();expect(document.querySelector('.pv-empty')!.textContent).toBe('Reading inline properties…');
 plugin.inline.pending=0;plugin.inline.failures.add('bad.md');view.render();expect(document.querySelector('.pv-summary')!.textContent).toContain('1 note could not be read');
});


it('creates, updates, renames and deletes inline views independently of YAML views', () => {
  plugin.prefs.scope=['status']; plugin.prefs.activeProfile='yaml';
  plugin.prefs.profiles=[{id:'yaml',name:'Reading',keys:['status']}];
  const yaml=structuredClone({scope:plugin.prefs.scope,activeProfile:plugin.prefs.activeProfile,profiles:plugin.prefs.profiles});
  enableInlineView(); click('Choose properties to show'); click('Clear property selection'); click('Include author');
  nameProfile('Reading'); click('Save selection as new profile');
  const state=plugin.prefs.inlineViews, profile=state.profiles[0];
  expect(profile.keys).toEqual(['author']);
  expect(document.querySelector('.pv-profile-select')!.textContent).toBe('Inline: Reading');
  expect(document.querySelectorAll('.pv-property-row')).toHaveLength(1);
  click('Include rating'); expect(profile.keys).toEqual(['author']);
  expect(document.querySelector('.pv-profile-select')!.textContent).toContain('Inline: Reading (modified)');
  click('Update active profile selection'); expect(profile.keys).toEqual(['author','rating']);
  nameProfile('Research'); click('Rename active profile'); expect(profile.name).toBe('Research');
  chooseView('profile:yaml'); expect(document.querySelector('.pv-tree')!.textContent).toContain('status');
  chooseView(`inline:profile:${profile.id}`);
  expect(document.querySelectorAll('.pv-property-row')).toHaveLength(2);
  click('Choose properties to show'); click('Delete active profile');
  expect(state.profiles).toEqual([]); expect(state.scope).toEqual(['author','rating']);
  expect(state.activeProfile).toBeNull();
  expect({scope:plugin.prefs.scope,activeProfile:plugin.prefs.activeProfile,profiles:plugin.prefs.profiles}).toEqual(yaml);
});
it.each([false,true])('protects the built-in inline view and preserves typed names for All/None (mobile=%s)', mobile => {
  if(mobile) document.body.classList.add('is-mobile');
  enableInlineView();click('Choose properties to show');nameProfile('Reading');
  click('Show all properties');click('Save selection as new profile');
  expect((Notice as any).messages.at(-1)).toBe('Inline Properties View already exists.');
  expect((document.querySelector('[aria-label="Profile name"]') as HTMLInputElement).value).toBe('Reading');
  expect((document.querySelector('[aria-label="Delete active profile"]') as HTMLButtonElement).disabled).toBe(true);
  click('Clear property selection');click('Save selection as new profile');
  expect((Notice as any).messages.at(-1)).toBe('Please select at least one property.');
  click('Include author');nameProfile('Inline Properties');click('Save selection as new profile');
  expect(plugin.prefs.inlineViews.profiles).toEqual([]);
  nameProfile('Reading');click('Save selection as new profile');
  nameProfile(' reading ');click('Save selection as new profile');expect(plugin.prefs.inlineViews.profiles).toHaveLength(1);
});
it('supports search and value filters inside an inline saved view without changing saved keys', () => {
  enableInlineView();plugin.inline.index.update('Other.md',{author:['Other'],rating:['5'],status:['inline only']});
  click('Choose properties to show');click('Clear property selection');click('Include author');click('Include rating');
  nameProfile('Reading');click('Save selection as new profile');
  const profile=plugin.prefs.inlineViews.profiles[0];
  click('Toggle search');const input=document.querySelector<HTMLInputElement>('[aria-label="Filter properties and values"]')!;
  input.value='AJ';input.dispatchEvent(new Event('input'));
  expect(document.querySelectorAll('.pv-property-row')).toHaveLength(1);
  filterValue('Show notes with author: AJ (1)');
  input.value='';input.dispatchEvent(new Event('input'));
  expect(document.querySelectorAll('.pv-property-row')).toHaveLength(1);
  expect(document.querySelector('.pv-tree')!.textContent).toContain('rating');
  expect(document.querySelector('.pv-summary')!.textContent).toContain('1 matching note');
  expect(profile.keys).toEqual(['author','rating']);
  expect(document.querySelector('.pv-profile-select')!.textContent).not.toContain('modified');
  click('Clear property filter');expect(document.querySelectorAll('.pv-property-row')).toHaveLength(2);
});
it('retains inline saved views and missing keys across disabling and re-enabling', () => {
  enableInlineView();click('Choose properties to show');click('Clear property selection');click('Include author');
  nameProfile('Reading');click('Save selection as new profile');
  const profile=plugin.prefs.inlineViews.profiles[0];profile.keys.push('future');
  chooseView(`inline:profile:${profile.id}`);
  expect(document.querySelector('[aria-label="Include future"]')).not.toBeNull();
  plugin.prefs.showInlineProperties=false;view.render();
  expect(availableViews()).not.toContain(`inline:profile:${profile.id}`);
  expect(plugin.prefs.inlineViews.profiles[0]).toEqual(profile);
  plugin.prefs.showInlineProperties=true;view.render();chooseView(`inline:profile:${profile.id}`);
  plugin.inline.index.update('New.md',{future:'yes'});view.render();
  expect(document.querySelector('.pv-tree')!.textContent).toContain('future');
});


it.each([false,true])('allows independent search expansion including note branches (inline=%s)', inline => {
  if(inline) enableInlineView();
  click('Toggle search');click('Search in: Search everything');
  (Menu as any).items.find((item:any)=>item.title==='Note names / paths').run();
  const input=document.querySelector<HTMLInputElement>('[aria-label="Filter properties and values"]')!;
  input.value=inline?'Inline':'Projects/';input.dispatchEvent(new Event('input'));
  const count=document.querySelectorAll('.pv-property-row').length;
  const property=inline?'author':'status', value=inline?'AJ':'Done';
  const toggle=document.querySelector<HTMLButtonElement>(`[aria-label="Collapse ${property}"]`)!;
  expect(toggle.disabled).toBe(false);toggle.click();
  expect(document.querySelectorAll('.pv-values')).toHaveLength(count-1);
  view.render();expect(document.querySelectorAll('.pv-values')).toHaveLength(count-1);
  click(`Expand ${property}`);expect(document.querySelectorAll('.pv-values')).toHaveLength(count);
  click(`Collapse notes for ${property}: ${value}`);
  expect(document.querySelector(`[aria-label="Expand notes for ${property}: ${value}"]`)).not.toBeNull();
  click(`Expand notes for ${property}: ${value}`);
  expect(document.querySelector(`[aria-label="Collapse notes for ${property}: ${value}"]`)).not.toBeNull();
  click('Collapse all properties');click(`Expand ${property}`);
  expect(document.querySelectorAll('.pv-values')).toHaveLength(1);
  click('Expand all properties');expect(document.querySelectorAll('.pv-values')).toHaveLength(count);
  expect(input.value).toBe(inline?'Inline':'Projects/');
});
it.each([false,true])('allows individual arrows within Value filters, with and without search (inline=%s)', inline => {
  if(inline) enableInlineView();
  click('Expand status');filterValue(`Show notes with status: ${inline?'inline only':'Done'} (1)`);
  const property=inline?'author':'tags';
  click(`Expand ${property}`);click(`Collapse ${property}`);click(`Expand ${property}`);
  click('Toggle search');const input=document.querySelector<HTMLInputElement>('[aria-label="Filter properties and values"]')!;
  input.value=property;input.dispatchEvent(new Event('input'));
  click('Collapse all properties');click(`Expand ${property}`);
  expect(document.querySelectorAll('.pv-values')).toHaveLength(1);
  click(`Collapse ${property}`);expect(document.querySelectorAll('.pv-values')).toHaveLength(0);
  expect(input.value).toBe(property);
  expect(document.querySelector('.pv-summary')!.textContent).toContain('1 matching note');
});


it.each([false,true])('updates Value filter note lists with search in either action order (inline=%s)', inline => {
  if(inline) enableInlineView();
  const index=inline?plugin.inline.index:plugin.index;
  index.update('Projects/Alpha.md',{status:'active',author:'AJ',topic:'design'});
  index.update('Archive/Beta.md',{status:'active',author:'Lee',topic:'writing'});
  view.render();
  const search = (query: string) => {
    const input=document.querySelector<HTMLInputElement>('[aria-label="Filter properties and values"]')!;
    input.value=query;input.dispatchEvent(new Event('input'));
  };
  const noteNames = () => [...document.querySelectorAll('.pv-filter-note')].map(note=>note.textContent);
  click('Expand status');filterValue('Show notes with status: active (2)');click('Show 2 filtered notes');
  expect(noteNames()).toHaveLength(2);
  click('Toggle search');search('Projects/');
  expect(noteNames()).toHaveLength(1);expect(noteNames()[0]).toContain('Alpha');
  expect(document.querySelector('.pv-summary')!.textContent).toContain('1 matching note');
  click('Collapse all properties');expect(noteNames()).toHaveLength(1);
  search('Archive/');expect(noteNames()[0]).toContain('Beta');
  search('not-found');expect(noteNames()).toHaveLength(0);
  search('');expect(noteNames()).toHaveLength(2);
  click('Clear property filter');search('Projects/');
  filterValue('Show notes with status: active (1)');click('Show 1 filtered note');
  expect(noteNames()).toHaveLength(1);expect(noteNames()[0]).toContain('Alpha');
  index.update('Projects/Gamma.md',{status:'active',author:'AJ',topic:'design'});view.render();
  expect(noteNames()).toHaveLength(2);
  index.remove('Projects/Alpha.md');view.render();expect(noteNames()).toHaveLength(1);
});
it('uses property/value/note search modes for distinct matching filter notes without narrowing edit scope', () => {
  plugin.index.update('Projects/Alpha.md',{status:'active',author:'AJ',topic:'design'});
  plugin.index.update('Archive/Beta.md',{status:'active',author:'Lee',rating:4});view.render();
  click('Expand status');filterValue('Show notes with status: active (2)');click('Show 2 filtered notes');click('Toggle search');
  const input=document.querySelector<HTMLInputElement>('[aria-label="Filter properties and values"]')!;
  let previous='Search everything';
  for(const [mode,query,name] of [['Property names','topic','Alpha'],['Values','Lee','Beta'],['Note names / paths','Archive/','Beta'],['Search everything','AJ','Alpha']]) {
    click(`Search in: ${previous}`);(Menu as any).items.find((item:any)=>item.title===mode).run();previous=mode;
    input.value=query;input.dispatchEvent(new Event('input'));
    const notes=[...document.querySelectorAll('.pv-filter-note')];expect(notes).toHaveLength(1);expect(notes[0].textContent).toContain(name);
    expect((view as any).filterPaths().size).toBe(2);
  }
});


it.each([false,true])('counts distinct search-matching notes per property and value (inline=%s)', inline => {
  if(inline) enableInlineView();
  const index=inline?plugin.inline.index:plugin.index;
  index.update('Projects/Count A.md',{category:['design','design systems'],status:'counted'});
  index.update('Archive/Count B.md',{category:['design','writing'],status:'counted'});
  index.update('Archive/Count C.md',{category:['writing'],status:'counted'});view.render();
  click('Toggle search');
  const input=document.querySelector<HTMLInputElement>('[aria-label="Filter properties and values"]')!;
  let previous='Search everything';
  for(const [mode,query,propertyCount,value,valueCount] of [
    ['Values','design',2,'design',2],
    ['Search everything','design',2,'design systems',1],
    ['Note names / paths','Projects/Count',1,'design',1],
    ['Search everything','Projects/Count',1,'design',1],
    ['Property names','category',3,'writing',2]
  ] as const) {
    click(`Search in: ${previous}`);(Menu as any).items.find((item:any)=>item.title===mode).run();previous=mode;
    input.value=query;input.dispatchEvent(new Event('input'));
    expect(document.querySelector(`[aria-label="Toggle category (${propertyCount})"] .pv-count`)!.textContent).toBe(String(propertyCount));
    expect(document.querySelector(`[aria-label="Show notes with category: ${value} (${valueCount})"] .pv-count`)!.textContent).toBe(String(valueCount));
    click('Collapse all properties');expect(document.querySelector(`[aria-label="Toggle category (${propertyCount})"]`)).not.toBeNull();
  }
  input.value='';input.dispatchEvent(new Event('input'));click('Expand category');
  expect(document.querySelector('[aria-label="Toggle category (3)"]')).not.toBeNull();
  filterValue('Show notes with category: design (2)');
  click(`Search in: ${previous}`);(Menu as any).items.find((item:any)=>item.title==='Note names / paths').run();
  input.value='Projects/Count';input.dispatchEvent(new Event('input'));
  expect(document.querySelector('[aria-label="Toggle status (1)"]')).not.toBeNull();
  expect(document.querySelector('[aria-label="Show notes with status: counted (1)"]')).not.toBeNull();
  expect(index.properties.get('category').paths.size).toBe(3);
  expect((view as any).filterPaths().size).toBe(2);
});


it.each([
  [false,false,'Note names / paths'], [true,false,'Note names / paths'],
  [false,true,'Search everything'], [true,true,'Search everything']
])('expands progressively after collapsing a note search (inline=%s, filtered=%s, mode=%s)', (inline, filtered, mode) => {
  if(inline) enableInlineView();
  if(filtered) {click('Expand status');filterValue(`Show notes with status: ${inline?'inline only':'Done'} (1)`);}
  click('Toggle search');click('Search in: Search everything');
  (Menu as any).items.find((item:any)=>item.title===mode).run();
  const input=document.querySelector<HTMLInputElement>('[aria-label="Filter properties and values"]')!;
  input.value=inline?'Inline':'Projects/';input.dispatchEvent(new Event('input'));
  const property=inline?'author':filtered?'tags':'status';
  const value=inline?'AJ':filtered?'work':'Done';
  expect(document.querySelectorAll('.pv-file').length).toBeGreaterThan(0);
  // An explicitly opened branch must also be reset by Collapse all.
  click(`Collapse notes for ${property}: ${value}`);click(`Expand notes for ${property}: ${value}`);
  click('Collapse all properties');click(`Expand ${property}`);
  expect(document.querySelectorAll('.pv-values')).toHaveLength(1);
  expect(document.querySelectorAll('.pv-file')).toHaveLength(0);
  view.render();expect(document.querySelectorAll('.pv-file')).toHaveLength(0);
  click(`Expand notes for ${property}: ${value}`);
  expect(document.querySelectorAll('.pv-file')).toHaveLength(1);
  if (document.querySelector('[aria-label="Expand all properties"]')) click('Expand all properties');
  click('Collapse all properties');click('Expand all properties');
  expect(document.querySelectorAll('.pv-file')).toHaveLength(0);
  input.value=inline?'Inline.md':'Projects/One';input.dispatchEvent(new Event('input'));
  expect(document.querySelectorAll('.pv-file').length).toBeGreaterThan(0);
});

it('disables and restores browser tooltips while preserving accessible controls', () => {
  const picker=document.querySelector<HTMLButtonElement>('[aria-label="Property view"]')!;
  expect(picker.title).toContain('All properties');
  plugin.prefs.showTooltips=false;view.render();
  expect(document.querySelectorAll('.pv-view [title]')).toHaveLength(0);
  expect(picker.getAttribute('aria-label')).toBe('Property view');
  expect(picker.getAttribute('data-tooltip-classes')).toContain('pv-tooltip-disabled');
  click('Choose properties to show');
  expect(document.querySelectorAll('.pv-scope-panel [title]')).toHaveLength(0);
  click('Expand status');filterValue('Show notes with status: Done (1)');click('Show 1 filtered note');
  expect(document.querySelector('.pv-filter-note')!.hasAttribute('title')).toBe(false);
  expect(document.querySelector('.pv-filter-note')!.getAttribute('aria-label')).toContain('One');
  click('Property view');
  expect(document.querySelector('.pv-view-menu')!.getAttribute('data-tooltip-classes')).toContain('pv-tooltip-disabled');
  click('Property view');
  plugin.prefs.showTooltips=true;view.render();
  expect(picker.title).toContain('All properties');
  expect(picker.hasAttribute('data-tooltip-classes')).toBe(false);
  expect(document.querySelector('.pv-filter-note')!.getAttribute('title')).toBe('Projects/One.md');
});

it('inherits All properties pins but isolates pin/unpin overrides in saved views', () => {
  plugin.prefs.profiles=[{id:'books',name:'Books',keys:['status','tags']},{id:'work',name:'Work',keys:['status','tags']}];view.render();
  const pin = (property: string, action: string) => {
    const row=[...document.querySelectorAll<HTMLElement>('.pv-property-row .pv-node')].find(row=>row.querySelector('.pv-label')!.textContent===property)!;
    row.dispatchEvent(new MouseEvent('contextmenu'));
    (Menu as any).items.find((item:any)=>item.title===action).run();
  };
  const pinned = () => [...document.querySelectorAll('.pv-property-row .pv-node')].filter(row=>row.querySelector('.pv-pin')).map(row=>row.querySelector('.pv-label')!.textContent);
  pin('tags','Pin property');expect(plugin.prefs.pinned).toEqual(['tags']);
  chooseView('profile:books');expect(pinned()).toEqual(['tags']);
  pin('status','Pin property');pin('tags','Unpin property');expect(pinned()).toEqual(['status']);
  expect(plugin.prefs.pinned).toEqual(['tags']);
  chooseView('profile:work');expect(pinned()).toEqual(['tags']);
  chooseView('all');expect(pinned()).toEqual(['tags']);
  pin('status','Pin property');chooseView('profile:work');expect(pinned()).toEqual(['status','tags']);
  chooseView('profile:books');expect(pinned()).toEqual(['status']);
  click('Choose properties to show');nameProfile('Reading');click('Rename active profile');
  expect(pinned()).toEqual(['status']);
  expect(plugin.prefs.profiles[0].pinOverrides).toEqual({status:true,tags:false});
});
it('keeps custom-selection pins local and carries them into a new saved view', () => {
  click('Choose properties to show');click('Clear property selection');click('Include status');
  document.querySelector('[aria-label="Toggle status (2)"]')!.dispatchEvent(new MouseEvent('contextmenu'));
  (Menu as any).items.find((item:any)=>item.title==='Pin property').run();
  expect(plugin.prefs.pinned).toEqual([]);expect(plugin.prefs.customPinOverrides).toEqual({status:true});
  nameProfile('Tasks');click('Save selection as new profile');expect(plugin.prefs.profiles[0].pinOverrides).toEqual({status:true});
  chooseView('all');expect(document.querySelector('.pv-pin')).toBeNull();
});

it('routes inline edits and search to inline handlers and keeps pins/hiding separate', async () => {
  plugin.editInline=vi.fn();enableInlineView();
  const property=plugin.inline.index.properties.get('author');
  expect((view as any).queryFor(property,property)).toBe('line:("author" "::")');
  const menu=()=>document.querySelector('[aria-label="Toggle author (1)"]')!.dispatchEvent(new MouseEvent('contextmenu'));
  menu();(Menu as any).items.find((item:any)=>item.title==='Rename property…').run();expect(plugin.editInline).toHaveBeenCalledWith(property,'rename-property',undefined,expect.objectContaining({label:expect.any(String)}));
  menu();(Menu as any).items.find((item:any)=>item.title==='Pin property').run();expect(plugin.prefs.inlineViews.pinned).toEqual(['author']);expect(plugin.prefs.pinned).toEqual([]);
  menu();(Menu as any).items.find((item:any)=>item.title==='Hide property').run();expect(plugin.prefs.inlineViews.hidden).toContain('author');expect(plugin.prefs.hidden).toBe('');
  expect(document.querySelector('[aria-label="Toggle author (1)"]')).toBeNull();
});

it('scopes inline conversion to Value and folder filters while tree search stays display-only', () => {
  enableInlineView();plugin.convertInline=vi.fn();
  plugin.inline.index.update('Books/A.md',{author:['AJ'],status:['active']});
  plugin.inline.index.update('Books/B.md',{author:['AJ'],status:['closed']});
  plugin.inline.index.update('Other/C.md',{author:['AJ'],status:['active']});
  (view as any).updateCondition(0,{operator:'is',property:'status',value:JSON.stringify(['string','active']),propertyLabel:'status',label:'active'});
  // Inline text IDs use the same typed identity as the index.
  const status=plugin.inline.index.properties.get('status')!;
  (view as any).filter.conditions[0].value=[...status.values.values()].find((v:any)=>v.label==='active')!.id;
  (view as any).setFolders(['Books']);
  (view as any).searchScope='note';(view as any).query='unmatched';view.render();
  const property=(view as any).activeIndex().properties.get('author');
  (view as any).showMenu(new MouseEvent('contextmenu'),property,property);
  (Menu as any).items.find((item:any)=>item.title==='Convert to YAML property…').run();
  expect(plugin.convertInline).toHaveBeenCalledWith(property,['Books/A.md'], expect.objectContaining({label:expect.any(String)}));
});

function setFolders(folders:string[]) { (view as any).setFolders(folders); }
it('filters the tree and counts and provides removable folder chips and Clear',()=>{
 setFolders(['Projects']);expect(document.querySelector('[aria-label="Toggle status (1)"]')).not.toBeNull();
 expect(document.querySelector('.pv-summary')!.textContent).toBe('2 properties · 1 matching note');
 click('Expand status');expect(document.querySelector('.pv-tree')!.textContent).not.toContain('Pending');
 click('Choose properties to show');expect(document.querySelector('.pv-folder-row')!.textContent).toContain('Projects');
 nameProfile('Keep this name');click('Clear folder filter');expect(plugin.prefs.folders).toEqual([]);expect(document.querySelector<HTMLInputElement>('[aria-label="Profile name"]')!.value).toBe('Keep this name');
 expect(document.querySelector('[aria-label="Toggle status (2)"]')).not.toBeNull();expect(document.querySelector('.pv-folder-bar')).toBeNull();
});
it('uses the fuzzy folder chooser, absorbs descendants and preserves the view-name input',()=>{
 plugin.prefs.excludedFolders='Templates';click('Choose properties to show');nameProfile('Books');click('Add folder filter');
 let modal=(globalThis as any).folderSuggester;expect(modal.getItems()).toEqual(['Books','Books/Sub','Other','Projects']);modal.onChooseItem('Books/Sub');
 click('Add folder filter');modal=(globalThis as any).folderSuggester;expect(modal.getItems()).toContain('Books');expect(modal.getItems()).not.toContain('Books/Sub');modal.onChooseItem('Books');expect(plugin.prefs.folders).toEqual(['Books']);
 expect(document.querySelector<HTMLInputElement>('[aria-label="Profile name"]')!.value).toBe('Books');
});
it('allows all-properties folder views and compares saved folders without using scoped keys',()=>{
 plugin.index.update('Other/A.md',{onlyOutside:'value'});setFolders(['Projects']);click('Choose properties to show');nameProfile('Project notes');click('Save selection as new profile');
 const profile=plugin.prefs.profiles[0];expect(profile.folders).toEqual(['Projects']);expect(profile.keys).toContain('onlyoutside');expect(document.querySelector('.pv-profile-select')!.textContent).not.toContain('modified');
 setFolders(['Projects','Other']);expect(document.querySelector('.pv-profile-select')!.textContent).toContain('modified');click('Update active profile selection');expect(profile.folders).toEqual(['Other','Projects']);
 setFolders(['Projects','Other']);expect(document.querySelector('.pv-profile-select')!.textContent).not.toContain('modified');
 chooseView('all');expect(plugin.prefs.folders).toEqual([]);chooseView(`profile:${profile.id}`);expect(plugin.prefs.folders).toEqual(['Other','Projects']);
});
it('clears folders when applying legacy or built-in views and retains them when deleting a saved view',()=>{
 plugin.prefs.profiles=[{id:'old',name:'Old',keys:['status']}];setFolders(['Projects']);chooseView('profile:old');expect(plugin.prefs.folders).toEqual([]);
 setFolders(['Projects']);click('Choose properties to show');click('Delete active profile');expect(plugin.prefs.folders).toEqual(['Projects']);expect(plugin.prefs.activeProfile).toBeNull();
 chooseView('all');expect(plugin.prefs.folders).toEqual([]);
});
it('intersects folder and Value filters, with independent clear actions',()=>{
 plugin.index.update('Other/Done.md',{status:'Done',tags:'other'});setFolders(['Projects']);click('Expand status');filterValue('Show notes with status: Done (1)');
 expect((view as any).filterPaths()).toEqual(new Set(['Projects/One.md']));expect(document.querySelector('.pv-summary')!.textContent).toContain('1 matching note');
 click('Choose properties to show');click('Clear folder filter');expect((view as any).filterPaths()).toEqual(new Set(['Projects/One.md','Other/Done.md']));
 setFolders(['Projects']);click('Clear property filter');expect(plugin.prefs.folders).toEqual(['Projects']);expect((view as any).activeIndex().properties.has('status')).toBe(true);
});
it('keeps stale or excluded folder chips and shows the empty-scope message',()=>{
 setFolders(['Missing']);click('Choose properties to show');expect(document.querySelector('.pv-folder-chip.is-unavailable')!.textContent).toContain('Missing');expect(document.querySelector('.pv-empty strong')!.textContent).toBe('No notes in the selected folders.');
 setFolders(['Projects']);plugin.prefs.excludedFolders='Projects';view.render();expect(plugin.prefs.folders).toEqual(['Projects']);expect(document.querySelector('.pv-folder-chip.is-unavailable')).not.toBeNull();expect(document.querySelector('.pv-empty strong')!.textContent).toBe('No notes in the selected folders.');
});
it('keeps YAML and Inline folder selections and saved views independent',()=>{
 setFolders(['Projects']);enableInlineView();plugin.inline.index.update('Books/A.md',{author:'AJ'});setFolders(['Books']);click('Choose properties to show');nameProfile('Books');click('Save selection as new profile');
 const profile=plugin.prefs.inlineViews.profiles[0];expect(profile.folders).toEqual(['Books']);expect(plugin.prefs.folders).toEqual(['Projects']);
 chooseView('all');expect(plugin.prefs.folders).toEqual([]);expect(plugin.prefs.inlineViews.folders).toEqual(['Books']);
 chooseView(`inline:profile:${profile.id}`);expect((view as any).filterPaths()).toEqual(new Set(['Books/A.md']));chooseView('inline');expect(plugin.prefs.inlineViews.folders).toEqual([]);
});
it('passes folder-scoped nodes to copy and edit menus while leaving native Search vault-wide',async()=>{
 setFolders(['Projects']);plugin.renameProperty=vi.fn();plugin.deleteProperty=vi.fn();plugin.editValue=vi.fn();const copy=vi.spyOn(view as any,'copy').mockResolvedValue(undefined);
 const property=(view as any).activeIndex().properties.get('status');(view as any).showMenu(new MouseEvent('contextmenu'),property,property);
 (Menu as any).items.find((i:any)=>i.title==='Copy matching note links').run();expect(copy).toHaveBeenCalledWith('[[Projects/One]]');
 (Menu as any).items.find((i:any)=>i.title==='Rename property…').run();expect([...plugin.renameProperty.mock.calls[0][0].paths]).toEqual(['Projects/One.md']);
 (Menu as any).items.find((i:any)=>i.title==='Delete property…').run();expect([...plugin.deleteProperty.mock.calls[0][0].paths]).toEqual(['Projects/One.md']);
 const value=[...property.values.values()][0];(view as any).showMenu(new MouseEvent('contextmenu'),property,value);(Menu as any).items.find((i:any)=>i.title==='Rename value…').run();expect([...plugin.editValue.mock.calls[0][1].paths]).toEqual(['Projects/One.md']);
 expect((view as any).queryFor(property,value)).not.toContain('Projects');
 (view as any).query='unmatched';(view as any).searchScope='note';view.render();expect([...((view as any).activeIndex().properties.get('status').paths)]).toEqual(['Projects/One.md']);
});

it('keeps pins local to an all-properties folder selection and resets folder scope on inline fallback',()=>{
 setFolders(['Projects']);const property=(view as any).activeIndex().properties.get('status');(view as any).showMenu(new MouseEvent('contextmenu'),property,property);(Menu as any).items.find((i:any)=>i.title==='Pin property').run();expect(plugin.prefs.pinned).toEqual([]);expect(plugin.prefs.customPinOverrides).toEqual({status:true});
 enableInlineView();plugin.prefs.showInlineProperties=false;view.render();expect(plugin.prefs.folders).toEqual([]);
});


it.each([false,true])('keeps folder paths inside the closed picker for inline=%s',inline=>{
 if(inline){enableInlineView();plugin.inline.index.update('Projects/Inline.md',{status:'active'});}
 setFolders(['Projects']);expect(document.querySelector('.pv-folder-bar')).toBeNull();expect(document.querySelector('.pv-folder-chip')).toBeNull();
 expect(document.querySelector('.pv-summary')!.textContent).toContain('matching note');
 click('Choose properties to show');expect(document.querySelector('.pv-folder-row')!.textContent).toContain('Projects');expect(document.querySelector('[aria-label="Clear folder filter"]')).not.toBeNull();
 click('Choose properties to show');expect((document.querySelector('.pv-scope-panel') as HTMLElement).hidden).toBe(true);expect((view as any).filterPaths().size).toBeGreaterThan(0);
});

it('sorts linked values by resolved basename and expanded notes by filename in both directions',()=>{
 plugin.index=new PropertyIndex();
 plugin.index.update('Z/2026-W9.md',{weekly:'[[Journal/2026-W21|This week]]'});
 plugin.index.update('A/2026-W21.md',{weekly:'[[Journal/2026-W21|This week]]'});
 plugin.index.update('B/2026-W9.md',{weekly:'[[Journal/2026-W21|This week]]'});
 plugin.index.update('Other.md',{weekly:'[[shortcut]]'});
 (view.app as any).metadataCache={getFirstLinkpathDest:(target:string)=>target==='shortcut'?{basename:'2026-W2'}:null};
 plugin.prefs.expanded=['weekly'];
 for(const value of plugin.index.properties.get('weekly').values.values()) (view as any).expandedValues.add(JSON.stringify(['weekly',value.id]));
 view.render();
 expect([...view.contentEl.querySelectorAll('.pv-value-group .pv-label')].map(el=>el.textContent)).toEqual(['[[shortcut]]','[[Journal/2026-W21|This week]]']);
 const paths=()=>[...view.contentEl.querySelectorAll<HTMLElement>('.pv-file')].map(el=>el.dataset.notePath);
 expect(paths()).toEqual(['Other.md','B/2026-W9.md','Z/2026-W9.md','A/2026-W21.md']);
 plugin.prefs.sort='name-desc';view.render();
 expect(paths()).toEqual(['A/2026-W21.md','Z/2026-W9.md','B/2026-W9.md','Other.md']);
});
it('opens bulk dialogs with only the derived YAML node paths and omits both actions in Inline',()=>{
 plugin.openBulkProperties=vi.fn();plugin.includesPath=()=>true;
 const files=new Map(['Projects/One.md','Two.md'].map(path=>[path,Object.assign(new TFile(),{path,extension:'md'})]));(view.app as any).vault.getAbstractFileByPath=(path:string)=>files.get(path);
 setFolders(['Projects']);const property=(view as any).activeIndex().properties.get('status');(view as any).showMenu(new MouseEvent('contextmenu'),property,property);
 (Menu as any).items.find((i:any)=>i.title==='Add properties to 1 note…').run();expect(plugin.openBulkProperties.mock.calls[0][1](true).paths).toEqual(['Projects/One.md']);
 const value=[...property.values.values()][0];(view as any).showMenu(new MouseEvent('contextmenu'),property,value);(Menu as any).items.find((i:any)=>i.title==='Remove properties from 1 note…').run();expect(plugin.openBulkProperties.mock.calls[1][1](true).paths).toEqual(['Projects/One.md']);
 (view as any).inlineView=true;(view as any).showMenu(new MouseEvent('contextmenu'),property,value);expect((Menu as any).items.some((i:any)=>i.title.startsWith('Add properties')||i.title.startsWith('Remove properties'))).toBe(false);
});

it('limits both property removal options to all 16 path-search matches out of 1045, including collapsed results',()=>{
 plugin.index=new PropertyIndex();const files=new Map<string,TFile>();
 for(let i=0;i<1045;i++){const path=`Calendar/${i<16?'Compass':'Other'}/Note ${i}.md`;plugin.index.update(path,{OMG:'Yes'});files.set(path,Object.assign(new TFile(),{path,extension:'md'}));}
 plugin.deleteProperty=vi.fn();plugin.openBulkProperties=vi.fn();plugin.includesPath=()=>true;
 (view.app as any).vault.getAbstractFileByPath=(path:string)=>files.get(path);
 const property=plugin.index.properties.get('omg'),value=[...property.values.values()][0];const expected=[...files.keys()].filter(path=>path.includes('/Compass/')).sort();
 (view as any).query='calendar/compass';(view as any).searchScope='note';view.render();expect(view.contentEl.querySelector('[aria-label="Toggle OMG (16)"]')).not.toBeNull();
 for(const node of [property,value]){
  (view as any).showMenu(new MouseEvent('contextmenu'),property,node);const items=(Menu as any).items;
  if(node===property){items.find((i:any)=>i.title==='Delete property…').run();expect([...plugin.deleteProperty.mock.calls.at(-1)[0].paths].sort()).toEqual(expected);}
  items.find((i:any)=>i.title==='Remove properties from 16 notes…').run();expect(plugin.openBulkProperties.mock.calls.at(-1)[1](true).paths).toEqual(expected);
 }
 (view as any).searchExpanded=false;view.render();(view as any).showMenu(new MouseEvent('contextmenu'),property,property);(Menu as any).items.find((i:any)=>i.title==='Delete property…').run();expect(plugin.deleteProperty.mock.calls.at(-1)[0].paths.size).toBe(16);
 expect(property.paths.size).toBe(1045);expect(value.paths.size).toBe(1045);
 (view as any).query='';view.render();(view as any).showMenu(new MouseEvent('contextmenu'),property,property);(Menu as any).items.find((i:any)=>i.title==='Delete property…').run();expect(plugin.deleteProperty.mock.calls.at(-1)[0].paths.size).toBe(1045);
});
it('uses row search semantics for removal scopes across property, value, and everything search',()=>{
 const property=plugin.index.properties.get('status');
 (view as any).query='done';(view as any).searchScope='value';expect([...(view as any).searchMatchingPaths(property,property)]).toEqual(['Projects/One.md']);
 (view as any).query='status';(view as any).searchScope='key';expect((view as any).searchMatchingPaths(property,property).size).toBe(2);
 (view as any).query='projects/';(view as any).searchScope='any';expect([...(view as any).searchMatchingPaths(property,property)]).toEqual(['Projects/One.md']);
 (view as any).query='missing';expect((view as any).searchMatchingPaths(property,property).size).toBe(0);
});

import {ValueEditor} from '../src/value-editor';
import {BulkPropertiesService} from '../src/bulk-properties-service';
it.each(['delete','remove'] as const)('writes and undoes only 16 searched notes through the %s property action',async(action)=>{
 plugin.index=new PropertyIndex();const files=new Map<string,TFile>(),disk=new Map<string,string>();
 for(let i=0;i<1045;i++){const path=`Calendar/${i<16?'Compass':'Other'}/Note ${i}.md`;plugin.index.update(path,{OMG:'Yes',other:'keep'});files.set(path,Object.assign(new TFile(),{path,extension:'md'}));disk.set(path,'---\n'+JSON.stringify({OMG:'Yes',other:'keep'})+'\n---\nBody\n');}
 const original=new Map(disk),read=(path:string)=>JSON.parse(disk.get(path)!.split('\n')[1]);
 const process=vi.fn(async(path:string,update:any)=>{const fm=read(path);update(fm);disk.set(path,'---\n'+JSON.stringify(fm)+'\n---\nBody\n');});
 const app:any=view.app;app.vault.getAbstractFileByPath=(path:string)=>files.get(path);app.metadataCache={getFileCache:(file:TFile)=>({frontmatter:read(file.path)})};app.fileManager={processFrontMatter:(file:TFile,update:any)=>process(file.path,update)};
 const editor=new ValueEditor(app);plugin.includesPath=()=>true;plugin.deleteProperty=vi.fn();plugin.openBulkProperties=vi.fn();
 (view as any).query='calendar/compass';(view as any).searchScope='note';const property=(view as any).activeIndex().properties.get('omg');
 (view as any).showMenu(new MouseEvent('contextmenu'),property,property);
 if(action==='delete'){
  (Menu as any).items.find((i:any)=>i.title==='Delete property…').run();const scoped=plugin.deleteProperty.mock.calls[0][0];const plan=editor.previewPropertyDelete(scoped.label,scoped.paths);expect(plan.total).toBe(16);expect((await editor.apply(plan)).updated).toBe(16);
 }else{
  (Menu as any).items.find((i:any)=>i.title==='Remove properties from 16 notes…').run();const scope=plugin.openBulkProperties.mock.calls[0][1](true);const service=new BulkPropertiesService({eligible:path=>files.has(path),frontmatter:read,configuredType:()=>undefined,process},editor);const plan=service.preview(scope.paths,{keys:['OMG']});expect(plan.notes.filter(n=>n.changes.length)).toHaveLength(16);await service.apply(plan);
 }
 expect(process).toHaveBeenCalledTimes(16);for(const [path,text]of disk)if(path.includes('/Compass/'))expect(read(path)).toEqual({other:'keep'});else expect(text).toBe(original.get(path));
 expect((await editor.undo()).restored).toBe(16);for(const [path,text]of disk){expect(read(path)).toEqual({OMG:'Yes',other:'keep'});if(!path.includes('/Compass/'))expect(text).toBe(original.get(path));}expect(process).toHaveBeenCalledTimes(32);
});

it.skipIf(!process.env.PV_SEARCH_BENCH)('benchmarks repeated folder-path searches on a 1045-note fixture',()=>{
 plugin.index=new PropertyIndex();for(let i=0;i<1045;i++){const fm:Record<string,string>={};for(let p=0;p<8;p++)fm[`property${p}`]=`Value ${i}`;plugin.index.update(`Calendar/${i<16?'Compass':'Other'}/Note ${i}.md`,fm);}
 (view as any).query='calendar/compass';(view as any).searchScope='note';const times:number[]=[];for(let i=0;i<5;i++){const start=performance.now();view.render();times.push(performance.now()-start);}times.sort((a,b)=>a-b);console.log(`SEARCH BENCH median=${times[2].toFixed(1)}ms notes=${view.contentEl.querySelectorAll('.pv-file').length}`);expect(view.contentEl.querySelectorAll('.pv-file')).toHaveLength(128);
});
it('coalesces large path-search typing bursts, blocks stale actions, and cancels pending work on close',async()=>{
 vi.useFakeTimers();try{
 plugin.index=new PropertyIndex();for(let i=0;i<1045;i++)plugin.index.update(`Calendar/${i<16?'Compass':'Other'}/${i}.md`,{OMG:'Yes'});
 const render=vi.spyOn(view,'render');const input=document.querySelector<HTMLInputElement>('.pv-filter')!;
 for(const query of ['C','Calendar','Calendar/Compass']){input.value=query;input.dispatchEvent(new Event('input'));}
 expect(render).not.toHaveBeenCalled();expect((view as any).body.inert).toBe(true);expect((view as any).selectionBar.inert).toBe(true);
 await vi.advanceTimersByTimeAsync(80);expect(render).toHaveBeenCalledTimes(1);expect((view as any).body.inert).toBe(false);expect(view.contentEl.querySelectorAll('.pv-file')).toHaveLength(16);
 input.value='Calendar/Other';input.dispatchEvent(new Event('input'));input.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter'}));expect(render).toHaveBeenCalledTimes(2);expect((view as any).body.inert).toBe(false);
 input.value='Calendar/Compass';input.dispatchEvent(new Event('input'));await view.onClose();await vi.advanceTimersByTimeAsync(100);expect(render).toHaveBeenCalledTimes(2);
 }finally{vi.useRealTimers();}
});
it('resolves linked sort keys only for search-matching values and invalidates match caches on updates',()=>{
 plugin.index=new PropertyIndex();for(let i=0;i<1045;i++)plugin.index.update(`Calendar/${i<16?'Compass':'Other'}/${i}.md`,{linked:`[[Target ${i}]]`});
 const resolve=vi.fn(()=>null);(view.app as any).metadataCache={getFirstLinkpathDest:resolve};(view as any).query='calendar/compass';(view as any).searchScope='note';view.render();expect(resolve).toHaveBeenCalledTimes(16);
 plugin.index.update('Calendar/Compass/extra.md',{linked:'[[Extra]]'});resolve.mockClear();view.render();expect(resolve).toHaveBeenCalledTimes(17);expect(view.contentEl.querySelectorAll('.pv-file')).toHaveLength(17);
 (view as any).query='target 100';(view as any).searchScope='value';resolve.mockClear();view.render();expect(resolve).toHaveBeenCalledTimes(11);
});
it('keeps exact counts and deletion scope before offscreen search rows mount, and flushes ranges in DOM order',()=>{
 vi.stubGlobal('IntersectionObserver',class {observe(){} unobserve(){} disconnect(){}});
 try{
  plugin.index=new PropertyIndex();for(let i=0;i<1045;i++)plugin.index.update(`Calendar/${i<16?'Compass':'Other'}/Note ${i}.md`,{OMG:`Value ${i}`});
  (view.app.vault as any).getAbstractFileByPath=(path:string)=>Object.assign(new TFile(),{path,extension:'md'});
  plugin.deleteProperty=vi.fn();plugin.openBulkProperties=vi.fn();plugin.includesPath=()=>true;
  (view as any).query='calendar/compass';(view as any).searchScope='note';view.render();
  expect(view.contentEl.querySelector('[aria-label="Toggle OMG (16)"]')).not.toBeNull();
  expect(view.contentEl.querySelectorAll('.pv-file')).toHaveLength(0);
  const property=plugin.index.properties.get('omg');
  (view as any).showMenu(new MouseEvent('contextmenu'),property,property);
  (Menu as any).items.find((i:any)=>i.title==='Delete property…').run();expect(plugin.deleteProperty.mock.calls[0][0].paths.size).toBe(16);
  (Menu as any).items.find((i:any)=>i.title==='Remove properties from 16 notes…').run();expect(plugin.openBulkProperties.mock.calls[0][1](true).paths).toHaveLength(16);
  const notes=(view as any).orderedRenderedNotes(property);expect(notes).toHaveLength(16);expect(notes[0].path).toBe('Calendar/Compass/Note 0.md');expect(notes[15].path).toBe('Calendar/Compass/Note 15.md');
  (view as any).noteAnchor={property:property.id,row:notes[0].row,context:(view as any).noteSelectionContext()};
  (view as any).selectNoteRange(property,notes[15].row,notes[15].path);expect((view as any).selectedNotes.paths.size).toBe(16);
 }finally{vi.unstubAllGlobals();}
});

function orderFixture() {
 plugin.index=new PropertyIndex();plugin.index.update('One.md',{alpha:'z',beta:'b',gamma:'g',delta:'d'});
 plugin.prefs.sort='manual';view.render();(view as any).beginOrder();
}
function propertyOrder() {return Array.from(view.contentEl.querySelectorAll<HTMLElement>('.pv-tree > .pv-group')).map(row=>row.dataset.pvProperty);}
function grip(key:string) {return view.contentEl.querySelector<HTMLButtonElement>(`[data-pv-focus='["grip","${key}"]']`)!;}
function moveGrip(key:string,code:string) {if(!(view as any).orderSession)(view as any).beginOrder();const button=grip(key);button.focus();button.dispatchEvent(new KeyboardEvent('keydown',{key:code,bubbles:true,cancelable:true}));}
it('selects Manual without seeding or controls and starts editing only on explicit request',()=>{
 orderFixture();(view as any).orderSession=undefined;plugin.prefs.sort='name-desc';view.render();const notices=(Notice as any).messages.length;
 (view as any).openSortMenu();(Menu as any).items.find((item:any)=>item.title==='Manual').run();
 expect(propertyOrder()).toEqual(['alpha','beta','delta','gamma']);expect(plugin.prefs.manualOrder).toBeUndefined();expect(grip('alpha')).toBeNull();expect((view as any).orderActions.hidden).toBe(true);expect((Notice as any).messages).toHaveLength(notices);expect(plugin.prefs.lastAutomaticSort).toBe('name-desc');
 (view as any).openSortMenu();expect((Menu as any).items.find((item:any)=>item.title==='Reset manual order').disabled).toBe(true);(Menu as any).items.find((item:any)=>item.title==='Reorder properties…').run();
 expect(grip('gamma')).not.toBeNull();expect((view as any).orderActions.hidden).toBe(false);moveGrip('gamma','Home');click('Done reordering properties');const saved=[...plugin.prefs.manualOrder];
 (view as any).openSortMenu();(Menu as any).items.find((item:any)=>item.title==='Property name (A to Z)').run();
 (view as any).openSortMenu();(Menu as any).items.find((item:any)=>item.title==='Manual').run();expect(propertyOrder()).toEqual(saved);expect(grip('gamma')).toBeNull();expect((view as any).orderActions.hidden).toBe(true);
 (view as any).openSortMenu();(Menu as any).items.find((item:any)=>item.title==='Reset manual order').run();expect(plugin.prefs.manualOrder).toBeUndefined();expect(propertyOrder()).toEqual(['alpha','beta','delta','gamma']);expect(grip('alpha')).toBeNull();
});
it('moves with grip keyboard and Alt arrows, restores focus and announces the position',()=>{
 orderFixture();moveGrip('gamma','Home');expect(propertyOrder()[0]).toBe('gamma');expect(document.activeElement).toBe(grip('gamma'));expect(view.contentEl.querySelector('.pv-sr-only')?.textContent).toBe('gamma moved to position 1 of 4');
 moveGrip('gamma','ArrowDown');expect(propertyOrder()[1]).toBe('gamma');moveGrip('gamma','End');expect(propertyOrder().at(-1)).toBe('gamma');
 const button=view.contentEl.querySelector<HTMLElement>('.pv-node')!;button.focus();button.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',altKey:true,bubbles:true,cancelable:true}));expect(propertyOrder()).toEqual(['beta','alpha','delta','gamma']);
});
it('keeps pinned groups separate and disables boundary menu moves',()=>{
 orderFixture();plugin.prefs.pinned=['beta','gamma'];view.render();expect(propertyOrder()).toEqual(['beta','gamma','alpha','delta']);
 moveGrip('alpha','Home');expect(propertyOrder()).toEqual(['beta','gamma','alpha','delta']);moveGrip('gamma','Home');expect(propertyOrder()).toEqual(['gamma','beta','alpha','delta']);
 const property=plugin.index.properties.get('gamma');(view as any).showMenu(new MouseEvent('contextmenu'),property,property);const items=(Menu as any).items;
 expect(items.find((item:any)=>item.title==='Move up').disabled).toBe(true);expect(items.find((item:any)=>item.title==='Move to top').disabled).toBe(true);items.find((item:any)=>item.title==='Move to bottom').run();expect(propertyOrder()[1]).toBe('gamma');
 plugin.prefs.sort='name';view.render();(view as any).showMenu(new MouseEvent('contextmenu'),property,property);expect((Menu as any).items.some((item:any)=>item.title==='Move up')).toBe(false);
});
it('uses base, custom, saved and Inline order layers without marking a saved view modified',()=>{
 orderFixture();plugin.prefs.manualOrder=['gamma','beta','alpha','delta'];plugin.prefs.scope=['alpha','beta','gamma'];view.render();moveGrip('alpha','Home');expect(plugin.prefs.customOrder[0]).toBe('alpha');expect(plugin.prefs.manualOrder[0]).toBe('gamma');
 plugin.prefs.profiles=[{id:'saved',name:'Saved',keys:['alpha','beta','gamma']}];plugin.prefs.activeProfile='saved';view.render();expect(propertyOrder()).toEqual(['gamma','beta','alpha']);moveGrip('alpha','Home');expect(plugin.prefs.profiles[0].order[0]).toBe('alpha');expect(view.contentEl.textContent).not.toContain('(modified)');
 (view as any).openSortMenu();(Menu as any).items.find((i:any)=>i.title==='Reset manual order').run();expect(plugin.prefs.profiles[0].order).toBeUndefined();expect(propertyOrder()).toEqual(['gamma','beta','alpha']);
 plugin.prefs.showInlineProperties=true;plugin.inline={index:new PropertyIndex(),pending:0,failures:new Set()};plugin.inline.index.update('Inline.md',{alpha:'a',beta:'b'});(view as any).inlineView=true;view.render();moveGrip('beta','Home');expect(plugin.prefs.inlineViews.manualOrder).toEqual(['beta','alpha']);expect(plugin.prefs.manualOrder[0]).toBe('gamma');
 const inlineProperty=plugin.inline.index.properties.get('beta');(view as any).showMenu(new MouseEvent('contextmenu'),inlineProperty,inlineProperty);expect((Menu as any).items.some((i:any)=>i.title==='Move down')).toBe(true);
});
it('copies order when saving or deleting a view and keeps Update independent',()=>{
 orderFixture();plugin.prefs.scope=['alpha','beta','gamma'];view.render();moveGrip('gamma','Home');const stored=[...plugin.prefs.customOrder];
 (view as any).renderScope();(view as any).profileName.value='Ordered';(view as any).manageProfile('new');expect(plugin.prefs.profiles[0].order).toEqual(stored);expect(plugin.prefs.profiles[0].order).not.toBe(plugin.prefs.customOrder);
 (view as any).manageProfile('update');expect(plugin.prefs.profiles[0].order).toEqual(stored);
 (view as any).manageProfile('delete');expect(plugin.prefs.customOrder).toEqual(stored);expect(plugin.prefs.activeProfile).toBeNull();
});
it('preserves filtered-out keys and prunes only absent source keys on a move',()=>{
 orderFixture();plugin.prefs.manualOrder=['alpha','stale','beta','delta','gamma'];plugin.prefs.hidden='beta';(view as any).query='a';(view as any).searchScope='key';view.render();
 moveGrip('gamma','Home');expect(plugin.prefs.manualOrder).toEqual(['gamma','alpha','beta','delta']);expect(plugin.index.properties.size).toBe(4);
 plugin.prefs.hidden='';(view as any).query='';view.render();expect(propertyOrder()).toEqual(['gamma','alpha','beta','delta']);
});
it('keeps picker order aligned and uses A–Z for values and notes in Manual',()=>{
 orderFixture();plugin.prefs.manualOrder=['gamma','alpha'];plugin.index.update('Folder/Z.md',{alpha:'[[Folder/Beta]]'});plugin.index.update('Other/A.md',{alpha:'[[Folder/Alpha]]'});(view.app as any).metadataCache={getFirstLinkpathDest:()=>null};
 view.render();(view as any).renderScope();expect(Array.from(view.contentEl.querySelectorAll('.pv-scope-choice')).map(e=>e.textContent?.trim()).slice(0,2).join(' ')).toMatch(/gamma.*alpha/);
 click('Expand alpha');const labels=Array.from(view.contentEl.querySelectorAll('.pv-values .pv-label')).map(e=>e.textContent);expect(labels).toEqual(['[[Folder/Alpha]]','[[Folder/Beta]]','z']);
});
it('keeps Value-filter keys and out-of-folder properties in the full stored order',()=>{
 plugin.index=new PropertyIndex();plugin.index.update('Projects/A.md',{status:'active',alpha:'a',beta:'b',gamma:'g'});plugin.index.update('Other/B.md',{status:'closed',outside:'o'});
 plugin.prefs.sort='manual';plugin.prefs.manualOrder=['status','alpha','outside','beta','gamma'];plugin.prefs.folders=['Projects'];
 const status=plugin.index.properties.get('status'),value=[...status.values.values()].find((v:any)=>v.label==='active');
 (view as any).updateCondition(0,{operator:'is',property:status.id,propertyLabel:status.label,value:value.id,label:value.label});
 expect(propertyOrder()).toEqual(['alpha','beta','gamma']);moveGrip('gamma','ArrowUp');
 expect(plugin.prefs.customOrder).toEqual(['status','alpha','outside','gamma','beta']);expect(plugin.prefs.manualOrder).toEqual(['status','alpha','outside','beta','gamma']);
 (view as any).filter=null;plugin.prefs.folders=[];plugin.prefs.scope=['status','alpha','outside','beta','gamma'];view.render();expect(propertyOrder()).toEqual(['status','alpha','outside','gamma','beta']);
});
it('retains individual property and value expansion in searched Manual results after a move',()=>{
 orderFixture();(view as any).query='one.md';(view as any).searchScope='note';view.render();moveGrip('gamma','Home');expect(propertyOrder()[0]).toBe('gamma');
 click('Collapse gamma');expect(grip('gamma')).not.toBeNull();click('Expand gamma');expect(view.contentEl.querySelectorAll('.pv-file')).toHaveLength(4);
});
it('sorts expanded notes naturally by filename in Manual mode',()=>{
 plugin.index=new PropertyIndex();plugin.index.update('Z/Note 2.md',{status:'same'});plugin.index.update('A/Note 10.md',{status:'same'});plugin.prefs.sort='manual';view.render();click('Expand status');click('Show notes with status: same (2)');
 expect(Array.from(view.contentEl.querySelectorAll<HTMLElement>('.pv-file')).map(e=>e.dataset.notePath)).toEqual(['Z/Note 2.md','A/Note 10.md']);
});
it.each(['name','name-desc','count','count-asc'])('Cancel restores %s and rolls back the session order',sort=>{
 orderFixture();plugin.prefs.sort=sort;plugin.prefs.manualOrder=['gamma','beta','alpha','delta'];view.render();const original=[...plugin.prefs.manualOrder],before=propertyOrder();
 (view as any).beginOrder();moveGrip('delta','Home');expect(plugin.prefs.manualOrder).not.toEqual(original);
 click('Cancel property reordering');expect(plugin.prefs.sort).toBe(sort);expect(plugin.prefs.manualOrder).toEqual(original);expect(propertyOrder()).toEqual(before);expect(grip('alpha')).toBeNull();expect((view as any).orderActions.hidden).toBe(true);
});
it('Done keeps Manual without handles and reopening then cancelling preserves the saved order',()=>{
 orderFixture();plugin.prefs.sort='name-desc';view.render();(view as any).beginOrder();moveGrip('gamma','Home');const saved=[...plugin.prefs.manualOrder];
 click('Done reordering properties');expect(plugin.prefs.sort).toBe('manual');expect(plugin.prefs.manualOrder).toEqual(saved);expect(grip('alpha')).toBeNull();expect((view as any).orderActions.hidden).toBe(true);
 (view as any).openSortMenu();(Menu as any).items.find((item:any)=>item.title==='Reorder properties…').run();moveGrip('alpha','End');click('Cancel property reordering');expect(plugin.prefs.sort).toBe('name-desc');expect(plugin.prefs.manualOrder).toEqual(saved);
});
it('Cancel removes first-use seeding and restores inherited saved-view order without touching the base',()=>{
 orderFixture();plugin.prefs.sort='count';plugin.prefs.manualOrder=['gamma','beta','alpha','delta'];plugin.prefs.scope=['alpha','beta','gamma'];plugin.prefs.profiles=[{id:'v',name:'V',keys:['alpha','beta','gamma']}];plugin.prefs.activeProfile='v';view.render();
 (view as any).beginOrder();moveGrip('alpha','End');click('Cancel property reordering');expect(plugin.prefs.profiles[0].order).toBeUndefined();expect(plugin.prefs.manualOrder).toEqual(['gamma','beta','alpha','delta']);expect(plugin.prefs.sort).toBe('count');
});
it('opens persisted Manual ordering without handles and uses the saved automatic sort on Cancel',()=>{
 orderFixture();(view as any).orderSession=undefined;plugin.prefs.lastAutomaticSort='count-asc';view.render();expect(grip('alpha')).toBeNull();
 (view as any).beginOrder();click('Cancel property reordering');expect(plugin.prefs.sort).toBe('count-asc');
});
it('defers background renders during a drag and applies the drop before refreshing',()=>{
 orderFixture();const body=(view as any).body as HTMLElement;
 const rect=(top:number,height:number)=>({top,bottom:top+height,left:0,right:300,width:300,height});
 vi.spyOn(body,'getBoundingClientRect').mockReturnValue(rect(0,300) as DOMRect);
 const rows=Array.from(body.querySelectorAll<HTMLElement>(':scope > .pv-group'));
 for(const [i,row] of rows.entries()){vi.spyOn(row,'getBoundingClientRect').mockReturnValue(rect(i*40,40) as DOMRect);vi.spyOn(row.querySelector('.pv-property-row')!,'getBoundingClientRect').mockReturnValue(rect(i*40,40) as DOMRect);}
 const pointer=(target:EventTarget,type:string,y:number)=>{const event=new MouseEvent(type,{bubbles:true,cancelable:true,clientX:10,clientY:y,button:0});Object.assign(event,{pointerId:1,isPrimary:true,pointerType:'mouse'});target.dispatchEvent(event);};
 const originalGrip=grip('alpha');pointer(originalGrip,'pointerdown',10);pointer(document,'pointermove',145);
 plugin.index.update('New.md',{epsilon:'new'});view.render();view.render();expect(originalGrip.isConnected).toBe(true);
 pointer(document,'pointerup',145);expect(propertyOrder().filter(key=>key!=='epsilon')).toEqual(['beta','delta','gamma','alpha']);expect(propertyOrder()).toContain('epsilon');expect((view as any).orderDragging).toBe(false);expect(document.activeElement).toBe(grip('alpha'));
});
it.each(['pointercancel','close'])('ends a deferred drag on %s without changing the order',async mode=>{
 orderFixture();const initial=propertyOrder(),original=plugin.prefs.manualOrder;
 const event=new MouseEvent('pointerdown',{bubbles:true,button:0});Object.assign(event,{pointerId:1,isPrimary:true,pointerType:'touch'});grip('alpha').dispatchEvent(event);
 view.render();expect((view as any).orderDragging).toBe(true);
 if(mode==='close')await view.onClose();else{const cancel=new MouseEvent('pointercancel',{bubbles:true});Object.assign(cancel,{pointerId:1});document.dispatchEvent(cancel);}
 expect((view as any).orderDragging).toBe(false);expect((view as any).orderRenderPending).toBe(false);expect(plugin.prefs.manualOrder).toEqual(original);expect(propertyOrder()).toEqual(initial);
});
it.each([false,true].flatMap(inline=>['Property name (A to Z)','Property name (Z to A)','Frequency (high to low)','Frequency (low to high)'].map(label=>({inline,label}))))('remembers a profile manual order after $label (inline=$inline)',({inline,label})=>{
 orderFixture();
 if(inline){plugin.prefs.showInlineProperties=true;plugin.inline={index:new PropertyIndex(),pending:0,failures:new Set()};plugin.inline.index.update('Inline.md',{alpha:'a',beta:'b',gamma:'g',delta:'d'});(view as any).inlineView=true;}
 const prefs=(view as any).viewPrefs;prefs.manualOrder=['delta','beta','alpha','gamma'];prefs.profiles=[{id:'remembered',name:'Remembered',keys:['alpha','beta','gamma']}];prefs.scope=['alpha','beta','gamma'];prefs.activeProfile='remembered';view.render();
 moveGrip('gamma','Home');click('Done reordering properties');const saved=[...prefs.profiles[0].order],display=propertyOrder(),base=[...prefs.manualOrder];
 (view as any).openSortMenu();(Menu as any).items.find((item:any)=>item.title===label).run();expect(prefs.profiles[0].order).toEqual(saved);expect(grip('gamma')).toBeNull();
 (view as any).openSortMenu();(Menu as any).items.find((item:any)=>item.title==='Manual').run();expect(propertyOrder()).toEqual(display);expect(grip('gamma')).toBeNull();expect((view as any).orderActions.hidden).toBe(true);expect(prefs.profiles[0].order).toEqual(saved);expect(prefs.manualOrder).toEqual(base);expect(view.contentEl.textContent).not.toContain('(modified)');
});
it('restores inherited manual order without creating a saved-view override or opening controls',()=>{
 orderFixture();plugin.prefs.manualOrder=['gamma','beta','alpha','delta'];plugin.prefs.scope=['alpha','beta','gamma'];plugin.prefs.profiles=[{id:'inherited',name:'Inherited',keys:['alpha','beta','gamma']}];plugin.prefs.activeProfile='inherited';plugin.prefs.sort='count-asc';view.render();
 (view as any).openSortMenu();(Menu as any).items.find((item:any)=>item.title==='Manual').run();expect(propertyOrder()).toEqual(['gamma','beta','alpha']);expect(plugin.prefs.profiles[0].order).toBeUndefined();expect(grip('gamma')).toBeNull();expect((view as any).orderActions.hidden).toBe(true);
 (view as any).openSortMenu();(Menu as any).items.find((item:any)=>item.title==='Reorder properties…').run();moveGrip('alpha','Home');click('Cancel property reordering');expect(plugin.prefs.sort).toBe('count-asc');expect(plugin.prefs.profiles[0].order).toBeUndefined();expect(plugin.prefs.manualOrder).toEqual(['gamma','beta','alpha','delta']);
});
it.each([false,true])('keeps dropdown counts independent of the selected folder-scoped profile (inline=%s)',inline=>{
 const source=new PropertyIndex(),keys=Array.from({length:78},(_,i)=>`key${i}`);
 source.update('Books/A.md',Object.fromEntries(keys.slice(0,16).map(key=>[key,'yes'])));source.update('Other/B.md',Object.fromEntries(keys.slice(16).map(key=>[key,'yes'])));
 if(inline){plugin.prefs.showInlineProperties=true;plugin.inline={index:source,pending:0,failures:new Set()};}else plugin.index=source;
 const prefs=inline?(view as any).inlinePrefs:plugin.prefs;const prefix=inline?'inline:':'';
 prefs.profiles=[{id:'books',name:'Books',keys:keys.slice(0,8),folders:['Books']},{id:'general',name:'General Properties',keys:keys.slice(16,22)},{id:'maps',name:'Maps',keys:keys.slice(0,77)},{id:'dots',name:'Dots',keys:[...keys.slice(0,4),...keys.slice(16,21)]},{id:'daily',name:'Daily Notes',keys:[...keys.slice(0,4),...keys.slice(16,24)]}];view.render();
 const labels=()=>{click('Property view');const result=Array.from(document.querySelectorAll<HTMLElement>('.pv-view-option')).filter(e=>inline?e.dataset.value==='inline'||e.dataset.value?.startsWith('inline:'):!e.dataset.value?.startsWith('inline')).map(e=>e.getAttribute('aria-label'));(view as any).profilePicker.close(false);return result;};
 const expected=[inline?'Inline Properties (78)':'All properties (78)',...['Books (8)','General Properties (6)','Maps (77)','Dots (9)','Daily Notes (12)'].map(label=>inline?'Inline: '+label:label)];
 chooseView(inline?'inline':'all');expect(labels()).toEqual(expected);
 for(const id of ['books','general','maps','dots','daily']){chooseView(`${prefix}profile:${id}`);expect(labels()).toEqual(expected);}
});
it('counts each profile using its own folders while ignoring temporary search and Value filters',()=>{
 plugin.index=new PropertyIndex();plugin.index.update('Books/A.md',{status:'active',author:'AJ',rating:4});plugin.index.update('Other/B.md',{status:'closed',topic:'maps'});
 plugin.prefs.profiles=[{id:'books',name:'Books',keys:['status','author','topic','missing'],folders:['Books']},{id:'other',name:'Other',keys:['status','author','topic'],folders:['Other']}];view.render();
 const labels=()=>{click('Property view');const result=Array.from(document.querySelectorAll('.pv-view-option')).map(e=>e.getAttribute('aria-label'));(view as any).profilePicker.close(false);return result;};
 const expected=['All properties (4)','Books (2)','Other (2)'];expect(labels()).toEqual(expected);chooseView('profile:books');
 const status=plugin.index.properties.get('status'),value=[...status.values.values()].find((v:any)=>v.label==='active');(view as any).updateCondition(0,{operator:'is',property:status.id,propertyLabel:status.label,value:value.id,label:value.label});(view as any).query='author';(view as any).searchScope='key';view.render();expect(labels()).toEqual(expected);
 expect(propertyOrder()).toEqual(['author']);expect(document.querySelector('.pv-summary')?.textContent).toBe('1 property · 1 matching note');
 plugin.prefs.hidden='author';view.render();expect(labels()).toEqual(['All properties (3)','Books (1)','Other (2)']);
 plugin.index.update('Books/New.md',{topic:'added'});view.render();expect(labels()).toEqual(['All properties (3)','Books (2)','Other (2)']);
});
it('keeps modified and custom folder-selection counts local to their dropdown entry',()=>{
 plugin.index=new PropertyIndex();plugin.index.update('Books/A.md',{author:'AJ',rating:4});plugin.index.update('Other/B.md',{topic:'maps'});
 plugin.prefs.profiles=[{id:'books',name:'Books',keys:['author','rating'],folders:['Books']},{id:'other',name:'Other',keys:['topic'],folders:['Other']}];view.render();chooseView('profile:books');plugin.prefs.folders=['Missing'];view.render();
 expect(document.querySelector('[aria-label="Property view"]')?.getAttribute('aria-description')).toBe('Books (modified) (0)');
 plugin.prefs.activeProfile=null;plugin.prefs.scope=null;plugin.prefs.folders=['Other'];view.render();click('Property view');expect(Array.from(document.querySelectorAll('.pv-view-option')).map(e=>e.getAttribute('aria-label'))).toEqual(['All properties (3)','Custom selection (1)','Books (2)','Other (1)']);
});

it.each([false,true])('keeps folder-scoped property choices local when switching profiles (inline=%s)',inline=>{
 if(inline) enableInlineView();
 const index=(view as any).sourceIndex(),prefs=(view as any).viewPrefs;
 index.update('Daily/Daily.md',{'week-note':'yes','year-note':'yes','week-highlight':'yes'});
 index.update('Atlas/Maps/Map.md',{aliases:['Map'],up:'Atlas',down:'Detail',related:'Other'});
 const keys=['week-note','year-note','week-highlight','aliases','up','down','related'];
 prefs.profiles=[{id:'daily-picker',name:'Daily Notes',keys,folders:['Daily']},{id:'maps-picker',name:'Maps',keys,folders:['Atlas/Maps']}];
 view.render();const prefix=inline?'inline:':'';
 chooseView(`${prefix}profile:daily-picker`);click('Choose properties to show');
 expect(document.querySelector('[aria-label="Include week-note"]')).not.toBeNull();
 chooseView(`${prefix}profile:maps-picker`);
 for(const key of ['week-note','year-note','week-highlight'])expect(document.querySelector(`[aria-label="Include ${key}"]`)).toBeNull();
 for(const key of ['aliases','up','down','related'])expect(document.querySelector<HTMLInputElement>(`[aria-label="Include ${key}"]`)?.checked).toBe(true);
 expect(prefs.profiles[1].keys).toEqual(keys);expect(prefs.scope).toEqual(keys);
 expect(document.querySelector('.pv-profile-select')!.textContent).not.toContain('modified');
 setFolders(['Missing']);expect(document.querySelectorAll('.pv-scope-choice')).toHaveLength(0);
 setFolders([]);expect(document.querySelector<HTMLInputElement>('[aria-label="Include week-note"]')?.checked).toBe(true);
});

function pickFilterChoice(label:string, id:string) {
  click(label);
  const modal=(globalThis as any).folderSuggester;
  const item=modal.getItems().find((item:any)=>item.label===id);
  expect(item).toBeDefined();
  modal.onChooseItem(item);
}
function changeOperator(index:number,op:string) {
  const select=document.querySelector<HTMLSelectElement>('[aria-label="Condition '+index+'"]')!;
  select.value=op;select.dispatchEvent(new Event('change'));
}
it.each([false,true])('offers the full value list, supports OR, editing, collapse, manual mode and removal (inline=%s)',inline=>{
  if(inline) enableInlineView();
  const index=new PropertyIndex();
  index.update('A.md',{status:'active',topic:'design'});index.update('B.md',{status:'todo',topic:'work'});
  index.update('C.md',{status:'done',topic:'work'});
  if(inline)plugin.inline.index=index;else plugin.index=index;
  view.render();click('Expand status');filterValue('Show notes with status: active (1)');
  click('Add filter');expect(document.querySelector('.pv-draft .pv-rule-key')!.textContent).toBe('status');pickFilterChoice('Choose filter value','todo');
  expect(document.querySelector('.pv-rule-header.pv-with-modes .pv-match-mode')).not.toBeNull();
  expect(document.querySelector('[aria-label="Match Any (OR)"]')?.getAttribute('aria-pressed')).toBe('true');
  expect(document.querySelector('.pv-filter-toggle')!.textContent).toBe('2 notes');
  click('Toggle filter conditions');expect(document.querySelector<HTMLElement>('.pv-filter-bar')!.hidden).toBe(true);
  expect(document.querySelector<HTMLElement>('.pv-filter-button')!.dataset.filterCount).toBe('2');
  click('Filters');click('Match All (AND)');
  expect(document.querySelector('.pv-filter-toggle')!.textContent).toBe('0 notes');
  changeOperator(2,'is not');expect(document.querySelector('.pv-filter-toggle')!.textContent).toBe('1 note');
  pickFilterChoice('Edit value for status is not todo','done');
  expect(document.querySelector('[aria-label="Match All (AND)"]')?.getAttribute('aria-pressed')).toBe('true');
  click('Remove filter status is active');expect(document.querySelector('.pv-filter-toggle')!.textContent).toBe('2 notes');
  click('Remove filter status is not done');expect(document.querySelector<HTMLElement>('.pv-filter-bar')!.hidden).toBe(true);
});
it('offers missing-key filters from the toolbar and includes notes without frontmatter in the folder',()=>{
  plugin.index.update('Projects/Blank.md');plugin.index.update('Other/Blank.md');setFolders(['Projects']);
  click('Filters');pickFilterChoice('Choose filter property','status');
  changeOperator(1,'does not exist');
  expect(document.querySelector('.pv-rule-value')).toBeNull();
  expect((view as any).filterPaths()).toEqual(new Set(['Projects/Blank.md']));
  click('Show 1 filtered note');expect(document.querySelector('.pv-filter-note')!.textContent).toContain('Blank');
  click('Toggle search');
  const search=document.querySelector<HTMLInputElement>('[aria-label="Filter properties and values"]')!;
  search.value='Blank.md';search.dispatchEvent(new Event('input'));
  expect(document.querySelector('.pv-filter-toggle')!.textContent).toBe('1 note');
  plugin.index.update('Projects/Blank.md',{status:'done'});view.render();
  expect(document.querySelector('.pv-filter-toggle')!.textContent).toBe('0 notes');
});

it('excludes a value through its context menu, requiring the key, and prevents duplicate conditions',()=>{
  plugin.index.update('Missing.md',{tags:['other']});view.render();click('Expand status');
  document.querySelector('[aria-label="Show notes with status: Done (1)"]')!.dispatchEvent(new MouseEvent('contextmenu'));
  (Menu as any).items.find((item:any)=>item.title==='Exclude this value').run();
  expect((view as any).filterPaths()).toEqual(new Set(['Two.md']));
  click('Add filter');changeOperator(2,'is not');pickFilterChoice('Choose filter value','Done');
  expect((Notice as any).messages).toContain('This filter already exists.');
  expect(document.querySelectorAll('.pv-condition-row:not(.pv-draft)')).toHaveLength(1);
});

it('keeps the applied scope during unfinished edits and discards drafts on cancellation or source switch',()=>{
  click('Expand status');filterValue('Show notes with status: Done (1)');
  pickFilterChoice('Edit filter status is Done','tags');
  expect(document.querySelector('.pv-draft small')?.textContent).toContain('status is Done');
  expect((view as any).filterPaths()).toEqual(new Set(['Projects/One.md']));
  click('Cancel filter edit');
  expect(document.querySelector('[aria-label="Edit filter status is Done"]')).not.toBeNull();
  click('Filters');expect(document.querySelector<HTMLElement>('.pv-filter-bar')!.hidden).toBe(true);
  click('Filters');click('Add filter');enableInlineView();
  expect(document.querySelector('.pv-draft')).toBeNull();
  expect(document.querySelector<HTMLElement>('.pv-filter-bar')!.hidden).toBe(true);
});
it('allows editing a unary condition and cancels a blank row with Escape',()=>{
  click('Filters');const bar=document.querySelector<HTMLElement>('.pv-filter-bar')!;
  bar.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
  expect(bar.hidden).toBe(true);
  click('Filters');pickFilterChoice('Choose filter property','tags');changeOperator(1,'exists');
  expect((view as any).filterPaths()).toEqual(new Set(['Projects/One.md']));
  changeOperator(1,'does not exist');expect((view as any).filterPaths()).toEqual(new Set(['Two.md']));
  changeOperator(1,'is');pickFilterChoice('Choose filter value','work');
  expect((view as any).filterPaths()).toEqual(new Set(['Projects/One.md']));
});

function filterInput(text:string) {
  const input = document.querySelector<HTMLInputElement>('input.pv-rule-value')!;
  input.value = text;
  input.dispatchEvent(new Event('input'));
  return input;
}

it('offers numeric bounds and preserves the live filter during invalid or cancelled edits',()=>{
  plugin.index.update('One.md',{rating:4});
  plugin.index.update('Low.md',{rating:0});
  plugin.index.update('Quoted.md',{rating:'9'});
  plugin.typeResolver.configuredTypeFor = (key:string)=>key==='rating'?'number':'text';
  view.render();
  click('Filters');pickFilterChoice('Choose filter property','rating');
  expect(document.querySelector('option[value="contains"]')).toBeNull();
  changeOperator(1,'≥');
  filterInput('3.5').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
  expect((view as any).filterPaths()).toEqual(new Set(['One.md']));
  click('Edit value for rating ≥ 3.5');
  expect(document.querySelector<HTMLInputElement>('input.pv-rule-value')!.value).toBe('3.5');
  for(const invalid of ['','3oops','Infinity','1e999']) {
    filterInput(invalid);
    expect(document.querySelector<HTMLButtonElement>('.pv-rule-apply')!.disabled).toBe(true);
  }
  filterInput('0');
  expect((view as any).filterPaths()).toEqual(new Set(['One.md']));
  click('Cancel filter edit');
  changeOperator(1,'<');
  expect((view as any).filterPaths()).toEqual(new Set(['Low.md']));
  pickFilterChoice('Edit filter rating < 3.5','status');
  expect(document.querySelector<HTMLSelectElement>('[aria-label="Condition 1"]')!.value).toBe('is');
  expect((view as any).filterPaths()).toEqual(new Set(['Low.md']));
});

it.each([false,true])('uses text input independently of exact IDs and YAML numeric configuration (inline=%s)',inline=>{
  if(inline) {
    enableInlineView();
    plugin.typeResolver.configuredTypeFor=()=> 'number';
    plugin.inline.index = new PropertyIndex();
    plugin.inline.index.update('Projects/One.md',{status:'Done'});
    plugin.inline.index.update('Two.md',{status:'Pending'});
    view.render();
  }
  click('Filters');pickFilterChoice('Choose filter property','status');
  pickFilterChoice('Choose filter value','Done');
  expect(document.querySelector('.pv-filter-label option[value="≥"]')).toBeNull();
  changeOperator(1,'contains');
  expect(document.querySelector<HTMLInputElement>('input.pv-rule-value')!.value).toBe('');
  filterInput('END');click('Apply filter value');
  expect((view as any).filterPaths()).toEqual(new Set(['Two.md']));
  changeOperator(1,'does not contain');
  expect((view as any).filterPaths()).toEqual(new Set(['Projects/One.md']));
  changeOperator(1,'is');
  expect(document.querySelector('[aria-label="Choose filter value"]')).toBeTruthy();
});

function setDateControl(label:string,value:string) {
  const field=document.querySelector<HTMLInputElement | HTMLSelectElement>('.pv-date-filter [aria-label="'+label+'"]')!;
  field.value=value;
  field.dispatchEvent(new Event(field.tagName==='SELECT'?'change':'input'));
}
it('edits an inclusive date and time range and cancels a reversed interval',()=>{
  plugin.typeResolver.configuredTypeFor=()=> 'datetime';
  plugin.index.update('A.md',{due:'2024-02-29T17:30:10'});
  plugin.index.update('B.md',{due:'2024-02-29T18:00'});
  view.render();
  click('Filters');pickFilterChoice('Choose filter property','due');changeOperator(1,'is between');
  expect(document.querySelectorAll('.pv-date-filter input[type="datetime-local"]')).toHaveLength(2);
  setDateControl('Start date','2024-02-29T17:00');
  setDateControl('End date','2024-02-29T17:30');
  click('Apply filter value');
  expect((view as any).filterPaths()).toEqual(new Set(['A.md']));
  click('Edit value for due is between 2024-02-29 17:00 – 2024-02-29 17:30');
  setDateControl('End date','2024-02-29T16:00');
  expect(document.querySelector<HTMLButtonElement>('.pv-rule-apply')!.disabled).toBe(true);
  click('Cancel filter edit');
  expect((view as any).filterPaths()).toEqual(new Set(['A.md']));
});
it('refreshes relative dates at local midnight and stops on clear',()=>{
  vi.useFakeTimers();
  try {
    vi.setSystemTime(new Date(2024,11,31,23,59,59));
    plugin.typeResolver.configuredTypeFor=()=> 'date';
    plugin.index.update('A.md',{due:'2024-12-31'});
    plugin.index.update('B.md',{due:'2025-01-01'});
    view.render();
    click('Filters');pickFilterChoice('Choose filter property','due');
    expect(document.querySelector('.pv-date-filter input[type="date"]')).toBeTruthy();
    setDateControl('Filter date choice','Past N days');
    setDateControl('Filter date number of days','1');
    click('Apply filter value');
    expect((view as any).filterPaths()).toEqual(new Set(['A.md']));
    const render=vi.spyOn(view,'render');
    vi.advanceTimersByTime(1000);
    expect(render).toHaveBeenCalled();
    expect((view as any).filterPaths()).toEqual(new Set(['B.md']));
    click('Clear property filter');
    render.mockClear();
    vi.advanceTimersByTime(86400000);
    expect(render).not.toHaveBeenCalled();
  } finally {vi.useRealTimers();}
});

it('starts with just a property picker and keeps typed input when changing comparisons',()=>{
  click('Filters');
  expect(document.querySelector('.pv-draft select')).toBeNull();
  expect(document.querySelector('.pv-draft .pv-rule-value')).toBeNull();
  pickFilterChoice('Choose filter property','status');
  expect(document.querySelector('.pv-draft .pv-rule-key .pv-icon')).toBeTruthy();
  changeOperator(1,'contains');
  filterInput('pend');
  changeOperator(1,'does not contain');
  expect(document.querySelector<HTMLInputElement>('.pv-rule-entry input')!.value).toBe('pend');
  expect((view as any).filterPaths()).toBeNull();
  click('Apply filter value');
  expect((view as any).filterPaths()).toEqual(new Set(['Projects/One.md']));
});

it('keeps dates when switching presets and range comparisons during entry',()=>{
  plugin.typeResolver.configuredTypeFor=()=> 'date';
  plugin.index.update('A.md',{due:'2026-05-07'});
  view.render();click('Filters');pickFilterChoice('Choose filter property','due');
  changeOperator(1,'is between');
  setDateControl('Start date','2026-05-01');
  setDateControl('End date','2026-05-10');
  setDateControl('Start date choice','Today');
  setDateControl('Start date choice','Specific date');
  changeOperator(1,'is after');
  expect(document.querySelector<HTMLInputElement>('[aria-label="Filter date"]')!.value).toBe('2026-05-01');
  changeOperator(1,'is between');
  expect(document.querySelector<HTMLInputElement>('[aria-label="End date"]')!.value).toBe('2026-05-10');
  click('Apply filter value');
  expect((view as any).filterPaths()).toEqual(new Set(['A.md']));
});

it.each([false,true])('saves all keys with filters, reapplies them, and keeps edits temporary until Update (inline=%s)',inline=>{
  if(inline) enableInlineView();
  const index=inline?plugin.inline.index:plugin.index;
  index.update('New.md',{status:'Pending',tags:'work'});
  view.render();
  click('Filters');pickFilterChoice('Choose filter property','status');pickFilterChoice('Choose filter value','Pending');
  click('Choose properties to show');
  const toggle=()=>document.querySelector<HTMLInputElement>('[aria-label="Save filters with view"]')!;
  expect(toggle().checked).toBe(false);
  click('Save filters with view');nameProfile('Waiting');click('Save selection as new profile');
  const prefs=inline?plugin.prefs.inlineViews:plugin.prefs;
  const profile=prefs.profiles[0];
  expect(profile.keys).toContain('status');
  expect(profile.filter.conditions[0].label).toBe('Pending');
  const id=(inline?'inline:':'')+'profile:'+profile.id;
  chooseView(inline?'inline':'all');
  expect((view as any).filterPaths()).toBeNull();
  chooseView(id);
  expect(toggle().checked).toBe(true);
  expect((view as any).filterPaths().has('New.md')).toBe(true);
  click('Filters');
  changeOperator(1,'is not');
  expect(profile.filter.conditions[0].operator).toBe('is');
  expect(document.querySelector('.pv-filter-state')!.textContent).toBe('Temporary');
  chooseView(id);
  expect((view as any).filterPaths().has('New.md')).toBe(true);
  click('Filters');
  changeOperator(1,'is not');
  click('Update active profile selection');
  expect(profile.filter.conditions[0].operator).toBe('is not');
  click('Clear property filter');
  expect(document.querySelector<HTMLInputElement>('[aria-label="Keep saved filters"]')!.checked).toBe(true);
  expect((view as any).filterPaths()).toBeNull();
  chooseView(id);
  expect((view as any).filterPaths().has('New.md')).toBe(false);
  chooseView('all');
  expect((view as any).filterPaths()).toBeNull();
});

it('keeps opt-out profiles plain and supports adding and explicitly removing saved filters',()=>{
  click('Filters');pickFilterChoice('Choose filter property','status');pickFilterChoice('Choose filter value','Done');
  click('Choose properties to show');click('Clear property selection');click('Include tags');
  nameProfile('Tags');click('Save selection as new profile');
  const profile=plugin.prefs.profiles[0];
  expect(profile.filter).toBeUndefined();
  click('Save filters with view');click('Update active profile selection');
  expect(profile.filter.conditions[0].property).toBe('status');
  click('Clear property filter');click('Update active profile selection');
  expect(profile.filter).toBeDefined();
  click('Keep saved filters');click('Update active profile selection');
  expect(profile.filter).toBeUndefined();
  chooseView('profile:'+profile.id);
  expect((view as any).filterPaths()).toBeNull();
});

it('restores compound filters on open and uses live matching paths inside saved folders',async()=>{
  await view.onClose();
  document.body.replaceChildren();
  const filter={mode:'any',manual:true,conditions:[
    {property:'status',propertyLabel:'status',operator:'contains',value:'don',label:'don'},
    {property:'status',propertyLabel:'status',operator:'is',value:'["string","pending"]',label:'Pending'}
  ]};
  plugin.prefs.profiles=[{id:'a',name:'Work',keys:['tags'],folders:['Projects'],filter}];
  plugin.prefs.activeProfile='a';plugin.prefs.scope=['tags'];plugin.prefs.folders=['Projects'];
  view=new PropertiesView({app:view.app} as any,plugin);
  document.body.appendChild(view.contentEl);
  await view.onOpen();
  expect((view as any).filterPaths()).toEqual(new Set(['Projects/One.md']));
  expect(document.querySelector<HTMLElement>('.pv-filter-bar')!.hidden).toBe(true);
  click('Filters');
  expect(document.querySelector('[aria-label="Match Any (OR)"]')?.getAttribute('aria-pressed')).toBe('true');
  plugin.index.update('Projects/New.md',{status:'Pending',tags:'work'});view.render();
  expect((view as any).filterPaths()).toEqual(new Set(['Projects/One.md','Projects/New.md']));
  click('Match All (AND)');
  expect((view as any).filterPaths().size).toBe(0);
  expect(filter.mode).toBe('any');
  chooseView('profile:a');
  expect((view as any).filterPaths().size).toBe(2);
});

it.each([false,true])('keeps temporary conditions per profile and discards unfinished drafts (inline=%s)',inline=>{
  if (inline) enableInlineView();
  const prefs=inline?plugin.prefs.inlineViews:plugin.prefs;
  const prefix=inline?'inline:profile:':'profile:';
  prefs.profiles=[{id:'first',name:'First',keys:['status']},{id:'second',name:'Second',keys:['status']}];
  view.render();
  chooseView(prefix+'first');
  click('Filters');pickFilterChoice('Choose filter property','status');changeOperator(1,'exists');
  click('Add filter');
  view.render();
  expect(document.querySelector('.pv-draft')).toBeTruthy();
  chooseView(prefix+'second');
  expect((view as any).filterPaths()).toBeNull();
  expect(document.querySelector('.pv-draft')).toBeNull();
  expect(document.querySelector<HTMLElement>('.pv-filter-bar')!.hidden).toBe(true);
  expect(document.querySelector('.pv-tree')!.textContent).toContain('status');
  click('Filters');pickFilterChoice('Choose filter property','status');changeOperator(1,'does not exist');
  chooseView(inline?'inline':'all');
  expect((view as any).filterPaths()).toBeNull();
  chooseView(prefix+'first');
  expect((view as any).filter.conditions[0].operator).toBe('exists');
  expect(document.querySelector('.pv-draft')).toBeNull();
  chooseView(prefix+'second');
  expect((view as any).filter.conditions[0].operator).toBe('does not exist');
  expect(prefs.profiles.every((p:any)=>!p.filter)).toBe(true);
});

it('keeps local filters when another pane changes the shared profile or the index refreshes',()=>{
  plugin.prefs.profiles=[{id:'first',name:'First',keys:['status']},{id:'second',name:'Second',keys:['status']}];
  view.render();chooseView('profile:first');
  click('Filters');pickFilterChoice('Choose filter property','status');pickFilterChoice('Choose filter value','Done');
  view.render();
  expect((view as any).filterPaths()).toEqual(new Set(['Projects/One.md']));
  plugin.prefs.activeProfile='second';
  view.render();
  expect((view as any).filterPaths()).toBeNull();
  plugin.prefs.activeProfile='first';
  view.render();
  expect((view as any).filterPaths()).toEqual(new Set(['Projects/One.md']));
});

it('keeps temporary changes and Clear separate from the saved filter until reset or tab close',async()=>{
  const filter={mode:'all',conditions:[{property:'status',propertyLabel:'status',operator:'is',value:'["string","done"]',label:'Done'}]};
  plugin.prefs.profiles=[{id:'a',name:'Work',keys:['tags'],filter}];
  view.render();chooseView('profile:a');
  click('Filters');changeOperator(1,'is not');
  chooseView('all');chooseView('profile:a');
  expect((view as any).filterPaths()).toEqual(new Set(['Two.md']));
  expect(filter.conditions[0].operator).toBe('is');
  click('Clear property filter');
  chooseView('all');chooseView('profile:a');
  expect((view as any).filterPaths()).toBeNull();
  chooseView('profile:a');
  expect((view as any).filterPaths()).toEqual(new Set(['Projects/One.md']));
  click('Filters');changeOperator(1,'is not');chooseView('all');
  await view.onClose();await view.onOpen();
  chooseView('profile:a');
  expect((view as any).filterPaths()).toEqual(new Set(['Projects/One.md']));
});

it('isolates temporary filters in the YAML and Inline built-in views',()=>{
  click('Filters');pickFilterChoice('Choose filter property','status');pickFilterChoice('Choose filter value','Done');
  enableInlineView();
  expect((view as any).filterPaths()).toBeNull();
  click('Filters');pickFilterChoice('Choose filter property','author');pickFilterChoice('Choose filter value','AJ');
  chooseView('all');
  expect((view as any).filterPaths()).toEqual(new Set(['Projects/One.md']));
  chooseView('inline');
  expect((view as any).filterPaths()).toEqual(new Set(['Inline.md']));
});

it.each([[false,false],[false,true],[true,false],[true,true]])('restores filters behind the funnel without clearing matches (inline=%s, mobile=%s)',(inline,mobile)=>{
  document.body.classList.toggle('is-mobile',mobile);
  if(inline) enableInlineView();
  const prefs=inline?plugin.prefs.inlineViews:plugin.prefs;
  const prefix=inline?'inline:profile:':'profile:';
  prefs.profiles=[{id:'work',name:'Work',keys:['status'],filter:{mode:'all',conditions:[
    {property:'status',propertyLabel:'status',operator:'exists'}
  ]}}];
  view.render();chooseView(prefix+'work');
  const bar=document.querySelector<HTMLElement>('.pv-filter-bar')!;
  const funnel=document.querySelector<HTMLButtonElement>('.pv-filter-button')!;
  const notes=document.querySelector<HTMLElement>('.pv-filter-notes')!;
  const paths=(view as any).filterPaths();
  expect(paths.size).toBeGreaterThan(0);
  expect(bar.hidden).toBe(true);
  expect(funnel.dataset.filterCount).toBe('1');
  expect(funnel.getAttribute('aria-expanded')).toBe('false');
  click('Filters');
  expect(bar.hidden).toBe(false);
  expect(funnel.getAttribute('aria-expanded')).toBe('true');
  expect(funnel.dataset.filterCount).toBeUndefined();
  document.querySelector<HTMLButtonElement>('.pv-filter-toggle')!.click();
  expect(notes.hidden).toBe(false);
  click('Toggle filter conditions');
  expect(notes.hidden).toBe(true);
  expect(bar.hidden).toBe(true);
  view.render();
  expect(bar.hidden).toBe(true);
  expect((view as any).filterPaths()).toEqual(paths);
  click('Filters');click('Filters');
  expect(bar.hidden).toBe(true);
  click('Filters');click('Clear property filter');
  expect(funnel.dataset.filterCount).toBeUndefined();
  expect((view as any).filterPaths()).toBeNull();
});

it.each(['date','datetime'])('defaults new %s filters to is on while retaining exact matches',type=>{
  plugin.typeResolver.configuredTypeFor=(key:string)=>key==='journal-date'?type:'text';
  const value=type==='date'?'2026-12-26':'2026-12-26T12:30';
  plugin.index.update('Journal.md',{'journal-date':value,status:'Done'});
  view.render();
  const comparison=(n:number)=>document.querySelector<HTMLSelectElement>('[aria-label="Condition '+n+'"]')!.value;
  click('Filters');pickFilterChoice('Choose filter property','journal-date');
  expect(comparison(1)).toBe('is on');
  expect(document.querySelector('[aria-label="Filter date choice"]')).toBeTruthy();
  changeOperator(1,'is');pickFilterChoice('Choose filter value',value);
  expect(comparison(1)).toBe('is');
  expect((view as any).filterPaths()).toEqual(new Set(['Journal.md']));
  click('Add filter');
  expect(comparison(2)).toBe('is on');
  pickFilterChoice('Choose filter property','status');
  expect(comparison(2)).toBe('is');
  pickFilterChoice('Choose filter property','journal-date');
  expect(comparison(2)).toBe('is on');
});

it('keeps counts in the picker and places the profile before the toolbar actions', () => {
  const header = document.querySelector('.pv-header')!;
  const picker = header.querySelector<HTMLButtonElement>('.pv-profile-select')!;
  expect(picker.textContent).toBe('All properties');
  expect(picker.getAttribute('aria-description')).toBe('All properties (2)');
  expect(header.firstElementChild?.contains(picker)).toBe(true);
  expect(header.lastElementChild?.classList.contains('pv-nav-actions')).toBe(true);
  picker.click();
  expect(document.querySelector('.pv-view-option')?.getAttribute('aria-label')).toBe('All properties (2)');
});

it('tracks the open path across duplicate basenames, rerenders and file changes without replacing rows', () => {
  plugin.index.update('Archive/One.md', {status:'Done'});
  const workspace = (view as any).app.workspace;
  workspace.getActiveFile = () => ({path:'Projects/One.md'});
  view.render();
  click('Expand status'); click('Show notes with status: Done (2)');
  const current = () => document.querySelector<HTMLButtonElement>('.pv-file[aria-current="true"]');
  expect(current()?.dataset.notePath).toBe('Projects/One.md');
  const first = current()!;
  first.focus();
  view.highlightOpenNote('Archive/One.md');
  expect(current()?.dataset.notePath).toBe('Archive/One.md');
  expect(document.activeElement).toBe(first);
  expect(first.hasAttribute('aria-current')).toBe(false);
  view.highlightOpenNote(undefined);
  expect(current()).toBeNull();
  view.render();
  expect(current()?.dataset.notePath).toBe('Projects/One.md');
});

it('highlights literal text in names, values and split paths without injecting markup', () => {
  plugin.index.update('Studio/Design brief.md', {'Design [x]':'<b>Design</b>'});
  click('Toggle search');
  const input = document.querySelector<HTMLInputElement>('.pv-filter')!;
  const search = (q:string) => {input.value=q; input.dispatchEvent(new Event('input')); view.render();};
  search('DESIGN');
  expect(document.querySelector('.pv-property-row mark')?.textContent).toBe('Design');
  expect(document.querySelector('.pv-values .pv-label mark')?.textContent).toBe('Design');
  expect(document.querySelector('.pv-label b')).toBeNull();
  search('studio/design');
  expect(document.querySelector('.pv-note-path mark')?.textContent).toBe('Studio');
  expect(document.querySelector('.pv-note-name mark')?.textContent).toBe('Design');
  search('[x]');
  expect(document.querySelector('.pv-label mark')?.textContent).toBe('[x]');
});
it('clears only the unsuccessful search and keeps the filter and profile', () => {
  click('Expand status'); filterValue('Show notes with status: Done (1)');
  click('Toggle search');
  const input=document.querySelector<HTMLInputElement>('.pv-filter')!;
  input.value='nothing found';input.dispatchEvent(new Event('input'));view.render();
  click('Clear search');
  expect(document.activeElement).toBe(input);
  expect(input.value).toBe('');
  expect((view as any).filterPaths()).toEqual(new Set(['Projects/One.md']));
  expect(document.querySelector('.pv-empty')).toBeNull();
});
it('opens view creation from the picker and leaves the current selection unchanged', () => {
  click('Property view');
  document.querySelector<HTMLButtonElement>('.pv-view-footer button')!.click();
  expect(document.querySelector('.pv-view-menu')).toBeNull();
  expect(document.activeElement).toBe(document.querySelector('.pv-profile-name'));
  expect(plugin.prefs.scope).toBeNull();
});
it('labels the value menu and places the destructive action last', () => {
  click('Expand status');
  document.querySelector('[aria-label="Show notes with status: Done (1)"]')!.dispatchEvent(new MouseEvent('contextmenu'));
  const items=(Menu as any).items;
  expect(items[0]).toMatchObject({title:'status = Done · 1 note', label:true});
  expect(items.at(-1)).toMatchObject({title:'Delete value…',warning:true});
});

it('distinguishes scope of a search-limited deletion from a value edit with hidden matches', () => {
  plugin.index.update('Studio/Extra.md',{status:'Done'});
  plugin.editValue = vi.fn(); plugin.deleteProperty = vi.fn();
  (view as any).searchScope='note'; (view as any).query='projects'; view.render();
  const property=plugin.index.properties.get('status');
  const value=[...property.values.values()].find((v:any)=>v.label==='Done');
  (view as any).showMenu(new MouseEvent('contextmenu'),property,value);
  (Menu as any).items.find((i:any)=>i.title==='Rename value…').run();
  const [,target,,review]=plugin.editValue.mock.calls[0];
  expect(target.paths.size).toBe(2);
  expect(review.visible).toEqual(new Set(['Projects/One.md']));
  (view as any).showMenu(new MouseEvent('contextmenu'),property,property);
  (Menu as any).items.find((i:any)=>i.title==='Delete property…').run();
  const [deletion,scope]=plugin.deleteProperty.mock.calls[0];
  expect(deletion.paths).toEqual(review.visible);
  expect(scope.label).toContain('Search results');
});

function draftClick(label:string) {
  document.querySelector<HTMLButtonElement>('.pv-view-editor [aria-label="' + label + '"]')!.click();
}
function editProjects() {
  const profile = {id:'p',name:'Projects',folders:['Projects'],keys:['status','tags'],order:['status','tags']};
  plugin.prefs.profiles = [profile];
  view.render(); chooseView('profile:p');
  plugin.save.mockClear();
  click('Edit view');
  return profile;
}
it.each([false,true])('isolates draft folders, keys, name and order on Cancel (mobile %s)',mobile => {
  document.body.classList.toggle('is-mobile',mobile);
  editProjects();
  const before = JSON.stringify(plugin.prefs);
  const input = document.querySelector<HTMLInputElement>('.pv-edit-name input')!;
  expect(input.value).toBe('Projects');
  input.value = 'Draft';
  draftClick('None'); draftClick('All');
  expect(input.value).toBe('Draft');
  draftClick('Folders'); draftClick('Remove Projects');
  expect(document.querySelector('.pv-edit-foot')!.textContent).toContain('2 matching notes');
  draftClick('Property order'); draftClick('Manual'); draftClick('Move tags up');
  view.render();
  draftClick('Cancel');
  expect(JSON.stringify(plugin.prefs)).toBe(before);
  expect(plugin.save).not.toHaveBeenCalled();
  expect(document.querySelector('.pv-configuring')).toBeNull();
});
it('previews folder counts, keeps edits local to a profile and restores its manual order',() => {
  plugin.index.update('Books/Sub/A.md',{tags:'x',status:'Done'});
  const profile = editProjects();
  draftClick('Folders');
  draftClick('Include folder Books');
  expect(document.querySelector('.pv-edit-foot')!.textContent).toContain('2 matching notes');
  draftClick('Property order'); draftClick('Manual'); draftClick('Move status down');
  expect(profile.folders).toEqual(['Projects']);
  draftClick('Save changes');
  expect(profile).toMatchObject({manual:true,order:['tags','status'],folders:['Books','Projects']});
  expect(plugin.prefs.sort).toBe('name');
  chooseView('all'); expect((view as any).propertySort).toBe('name');
  chooseView('profile:p'); expect((view as any).propertySort).toBe('manual');
});
it('duplicates a profile without sharing its filters, pins or order',() => {
  const profile = {id:'p',name:'Projects',keys:['tags'],pinOverrides:{tags:true},order:['tags'],
    filter:{mode:'all',conditions:[{property:'status',propertyLabel:'status',operator:'is not empty'}]}};
  plugin.prefs.profiles = [profile,{id:'b',name:'Projects copy',keys:['tags']}];
  view.render(); chooseView('profile:p');
  click('Edit view'); draftClick('Duplicate'); draftClick('Create view');
  const duplicate = plugin.prefs.profiles[2];
  expect(duplicate).toMatchObject({...profile,id:expect.any(String),name:'Projects copy 2'});
  expect(duplicate.id).not.toBe(profile.id);
  expect(duplicate.filter.conditions[0]).not.toBe(profile.filter.conditions[0]);
  expect(duplicate.pinOverrides).not.toBe(profile.pinOverrides);
  expect(duplicate.order).not.toBe(profile.order);
  click('Edit view'); draftClick('Filters'); draftClick('Clear'); draftClick('Save changes');
  expect(duplicate.filter).toBeUndefined();
  expect(profile.filter.conditions).toHaveLength(1);
});
it('rejects an empty selection, a built-in name and an unfinished condition',() => {
  click('New view');
  const input = document.querySelector<HTMLInputElement>('.pv-edit-name input')!;
  input.value = 'All properties'; draftClick('Create view');
  input.value = 'Draft'; draftClick('None'); draftClick('Create view');
  document.querySelector<HTMLInputElement>('.pv-edit-choice input')!.click();
  draftClick('Filters'); draftClick('Add filter'); draftClick('Create view');
  expect(plugin.prefs.profiles).toEqual([]);
  expect((Notice as any).messages).toEqual(['A view with that name already exists.','Please select at least one property.','Finish or cancel the pending filter first.']);
});
it('keeps built-ins first and reorders YAML and inline groups only after Save order',() => {
  enableInlineView();
  const pair = (prefix:string) => ['A','B'].map(id => ({id,name:prefix + id,keys:['status']}));
  plugin.prefs.profiles = pair('Y');
  plugin.prefs.inlineViews.profiles = pair('I');
  view.render(); chooseView('inline:profile:A');
  const manage = () => {
    click('Property view');
    document.querySelector<HTMLButtonElement>('.pv-view-footer button:last-child')!.click();
    draftClick('Move YA down'); draftClick('Move IB up');
  };
  manage(); draftClick('Cancel');
  expect(plugin.prefs.profiles[0].id).toBe('A');
  expect(plugin.prefs.inlineViews.profiles[0].id).toBe('A');
  manage(); draftClick('Save order');
  expect(availableViews()).toEqual(['all','profile:B','profile:A','inline','inline:profile:B','inline:profile:A']);
  expect(plugin.prefs.inlineViews.activeProfile).toBe('A');
});

it('keeps temporary filters private to the active view until explicitly copied', () => {
  editProjects(); draftClick('Cancel');
  click('Expand status'); filterValue('Show notes with status: Done (1)');
  click('Edit view');
  document.querySelector<HTMLInputElement>('.pv-edit-name input')!.value = 'Renamed';
  draftClick('Save changes');
  expect(plugin.prefs.profiles[0].filter).toBeUndefined();
  expect((view as any).filter.conditions[0].label).toBe('Done');
  click('Edit view'); draftClick('Filters'); draftClick('Use current filters');
  draftClick('Save changes');
  expect(plugin.prefs.profiles[0].filter.conditions[0].label).toBe('Done');
});
it('rejects an outdated view order when another pane changes the saved views', () => {
  editProjects(); draftClick('Cancel');
  click('Property view');
  document.querySelector<HTMLButtonElement>('.pv-view-footer button:last-child')!.click();
  plugin.prefs.profiles = [];
  draftClick('Save order');
  expect(plugin.prefs.profiles).toEqual([]);
  expect(plugin.save).not.toHaveBeenCalled();
  expect((Notice as any).messages.at(-1)).toContain('Views changed');
});

function savedStatus(inline = false) {
  if (inline) enableInlineView();
  const prefs = inline ? plugin.prefs.inlineViews : plugin.prefs;
  const filter = {mode:'all',conditions:[{property:'status',propertyLabel:'status',operator:'exists'}]};
  prefs.profiles = [{id:'work',name:'Work',keys:['status',inline?'author':'tags'],filter}];
  view.render(); chooseView(inline?'inline:profile:work':'profile:work'); click('Filters');
  return filter;
}

it.each([false,true])('resets only temporary filters without writing to the profile (inline %s)', inline => {
  const saved = savedStatus(inline);
  if (!inline) setFolders(['Projects']);
  expect(document.querySelector('.pv-filter-state')?.textContent).toBe('Saved');
  changeOperator(1,'is empty');
  expect(document.querySelector('.pv-filter-original')?.textContent).toContain('status exists');
  expect((view as any).filterPaths().size).toBe(0);
  plugin.save.mockClear();
  click('Reset to saved filters');
  expect((view as any).filterPaths().size).toBe(1);
  expect((view as any).filter).toEqual(saved);
  expect((view as any).filter.conditions).not.toBe(saved.conditions);
  expect(document.querySelector('.pv-filter-original')).toBeNull();
  expect(plugin.save).not.toHaveBeenCalled();
  if (!inline) {
    expect(plugin.prefs.folders).toEqual(['Projects']);
    expect(document.querySelector('.pv-profile-select')?.textContent).toContain('(modified)');
  }
  click('Clear property filter');
  expect(document.querySelector<HTMLElement>('.pv-filter-cleared')!.hidden).toBe(false);
  click('Restore saved filters');
  expect((view as any).filter).toEqual(saved);
  expect(document.querySelector<HTMLElement>('.pv-filter-cleared')!.hidden).toBe(true);
});

it('keeps the compact clock, reset and cleared-filter actions inside existing mobile rows', () => {
  document.body.classList.add('is-mobile');
  const saved = savedStatus();
  changeOperator(1,'is empty');
  expect(document.querySelector('.pv-filter-original')).toBeNull();
  click('Review temporary filters');
  expect(document.querySelector('.pv-filter-sheet')?.textContent).toContain('status exists');
  document.querySelector<HTMLButtonElement>('.pv-filter-sheet .mod-cta')!.click();
  expect((view as any).filter).toEqual(saved);
  click('Clear property filter');
  expect(document.querySelector<HTMLElement>('.pv-filter-cleared')!.hidden).toBe(true);
  expect(document.querySelector('.pv-filter-button .pv-filter-clock')).not.toBeNull();
  click('Filters');
  document.querySelector<HTMLButtonElement>('.pv-filter-sheet .mod-cta')!.click();
  expect((view as any).filter).toEqual(saved);
  expect(document.querySelector('.pv-filter-clock')).toBeNull();
});

it('does not restore stale rules from a sheet after changing views', () => {
  document.body.classList.add('is-mobile');
  savedStatus(); click('Clear property filter'); click('Filters');
  chooseView('all');
  document.querySelector<HTMLButtonElement>('.pv-filter-sheet .mod-cta')!.click();
  expect((view as any).filter).toBeNull();
});

it.each([true,false])('shows a relative range on demand and uses no extra mobile row (mobile %s)', mobile => {
  document.body.classList.toggle('is-mobile',mobile);
  plugin.typeResolver.configuredTypeFor=()=> 'date';
  const value=JSON.stringify({withTime:false,start:{preset:'Next N days',value:'7'}});
  (view as any).setFilter({mode:'all',conditions:[{property:'due',propertyLabel:'due',operator:'is on',value,label:'Next 7 days'}]});
  expect(!!document.querySelector('.pv-date-hint')).toBe(!mobile);
  click('Edit value for due is on Next 7 days');
  expect(document.querySelector('.pv-date-filter .pv-date-hint')?.textContent).toContain('Includes today');
  expect(document.querySelector('.pv-filter-reset')).toBeNull();
});

function treeKey(key:string) {
  document.activeElement!.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
  return document.activeElement?.getAttribute('aria-label');
}
it('uses one tab stop per tree row and follows the expanded hierarchy',()=>{
  const status = document.querySelector<HTMLButtonElement>('[aria-label="Toggle status (2)"]')!;
  status.focus();
  expect(treeKey('ArrowRight')).toBe('Toggle status (2)');
  expect(treeKey('ArrowRight')).toBe('Show notes with status: Done (1)');
  treeKey('ArrowRight');
  expect(treeKey('ArrowRight')).toBe('Projects/One.md');
  expect(document.activeElement?.closest('.pv-note-row.pv-keyboard-focus')).not.toBeNull();
  expect(treeKey('ArrowDown')).toBe('Show notes with status: Pending (1)');
  expect(document.querySelectorAll('.pv-keyboard-focus')).toHaveLength(1);
  expect(document.activeElement?.closest('.pv-row.pv-keyboard-focus')).not.toBeNull();
  expect(treeKey('ArrowUp')).toBe('Projects/One.md');
  expect(treeKey('ArrowLeft')).toBe('Show notes with status: Done (1)');
  treeKey('ArrowLeft');
  expect(document.querySelector('.pv-file')).toBeNull();
  expect(treeKey('ArrowLeft')).toBe('Toggle status (2)');
  expect(treeKey('End')).toBe('Toggle tags (1)');
  expect(treeKey('ArrowUp')).toBe('Show notes with status: Pending (1)');
  expect(treeKey('Home')).toBe('Toggle status (2)');
  expect([...document.querySelectorAll<HTMLButtonElement>('.pv-toggle')].every(b=>b.tabIndex===-1)).toBe(true);
  expect(openFile).not.toHaveBeenCalled();
});
it.each([true,false])('selects with Space and opens with Enter without losing the focused note (touch %s)',touch=>{
  document.body.classList.toggle('is-mobile',touch);
  rangeNotes();
  document.querySelector<HTMLButtonElement>('.pv-file')!.focus();
  expect(treeKey(' ')).toBe('A.md');
  expect(document.activeElement?.getAttribute('aria-pressed')).toBe('true');
  expect(document.querySelector<HTMLInputElement>('.pv-checkbox-hit input')!.tabIndex).toBe(-1);
  expect(treeKey('ArrowDown')).toBe('B.md');
  treeKey(' ');
  expect(checkedNotes()).toEqual(['Select A.md for status','Select B.md for status']);
  expect(treeKey('Escape')).toBe('B.md');
  expect(checkedNotes()).toEqual([]);
  treeKey(' ');
  expect(openFile).not.toHaveBeenCalled();
  treeKey('Enter');
  expect(openFile).toHaveBeenCalledOnce();
  expect(checkedNotes()).toEqual([]);
});
it('navigates inline note rows without enabling selected-note editing',()=>{
  enableInlineView();
  click('Expand author');click('Show notes with author: AJ (1)');
  document.querySelector<HTMLButtonElement>('.pv-file')!.focus();
  expect(treeKey('ArrowLeft')).toBe('Show notes with author: AJ (1)');
  expect(treeKey('ArrowDown')).toBe('Inline.md');
  expect(document.activeElement?.hasAttribute('aria-pressed')).toBe(false);
  expect(treeKey('ArrowDown')).toBe('Toggle rating (1)');
});
it('loads pending search children when navigating without mounting the whole tree',()=>{
  vi.stubGlobal('IntersectionObserver',class {observe(){} unobserve(){} disconnect(){}});
  try {
    (view as any).query='projects';(view as any).searchScope='note';view.render();
    document.querySelector<HTMLButtonElement>('.pv-node')!.focus();
    expect(treeKey('ArrowDown')).toBe('Show notes with status: Done (1)');
    expect(treeKey('ArrowDown')).toBe('Projects/One.md');
    expect(document.querySelector('.pv-group[data-pv-property="tags"] .pv-search-pending')).not.toBeNull();
    expect(treeKey('ArrowDown')).toBe('Toggle tags (1)');
  } finally { vi.unstubAllGlobals(); }
});

it('moves focus to the first newly displayed value or note after Show more',()=>{
  plugin.index=new PropertyIndex();
  for(let i=1;i<=101;i++) plugin.index.update('Note '+i+'.md',{topic:'Topic '+i,status:'active'});
  view.render();
  click('Expand topic');
  const values=document.querySelector<HTMLButtonElement>('[aria-label="Show more values"]')!;
  values.focus();values.click();
  expect(document.activeElement?.getAttribute('aria-label')).toBe('Show notes with topic: Topic 101 (1)');
  click('Expand status');click('Show notes with status: active (101)');
  const notes=document.querySelector<HTMLButtonElement>('[aria-label="Show 100 more notes"]')!;
  notes.focus();notes.click();
  expect(document.activeElement?.getAttribute('aria-label')).toBe('Note 101.md');
});

it('shows live mobile note matches before blur even when visibility callbacks are delayed', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('IntersectionObserver', class { observe() {} unobserve() {} disconnect() {} });
  try {
    document.body.classList.add('is-mobile');
    plugin.index = new PropertyIndex();
    for (let i=0; i<520; i++) plugin.index.update('Journal/Entry ' + i + '.md', { topic: 'Item ' + i });
    click('Toggle search');
    const field = document.querySelector<HTMLInputElement>('.pv-search-header input')!;
    const tree = document.querySelector<HTMLElement>('.pv-tree')!;
    const type = async (text:string) => {
      field.value = text;
      field.dispatchEvent(new Event('input'));
      await vi.advanceTimersByTimeAsync(85);
      expect(document.activeElement).toBe(field);
    };
    tree.scrollTop = 400;
    await type('Journal/Entry');
    expect(tree.scrollTop).toBe(0);
    expect(tree.querySelector('.pv-file')).not.toBeNull();
    expect(tree.querySelector('.pv-search-pending')).not.toBeNull();
    await type('Entry 518');
    expect(tree.querySelector('.pv-file')?.getAttribute('aria-label')).toBe('Journal/Entry 518.md');
    click('Finish typing');
    expect(document.activeElement).not.toBe(field);
    expect(field.value).toBe('Entry 518');
    expect(tree.querySelector('.pv-file')).not.toBeNull();
  } finally {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  }
});

it.each(['has-native-chrome', 'is-sidebar-web-view'])('keeps live sidebar input in the web view under %s', marker => {
  const input = document.querySelector<HTMLInputElement>('.pv-search-header input')!;
  expect(input.type).toBe('search');
  document.body.classList.add(marker);
  try {
    click('Toggle search');
    expect(input.type).toBe('text');
    expect(input.getAttribute('role')).toBe('searchbox');
    for (const text of ['Pend', 'Projects/One']) {
      input.value = text;
      input.dispatchEvent(new Event('input'));
      expect(document.activeElement).toBe(input);
      expect(document.querySelector('.pv-tree')!.textContent).toContain(text === 'Pend' ? 'Pending' : 'One');
      expect(document.querySelector('.pv-tree')!.textContent).not.toContain(text === 'Pend' ? 'Done' : 'Pending');
    }
    click('Clear search text');
    expect(input.value).toBe('');
    expect(document.activeElement).toBe(input);
    expect(document.querySelector('.pv-tree')!.textContent).toContain('tags');
    click('Toggle search');
  } finally {
    document.body.classList.remove(marker);
  }
  click('Toggle search');
  expect(input.type).toBe('search');
});

it.each([false, true])('separates the property count, matching notes and view controls (mobile=%s)', mobile => {
  document.body.classList.toggle('is-mobile', mobile);
  const summary = document.querySelector<HTMLElement>('.pv-summary')!;
  const count = summary.querySelector<HTMLButtonElement>('.pv-summary-notes')!;
  const notes = document.querySelector<HTMLElement>('.pv-filter-notes')!;
  const scope = document.querySelector<HTMLElement>('.pv-scope-panel')!;
  expect(count.hidden).toBe(true);
  expect(summary.matches('button')).toBe(false);
  setFolders(['Projects']);
  summary.querySelector('span')!.click();
  expect(scope.hidden).toBe(true);
  expect(notes.hidden).toBe(true);
  expect(count.textContent).toBe('1 matching note');
  expect(count.getAttribute('aria-controls')).toBe(notes.id);
  count.click();
  expect(notes.hidden).toBe(false);
  expect(notes.querySelector<HTMLElement>('.pv-filter-note')!.dataset.path).toBe('Projects/One.md');
  expect(scope.hidden).toBe(true);
  count.click();
  expect(notes.hidden).toBe(true);
  setFolders(['Missing']);
  expect(count.disabled).toBe(true);
  expect(count.textContent).toBe('0 matching notes');
  setFolders([]);
  expect(count.hidden).toBe(true);
  click('Property view');
  document.querySelector<HTMLButtonElement>('.pv-view-choose')!.click();
  expect(scope.hidden).toBe(false);
  click('Close property selection');
  expect(scope.hidden).toBe(true);
  expect(document.activeElement).toBe(document.querySelector('.pv-profile-select'));
});

it.each([false,true])('shares one matching list with collapsed and expanded filters (inline=%s)', inline => {
  if (inline) enableInlineView();
  const index = inline ? plugin.inline.index : plugin.index;
  index.update('Projects/Extra.md', {status:'Done', author:'AJ'});
  view.render();
  (view as any).setFilter({mode:'all',conditions:[{property:'status',propertyLabel:'status',operator:'exists'}]});
  click('Filters');
  const count = document.querySelector<HTMLButtonElement>('.pv-summary-notes')!;
  const bar = document.querySelector<HTMLElement>('.pv-filter-bar')!;
  const toggle = document.querySelector<HTMLButtonElement>('.pv-filter-toggle')!;
  expect(bar.hidden).toBe(true);
  count.click();
  expect(bar.hidden).toBe(true);
  expect(toggle.getAttribute('aria-expanded')).toBe('true');
  expect(document.querySelectorAll('.pv-filter-note')).toHaveLength(inline ? 2 : 3);
  click('Toggle search');
  const input = document.querySelector<HTMLInputElement>('.pv-search-header input')!;
  input.value = 'Extra.md';
  input.dispatchEvent(new Event('input'));
  expect(count.textContent).toBe('1 matching note');
  expect(document.querySelectorAll('.pv-filter-note')).toHaveLength(1);
  click('Filters');
  toggle.click();
  expect(count.getAttribute('aria-expanded')).toBe('false');
  expect(document.querySelector('.pv-filter-note')).toBeNull();
});
