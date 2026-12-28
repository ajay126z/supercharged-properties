import { navigateTree } from './tree-navigation';
import { ViewPanel } from './view-panel';
import { normalizeOrder, sortByOrder, materializeOrder, moveWithinGroup, placeInGroup, type MoveAction } from './manual-order';
import { attachManualOrderDrag } from './manual-order-drag';
import { FilterEditor } from './filter-editor';
import { changeCondition, fromValue, hasRelativeDates, matchingNotes, type Condition, type ValueFilter } from './value-filter';
import { SearchTreeRenderer } from './search-tree-renderer';
import {bulkSettings,validDelimiter,type BulkSettings} from './bulk-properties';
import {resolveSelectionScope,resolveTreeScope,type BulkScope} from './bulk-scope';
import {propertyCatalog,valueSuggestions} from './property-catalog';
import {BulkPropertiesService} from './bulk-properties-service';
import {BulkPropertiesModal} from './bulk-properties-modal';
import {registerBulkMenus} from './explorer-menu';
import { normalizeFolders, sameFolders, folderPaths, folderChoices, intersectPaths } from './folder-filter';
import { InlineConverter } from './inline-conversion';
import { InlineConversionModal } from './inline-conversion-dialog';
import { InlineEditor } from './inline-editor';
import { InlineEditModal } from './inline-dialog';
import { inlineQuery, type InlineEdit } from './inline-edit';
import { applyTooltips } from './tooltips';
import { FuzzySuggestModal, ItemView, Menu, Notice, Plugin, PluginSettingTab, Setting, TFile, WorkspaceLeaf, setIcon } from 'obsidian';
import { fold, natural, PropertyIndex, PropertyNode, ValueNode } from './index';

import { fitVisibleViewport, usesTouchLayout } from './mobile-layout';
import { excludedFolders, isFolderExcluded } from './folder-exclusions';
import { SortOrder, sortOptions, sortOrder, sortNodes, linkedValueSortKey } from './sorting';
import { propertyQuery } from './search';
import { copyFilter } from './saved-filter';
import { loadProfiles, loadPinOverrides, loadViewState, sameKeys, PropertyProfile, PropertyViewState } from './profiles';
import { PropertyTypeResolver, supportsTextSplit, noteEditType } from './property-types';
import { editNotice, type BatchHistory } from './edit-notice';
import type { EditScope } from './edit-review';
import { ValueEditor, type ValueEditPreview, type ValueEditFailure } from './value-editor';
import { PropertyRenameModal } from './property-rename-dialog';
import { PropertyDeleteModal } from './property-delete-dialog';
import { includeRenamedProperty } from './property-rename';
import { ValueEditModal } from './value-dialog';
import { NoteValueModal } from './note-value-dialog';
import { InlineIndex } from './inline-index';
import { ViewPicker, type ViewChoice } from './view-picker';
import { FilterNoteList, noteRows } from './filter-note-list';
import { attachNoteMenu } from './note-menu';
import { isWikilink, type ValueEditMode, type ValueEditRequest } from './value-operations';
import type { PropertyValueKind } from './frontmatter-values';
import { noteEditError, textOnlyList, type ListItem } from './note-value-operations';

// Folder Explorer Count
import { ExplorerCounts, explorerCountsSettingDefinitions } from './explorer-counts/explorer-counts';
import { DEFAULT_EXPLORER_COUNTS, normalizeExplorerCounts, type ExplorerCountsSettings } from './explorer-counts/settings';

const VIEW = 'supercharged-properties';
const searchScopes = [
  ['any', 'Search everything', 'Find properties, values, notes…'],
  ['key', 'Property names', 'Find property names…'],
  ['value', 'Values', 'Find values…'],
  ['note', 'Note names / paths', 'Find note names or paths…']
] as const;
type SearchScope = typeof searchScopes[number][0];
interface Preferences extends BulkSettings { searchScope: SearchScope; lastAutomaticSort?: SortOrder; manualOrder?: string[]; customOrder?: string[]; explorerCounts?: ExplorerCountsSettings; folders?: string[]; customPinOverrides?: Record<string, boolean>; showTooltips: boolean; inlineViews: PropertyViewState; showInlineProperties: boolean; counts: boolean; sort: SortOrder; hidden: string; excludedFolders: string; expanded: string[]; pinned: string[]; scope: string[] | null; profiles: PropertyProfile[]; activeProfile: string | null }

const defaults: Preferences = { ...bulkSettings({}), searchScope: 'any', showTooltips: true, inlineViews: loadViewState(null), showInlineProperties: false, counts: true, sort: 'name', hidden: '', excludedFolders: '', expanded: [], pinned: [], scope: null, profiles: [], activeProfile: null };

export default class SuperchargedPropertiesPlugin extends Plugin {
  index = new PropertyIndex();
  inline!: InlineIndex;
  inlineEditor!: InlineEditor;
  inlineConverter!: InlineConverter;
  prefs: Preferences = { ...defaults, inlineViews: loadViewState(null) };
  typeResolver!: PropertyTypeResolver;
  valueEditor!: ValueEditor;
  explorerCounts!: ExplorerCounts;
  private timer: number | undefined;
  private rebuildTimer: number | undefined;
  private saveQueue: Promise<void> = Promise.resolve();

  private editsClosed = false;
  async onload(): Promise<void> {
    const loaded: unknown = await this.loadData();
    const saved = loaded && typeof loaded === 'object' && !Array.isArray(loaded) ? loaded as Record<string, unknown> : {};
    const profiles = loadProfiles(saved?.profiles);
    this.prefs = {
      ...bulkSettings(saved),
      searchScope: searchScopes.find(([id]) => id === saved.searchScope)?.[0] ?? defaults.searchScope,
      showInlineProperties: saved.showInlineProperties === true,
      showTooltips: saved.showTooltips !== false,
      inlineViews: loadViewState(saved.inlineViews),
      profiles,
      ...(saved.folders !== undefined ? { folders: normalizeFolders(saved.folders) } : {}),
      ...(saved.explorerCounts !== undefined ? { explorerCounts: normalizeExplorerCounts(saved.explorerCounts) } : {}),
      customPinOverrides: loadPinOverrides(saved.customPinOverrides),
      ...(normalizeOrder(saved.manualOrder, fold) ? { manualOrder: normalizeOrder(saved.manualOrder, fold) } : {}),
      ...(normalizeOrder(saved.customOrder, fold) ? { customOrder: normalizeOrder(saved.customOrder, fold) } : {}),
      activeProfile: typeof saved.activeProfile === 'string' && profiles.some(profile => profile.id === saved.activeProfile) ? saved.activeProfile : null,
      scope: Array.isArray(saved?.scope) ? saved.scope.filter((v: unknown) => typeof v === 'string') : null,
      pinned: Array.isArray(saved?.pinned) ? saved.pinned.filter((v: unknown) => typeof v === 'string') : [],
      counts: typeof saved?.counts === 'boolean' ? saved.counts : true,
      sort: sortOrder(saved?.sort),
      ...(saved.lastAutomaticSort !== undefined ? { lastAutomaticSort: sortOrder(saved.lastAutomaticSort) === 'manual' ? 'name' : sortOrder(saved.lastAutomaticSort) } : {}),
      excludedFolders: typeof saved.excludedFolders === 'string' ? saved.excludedFolders : '',
      hidden: typeof saved?.hidden === 'string' ? saved.hidden : '',
      expanded: Array.isArray(saved?.expanded) ? saved.expanded.filter((v: unknown) => typeof v === 'string') : []
    };
    this.inline = new InlineIndex(file => this.app.vault.cachedRead(file), path => this.includesPath(path), () => this.refresh());
    this.inline.setEnabled(this.prefs.showInlineProperties);
    this.typeResolver = new PropertyTypeResolver(this.app);
    await this.typeResolver.load();
    this.valueEditor = new ValueEditor(this.app, path => this.includesPath(path), id => noteEditType({ id }, this.typeResolver));
    this.inlineEditor = new InlineEditor(this.app, path => this.includesPath(path), this.valueEditor);
    this.inlineConverter = new InlineConverter(this.app, this.valueEditor, path => this.includesPath(path));
    this.registerHoverLinkSource(VIEW, { display: 'Supercharged Properties', defaultMod: true });
    this.registerView(VIEW, leaf => new PropertiesView(leaf, this));
    this.addRibbonIcon('list-tree', 'Open Supercharged Properties', () => { void this.open(); });
    this.addCommand({ id: 'open', name: 'Open sidebar', callback: () => { void this.open(); } });
    this.addCommand({ id: 'open-tab', name: 'Open in tab', callback: () => { void this.openTab(); } });
    this.addCommand({ id: 'rebuild', name: 'Refresh property index', callback: () => this.rebuild(true) });
    this.addCommand({
      id: 'undo-value-edit',
      name: 'Undo last property edit',
      checkCallback: checking => {
        if (!this.valueEditor.canUndo()) return false;
        if (!checking) void this.undoValueEdit();
        return true;
      }
    });
    this.addCommand({ id: 'undo-inline-edit', name: 'Undo last inline property edit', checkCallback: checking => {
      if (!this.inlineEditor.canUndo()) return false;
      if (!checking) void this.undoInlineEdit();
      return true;
    } });
    registerBulkMenus(this, (mode, targets) => this.openBulkProperties(mode, recursive => resolveSelectionScope(targets, recursive, path => this.includesPath(path))));
    this.addSettingTab(new PreferencesTab(this));
    this.registerEvent(this.app.workspace.on('file-open', file => {
      for (const leaf of this.app.workspace.getLeavesOfType(VIEW)) {
        if (leaf.view instanceof PropertiesView) leaf.view.highlightOpenNote(file?.path);
      }
    }));
    this.registerEvent(this.app.metadataCache.on('changed', (file, _data, cache) => {
      this.updateIndexedNote(file.path, cache.frontmatter);
      this.inline.update(file, _data);
      this.refresh();
    }));
    this.registerEvent(this.app.metadataCache.on('resolved', () => this.scheduleRebuild()));
    this.registerEvent(this.app.vault.on('create', file => {
      if (file instanceof TFile && file.extension === 'md' && this.includesPath(file.path)) {
        // Metadata may not be available yet; the cache changed event completes indexing.
        this.inline.update(file);
        const cache = this.app.metadataCache.getFileCache(file);
        if (cache) { this.updateIndexedNote(file.path, cache.frontmatter); this.refresh(); }
      }
    }));
    this.registerEvent(this.app.vault.on('modify', file => {
      if (file instanceof TFile) this.inline.update(file);
    }));
    this.registerEvent(this.app.vault.on('delete', file => {
      if (file instanceof TFile) { this.index.remove(file.path); this.inline.remove(file.path); this.refresh(); }
      else this.scheduleRebuild();
    }));
    this.registerEvent(this.app.vault.on('rename', (file, oldPath) => {
      if (file instanceof TFile) {
        this.index.remove(oldPath); this.inline.remove(oldPath); this.inline.update(file);
        if (file.extension === 'md' && this.includesPath(file.path)) this.updateIndexedNote(file.path, this.app.metadataCache.getFileCache(file)?.frontmatter);
        this.refresh();
      } else this.scheduleRebuild();
    }));
    this.register(() => { this.editsClosed = true; this.inline.setEnabled(false, false); window.clearTimeout(this.timer); window.clearTimeout(this.rebuildTimer); });
    this.explorerCounts = new ExplorerCounts(this.app, () => this.explorerCountsSettings(), {
      isExcluded: path => !this.includesPath(path),
      showTooltips: () => this.prefs.showTooltips,
    });
    this.register(() => this.explorerCounts.stop());
    this.addCommand({
      id: 'toggle-folder-counts',
      name: 'Toggle folder counts',
      callback: () => { void this.updateExplorerCounts({ enabled: !this.explorerCountsSettings().enabled }); }
    });
    this.explorerCounts.apply(); // does nothing unless enabled
    this.app.workspace.onLayoutReady(() => this.rebuild());
  }

  includesPath(path: string): boolean {
    return !isFolderExcluded(path, excludedFolders(this.prefs.excludedFolders));
  }

  private updateIndexedNote(path: string, frontmatter?: Record<string, unknown>): void {
    if (this.includesPath(path)) this.index.update(path, frontmatter);
    else this.index.remove(path);
  }

  async setExcludedFolders(value: string): Promise<void> {
    this.prefs.excludedFolders = value;
    this.explorerCounts?.exclusionsChanged();
    this.rebuild();
    await this.save();
  }

  async setShowInlineProperties(enabled: boolean): Promise<void> {
    this.prefs.showInlineProperties = enabled;
    this.inline.setEnabled(enabled);
    if (enabled) this.inline.sync(this.app.vault.getMarkdownFiles());
    await this.save();
  }

  explorerCountsSettings(): ExplorerCountsSettings {
    return this.prefs.explorerCounts ?? DEFAULT_EXPLORER_COUNTS;
  }

  async updateExplorerCounts(patch: Partial<ExplorerCountsSettings>): Promise<void> {
    this.prefs.explorerCounts = { ...this.explorerCountsSettings(), ...patch };
    this.explorerCounts.apply();
    await this.save(); // serialized with other preference updates
  }

  private scheduleRebuild(): void {
    window.clearTimeout(this.rebuildTimer);
    this.rebuildTimer = window.setTimeout(() => this.rebuild(), 150);
  }

  rebuild(forceInline = false): void {
    window.clearTimeout(this.rebuildTimer);
    this.index = new PropertyIndex();
    for (const file of this.app.vault.getMarkdownFiles()) {
      if (this.includesPath(file.path)) this.updateIndexedNote(file.path, this.app.metadataCache.getFileCache(file)?.frontmatter);
    }
    this.inline.sync(this.app.vault.getMarkdownFiles(), forceInline);
    void this.reloadTypes();
  }

  async reloadTypes(): Promise<void> {
    await this.typeResolver.load();
    this.refresh();
  }

  refresh(): void {
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => {
      for (const leaf of this.app.workspace.getLeavesOfType(VIEW)) {
        if (leaf.view instanceof PropertiesView) leaf.view.render();
      }
    }, 100);
  }

  save(): Promise<void> {
    // Snapshot each update and serialize writes so rapid UI actions cannot overwrite newer settings.
    const snapshot: unknown = JSON.parse(JSON.stringify(this.prefs));
    this.saveQueue = this.saveQueue.then(() => this.saveData(snapshot)).catch(() => {
      new Notice('Could not save Supercharged Properties settings. Check vault permissions and available storage.');
    });
    this.refresh();
    return this.saveQueue;
  }

  private undoAction(editor: BatchHistory): () => Promise<void> {
    const revision = editor.revision;
    return async () => {
      if (this.editsClosed || revision !== editor.revision || !editor.canUndo()) {
        throw new Error('Undo is no longer available for this batch.');
      }
      if (editor === this.inlineEditor) await this.undoInlineEdit();
      else await this.undoValueEdit();
    };
  }

  private async undoInlineEdit(): Promise<void> {
    const result = await this.inlineEditor.undo();
    editNotice(this.app, {verb:'Restored', updated:result.updated, skipped:result.skipped, failed:result.failed, details:[]});
    this.rebuild(true);
  }

  async applyValueEdit(preview: ValueEditPreview, verb = 'Updated', conflicts: ValueEditFailure[] = [], matched = 0): Promise<number> {
    const drift: string[] = [];
    const result = await this.valueEditor.apply(preview, drift);
    const details = [
      ...conflicts.map(c => c.path + ': ' + c.message),
      ...drift.map(path => path + ': Changed or no longer eligible since preview.'),
      ...result.failures.map(c => c.path + ': ' + c.message)
    ];
    if (matched) details.unshift(matched + ' already matched.');
    const sample = preview.changes[0];
    const same = sample && preview.changes.every(c => c.before === sample.before && c.after === sample.after && c.key === sample.key);
    const summary = same && result.updated && !sample.targetKey && !sample.remove
      ? sample.key + ' · ' + sample.before + ' → ' + sample.after : undefined;
    editNotice(this.app, {verb, updated:result.updated, skipped:conflicts.length + result.unchanged,
      failed:result.failures.length, details, summary:details[0] ?? summary}, result.updated ? this.undoAction(this.valueEditor) : undefined);
    this.rebuild();
    return result.updated;
  }

  async undoValueEdit(): Promise<void> {
    const result = await this.valueEditor.undo();
    editNotice(this.app, {verb:'Restored', updated:result.restored, skipped:result.skipped, failed:result.failures.length,
      details:result.failures.map(f => f.path + ': ' + f.message)});
    this.rebuild(true);
  }

  openBulkProperties(mode:'add'|'remove', scope:(recursive:boolean)=>BulkScope):void {
    const fileAt=(path:string)=>{const file=this.app.vault.getAbstractFileByPath(path);return file instanceof TFile&&file.extension.toLowerCase()==='md'?file:undefined;};
    const frontmatter=(path:string)=>{const file=fileAt(path);if(!file)return undefined;const cache=this.app.metadataCache.getFileCache(file);return cache?cache.frontmatter??{}:undefined;};
    const configuredType=(key:string)=>this.typeResolver.configuredTypeFor(key);
    const service=new BulkPropertiesService({eligible:path=>!!fileAt(path)&&this.includesPath(path),frontmatter,configuredType,process:async(path,update)=>{const file=fileAt(path);if(!file)throw new Error('Note not found.');await this.app.fileManager.processFrontMatter(file,update);}},this.valueEditor);
    let revision: number | undefined;
    const canUndo = () => !this.editsClosed && revision === this.valueEditor.revision && this.valueEditor.canUndo();
    new BulkPropertiesModal(this.app,{mode,settings:this.prefs,scope,
      catalog:paths=>propertyCatalog(this.index,paths,key=>configuredType(key)?noteEditType({id:fold(key)},this.typeResolver):undefined,frontmatter),
      values:(key,paths)=>valueSuggestions(this.index,key,paths),preview:(paths,request)=>service.preview(paths,request),apply:async (plan,progress)=>{
        const results = await service.apply(plan,progress);
        if (results.some(note => note.changes.length)) revision = this.valueEditor.revision;
        return results;
      },
      undo:()=>{
        if (!canUndo()) return Promise.reject(new Error('Undo is no longer available for this batch.'));
        return this.valueEditor.undo();
      },canUndo
    }).open();
  }

  convertInline(property: PropertyNode, paths: string[], scope?: EditScope): void {
    new InlineConversionModal(this.app, {property: property.label, paths, scope,
      preview: (options, selected) => this.inlineConverter.preview(options, selected),
      apply: async plan => {
        const previous = this.valueEditor.revision;
        const drift: string[] = [];
        const result = await this.inlineConverter.apply(plan, drift);
        const details = [...plan.skipped.map(c => c.path + ': ' + c.reason), ...drift, ...result.failures];
        editNotice(this.app, {verb:'Converted',updated:result.updated,skipped:plan.skipped.length + result.skipped,
          failed:result.failures.length,details,summary:details[0]}, previous !== this.valueEditor.revision ? this.undoAction(this.valueEditor) : undefined);
        this.rebuild(true);
      }
    }).open();
  }

  editInline(property: PropertyNode, mode: InlineEdit['mode'], value?: ValueNode, scope?: EditScope): void {
    const selected = value ? [(JSON.parse(value.id) as string[])[0] === 'empty' ? '' : value.label] : [];
    new InlineEditModal(this.app, {
      scope,
      edit: { property: property.label, mode, replacement: mode === 'rename-property' ? property.label : selected[0] ?? '', values: selected },
      values: [...property.values.values()].sort((a,b) => natural(a.label,b.label)),
      preview: edit => this.inlineEditor.preview(edit, property.paths),
      apply: async plan => {
        const details = plan.skipped.map(c => c.path + ': ' + c.reason);
        const result = await this.inlineEditor.apply(plan, details);
        const undo = this.undoAction(this.inlineEditor);
        if (result.updated && mode === 'rename-property') {
          const state = this.prefs.inlineViews;
          const prefs = { scope: state.scope, profiles: state.profiles, pinned: state.pinned ?? [], hidden: state.hidden ?? '', expanded: [], manualOrder: state.manualOrder, customOrder: state.customOrder, customPinOverrides: state.customPinOverrides };
          includeRenamedProperty(prefs, property.id, plan.edit.replacement);
          Object.assign(state, { scope: prefs.scope, pinned: prefs.pinned, hidden: prefs.hidden });
          await this.save();
        }
        editNotice(this.app,{verb:'Updated',updated:result.updated,skipped:plan.skipped.length + result.skipped,
          failed:result.failed,details,summary:details[0]},result.updated ? undo : undefined);
        this.rebuild(true);
      }
    }).open();
  }

  renameProperty(property: PropertyNode, scope?: EditScope): void {
    new PropertyRenameModal(this.app, {
      property: property.label, scope,
      preview: target => this.valueEditor.previewPropertyRename(property.id, target, property.paths),
      apply: async preview => {
        const updated = await this.applyValueEdit(preview, 'Renamed in', preview.conflicts);
        if (updated) {
          includeRenamedProperty(this.prefs, preview.source, preview.target);
          await this.save();
        }
      }
    }).open();
  }

  deleteProperty(property: PropertyNode, scope?: EditScope): void {
    new PropertyDeleteModal(this.app, {
      property: property.label, scope,
      preview: () => this.valueEditor.previewPropertyDelete(property.id, property.paths),
      apply: async preview => {
        await this.applyValueEdit(preview, 'Deleted ' + property.label + ' from', preview.conflicts);
        // Retain view references so undo (or a recreated property) restores visibility.
      }
    }).open();
  }

  changeNoteValue(property: PropertyNode, paths: readonly string[], complete: () => void): void {
    const type = noteEditType(property, this.typeResolver);
    if (!type) return;
    const selected = [...new Set(paths)];
    const values: ListItem[] = [];
    for (const node of property.values.values()) {
      const [kind] = JSON.parse(node.id) as string[];
      if (kind !== 'string' && kind !== 'number') continue;
      const value = kind === 'number' ? Number(node.label) : node.label;
      if (type === 'list') {
        if (!textOnlyList(property.id) || typeof value === 'string') values.push(value);
      } else if (!noteEditError({ type, mode: 'set', value }, property.id)) values.push(value);
    }
    values.sort((a, b) => natural(String(a), String(b)));
    const common = type === 'list' ? undefined :
      [...property.values.values()].find(value => selected.every(path => value.paths.has(path)));
    const selection = selected.length + (selected.length === 1 ? ' selected note' : ' selected notes');
    new NoteValueModal(this.app, {
      property: property.label,
      count: selected.length,
      scope: {label:common ? selection + ' · ' + common.paths.size + ' with ' + common.label : selection},
      type,
      values,
      preview: edit => this.valueEditor.previewNoteEdit(property.id, edit, selected),
      apply: async preview => {
        // Refresh configured types before the write as the dialog may have remained open.
        await this.typeResolver.load();
        const action = preview.changes.some(change => change.remove) ? 'Removed property from' : 'Updated';
        await this.applyValueEdit(preview, action, preview.conflicts, preview.unchanged);
        complete();
      }
    }).open();
  }

  editValue(property: PropertyNode, node: ValueNode, mode: ValueEditMode, scope?: EditScope): void {
    const [kind] = JSON.parse(node.id) as [PropertyValueKind, string];
    if (mode === 'split' && (kind !== 'string' || !supportsTextSplit(property, this.typeResolver))) return;
    const request: ValueEditRequest = { property: property.id, kind, value: node.label, mode, replacement: node.label };
    const siblings = [...property.values.values()].filter(value => value !== node && (JSON.parse(value.id) as string[])[0] === kind).map(value => value.label);
    new ValueEditModal(this.app, {
      request: mode === 'merge' ? { ...request, replacement: siblings[0] } : request,
      siblings, scope,
      preview: edit => edit.mode === 'split' && !supportsTextSplit(property, this.typeResolver)
        ? { total: 0, changes: [] } : this.valueEditor.preview(edit, node.paths),
      apply: preview => {
        if (mode === 'split' && !supportsTextSplit(property, this.typeResolver)) {
          new Notice('Split into list is only available for text properties.');
          return Promise.resolve();
        }
        return this.applyValueEdit(preview, mode === 'delete' ? 'Deleted from' : 'Updated');
      }
    }).open();
  }

  async openTab(): Promise<void> {
    const leaf = this.app.workspace.getLeaf('tab');
    await leaf.setViewState({ type: VIEW, active: true });
    await this.app.workspace.revealLeaf(leaf);
  }

  async open(): Promise<void> {
    let leaf = this.app.workspace.getLeavesOfType(VIEW)[0];
    if (!leaf) {
      leaf = this.app.workspace.getRightLeaf(false) ?? this.app.workspace.getLeaf(true);
      await leaf.setViewState({ type: VIEW, active: true });
    }
    await this.app.workspace.revealLeaf(leaf);
  }
}

// Project a literal match in a path onto its separately rendered folder and basename.
function markMatches(target: HTMLElement, query: string, source = target.textContent ?? '', offset = 0): void {
  const text = target.textContent ?? '';
  const normalized = source.normalize('NFC').toLowerCase();
  const start = source.slice(0, offset).normalize('NFC').toLowerCase().length;
  const display = text.normalize('NFC');
  let cursor = 0;
  for (let i = normalized.indexOf(query); i >= 0; i = normalized.indexOf(query, i + query.length)) {
    const from = Math.max(0, i - start), to = Math.min(display.length, i + query.length - start);
    if (from >= to) continue;
    if (!cursor) target.replaceChildren();
    target.append(display.slice(cursor, from));
    el(target, 'mark', '', display.slice(from, to));
    cursor = to;
  }
  if (cursor) target.append(display.slice(cursor));
}

function el<K extends keyof HTMLElementTagNameMap>(parent: HTMLElement, tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  return parent.createEl(tag, { cls, text });
}

export class PropertiesView extends ItemView {
  private disposeViewport: (() => void) | undefined;
  private selectedNotes: { property: string; paths: Set<string>; context: string } | undefined;
  private noteAnchor: { property: string; row: string; context: string } | undefined;
  private renderedNotes = new Map<string, Array<{ row: string; path: string }>>();
  private selectionBar!: HTMLElement;
  private noteMenuDisposers: Array<() => void> = [];
  private query = '';
  private searchTimer: number | undefined;
  private searchTree?: SearchTreeRenderer;
  private renderTextMatches?: Map<string, boolean>;
  private renderPathMatches?: Map<ValueNode, Set<string>>;
  private searchScope: SearchScope = defaults.searchScope;
  private searchExpanded = true;
  private autoExpandSearchNotes = true;
  private searchPropertyExpansion = new Map<string, boolean>();
  private searchValueExpansion = new Map<string, boolean>();
  private expansionContext = '';
  private searchHeader!: HTMLElement;
  private searchToggle!: HTMLButtonElement;
  private searchScopeButton!: HTMLButtonElement;
  private body!: HTMLElement;
  private summary!: HTMLElement;
  private filter: ValueFilter | null = null;
  private inlineView = false;
  private inlineExpanded: string[] = [];
  private filterEditor!: FilterEditor;
  private filterNoteList!: FilterNoteList;
  private panel?: ViewPanel;
  private editButton!: HTMLButtonElement;
  private scopeButton!: HTMLButtonElement;
  private scopePanel!: HTMLElement;
  private orderLive!: HTMLElement;
  private orderDisposers: Array<() => void> = [];
  private orderDragging = false;
  private orderRenderPending = false;
  private manualHintShown = false;
  private orderActions!: HTMLElement;
  private orderSession?: { target: {order?: string[]; manualOrder?: string[]; customOrder?: string[]}; field: 'order' | 'manualOrder' | 'customOrder'; original?: string[]; previousSort: SortOrder };
  private scopeChoices!: HTMLElement;
  private folderRow?: HTMLElement;
  private profilePicker!: ViewPicker;
  private profileName!: HTMLInputElement;
  // The two source settings objects also identify their respective built-in views.
  private filterOwner?: PropertyProfile | PropertyViewState;
  private temporaryFilters = new WeakMap<PropertyProfile | PropertyViewState,
    { saved?: ValueFilter; current: ValueFilter | null }>();
  private savedFilter?: ValueFilter;
  private saveFilterChoice?: boolean;
  private saveFilterRow?: HTMLLabelElement;
  private saveFilterToggle!: HTMLInputElement;
  private saveFilterText!: HTMLSpanElement;
  private profileUpdate!: HTMLButtonElement;
  private profileRename!: HTMLButtonElement;
  private profileDelete!: HTMLButtonElement;
  private scopeQuery = '';
  private sortButton!: HTMLButtonElement;
  private expandToggle!: HTMLButtonElement;
  private visibleKeys: string[] = [];
  private allExpanded = false;
  private expandedValues = new Set<string>();
  private limits = new Map<string, number>();
  private input!: HTMLInputElement;

  constructor(leaf: WorkspaceLeaf, private plugin: SuperchargedPropertiesPlugin) { super(leaf); }
  getViewType(): string { return VIEW; }
  getDisplayText(): string { return 'Supercharged Properties'; }
  getIcon(): string { return 'list-tree'; }

  async onOpen(): Promise<void> {
    this.contentEl.replaceChildren();
    this.contentEl.classList.add('pv-view');
    this.contentEl.addEventListener('keydown', this.onSelectionKeydown);
    this.disposeViewport?.();
    this.disposeViewport = fitVisibleViewport(this.contentEl);
    const toolbar = el(this.contentEl, 'div', 'pv-toolbar');
    const header = el(toolbar, 'div', 'pv-header');
    this.searchHeader = el(toolbar, 'div', 'pv-search-header');
    this.searchHeader.hidden = true;
    const search = el(this.searchHeader, 'div', 'pv-search');
    setIcon(el(search, 'span', 'pv-icon'), 'search');
    this.input = el(search, 'input', 'pv-filter');
    this.input.type = 'search';
    this.input.setAttribute('aria-label', 'Filter properties and values');
    this.input.addEventListener('input', () => { this.query = fold(this.input.value); this.scheduleSearchRender(); });
    this.searchScopeButton = this.button(this.searchHeader, '', 'Search in', () => this.openSearchScopeMenu());
    this.searchScopeButton.className = 'pv-search-mode';
    this.searchScopeButton.setAttribute('aria-haspopup', 'menu');
    this.setSearchScope(this.plugin.prefs.searchScope);
    this.input.addEventListener('keydown', event => {
      if (event.key === 'Escape') { event.preventDefault(); this.toggleSearch(false); }
      else if (event.key === 'Enter' && this.searchTimer !== undefined) { event.preventDefault(); this.render(); }
    });
    const profileRow = el(header, 'div', 'pv-profile-row');
    this.editButton = this.iconButton(profileRow,'Edit view','panels-top-left',() => this.openPanel('edit'));
    this.scopeButton = this.button(this.contentEl,'','Choose properties to show', () => {
      this.scopePanel.hidden = !this.scopePanel.hidden;
      this.scopeButton.setAttribute('aria-expanded', String(!this.scopePanel.hidden));
      if (!this.scopePanel.hidden) {
        this.renderScope();
        if (!usesTouchLayout(this.contentEl)) this.scopePanel.querySelector('input')?.focus();
      }
    });
    this.scopeButton.setAttribute('aria-expanded', 'false');
    this.profilePicker = new ViewPicker(profileRow, value => {
      const wasInline = this.inlineView;
      this.inlineView = (value === 'inline' || value.startsWith('inline:')) && this.plugin.prefs.showInlineProperties;
      if (wasInline !== this.inlineView) {
        this.scopeQuery = '';
        this.scopePanel.hidden = true; this.scopeButton.setAttribute('aria-expanded', 'false');
      }
      const prefs = this.viewPrefs;
      if (value === 'all' || value === 'inline') { prefs.scope = null; prefs.activeProfile = null; prefs.folders = []; }
      else if (value === 'custom' || value === 'inline:custom') prefs.activeProfile = null;
      else {
        const prefix = this.inlineView ? 'inline:profile:' : 'profile:';
        const profile = prefs.profiles.find(item => `${prefix}${item.id}` === value);
        if (profile) { prefs.scope = [...profile.keys]; prefs.folders = normalizeFolders(profile.folders); prefs.activeProfile = profile.id; }
      }
      this.restoreProfileFilter(true);
      this.query = ''; this.input.value = ''; this.expandedValues.clear();
      void this.plugin.save(); this.plugin.refresh(); this.render();
    }, () => this.plugin.prefs.showTooltips !== false, create => this.openPanel(create ? 'create' : 'manage'));
    const actions = el(header, 'div', 'pv-actions pv-nav-actions');
    this.sortButton = this.iconButton(actions, 'Sort properties', 'arrow-up-narrow-wide', () => this.openSortMenu());
    this.sortButton.setAttribute('aria-haspopup', 'menu');
    this.expandToggle = this.iconButton(actions, 'Expand all properties', 'chevrons-up-down', () => {
      if (this.allExpanded) {
        this.expandedValues.clear();
        this.searchValueExpansion.clear();
        this.autoExpandSearchNotes = false;
      }
      if (this.query) {
        this.searchExpanded = !this.allExpanded;
        this.searchPropertyExpansion.clear();
      } else if (this.allExpanded) {
        const visible = new Set(this.visibleKeys);
        this.expandedKeys = this.expandedKeys.filter(key => !visible.has(key));
      } else {
        this.expandedKeys = [...new Set([...this.expandedKeys, ...this.visibleKeys])];
      }
      void this.plugin.save(); this.render();
    });
    const filterButton = this.iconButton(actions, 'Filters', 'filter', () => this.filterEditor.togglePanel());
    filterButton.classList.add('pv-filter-button');
    this.searchToggle = this.iconButton(actions, 'Toggle search', 'search', () => this.toggleSearch(this.searchHeader.hidden));
    this.searchToggle.setAttribute('aria-expanded', 'false');
    this.scopePanel = el(toolbar, 'div', 'pv-scope-panel'); this.scopePanel.hidden = true;
    const filterBar = el(this.contentEl, 'div', 'pv-filter-bar');
    const controls = el(filterBar, 'div', 'pv-filter-controls');
    const actionsBar = el(filterBar, 'div', 'pv-filter-actions');
    const add = this.button(actionsBar, '+ Add filter', 'Add filter', () => this.filterEditor.addRow());
    const clearFilter = this.button(actionsBar, 'Clear', 'Clear property filter', () => this.setFilter(null));
    this.filterEditor = new FilterEditor(this.app, filterBar, controls, filterButton, add, actionsBar, {
      source: () => this.sourceIndex(),
      propertyIcon: key => this.inlineView ? 'text' : this.plugin.typeResolver.iconFor({id:key}),
      configuredType: key => this.inlineView ? 'text' : this.plugin.typeResolver.configuredTypeFor?.(key),
      change: (index, next) => this.updateCondition(index, next),
      match: filter => this.setFilter(filter),
      hideNotes: () => this.filterNoteList.hide()
    });
    const filterNotes = el(this.contentEl, 'div', 'pv-filter-notes');
    this.filterNoteList = new FilterNoteList(this.app, actionsBar, filterNotes, clearFilter, this, VIEW, () => this.plugin.prefs.showTooltips !== false);
    this.summary = this.scopeButton; this.summary.classList.add('pv-summary'); this.summary.setAttribute('aria-live', 'polite');
    this.selectionBar = el(this.contentEl, 'div', 'pv-note-selection');
    this.selectionBar.hidden = true;
    this.orderActions = el(this.contentEl, 'div', 'pv-order-actions'); this.orderActions.hidden = true;
    el(this.orderActions, 'span', '', 'Reorder properties');
    this.button(this.orderActions, 'Done', 'Done reordering properties', () => this.finishOrder(true));
    this.button(this.orderActions, 'Cancel', 'Cancel property reordering', () => this.finishOrder(false));
    this.body = el(this.contentEl, 'div', 'pv-tree');
    this.searchTree = new SearchTreeRenderer(this.body);
    this.body.addEventListener('keydown', event => navigateTree(event, branch => this.searchTree?.flush(branch)));
    this.selectionBar.setAttribute('aria-live','polite');
    this.orderLive = el(this.contentEl, 'div', 'pv-sr-only');
    this.orderLive.setAttribute('aria-live', 'polite'); this.orderLive.setAttribute('aria-atomic', 'true');
    this.body.setAttribute('role','group');
    this.body.setAttribute('aria-label', 'Properties, values and notes');
    this.body.setAttribute('aria-description','Use arrow keys to navigate. Enter opens a note. Space selects an editable note.');
    this.contentEl.appendChild(this.summary);
    this.render();
  }

  async onClose(): Promise<void> {
    this.panel?.destroy(); this.panel = undefined;
    this.temporaryFilters = new WeakMap();
    this.filterOwner = undefined;
    this.savedFilter = undefined;
    this.filter = null;
    this.stopDateRefresh?.();
    this.stopDateRefresh = undefined;
    this.orderSession = undefined;
    this.orderRenderPending = false; this.orderDragging = false;
    this.cancelSearchRender();
    this.searchTree?.reset();
    this.orderRenderPending = false;
    this.disposeOrderControls();
    this.profilePicker?.close(false);
    this.contentEl.removeEventListener('keydown', this.onSelectionKeydown);
    this.disposeNoteMenus();
    this.selectedNotes = undefined;
    this.noteAnchor = undefined;
    this.disposeViewport?.();
    this.disposeViewport = undefined;
  }

  private cancelSearchRender(): void {
    this.contentEl.ownerDocument.defaultView?.clearTimeout(this.searchTimer);
    this.searchTimer = undefined;
    if (this.body) { this.body.inert = false; this.body.removeAttribute('aria-busy'); }
    if (this.selectionBar) this.selectionBar.inert = false;
  }
  private scheduleSearchRender(): void {
    this.cancelSearchRender();
    this.searchTree?.reset();
    this.orderRenderPending = false;
    this.disposeOrderControls();
    // Small trees remain immediate. Large path searches wait briefly for a typing
    // burst to finish instead of building the same broad intermediate DOM repeatedly.
    let assignments = 0;
    if (this.query && (this.searchScope === 'any' || this.searchScope === 'note')) {
      for (const property of this.sourceIndex().properties.values()) {
        assignments += property.paths.size;
        if (assignments > 500) break;
      }
    }
    if (assignments <= 500) { this.render(); return; }
    this.body.inert = true; this.body.setAttribute('aria-busy', 'true');
    this.selectionBar.inert = true;
    this.searchTimer = this.contentEl.ownerDocument.defaultView!.setTimeout(() => this.render(), 80);
  }
  private toggleSearch(show: boolean): void {
    this.searchHeader.hidden = !show;
    this.searchToggle.setAttribute('aria-expanded', String(show));
    this.searchToggle.setAttribute('aria-pressed', String(show));
    if (show) this.input.focus();
    else {
      // Hidden search must not silently filter the tree.
      this.query = ''; this.input.value = ''; this.render(); this.searchToggle.focus();
    }
  }
  private setSearchScope(scope: SearchScope): void {
    const [id, label, placeholder] = searchScopes.find(([value]) => value === scope) ?? searchScopes[0];
    this.searchScope = id;
    this.input.placeholder = placeholder;
    this.searchScopeButton.replaceChildren();
    el(this.searchScopeButton, 'span', '', {any:'Everything', key:'Properties', value:'Values', note:'Notes / paths'}[id]);
    setIcon(el(this.searchScopeButton, 'span', 'pv-icon'), 'chevron-down');
    this.searchScopeButton.title = `Search in: ${label}`;
    this.searchScopeButton.setAttribute('aria-label', `Search in: ${label}`);
    this.searchScopeButton.setAttribute('data-filtered', String(id !== 'any'));
  }

  private openSearchScopeMenu(): void {
    const menu = new Menu();
    for (const [value, label] of searchScopes) {
      menu.addItem(item => item.setTitle(label).setChecked(this.searchScope === value).onClick(() => {
        this.setSearchScope(value);
        if (this.plugin.prefs.searchScope !== value) {
          this.plugin.prefs.searchScope = value;
          void this.plugin.save();
        }
        this.render(); this.input.focus();
      }));
    }
    const rect = this.searchScopeButton.getBoundingClientRect();
    menu.showAtPosition({ x: rect.left, y: rect.bottom });
  }
  private button(parent: HTMLElement, label: string, title: string, run: () => void): HTMLButtonElement {
    const button = el(parent, 'button', '', label); button.type = 'button'; button.title = title;
    button.setAttribute('aria-label', title); button.addEventListener('click', run); return button;
  }
  private iconButton(parent: HTMLElement, title: string, icon: string, run: () => void): HTMLButtonElement {
    const button = this.button(parent, '', title, run); button.className = 'pv-icon-button'; setIcon(button, icon); return button;
  }
  private openSortMenu(): void {
    const menu = new Menu();
    for (const [value, label] of Object.entries(sortOptions)) {
      menu.addItem(item => item.setTitle(label).setChecked(this.propertySort === value).onClick(() => {
        this.orderSession = undefined;
        if (this.activeView) delete this.activeView.manual;
        if (this.plugin.prefs.sort !== 'manual') this.plugin.prefs.lastAutomaticSort = this.plugin.prefs.sort;
        this.plugin.prefs.sort = sortOrder(value);
        if (this.plugin.prefs.sort !== 'manual') this.plugin.prefs.lastAutomaticSort = this.plugin.prefs.sort;
        void this.plugin.save(); this.plugin.refresh(); this.render();
      }));
    }
    if (this.propertySort === 'manual') {
      menu.addSeparator();
      if (!this.orderSession) menu.addItem(item => item.setTitle('Reorder properties…').setIcon('grip-vertical').onClick(() => this.beginOrder()));
      menu.addItem(item => item.setTitle('Reset manual order').setDisabled(this.layerOrder === undefined).onClick(() => {
        this.writeOrder(undefined); void this.plugin.save(); this.render();
      }));
    }
    const rect = this.sortButton.getBoundingClientRect();
    menu.showAtPosition({ x: rect.left, y: rect.bottom });
  }
  private sorted<T extends ValueNode>(nodes: Iterable<T>): T[] {
    return this.propertySort === 'manual' ? sortByOrder(nodes, this.effectiveOrder()) : sortNodes(nodes, this.propertySort);
  }
  private get inlinePrefs(): PropertyViewState { return this.plugin.prefs.inlineViews ??= loadViewState(null); }
  private get viewPrefs(): PropertyViewState { return this.inlineView ? this.inlinePrefs : this.plugin.prefs; }
  private get orderLayer(): { target: {order?: string[]; manualOrder?: string[]; customOrder?: string[]}; field: 'order' | 'manualOrder' | 'customOrder' } {
    const prefs = this.viewPrefs, profile = prefs.profiles.find(item => item.id === prefs.activeProfile);
    return profile ? {target: profile, field: 'order'} : {target: prefs, field: prefs.scope !== null || normalizeFolders(prefs.folders).length ? 'customOrder' : 'manualOrder'};
  }
  private get layerOrder(): string[] | undefined { const {target, field} = this.orderLayer; return target[field]; }
  private effectiveOrder(): string[] { return this.layerOrder ?? this.viewPrefs.manualOrder ?? []; }
  private writeOrder(order: string[] | undefined): void { const {target, field} = this.orderLayer; target[field] = order; }
  private beginOrder(): void {
    if (this.orderSession) return;
    const {target, field} = this.orderLayer;
    const automatic = this.plugin.prefs.sort === 'manual' ? this.plugin.prefs.lastAutomaticSort ?? 'name' : this.plugin.prefs.sort;
    this.plugin.prefs.lastAutomaticSort = automatic === 'manual' ? 'name' : automatic;
    this.orderSession = {target, field, original: target[field] ? [...target[field]] : undefined, previousSort: this.plugin.prefs.lastAutomaticSort};
    if (!this.activeView?.manual) this.plugin.prefs.sort = 'manual';
    if (!this.manualHintShown) { new Notice('Drag the handle or use the property menu to reorder.'); this.manualHintShown = true; }
    void this.plugin.save(); this.plugin.refresh(); this.render();
  }
  private restoreOrder(): void {
    const session = this.orderSession; if (!session) return;
    session.target[session.field] = session.original ? [...session.original] : undefined;
    if (!this.activeView?.manual) this.plugin.prefs.sort = session.previousSort;
    this.orderSession = undefined;
  }
  private finishOrder(keep: boolean): void {
    if (!this.orderSession) return;
    if (keep) this.orderSession = undefined; else this.restoreOrder();
    void this.plugin.save(); this.plugin.refresh(); this.render(); this.sortButton.focus();
    this.orderLive.textContent = keep ? 'Property order saved.' : 'Reordering cancelled. Previous sort restored.';
  }
  private orderGroup(key: string): string[] {
    const pins = this.effectivePins();
    return this.visibleKeys.filter(item => pins.has(item) === pins.has(key));
  }
  private reorderProperty(key: string, action: MoveAction | {before: string | null}): void {
    if (this.propertySort !== 'manual' || !this.orderSession) return;
    const group = this.orderGroup(key);
    if (!group.includes(key) || group.length < 2) return;
    const source = this.sourceIndex().properties;
    if (!source.has(key)) return;
    const full = materializeOrder(this.effectiveOrder(), this.sorted(source.values()).map(property => property.id));
    const moved = typeof action === 'string' ? moveWithinGroup(full, key, group, action) : placeInGroup(full, key, group, action.before);
    if (moved.every((item,index) => item === full[index])) return;
    this.writeOrder(moved.filter(item => source.has(item)));
    void this.plugin.save(); this.render();
    this.orderLive.textContent = `${source.get(key)?.label ?? key} moved to position ${this.orderGroup(key).indexOf(key) + 1} of ${group.length}`;
  }
  private disposeOrderControls(): void { const disposers = this.orderDisposers; this.orderDisposers = []; for (const dispose of disposers) dispose(); }
  private renderOrderControls(): void {
    if (this.propertySort !== 'manual' || !this.orderSession) return;
    const rows = Array.from(this.body.querySelectorAll<HTMLElement>(':scope > .pv-group'));
    for (const row of rows) {
      const key = row.dataset.pvProperty!, property = this.sourceIndex().properties.get(key)!;
      const group = this.orderGroup(key), position = group.indexOf(key) + 1;
      const header = row.querySelector<HTMLElement>('.pv-property-row')!;
      const grip = this.iconButton(header, `Reorder ${property.label}, position ${position} of ${group.length}`, 'grip-vertical', () => {});
      grip.className = 'pv-grip'; grip.dataset.pvFocus = JSON.stringify(['grip', key]);
      grip.setAttribute('aria-description', 'Use the arrow keys to move'); header.prepend(grip);
      const moveKey = (event: KeyboardEvent, requireAlt: boolean) => {
        if (requireAlt && !event.altKey) return;
        const action: MoveAction | undefined = event.key === 'ArrowUp' ? 'up' : event.key === 'ArrowDown' ? 'down' : !requireAlt && event.key === 'Home' ? 'top' : !requireAlt && event.key === 'End' ? 'bottom' : undefined;
        if (action) { event.preventDefault(); event.stopPropagation(); this.reorderProperty(key, action); }
      };
      grip.addEventListener('keydown', event => moveKey(event, false));
      header.querySelector<HTMLElement>('.pv-node')!.addEventListener('keydown', event => moveKey(event, true));
    }
    const pins = this.effectivePins();
    for (const pinned of [true, false]) {
      const groupRows = rows.filter(row => pins.has(row.dataset.pvProperty!) === pinned);
      if (groupRows.length > 1) this.orderDisposers.push(attachManualOrderDrag({rows: groupRows, keys: groupRows.map(row => row.dataset.pvProperty!), scrollEl: this.body,
        onStart: () => {
          this.orderDragging = true;
          if (this.query) { this.searchTree?.reset(); this.orderRenderPending = true; }
        },
        onEnd: () => {
          this.orderDragging = false;
          if (this.orderRenderPending) { this.orderRenderPending = false; this.render(); }
        },
        onDrop: (key, before) => { this.orderDragging = false; this.reorderProperty(key, {before}); }}));
    }
  }
  private get pinOverrides(): Record<string, boolean> | undefined {
    const prefs = this.viewPrefs;
    const profile = prefs.profiles.find(item => item.id === prefs.activeProfile);
    return profile ? profile.pinOverrides : (prefs.scope !== null || normalizeFolders(prefs.folders).length) ? prefs.customPinOverrides : undefined;
  }
  private effectivePins(): Set<string> {
    const pins = new Set(this.inlineView ? this.inlinePrefs.pinned ?? [] : this.plugin.prefs.pinned);
    for (const [key, pinned] of Object.entries(this.pinOverrides ?? {})) {
      if (pinned) pins.add(key); else pins.delete(key);
    }
    return pins;
  }
  private togglePin(key: string): void {
    const prefs = this.inlineView ? this.inlinePrefs : this.plugin.prefs;
    const pinned = this.effectivePins().has(key);
    const profile = prefs.profiles.find(item => item.id === prefs.activeProfile);
    if (profile || prefs.scope !== null || normalizeFolders(prefs.folders).length) {
      const overrides = { ...this.pinOverrides, [key]: !pinned };
      if (profile) profile.pinOverrides = overrides;
      else prefs.customPinOverrides = overrides;
    } else prefs.pinned = pinned ? (prefs.pinned ?? []).filter(item => item !== key) : [...prefs.pinned ?? [], key];
    void this.plugin.save(); this.render();
  }
  private get expandedKeys(): string[] { return this.inlineView ? this.inlineExpanded : this.plugin.prefs.expanded; }
  private set expandedKeys(keys: string[]) { if (this.inlineView) this.inlineExpanded = keys; else this.plugin.prefs.expanded = keys; }
  private propertyExpanded(key: string): boolean {
    return this.query ? this.searchPropertyExpansion.get(key) ?? this.searchExpanded : this.expandedKeys.includes(key);
  }
  private toggleProperty(key: string): void {
    if (this.query) {
      this.searchPropertyExpansion.set(key, !this.propertyExpanded(key));
      this.render(); return;
    }
    const keys = new Set(this.expandedKeys);
    if (keys.has(key)) keys.delete(key); else keys.add(key);
    this.expandedKeys = [...keys]; void this.plugin.save(); this.render();
  }
  // Keep only completed filters in this pane. A null snapshot records an
  // explicit Clear, distinct from a view that has never been visited.
  private restoreProfileFilter(selected = false): void {
    const prefs = this.viewPrefs;
    const profile = prefs.profiles.find(item => item.id === prefs.activeProfile);
    const owner = profile ?? prefs;
    const saved = profile?.filter;
    const switching = owner !== this.filterOwner;
    if (!selected && !switching && saved === this.savedFilter) return;

    if (switching && this.filterOwner) {
      this.temporaryFilters.set(this.filterOwner, {saved:this.savedFilter, current:this.filter});
    }
    const previous = switching ? this.temporaryFilters.get(owner) : undefined;
    this.temporaryFilters.delete(owner);
    // Reselecting the active profile resets it. A newer saved definition
    // from another pane also takes precedence over a stale local snapshot.
    this.filter = previous && previous.saved === saved ? previous.current : saved ? copyFilter(saved) : null;
    this.filterOwner = owner;
    this.savedFilter = saved;
    this.saveFilterChoice = undefined;
    this.filterEditor.restore(this.filter,this.savedFilter);
    this.filterNoteList.reset();
    this.selectedNotes = undefined;
    this.noteAnchor = undefined;
  }

  private openPanel(mode: 'edit' | 'create' | 'manage'): void {
    if (this.panel) return;
    if (this.orderSession) { new Notice('Finish reordering properties first.'); return; }
    const close = () => {
      this.panel?.destroy();
      this.panel = undefined;
      this.editButton.focus({preventScroll:true});
    };
    const save = () => {
      close();
      void this.plugin.save(); this.plugin.refresh(); this.render();
    };
    if (mode === 'manage') {
      const group = (inline:boolean, prefs:PropertyViewState, source:PropertyIndex) => ({
        name:inline ? 'Inline properties' : 'YAML properties',
        builtin:inline ? 'Inline Properties' : 'All properties',
        profiles:() => prefs.profiles,active:inline === this.inlineView ? prefs.activeProfile : null,
        count:(profile:PropertyProfile) => this.profileCount(prefs,source,profile.keys,profile.folders)
      });
      const groups = [group(false,this.plugin.prefs,this.plugin.index)];
      if (this.plugin.prefs.showInlineProperties) groups.push(group(true,this.inlinePrefs,this.plugin.inline.index));
      this.panel = ViewPanel.manage(this.contentEl,groups,save,close);
      return;
    }
    const prefs = this.viewPrefs, source = this.sourceIndex(), active = this.activeView;
    const excluded = excludedFolders(this.plugin.prefs.excludedFolders ?? '');
    const profileList = prefs.profiles;
    const snapshot = JSON.stringify([active,prefs.scope,prefs.folders]);
    const keys = prefs.scope ?? [...source.properties.keys()];
    const selected = new Set(keys);
    const sequence = this.sorted(source.properties.values()).filter(p => selected.has(p.id)).map(p => p.id);
    this.panel = ViewPanel.edit(this.contentEl,{
      app:this.app,source,profiles:prefs.profiles,active:mode === 'edit' ? active : undefined,
      keys:[...new Set([...sequence,...keys])],folders:this.folders,current:this.filter,
      order:this.layerOrder,manualOverride:active?.manual,manual:this.propertySort === 'manual',pins:this.effectivePins(),
      hidden:new Set((prefs.hidden ?? '').split('\n').map(fold)),excluded,
      available:path => !excluded.includes(path) && !isFolderExcluded(path,excluded) && !!this.app.vault.getFolderByPath(path),
      choose:(folders,add) => this.addFolder(folders,add),
      type:key => this.inlineView ? 'text' : this.plugin.typeResolver.configuredTypeFor?.(key),
      glyph:key => this.inlineView ? 'text' : this.plugin.typeResolver.iconFor({id:key}),
      save:(original,draft,changedFilter) => {
        if (this.viewPrefs !== prefs || prefs.profiles !== profileList || active !== this.activeView || snapshot !== JSON.stringify([active,prefs.scope,prefs.folders])) {
          new Notice('The view changed in another pane. Reopen the editor to try again.'); return;
        }
        if (original) {
          if (!changedFilter) draft.filter = original.filter;
          Object.assign(original,draft);
        } else {
          if (this.pinOverrides) draft.pinOverrides = {...this.pinOverrides};
          prefs.profiles.push(draft);
        }
        prefs.activeProfile = draft.id;
        prefs.scope = [...draft.keys];
        prefs.folders = normalizeFolders(draft.folders);
        if (!original || changedFilter) this.restoreProfileFilter(true);
        this.scopePanel.hidden = true;
        this.scopeButton.setAttribute('aria-expanded','false');
        save();
      }
    },close);
  }
  private get activeView(): PropertyProfile | undefined {
    const prefs = this.viewPrefs;
    return prefs.profiles.find(p => p.id === prefs.activeProfile);
  }
  private get propertySort(): SortOrder {
    const manual = this.activeView?.manual;
    if (manual) return 'manual';
    if (manual === false && this.plugin.prefs.sort === 'manual') return this.plugin.prefs.lastAutomaticSort ?? 'name';
    return this.plugin.prefs.sort;
  }
  private profileCount(prefs:PropertyViewState,source:PropertyIndex,keys:Iterable<string>,folders?:string[]): number {
    const hidden = new Set((prefs.hidden ?? '').split('\n').map(fold).filter(Boolean));
    const included = normalizeFolders(folders);
    return new Set([...keys].filter(key => {
      const property = source.properties.get(key);
      if (!property || hidden.has(key)) return false;
      if (!included.length) return true;
      for (const path of property.paths) if (isFolderExcluded(path, included)) return true;
      return false;
    })).size;
  }
  private renderScope(): void {
    this.scopePanel.replaceChildren();
    const actions = el(this.scopePanel, 'div', 'pv-actions');
    this.button(actions, 'All', 'Show all properties', () => {
      // Editing the property selection in place keeps the current filter available to save.
      this.viewPrefs.scope = null;
      this.viewPrefs.activeProfile = null;
      this.filterOwner = this.viewPrefs;
      this.savedFilter = undefined;
      void this.plugin.save();
      this.render();
    });
    this.button(actions, 'None', 'Clear property selection', () => { this.viewPrefs.scope = []; void this.plugin.save(); this.render(); });
    this.folderRow = el(this.scopePanel, 'div', 'pv-folder-row');
    this.renderFolders();
    const search = el(this.scopePanel, 'div', 'pv-search pv-picker-search');
    setIcon(el(search, 'span', 'pv-icon'), 'search');
    const input = el(search, 'input', 'pv-filter'); input.type = 'search';
    input.placeholder = 'Find a property…'; input.value = this.scopeQuery;
    input.setAttribute('aria-label', 'Search properties to select');
    input.addEventListener('input', () => { this.scopeQuery = input.value; this.renderScopeChoices(); });
    this.scopeChoices = el(this.scopePanel, 'div', 'pv-scope-choices');
    this.renderScopeChoices();
    el(this.scopePanel, 'p', 'pv-hint', 'Search filters this list only. All / None apply to every property.');
    const manager = el(this.scopePanel, 'div', 'pv-profile-manager');
    el(manager, 'div', 'pv-hint', 'Save this selection as a view');
    this.saveFilterRow = el(manager, 'label', 'pv-save-filters');
    this.saveFilterToggle = el(this.saveFilterRow, 'input');
    this.saveFilterToggle.type = 'checkbox';
    this.saveFilterToggle.addEventListener('change', () => {
      this.saveFilterChoice = this.saveFilterToggle.checked;
    });
    this.saveFilterText = el(this.saveFilterRow, 'span');
    this.profileName = el(manager, 'input', 'pv-profile-name'); this.profileName.type = 'text';
    this.profileName.placeholder = 'View name, e.g. Writing'; this.profileName.maxLength = 80;
    this.profileName.setAttribute('aria-label', 'Profile name');
    this.profileName.enterKeyHint = 'done';
    this.profileName.addEventListener('keydown', event => {
      if (event.key === 'Enter' && !event.isComposing) {
        event.preventDefault();
        this.manageProfile('new');
      }
    });
    const buttons = el(manager, 'div', 'pv-profile-actions');
    this.button(buttons, 'Save new', 'Save selection as new profile', () => this.manageProfile('new'));
    this.profileUpdate = this.button(buttons, 'Update', 'Update active profile selection', () => this.manageProfile('update'));
    this.profileRename = this.button(buttons, 'Rename', 'Rename active profile', () => this.manageProfile('rename'));
    this.profileDelete = this.button(buttons, 'Delete', 'Delete active profile', () => this.manageProfile('delete'));
    this.syncProfiles();
    applyTooltips(this.scopePanel, this.plugin.prefs.showTooltips !== false);
  }
  private syncProfiles(): void {
    const choices: ViewChoice[] = [];
    const addSource = (inline: boolean, prefs: PropertyViewState, source: PropertyIndex) => {
      const active = prefs.profiles.find(profile => profile.id === prefs.activeProfile);
      const count = (keys:Iterable<string>,folders?:string[]) => this.profileCount(prefs,source,keys,folders);
      const prefix = inline ? 'inline:' : '';
      choices.push({ label: `${inline ? 'Inline Properties' : 'All properties'} (${count(source.properties.keys())})`, value: inline ? 'inline' : 'all' });
      if ((prefs.scope !== null || normalizeFolders(prefs.folders).length) && !active) choices.push({ label: `${inline ? 'Inline: ' : ''}Custom selection (${count(prefs.scope ?? source.properties.keys(), prefs.folders)})`, value: `${prefix}custom` });
      for (const profile of prefs.profiles) {
        const keys = profile === active ? prefs.scope ?? [...source.properties.keys()] : profile.keys;
        const modified = profile === active && (!sameKeys(profile.keys, keys) || !sameFolders(profile.folders, prefs.folders));
        choices.push({ label: `${inline ? 'Inline: ' : ''}${profile.name}${modified ? ' (modified)' : ''} (${count(keys, profile === active ? prefs.folders : profile.folders)})`, value: `${prefix}profile:${profile.id}` });
      }
    };
    addSource(false, this.plugin.prefs, this.plugin.index);
    if (this.plugin.prefs.showInlineProperties) addSource(true, this.inlinePrefs, this.plugin.inline.index);
    const prefs = this.viewPrefs;
    const active = prefs.profiles.find(profile => profile.id === prefs.activeProfile);
    const prefix = this.inlineView ? 'inline:' : '';
    this.profilePicker.setChoices(choices, active ? `${prefix}profile:${active.id}` : prefs.scope === null && !normalizeFolders(prefs.folders).length ? this.inlineView ? 'inline' : 'all' : `${prefix}custom`);
    if (this.saveFilterRow) {
      this.saveFilterRow.hidden = !this.filter && !active?.filter;
      this.saveFilterToggle.checked = this.saveFilterChoice ?? !!active?.filter;
      const count = this.filter?.conditions.length ?? 0;
      this.saveFilterText.textContent = count ? 'Save filters with view (' + count + ')' : 'Keep saved filters';
      this.saveFilterToggle.setAttribute('aria-label', count ? 'Save filters with view' : 'Keep saved filters');
    }
    if (this.profileUpdate) {
      this.profileUpdate.disabled = !active;
      this.profileRename.disabled = !active;
      this.profileDelete.disabled = !active;
    }
  }
  private manageProfile(action: 'new' | 'update' | 'rename' | 'delete'): void {
    const prefs = this.viewPrefs;
    const active = prefs.profiles.find(profile => profile.id === prefs.activeProfile);
    const name = this.profileName.value.trim();
    const selectedFilter = this.saveFilterToggle.checked ? this.filter ?? active?.filter : undefined;
    const filter = selectedFilter ? copyFilter(selectedFilter) : undefined;
    const keys = [...(prefs.scope ?? this.sourceIndex().properties.keys())];
    const folders = normalizeFolders(prefs.folders);
    if (action === 'new' || action === 'update') {
      if (!keys.length && !(prefs.scope === null && folders.length)) { new Notice('Please select at least one property.'); return; }
      if (!filter && !folders.length && (prefs.scope === null || sameKeys(keys, [...this.sourceIndex().properties.keys()]))) {
        new Notice(this.inlineView ? 'Inline Properties View already exists.' : 'All properties View already exists.'); return;
      }
    }
    if (action === 'new' || action === 'rename') {
      if (!name) { new Notice('Enter a name for this view.'); this.profileName.focus(); return; }
      if (fold(name) === 'all properties') { new Notice('All properties View already exists.'); return; }
      if (fold(name) === 'inline properties') { new Notice('Inline Properties is a built-in view. Choose another name.'); return; }
      if (prefs.profiles.some(profile => fold(profile.name) === fold(name) && (action === 'new' || profile !== active))) {
        new Notice('A view with that name already exists.'); return;
      }
    }
    if (action === 'new') {
      const id = this.contentEl.ownerDocument.defaultView!.crypto.randomUUID();
      prefs.profiles.push({ id, name, keys, ...(filter ? { filter } : {}), ...(folders.length ? { folders } : {}), ...(this.pinOverrides ? { pinOverrides: { ...this.pinOverrides } } : {}), ...(this.layerOrder !== undefined ? { order: [...this.layerOrder] } : {}) }); prefs.activeProfile = id; prefs.scope = [...keys];
    } else if (!active) return;
    else if (action === 'update') {
      active.keys = keys; active.folders = folders; prefs.scope = [...keys];
      if (filter) active.filter = filter;
      else delete active.filter;
    }
    else if (action === 'rename') active.name = name;
    else {
      prefs.customOrder = active.order ? [...active.order] : undefined;
      prefs.customPinOverrides = active.pinOverrides ? { ...active.pinOverrides } : undefined;
      prefs.profiles = prefs.profiles.filter(profile => profile !== active); prefs.activeProfile = null;
    }
    if (action !== 'rename') {
      this.filterOwner = prefs.profiles.find(item => item.id === prefs.activeProfile) ?? prefs;
      this.savedFilter = action === 'delete' ? undefined : filter;
      this.saveFilterChoice = undefined;
    }
    this.profileName.value = '';
    if (usesTouchLayout(this.contentEl) && this.contentEl.ownerDocument.activeElement === this.profileName) {
      this.profileName.blur();
      this.scopeButton.focus({ preventScroll: true });
    }
    void this.plugin.save(); this.plugin.refresh(); this.render();
  }
  private renderScopeChoices(index = this.activeIndex()): void {
    if (!this.scopeChoices) return;
    const scroll = this.scopeChoices.scrollTop;
    this.scopeChoices.replaceChildren();
    const choices = new Map([...index.properties.values()].map(property => [property.id, property]));
    // Keep absent saved keys editable only without a folder filter. Folder-scoped
    // pickers must not reintroduce properties that have no notes in those folders.
    for (const key of this.folders.length ? [] : this.viewPrefs.scope ?? []) {
      if (!this.filter?.conditions.some(c => c.property === key) && !choices.has(key)) choices.set(key, { id: key, label: key, paths: new Set(), values: new Map() });
    }
    const properties = this.sorted(choices.values()).filter(property => fold(property.label).includes(fold(this.scopeQuery)));
    for (const property of properties) {
      const label = el(this.scopeChoices, 'label', 'pv-scope-choice');
      const checkbox = el(label, 'input'); checkbox.type = 'checkbox';
      checkbox.checked = this.viewPrefs.scope === null || this.viewPrefs.scope.includes(property.id);
      checkbox.dataset.pvFocus = JSON.stringify(['scope', property.id]);
      checkbox.setAttribute('aria-label', `Include ${property.label}`);
      el(label, 'span', '', property.label);
      checkbox.addEventListener('change', () => {
        const scope = new Set(this.viewPrefs.scope ?? this.sourceIndex().properties.keys());
        if (checkbox.checked) scope.add(property.id); else scope.delete(property.id);
        this.viewPrefs.scope = [...scope]; void this.plugin.save(); this.render();
      });
    }
    if (!properties.length) el(this.scopeChoices, 'p', 'pv-hint', 'No matching properties.');
    this.scopeChoices.scrollTop = scroll;
  }
  private matches(text: string, scope: string): boolean {
    if (this.searchScope !== 'any' && this.searchScope !== scope) return false;
    const cached = this.renderTextMatches?.get(text);
    if (cached !== undefined) return cached;
    const matched = fold(text).includes(this.query);
    this.renderTextMatches?.set(text, matched);
    return matched;
  }
  /** Match the row's displayed note count, independently of expansion and pagination. */
  private searchMatchingPaths(property: PropertyNode, node: ValueNode): Set<string> {
    if (!this.query || this.matches(property.label, 'key')) return node.paths;
    if (node !== property && this.matches(node.label, 'value')) return node.paths;
    const cached = this.renderPathMatches?.get(node);
    if (cached) return cached;
    const paths = new Set([...node.paths].filter(path => this.matches(path, 'note')));
    if (node === property) for (const value of property.values.values()) {
      if (this.matches(value.label, 'value')) for (const path of value.paths) paths.add(path);
    }
    this.renderPathMatches?.set(node, paths);
    return paths;
  }
  private updateCondition(i: number, next?: Condition): void {
    if (next && this.filter?.conditions.some((c, j) => i !== j && c.property === next.property &&
      c.operator === next.operator && (!('value' in c) || ('value' in next && c.value === next.value)))) {
      new Notice('This filter already exists.');
      return;
    }
    this.setFilter(changeCondition(this.filter, i, next));
  }

  private stopDateRefresh?: () => void;

  private syncDateRefresh(): void {
    if (!hasRelativeDates(this.filter)) {
      this.stopDateRefresh?.();
      this.stopDateRefresh = undefined;
      return;
    }
    if (this.stopDateRefresh) return;
    const doc = this.contentEl.ownerDocument;
    const win = doc.defaultView!;
    let timer: number;
    let day = new Date().toDateString();
    const schedule = () => {
      win.clearTimeout(timer);
      const now = new Date();
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      timer = win.setTimeout(schedule, midnight.getTime() - now.getTime());
      if (day !== now.toDateString()) {
        day = now.toDateString();
        this.render();
      }
    };
    schedule();
    doc.addEventListener('visibilitychange',schedule);
    win.addEventListener('focus',schedule);
    this.stopDateRefresh = () => {
      win.clearTimeout(timer);
      doc.removeEventListener('visibilitychange',schedule);
      win.removeEventListener('focus',schedule);
    };
  }

  private setFilter(filter: ValueFilter | null): void {
    this.filter = filter;
    this.filterNoteList.reset();
    this.selectedNotes = undefined;
    this.noteAnchor = undefined;
    this.render();
    (this.inlineView ? this.searchToggle : this.scopeButton).focus({ preventScroll: true });
  }

  private get folders(): string[] { return normalizeFolders(this.viewPrefs.folders); }
  private selectedFolderPaths(): Set<string> | null {
    return this.folders.length ? folderPaths(this.filter ? this.sourceIndex().indexedPaths() : this.sourceIndex().paths(), this.folders, excludedFolders(this.plugin.prefs.excludedFolders ?? '')) : null;
  }
  private setFolders(folders: string[]): void {
    const normalized = normalizeFolders(folders);
    if (sameFolders(this.folders, normalized)) return;
    this.viewPrefs.folders = normalized;
    this.selectedNotes = undefined; this.noteAnchor = undefined; this.filterNoteList.reset();
    void this.plugin.save(); this.render();
  }
  private addFolder(folders = this.folders, choose = (path: string) => this.setFolders([...folders, path])): void {
    const items = () => folderChoices(this.app.vault.getAllFolders().map(folder => folder.path), folders, excludedFolders(this.plugin.prefs.excludedFolders ?? ''));
    class FolderSuggest extends FuzzySuggestModal<string> {
      getItems(): string[] { return items(); }
      getItemText(path: string): string { return path; }
      onChooseItem(path: string): void { choose(path); }
    }
    const modal = new FolderSuggest(this.app); modal.setPlaceholder('Find a folder…'); modal.open();
  }
  private renderFolders(): void {
    if (!this.folderRow) return;
    const focused = this.contentEl.ownerDocument.activeElement;
    const focusParent = focused && this.folderRow.contains(focused) ? this.folderRow : undefined;
    const focusLabel = focusParent ? focused?.getAttribute('aria-label') : null;
    const folders = this.folders, excluded = excludedFolders(this.plugin.prefs.excludedFolders ?? '');
    const chips = (parent: HTMLElement) => {
      for (const folder of folders) {
        const chip = el(parent, 'span', 'pv-folder-chip');
        const unavailable = excluded.includes(folder) || isFolderExcluded(folder, excluded) || !this.app.vault.getFolderByPath(folder);
        chip.classList.toggle('is-unavailable', unavailable);
        const label = el(chip, 'span', 'pv-folder-name', folder);
        if (unavailable) { label.title = 'Folder is missing or excluded. The saved filter is retained.'; label.setAttribute('aria-label', `${folder}: missing or excluded`); }
        const remove = this.button(chip, '×', `Remove folder ${folder}`, () => this.setFolders(folders.filter(path => path !== folder)));
        remove.dataset.pvFocus = `folder:${folder}`;
      }
    };
    if (this.folderRow) {
      this.folderRow.replaceChildren(); el(this.folderRow, 'span', 'pv-hint', 'Folders'); chips(this.folderRow);
      this.button(this.folderRow, '+ Add folder', 'Add folder filter', () => this.addFolder());
      if (folders.length) this.button(this.folderRow, 'Clear', 'Clear folder filter', () => this.setFolders([]));
    }
    if (focusParent) {
      const buttons = Array.from(focusParent.querySelectorAll<HTMLButtonElement>('button'));
      (buttons.find(button => button.getAttribute('aria-label') === focusLabel) ?? buttons[0] ?? this.scopeButton).focus({ preventScroll: true });
    }
  }

  private filterPaths(): Set<string> | null {
    const values = this.filter ? matchingNotes(this.sourceIndex(), this.filter) : null;
    return intersectPaths(this.selectedFolderPaths(), values);
  }

  private sourceIndex(): PropertyIndex { return this.inlineView ? this.plugin.inline.index : this.plugin.index; }

  private canEditNotes(property: PropertyNode): boolean { return !this.inlineView && !!noteEditType(property, this.plugin.typeResolver); }

  private activeIndex(paths = this.filterPaths()): PropertyIndex {
    const source = this.sourceIndex();
    return paths ? source.scoped(paths, this.filter ? new Set(this.filter.conditions.map(c => c.property)) : undefined) : source;
  }

  render(): void {
    if (!this.body) return;
    if (this.orderDragging) { this.orderRenderPending = true; return; }
    this.cancelSearchRender();
    this.searchTree?.reset();
    this.orderRenderPending = false;
    this.disposeOrderControls();
    // Per-render caches cannot survive index updates or changes in search scope.
    this.renderTextMatches = new Map();
    this.renderPathMatches = new Map();
    if (this.inlineView && !this.plugin.prefs.showInlineProperties) {
      this.inlineView = false;
      this.plugin.prefs.scope = null; this.plugin.prefs.activeProfile = null; this.plugin.prefs.folders = [];
      void this.plugin.save();
    }
    this.restoreProfileFilter();
    const layer = this.orderLayer;
    if (this.orderSession && (this.propertySort !== 'manual' || layer.target !== this.orderSession.target || layer.field !== this.orderSession.field)) this.orderSession = undefined;
    this.orderActions.hidden = !this.orderSession;
    const expansionContext = JSON.stringify([this.inlineView, this.query, this.searchScope, this.viewPrefs.scope, this.viewPrefs.activeProfile, this.viewPrefs.folders, this.filter]);
    if (expansionContext !== this.expansionContext) {
      this.expansionContext = expansionContext;
      this.searchExpanded = true;
      this.autoExpandSearchNotes = true;
      this.searchPropertyExpansion.clear();
      this.searchValueExpansion.clear();
    }
    const editLabel = this.activeView ? 'Edit view' : 'New view';
    this.editButton.title = editLabel;
    this.editButton.setAttribute('aria-label',editLabel);
    this.scopeButton.disabled = false;
    this.scopeButton.title = 'Choose properties to show';
    this.syncDateRefresh();
    const valuePaths = this.filterPaths();
    const index = this.activeIndex(valuePaths);
    this.syncProfiles();
    this.renderFolders();
    this.disposeNoteMenus();
    this.syncNoteSelection(index);
    this.renderedNotes.clear();
    const focusId = (this.contentEl.ownerDocument.activeElement as HTMLElement | null)?.dataset.pvFocus;
    const scroll = this.body.scrollTop; this.body.replaceChildren();
    if (!this.scopePanel.hidden) this.renderScopeChoices(index);
    const hidden = new Set((this.inlineView ? this.inlinePrefs.hidden ?? '' : this.plugin.prefs.hidden).split('\n').map(fold).filter(Boolean));
    const pinned = this.effectivePins();
    const scope = this.viewPrefs.scope;
    const properties = this.sorted(index.properties.values()).filter(p => !hidden.has(p.id) && (scope === null || scope.includes(p.id)))
      .sort((a, b) => Number(pinned.has(b.id)) - Number(pinned.has(a.id)));
    this.sortButton.title = `Sort: ${sortOptions[this.propertySort]}`;
    // Match the minimum row heights in styles.css for deferred search branches.
    const rowHeight = usesTouchLayout(this.contentEl) ? 44 : 33;
    let visible = 0;
    const searchPaths = new Set<string>();
    // A missing-key match may have no remaining property row to contribute its path.
    if (this.filter && this.query && (this.searchScope === 'note' || this.searchScope === 'any')) {
      for (const path of valuePaths ?? []) if (this.matches(path, 'note')) searchPaths.add(path);
    }
    this.visibleKeys = [];
    for (const property of properties) {
      const keyMatches = !this.query || this.matches(property.label, 'key');
      const noteMatches = (node: ValueNode) => this.searchMatchingPaths(property, node).size > 0;
      // Discard non-matches before sorting or resolving linked note names.
      const candidates = [...property.values.values()].filter(v => keyMatches || this.matches(v.label, 'value') || noteMatches(v));
      const values = sortNodes(candidates, this.plugin.prefs.sort, node => linkedValueSortKey(node, (target, source) => this.app.metadataCache.getFirstLinkpathDest(target, source)));
      if (!keyMatches && !values.length && !noteMatches(property)) continue;
      visible++;
      // Count distinct matching notes, independently of expansion and pagination.
      const matchingPaths = this.searchMatchingPaths(property, property);
      if ((this.filter || this.folders.length) && this.query) for (const path of matchingPaths) searchPaths.add(path);
      this.visibleKeys.push(property.id);
      const group = el(this.body, 'div', 'pv-group');
      group.dataset.pvProperty = property.id;
      const row = el(group, 'div', 'pv-row pv-property-row');
      const expanded = this.propertyExpanded(property.id);
      const toggle = this.iconButton(row, `${expanded ? 'Collapse' : 'Expand'} ${property.label}`, expanded ? 'chevron-down' : 'chevron-right', () => this.toggleProperty(property.id));
      toggle.className = 'pv-toggle'; toggle.tabIndex = -1;
      toggle.dataset.pvFocus = JSON.stringify(['toggle', property.id]); toggle.setAttribute('aria-expanded', String(expanded));
      const button = this.nodeButton(row, property, property, () => this.toggleProperty(property.id), matchingPaths.size);
      button.setAttribute('aria-expanded', String(expanded));
      if (!expanded) continue;
      const children = el(group, 'div', 'pv-values');
      children.dataset.pvProperty = property.id;
      children.addEventListener('focusin', () => this.searchTree?.flush(children), {once: true});
      const eagerProperty = this.selectedNotes?.property === property.id || !!focusId && (JSON.parse(focusId) as string[]).includes(property.id);
      const renderChildren = () => {
        const limit = this.limits.get(property.id) ?? 100;
        for (const value of values.slice(0, limit)) {
          const valueGroup = el(children, 'div', 'pv-value-group');
          const id = JSON.stringify([property.id, value.id]);
          const automaticNotes = this.expandedValues.has(id) || (!!this.query && this.autoExpandSearchNotes && !keyMatches && !this.matches(value.label, 'value') && noteMatches(value));
          const showNotes = this.query ? this.searchValueExpansion.get(id) ?? automaticNotes : automaticNotes;
          const renderValue = () => {
            const valueRow = el(valueGroup, 'div', 'pv-row');
            const toggleValue = () => {
              if (this.query) this.searchValueExpansion.set(id, !showNotes);
              else if (showNotes) this.expandedValues.delete(id); else this.expandedValues.add(id);
              this.render();
            };
            const valueToggle = this.iconButton(valueRow, `${showNotes ? 'Collapse' : 'Expand'} notes for ${property.label}: ${value.label}`, showNotes ? 'chevron-down' : 'chevron-right', toggleValue);
            valueToggle.className = 'pv-toggle'; valueToggle.tabIndex = -1;
            valueToggle.dataset.pvFocus = JSON.stringify(['value-toggle', property.id, value.id]);
            valueToggle.setAttribute('aria-expanded', String(showNotes));
            const matchingCount = this.searchMatchingPaths(property, value).size;
            const valueButton = this.nodeButton(valueRow, property, value, toggleValue, matchingCount);
            valueButton.setAttribute('aria-expanded', String(showNotes));
            if (showNotes) this.renderNotes(valueGroup, property, value, id, keyMatches || this.matches(value.label, 'value'));
            applyTooltips(valueGroup, this.plugin.prefs.showTooltips !== false);
          };
          const noteCount = showNotes ? Math.min(this.searchMatchingPaths(property, value).size, this.limits.get(`notes:${id}`) ?? 100) : 0;
          if (this.query) this.searchTree!.add(valueGroup, (1 + noteCount) * rowHeight, renderValue, eagerProperty); else renderValue();
        }
        if (values.length > limit) {
          const more = this.button(children, `Show more (${values.length - limit})`, 'Show more values', () => {
            more.dataset.pvFocus = JSON.stringify([property.id,values[limit].id]);
            this.limits.set(property.id, limit + 100);
            this.render();
          });
        }
        // Properties with unsupported object values still expose their notes.
        const assigned = new Set([...property.values.values()].flatMap(value => [...value.paths]));
        const otherPaths = new Set([...property.paths].filter(path => !assigned.has(path)));
        if (otherPaths.size) this.renderNotes(children, property, { ...property, paths: otherPaths }, property.id, keyMatches);
      };
      const shownValues = values.slice(0, this.limits.get(property.id) ?? 100);
      let estimatedHeight = shownValues.length * rowHeight;
      if (this.query) for (const value of shownValues) {
        const id = JSON.stringify([property.id, value.id]);
        const automatic = this.expandedValues.has(id) || (this.autoExpandSearchNotes && !keyMatches && !this.matches(value.label, 'value'));
        if (this.searchValueExpansion.get(id) ?? automatic) estimatedHeight += Math.min(this.searchMatchingPaths(property, value).size, this.limits.get(`notes:${id}`) ?? 100) * rowHeight;
      }
      if (this.query) this.searchTree!.add(children, estimatedHeight, renderChildren, eagerProperty); else renderChildren();
    }
    this.renderOrderControls();
    this.allExpanded = this.visibleKeys.length > 0 && this.visibleKeys.every(key => this.propertyExpanded(key));
    const toggleLabel = this.allExpanded ? 'Collapse all properties' : 'Expand all properties';
    this.expandToggle.title = toggleLabel;
    this.expandToggle.setAttribute('aria-label', toggleLabel);
    this.expandToggle.setAttribute('aria-pressed', String(this.allExpanded));
    this.expandToggle.disabled = this.visibleKeys.length === 0;
    setIcon(this.expandToggle, this.allExpanded ? 'chevrons-down-up' : 'chevrons-up-down');
    const displayedPaths = (this.filter || this.folders.length) && this.query ? searchPaths : valuePaths;
    const n = displayedPaths?.size ?? 0;
    const noteCount = `${n} matching ${n === 1 ? 'note' : 'notes'}`;
    this.filterEditor.sync(this.filter,this.savedFilter);
    this.filterNoteList.update(this.filter ? displayedPaths : null, !!this.query && !!valuePaths?.size);
    this.summary.textContent = `${visible} ${visible === 1 ? 'property' : 'properties'} · ${this.filter || this.folders.length ? noteCount : scope === null ? 'Entire vault' : 'Custom selection'}`;
    if (this.inlineView) {
      const pending = this.plugin.inline.pending, failures = this.plugin.inline.failures.size;
      this.summary.textContent += ` · Inline properties${pending ? ` · Indexing ${pending} ${pending === 1 ? 'note' : 'notes'}…` : ''}${failures ? ` · ${failures} ${failures === 1 ? 'note' : 'notes'} could not be read` : ''}`;
    }
    if (!visible) {
      const empty = el(this.body, 'div', 'pv-empty');
      const action = (label: string, run: () => void) => this.button(empty, label, label, run);
      const choose = () => {
        if (this.scopePanel.hidden) this.scopeButton.click();
        else this.scopePanel.querySelector<HTMLInputElement>('.pv-picker-search input')?.focus();
      };
      if (this.folders.length && !this.selectedFolderPaths()?.size) {
        el(empty, 'strong', '', 'No notes in the selected folders.');
        action('Review folders', () => {
          choose();
          this.folderRow?.querySelector('button')?.focus();
        });
      } else if (this.inlineView && !this.filter && this.plugin.inline.pending) {
        empty.textContent = 'Reading inline properties…';
      } else if (this.filter && !valuePaths?.size) {
        el(empty, 'strong', '', 'No notes match this filter.');
        action('Clear filters', () => this.setFilter(null));
      } else if (this.query) {
        setIcon(el(empty, 'span', 'pv-empty-icon'), 'search-x');
        el(empty, 'strong', '', 'No matches for “' + (this.input.value.trim() || this.query) + '”');
        if (valuePaths?.size && properties.length) {
          el(empty, 'span', '', 'Clear the search to see ' + valuePaths.size + (valuePaths.size === 1 ? ' note' : ' notes') + ' in this filtered view.');
        }
        action('Clear search', () => {
          this.query = ''; this.input.value = ''; this.render(); this.input.focus();
        });
      } else if (this.inlineView && !this.filter && !index.properties.size) {
        empty.textContent = 'No inline properties found in included notes.';
      } else {
        el(empty, 'strong', '', scope?.length === 0 ? 'No properties selected.' : 'No matching properties.');
        action('Choose properties', choose);
      }
    }
    applyTooltips(this.contentEl, this.plugin.prefs.showTooltips !== false);
    this.body.scrollTop = scroll;
    if (focusId) Array.from(this.contentEl.querySelectorAll<HTMLElement>('[data-pv-focus]')).find(e => e.dataset.pvFocus === focusId)?.focus({ preventScroll: true });
    this.renderTextMatches = undefined;
    this.renderPathMatches = undefined;
  }
  private nodeButton(row: HTMLElement, property: PropertyNode, node: ValueNode, run: () => void, count = node.paths.size): HTMLButtonElement {
    const isKey = node === property;
    const button = this.button(row, '', `${isKey ? 'Toggle' : 'Show notes with'} ${property.label}${isKey ? '' : ': ' + node.label} (${count})`, run);
    button.className = 'pv-node'; button.dataset.pvFocus = JSON.stringify([property.id, isKey ? null : node.id]);
    this.noteMenuDisposers.push(attachNoteMenu(button, point => {
      this.showMenu(new MouseEvent('contextmenu', { clientX: point.x, clientY: point.y }), property, node);
    }));
    if (isKey) {
      const type = this.inlineView ? 'Inline text' : this.plugin.typeResolver.typeFor(property);
      const icon = el(button, 'span', 'pv-icon pv-type-icon');
      icon.title = `Type: ${type}`;
      icon.setAttribute('aria-hidden', 'true');
      setIcon(icon, this.inlineView ? 'text' : this.plugin.typeResolver.iconFor(property));
    }
    const label = el(button, 'span', 'pv-label', node.label);
    if (this.query && this.matches(node.label, isKey ? 'key' : 'value')) markMatches(label, this.query);
    if (isKey && this.effectivePins().has(property.id)) setIcon(el(button, 'span', 'pv-pin'), 'pin');
    if (!isKey) { const kind = (JSON.parse(node.id) as string[])[0]; if (kind !== 'string') el(button, 'span', 'pv-kind', kind); }
    if (this.plugin.prefs.counts) el(button, 'span', 'pv-count', String(count));
    return button;
  }

  /** File changes should leave scroll, keyboard focus and multi-selection intact. */
  highlightOpenNote(path: string | undefined): void {
    this.contentEl.querySelectorAll<HTMLButtonElement>('.pv-file, .pv-filter-note').forEach(button => {
      if (path && (button.dataset.notePath ?? button.dataset.path) === path) button.setAttribute('aria-current', 'true');
      else button.removeAttribute('aria-current');
    });
  }

  private renderNotes(parent: HTMLElement, property: PropertyNode, node: ValueNode, id: string, ancestorMatches: boolean): void {
    const notes = el(parent, 'div', 'pv-notes');
    const activePath = this.app.workspace.getActiveFile?.()?.path;
    const matchedPaths = !this.query || ancestorMatches ? node.paths : new Set([...node.paths].filter(path => this.matches(path, 'note')));
    const paths = noteRows(matchedPaths, this.plugin.prefs.sort === 'name-desc').map(note => note.path);
    const limitKey = `notes:${id}`; const limit = this.limits.get(limitKey) ?? 100;
    for (const path of paths.slice(0, limit)) {
      const rowId = JSON.stringify(['note', property.id, id, path]);
      const rendered = this.renderedNotes.get(property.id) ?? [];
      rendered.push({ row: rowId, path });
      this.renderedNotes.set(property.id, rendered);
      const row = el(notes, 'div', 'pv-note-row');
      if (this.selectedNotes?.property === property.id) {
        const hit = el(row, 'label', 'pv-checkbox-hit');
        const checkbox = el(hit, 'input', 'pv-note-checkbox');
        checkbox.tabIndex = -1;
        checkbox.type = 'checkbox'; checkbox.checked = this.selectedNotes.paths.has(path);
        checkbox.setAttribute('aria-label', `Select ${path} for ${property.label}`);
        checkbox.dataset.pvFocus = JSON.stringify(['note-select', property.id, id, path]);
        checkbox.addEventListener('click', event => {
          if (event.shiftKey) {
            event.preventDefault();
            this.selectNoteRange(property, rowId, path);
          }
        });
        checkbox.addEventListener('change', () => {
          this.noteAnchor = { property: property.id, row: rowId, context: this.noteSelectionContext() };
          if (!this.selectedNotes) return;
          if (checkbox.checked) this.selectedNotes.paths.add(path); else this.selectedNotes.paths.delete(path);
          this.render();
        });
      }
      const button = this.button(row, '', path, () => {}); button.className = 'pv-file';
      button.dataset.pvFocus = rowId;
      button.dataset.notePath = path;
      if (path === activePath) button.setAttribute('aria-current', 'true');
      button.classList.toggle('is-selected', this.selectedNotes?.property === property.id && this.selectedNotes.paths.has(path));
      if (this.canEditNotes(property)) {
        button.setAttribute('aria-haspopup', 'menu');
        button.setAttribute('aria-pressed',String(button.classList.contains('is-selected')));
        button.setAttribute('aria-keyshortcuts','Space Shift+ArrowUp Shift+ArrowDown');
        this.noteMenuDisposers.push(attachNoteMenu(button, point => this.showNoteMenu(point, property, path, rowId)));
        button.addEventListener('keydown', event => {
          if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
          if (event.key === ' ' && !event.shiftKey) {
            event.preventDefault(); event.stopPropagation();
            if (!event.repeat) this.toggleNoteSelection(property,rowId,path);
            return;
          }
          if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault(); event.stopPropagation();
            if (!event.repeat) openNote(false);
            return;
          }
          if (!event.shiftKey || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return;
          event.preventDefault(); event.stopPropagation();
          const notes = this.orderedRenderedNotes(property);
          const index = notes.findIndex(note => note.row === rowId);
          const next = notes[index + (event.key === 'ArrowDown' ? 1 : -1)];
          if (!next) return;
          const selected = new Set(this.selectedNotes?.property === property.id ? this.selectedNotes.paths : []);
          selected.add(path); selected.add(next.path);
          this.selectedNotes = { property: property.id, paths:selected, context: this.noteSelectionContext() };
          this.render();
          Array.from(this.body.querySelectorAll<HTMLElement>('.pv-file')).find(note => note.dataset.pvFocus === next.row)?.focus();
        });
      }
      setIcon(el(button, 'span', 'pv-icon'), 'file-text');
      const name = el(button, 'span', 'pv-note-name', path.slice(path.lastIndexOf('/') + 1).replace(/\.md$/i, ''));
      const folder = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '';
      const location = folder ? el(button, 'small', 'pv-note-path', folder) : undefined;
      if (this.query && this.matches(path, 'note')) {
        markMatches(name, this.query, path, path.lastIndexOf('/') + 1);
        if (location) markMatches(location, this.query, path);
      }
      const openNote = (newTab:boolean) => {
        if (this.canEditNotes(property)) this.noteAnchor = { property: property.id, row: rowId, context: this.noteSelectionContext() };
        else this.noteAnchor = undefined;
        this.selectedNotes = undefined;
        this.render();
        const file = this.app.vault.getAbstractFileByPath(path);
        if (file instanceof TFile) void this.app.workspace.getLeaf(newTab).openFile(file).catch(() => new Notice('Unable to open note.'));
      };
      button.addEventListener('click', event => {
        const modifiedOpen = event.ctrlKey || event.metaKey;
        if (this.canEditNotes(property)) {
          if (!modifiedOpen && event.shiftKey) {
            event.preventDefault();
            this.selectNoteRange(property, rowId, path);
            return;
          }
          if (!modifiedOpen && (event.altKey || (usesTouchLayout(this.contentEl) && this.selectedNotes?.property === property.id))) {
            event.preventDefault();
            this.toggleNoteSelection(property,rowId,path);
            return;
          }
        }
        openNote(modifiedOpen);
      });
    }
    if (paths.length > limit) {
      const more = this.button(notes, 'Show more notes', 'Show 100 more notes', () => {
        // Reuse the tree's focus restoration to land on the first newly revealed note.
        more.dataset.pvFocus = JSON.stringify(['note',property.id,id,paths[limit]]);
        this.limits.set(limitKey, limit + 100);
        this.render();
      });
    }
  }

  private toggleNoteSelection(property:PropertyNode, row:string, path:string): void {
    const paths = new Set(this.selectedNotes?.property === property.id ? this.selectedNotes.paths : []);
    const context = this.noteSelectionContext();
    if (paths.has(path)) paths.delete(path);
    else {
      paths.add(path);
      this.noteAnchor = {property:property.id,row,context};
    }
    this.selectedNotes = {property:property.id,paths,context};
    this.render();
  }

  private orderedRenderedNotes(property: PropertyNode): Array<{row: string; path: string}> {
    const branch = Array.from(this.body.querySelectorAll<HTMLElement>('.pv-values')).find(element => element.dataset.pvProperty === property.id);
    if (branch) this.searchTree?.flush(branch);
    const rows = new Map((this.renderedNotes.get(property.id) ?? []).map(note => [note.row, note]));
    return Array.from(this.body.querySelectorAll<HTMLElement>('.pv-file')).flatMap(button => {
      const note = rows.get(button.dataset.pvFocus ?? ''); return note ? [note] : [];
    });
  }

  private selectNoteRange(property: PropertyNode, row: string, path: string): void {
    const context = this.noteSelectionContext();
    const notes = this.orderedRenderedNotes(property);
    const anchor = this.noteAnchor;
    const start = anchor?.property === property.id && anchor.context === context
      ? notes.findIndex(note => note.row === anchor.row) : -1;
    const end = notes.findIndex(note => note.row === row);
    const paths = start >= 0 && end >= 0
      ? notes.slice(Math.min(start, end), Math.max(start, end) + 1).map(note => note.path)
      : [path];
    if (start < 0) this.noteAnchor = { property: property.id, row, context };
    const selected = new Set(this.selectedNotes?.property === property.id ? this.selectedNotes.paths : []);
    for (const path of paths) selected.add(path);
    this.selectedNotes = { property: property.id, paths: selected, context };
    this.render();
  }

  private onSelectionKeydown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape' && this.selectedNotes) {
      event.preventDefault(); event.stopPropagation();
      this.selectedNotes = undefined; this.noteAnchor = undefined;
      this.render();
    }
  };

  private disposeNoteMenus(): void {
    for (const dispose of this.noteMenuDisposers) dispose();
    this.noteMenuDisposers = [];
  }

  private noteSelectionContext(): string {
    return JSON.stringify([this.query, this.searchScope, this.plugin.prefs.scope, this.plugin.prefs.hidden, this.plugin.prefs.excludedFolders, this.filter, this.inlineView, this.viewPrefs.folders]);
  }

  private syncNoteSelection(index: PropertyIndex): void {
    if (this.noteAnchor?.context !== this.noteSelectionContext()) this.noteAnchor = undefined;
    let selection = this.selectedNotes;
    const property = selection && index.properties.get(selection.property);
    if (selection && (!property || !this.canEditNotes(property) || selection.context !== this.noteSelectionContext())) {
      this.selectedNotes = selection = undefined;
    }
    this.selectionBar.replaceChildren();
    this.selectionBar.hidden = !selection;
    if (!selection || !property) return;
    for (const path of selection.paths) if (!property.paths.has(path)) selection.paths.delete(path);
    el(this.selectionBar, 'span', 'pv-selection-count', `${selection.paths.size} selected · ${property.label}`);
    const change = this.button(this.selectionBar, `Change ${property.label}…`, `Change ${property.label} for selected notes`, () => {
      this.plugin.changeNoteValue(property, [...selection.paths], () => { this.selectedNotes = undefined; this.noteAnchor = undefined; this.render(); });
    });
    change.disabled = selection.paths.size === 0;
    this.button(this.selectionBar, 'Cancel', 'Cancel note selection', () => { this.selectedNotes = undefined; this.noteAnchor = undefined; this.render(); });
  }

  private showNoteMenu(point: { x: number; y: number }, property: PropertyNode, path: string, row: string): void {
    const menu = new Menu();
    const selection = this.selectedNotes;
    const paths = selection?.property === property.id && selection.paths.has(path) ? [...selection.paths] : [path];
    menu.addItem(item => item.setTitle(`Change ${property.label}…`).setIcon('pencil').onClick(() => {
      this.plugin.changeNoteValue(property, paths, () => { this.selectedNotes = undefined; this.noteAnchor = undefined; this.render(); });
    }));
    menu.addItem(item => item.setTitle('Select notes…').setIcon('list-checks').onClick(() => {
      this.noteAnchor = { property: property.id, row, context: this.noteSelectionContext() };
      this.selectedNotes = { property: property.id, paths: new Set([path]), context: this.noteSelectionContext() };
      this.render();
    }));
    menu.showAtPosition(point);
  }

  private queryFor(property: PropertyNode, node: ValueNode): string {
    if (this.inlineView) return inlineQuery(property.label, property === node ? undefined : (JSON.parse(node.id) as string[])[0] === 'empty' ? '' : node.label);
    if (property === node) return propertyQuery(property.label);
    const [kind] = JSON.parse(node.id) as string[];
    return propertyQuery(property.label, node.label, kind === 'empty');
  }

  private async copy(text: string): Promise<void> {
    try { await this.contentEl.ownerDocument.defaultView!.navigator.clipboard.writeText(text); new Notice('Copied to clipboard.'); }
    catch { new Notice('Clipboard unavailable.'); }
  }

  private async search(property: PropertyNode, node: ValueNode): Promise<void> {
    const query = this.queryFor(property, node);
    let created: WorkspaceLeaf | null = null;
    try {
      // The Search view is a host-internal interface; check it before use.
      let leaf = this.app.workspace.getLeavesOfType('search')[0];
      if (!leaf) {
        const newLeaf = this.app.workspace.getLeftLeaf(true) ?? this.app.workspace.getLeaf(true);
        created = newLeaf; leaf = newLeaf;
        await newLeaf.setViewState({ type: 'search', active: true });
      }
      // Since Obsidian 1.7.2, a background leaf may still hold a DeferredView.
      // Revealing it also waits for loading; read leaf.view only after that completes.
      await this.app.workspace.revealLeaf(leaf);
      const view = leaf.view as unknown as { setQuery?: (query: string) => void };
      if (typeof view.setQuery !== 'function') {
        created?.detach(); created = null;
        new Notice('Enable the Search core plugin to use Open in Search.'); return;
      }
      view.setQuery(query);
      created = null;
      if (this.inlineView) new Notice('Inline Search matches text on the same line and can include code examples or other fields.');
      if (!this.inlineView && node !== property && (JSON.parse(node.id) as string[])[0] === 'empty') {
        new Notice('Search matches null properties; the local empty row also includes blank strings and empty lists.');
      }
    } catch {
      if (created) {
        created.detach(); created = null;
        new Notice('Enable the Search core plugin to use Open in Search.'); return;
      }
      new Notice('Could not open Search. Your notes remain available in the property tree.');
    }
  }

  private showMenu(event: MouseEvent, property: PropertyNode, node: ValueNode): void {
    const menu = new Menu();
    const matches = this.searchMatchingPaths(property, node);
    const kind = node === property ? undefined : (JSON.parse(node.id) as [PropertyValueKind, string])[0];
    const label = node === property ? property.label : `${property.label} = ${node.label}`;
    const count = (n: number) => `${n} ${n === 1 ? 'note' : 'notes'}`;
    const search = this.input.value.trim() || this.query;
    const included = [this.folders.join(', '), this.filter ? 'Filtered notes' : ''].filter(Boolean).join(' · ') || 'All included folders';
    const review: EditScope = {label:included, search, visible:matches};
    const narrowed: EditScope = {label:search ? 'Search results · ' + search : included, search, visible:matches};
    const scope = matches.size === node.paths.size ? count(matches.size)
      : `${matches.size} shown of ${count(node.paths.size)}`;
    menu.addItem(item => item.setTitle(`${label} · ${scope}`).setIsLabel(true));
    menu.addSeparator();
    if (node !== property) {
      for (const exclude of [false, true]) {
        menu.addItem(item => item.setTitle(exclude ? 'Exclude this value' : 'Filter by value')
          .setIcon(exclude ? 'filter-x' : 'filter').onClick(() =>
            this.updateCondition(this.filter?.conditions.length ?? 0, fromValue(property, node, exclude))));
      }
      menu.addSeparator();
    }
    menu.addItem(item => item.setTitle('Open in Search').setIcon('search').onClick(() => { void this.search(property, node); }));
    menu.addItem(item => item.setTitle('Copy search query').setIcon('copy').onClick(() => { void this.copy(this.queryFor(property, node)); }));
    menu.addItem(item => item.setTitle('Copy matching note links').setIcon('link').onClick(() => {
      void this.copy([...node.paths].sort(natural).map(path => `[[${path.replace(/\.md$/, '')}]]`).join('\n'));
    }));
    menu.addSeparator();
    if (node === property) {
      if (this.propertySort === 'manual' && this.orderSession) {
        const group = this.orderGroup(property.id), index = group.indexOf(property.id);
        for (const [action, title, icon] of [['up','Move up','arrow-up'],['down','Move down','arrow-down'],['top','Move to top','arrow-up-to-line'],['bottom','Move to bottom','arrow-down-to-line']] as const) {
          const disabled = index < 0 || (action === 'up' || action === 'top' ? index === 0 : index === group.length - 1);
          menu.addItem(item => item.setTitle(title).setIcon(icon).setDisabled(disabled).onClick(() => this.reorderProperty(property.id, action)));
        }
      }
      menu.addItem(item => item.setTitle('Rename property…').setIcon('pencil').onClick(() => this.inlineView ? this.plugin.editInline(property, 'rename-property', undefined, review) : this.plugin.renameProperty(property, review)));
      const pinned = this.effectivePins().has(property.id);
      menu.addItem(item => item.setTitle(pinned ? 'Unpin property' : 'Pin property').setIcon('pin').onClick(() => {
        this.togglePin(property.id);
      }));
      menu.addItem(item => item.setTitle('Hide property').setIcon('eye-off').onClick(() => {
        if (this.inlineView) this.inlinePrefs.hidden = `${this.inlinePrefs.hidden ?? ''}\n${property.label}`;
        else this.plugin.prefs.hidden += `\n${property.label}`; void this.plugin.save(); this.render();
        new Notice('Property hidden. Restore it in Supercharged Properties settings.');
      }));
    }
    if (this.inlineView) menu.addItem(item => item.setTitle('Convert to YAML property…').setIcon('arrow-right-left').onClick(() => {
      const paths = [...node.paths];
      this.plugin.convertInline(property, paths.sort(natural), review);
    }));
    if (this.inlineView) menu.addItem(item => item.setTitle(node === property ? 'Replace selected values…' : 'Rename value…').setIcon('pencil').onClick(() => this.plugin.editInline(property, 'replace-values', node === property ? undefined : node, {...review,visible:this.searchMatchingPaths(property,property)})));
    if (node !== property) {
      const addEdit = (title: string, mode: ValueEditMode, icon = 'pencil') => menu.addItem(item => item.setTitle(title).setIcon(icon).onClick(() => this.plugin.editValue(property, node, mode, review)));
      if (!this.inlineView && kind !== 'empty') {
        addEdit('Rename value…', 'rename');
        if ([...property.values.values()].some(value => value !== node && (JSON.parse(value.id) as string[])[0] === kind)) addEdit('Merge value…', 'merge', 'merge');
        if (kind === 'string' && !isWikilink(node.label)) {
          addEdit('Convert to wikilink…', 'wikilink');
          if (supportsTextSplit(property, this.plugin.typeResolver)) addEdit('Split into list…', 'split');
        }
      }
    }
    if (!this.inlineView) {
      if (kind !== 'empty') menu.addSeparator();
      for (const mode of ['add', 'remove'] as const) {
        const title = mode === 'add' ? 'Add properties to' : 'Remove properties from';
        menu.addItem(item => item.setTitle(`${title} ${count(matches.size)}…`)
          .setIcon(mode === 'add' ? 'list-plus' : 'list-minus').onClick(() => {
            const paths = [...matches];
            this.plugin.openBulkProperties(mode, () => resolveTreeScope(this.app.vault, paths, label + ' · ' + narrowed.label,
              path => this.plugin.includesPath(path), node === property));
          }));
      }
    }
    if (node === property) {
      menu.addSeparator();
      menu.addItem(item => item.setTitle('Delete property…').setIcon('trash-2').setWarning(true).onClick(() =>
        this.inlineView ? this.plugin.editInline(property, 'delete-property', undefined, review) : this.plugin.deleteProperty({ ...property, paths: matches }, narrowed)));
    } else if (!this.inlineView && kind !== 'empty') {
      menu.addSeparator();
      menu.addItem(item => item.setTitle('Delete value…').setIcon('trash-2').setWarning(true).onClick(() =>
        this.plugin.editValue(property, node, 'delete', review)));
    }
    menu.showAtMouseEvent(event);
  }

}

class PreferencesTab extends PluginSettingTab {
  constructor(private plugin: SuperchargedPropertiesPlugin) { super(plugin.app, plugin); }
  getSettingDefinitions() {
    // New hosts index these definitions; display() keeps compatibility with Obsidian 1.7.2.
    return [
      { name: 'Include subfolders by default', desc: 'Default folder scope for Add and Remove properties.', render: (setting: Setting) => {
        setting.addToggle(toggle=>toggle.setValue(this.plugin.prefs.bulkIncludeSubfolders).onChange(async value=>{this.plugin.prefs.bulkIncludeSubfolders=value;await this.plugin.save();}));
      } },
      { name: 'Default when a note already has the property', render: (setting: Setting) => {
        setting.addDropdown(dropdown=>dropdown.addOptions({skip:'Skip',merge:'Merge into list',overwrite:'Overwrite'}).setValue(this.plugin.prefs.bulkExistsMode).onChange(async value=>{this.plugin.prefs.bulkExistsMode=bulkSettings({bulkExistsMode:value}).bulkExistsMode;await this.plugin.save();}));
      } },
      { name: 'List delimiter', desc: 'One character used to separate list items in Add properties.', render: (setting: Setting) => {
        setting.addText(text=>text.setValue(this.plugin.prefs.bulkListDelimiter).onChange(async value=>{if(!validDelimiter(value)){text.setValue(this.plugin.prefs.bulkListDelimiter);new Notice('Use exactly one character.');return;}this.plugin.prefs.bulkListDelimiter=value;await this.plugin.save();}));
      } },
      { name: 'Show inline properties', desc: 'Add a separate Inline Properties view for Dataview-style fields in note bodies. Reads Markdown notes in included folders; no Dataview plugin is required.', render: (setting: Setting) => {
        setting.addToggle(toggle => toggle.setValue(this.plugin.prefs.showInlineProperties).onChange(value => this.plugin.setShowInlineProperties(value)));
      } },
      { name: 'Show tooltips', desc: 'Show hover hints on the property browser controls and rows. Turning this off keeps screen-reader labels and note previews available.', render: (setting: Setting) => {
        setting.addToggle(toggle => toggle.setValue(this.plugin.prefs.showTooltips).onChange(async value => {
          this.plugin.prefs.showTooltips = value; this.plugin.explorerCounts?.refreshDisplay(); await this.plugin.save();
        }));
      } },
      { name: 'Show note counts', render: (setting: Setting) => {
        setting.addToggle(toggle => toggle.setValue(this.plugin.prefs.counts).onChange(async value => {
          this.plugin.prefs.counts = value; await this.plugin.save();
        }));
      } },
      { name: 'Sort by', desc: 'Manual lets you drag properties into your own order.', render: (setting: Setting) => {
        setting.addDropdown(dropdown => dropdown.addOptions(sortOptions).setValue(this.plugin.prefs.sort).onChange(async value => {
          if (this.plugin.prefs.sort !== 'manual') this.plugin.prefs.lastAutomaticSort = this.plugin.prefs.sort;
          this.plugin.prefs.sort = sortOrder(value);
          if (this.plugin.prefs.sort !== 'manual') this.plugin.prefs.lastAutomaticSort = this.plugin.prefs.sort;
          await this.plugin.save();
        }));
      } },
      { name: 'Excluded folders', desc: 'One vault-relative folder path per line, for example Templates or Resources/Templates. Includes subfolders; paths are case-sensitive, not patterns. Excluded notes are omitted from the tree, counts, copied links, and new bulk edits. Leave empty to include all folders.', render: (setting: Setting) => {
        setting.addTextArea(text => text.setValue(this.plugin.prefs.excludedFolders).onChange(value => this.plugin.setExcludedFolders(value)));
      } },
      { name: 'Hidden inline properties', desc: 'One inline property name per line. Does not hide YAML properties.', render: (setting: Setting) => {
        setting.addTextArea(text => text.setValue(this.plugin.prefs.inlineViews.hidden ?? '').onChange(async value => {
          this.plugin.prefs.inlineViews.hidden = value; await this.plugin.save();
        }));
      } },
      { name: 'Hidden properties', desc: 'One property name per line. Leave empty to show all YAML properties.', render: (setting: Setting) => {
        setting.addTextArea(text => text.setValue(this.plugin.prefs.hidden).onChange(async value => {
          this.plugin.prefs.hidden = value; await this.plugin.save();
        }));
      } },
      { name: 'Refresh property index', desc: 'Refresh the tree and property types if they appear out of date. Rescans inline fields when enabled.', render: (setting: Setting) => {
        setting.addButton(button => button.setButtonText('Refresh').onClick(() => {
          this.plugin.rebuild(true);
          new Notice('Property index refresh started.');
        }));
      } },
      ...explorerCountsSettingDefinitions(
        () => this.plugin.explorerCountsSettings(),
        patch => this.plugin.updateExplorerCounts(patch)
      )
    ];
  }
  display(): void {
    this.containerEl.replaceChildren();
    for (const definition of this.getSettingDefinitions()) {
      const setting = new Setting(this.containerEl).setName(definition.name);
      if (definition.desc) setting.setDesc(definition.desc);
      definition.render(setting);
    }
  }
}
