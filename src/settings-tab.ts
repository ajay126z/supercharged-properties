// SPDX-License-Identifier: MIT
import { Notice, PluginSettingTab, Setting, setIcon } from 'obsidian';
import type Plugin from './main';
import { fold } from './index';
import { sortOptions, sortOrder } from './sorting';
import { bulkSettings, validDelimiter } from './bulk-properties';
import { explorerCountsSettingDefinitions } from './explorer-counts/explorer-counts';
import { formatCount } from './explorer-counts/counting';
import { chips, entries, findField, SettingsPicker, type ListKind, type Choice } from './settings-picker';

interface Row {
  name: string;
  desc?: string;
  aliases?: string[];
  searchable?: boolean;
  render: (setting: Setting) => void;
  dependent?: boolean;
}
interface Group {
  name: string;
  icon: string;
  summary: () => string;
  rows: Row[];
}

const types: Record<string, string> = {
  text: 'Text',
  multitext: 'List',
  number: 'Number',
  checkbox: 'Checkbox',
  date: 'Date',
  datetime: 'Date & time',
  tags: 'Tags',
  aliases: 'Aliases'
};

export class PreferencesTab extends PluginSettingTab {
  constructor(private plugin: Plugin) {
    super(plugin.app, plugin);
  }

  private choices(kind: ListKind): Choice[] {
    const plugin = this.plugin;
    if (kind === 'folders')
      return plugin.app.vault
        .getAllFolders()
        .filter((folder) => folder.path && folder.path !== '/')
        .map((folder) => ({ label: folder.path, icon: 'folder' }));
    const inline = kind === 'inline';
    const index = inline ? plugin.inline.index : plugin.index;
    return [...index.properties.values()]
      .filter((p) => !/[\r\n]/.test(p.label))
      .map((p) => ({
        label: p.label,
        icon: inline ? 'text' : plugin.typeResolver.iconFor(p),
        type: inline ? 'Text' : (types[plugin.typeResolver.typeFor(p)] ?? 'Text')
      }));
  }

  private read(kind: ListKind): string {
    const prefs = this.plugin.prefs;
    return kind === 'folders'
      ? prefs.excludedFolders
      : kind === 'inline'
        ? (prefs.inlineViews.hidden ?? '')
        : prefs.hidden;
  }

  private listRow(kind: ListKind, name: string, desc: string, refresh: () => void): Row {
    return {
      name,
      desc,
      aliases: kind === 'yaml' ? ['Hidden properties'] : [],
      render: (setting) => {
        const root = setting.settingEl;
        root.classList.add('pv-pref-list');
        const tags = root.createDiv({ cls: 'pv-pref-chips' });
        const read = () => this.read(kind);
        const commit = (values: string[]) => {
          const text = values.join('\n');
          if (text === read()) return;
          if (kind === 'folders') void this.plugin.setExcludedFolders(text);
          else {
            const prefs = this.plugin.prefs;
            if (kind === 'yaml') prefs.hidden = text;
            else prefs.inlineViews.hidden = text;
            void this.plugin.save();
          }
          draw();
          refresh();
        };
        const draw = () =>
          chips(tags, entries(kind, read()), (value) => {
            commit(entries(kind, read()).filter((x) => x !== value));
            root.querySelector('button')?.focus({ preventScroll: true });
          });
        const add = setting.controlEl.createEl('button', {
          cls: 'pv-pref-add',
          attr: {
            type: 'button',
            'aria-haspopup': 'dialog',
            'aria-label': 'Add to ' + name
          }
        });
        setIcon(add.createSpan(), 'plus');
        add.createSpan({ text: kind === 'folders' ? 'Add folder' : 'Add property' });
        add.onclick = () =>
          new SettingsPicker(this.plugin.app, kind, name, this.choices(kind), read(), read, commit).open();
        draw();
      }
    };
  }

  private preview(element: HTMLElement, explorer: boolean): void {
    const opts = this.plugin.explorerCountsSettings();
    const enabled = explorer ? opts.enabled : this.plugin.prefs.counts;
    element.replaceChildren();
    const tree = element.createDiv();
    const line = (label: string, value: string | null, child = false) => {
      const row = tree.createDiv({ cls: 'pv-pref-line' });
      if (child) row.classList.add('pv-pref-child');
      setIcon(row.createSpan(), child ? 'chevron-right' : 'chevron-down');
      if (explorer || !child) setIcon(row.createSpan(), explorer ? 'folder' : 'text');
      row.createSpan({ text: label });
      if (enabled && value) row.createEl('strong', { text: value });
    };
    let hint = 'Matching notes in this view';
    if (explorer) {
      // Illustrative folder tree, independent of vault size and private note names.
      const direct = opts.countAllFiles ? 4 : 3;
      const design = opts.countAllFiles ? 7 : 5;
      const total = direct + design + (opts.skipExcludedFolders ? 0 : 2);
      const badge = (direct: number, total = direct) => formatCount({ direct, total }, opts.mode, opts.hideZero);
      line('Projects', badge(direct, total));
      line('Design', badge(design), true);
      line('Drafts', badge(0), true);
      hint = { both: 'Direct · total', direct: 'Direct only', total: 'Including subfolders' }[opts.mode];
    } else {
      line('status', '6');
      line('active', '4', true);
      line('done', '2', true);
    }
    element.createEl('small', { text: 'Example · ' + (enabled ? hint : 'Counts hidden') });
  }

  private groups(refresh: () => void, updates: (() => void)[]): Group[] {
    const plugin = this.plugin,
      prefs = plugin.prefs;
    const explorer = () => plugin.explorerCountsSettings();
    const toggle = (
      name: string,
      desc: string,
      value: () => boolean,
      change: (v: boolean) => Promise<void>
    ): Row => ({
      name,
      desc,
      render: (s) => {
        s.addToggle((t) =>
          t.setValue(value()).onChange(async (v) => {
            const result = change(v);
            refresh();
            await result;
          })
        );
      }
    });
    const preview = (row: Row, folder: boolean): Row => ({
      ...row,
      render: (s) => {
        row.render(s);
        s.settingEl.classList.add('pv-pref-count');
        const example = s.settingEl.createDiv({ cls: 'pv-pref-example' });
        const update = () => this.preview(example, folder);
        updates.push(update);
        update();
      }
    });
    const [master, ...options] = explorerCountsSettingDefinitions(explorer, async (patch) => {
      const result = plugin.updateExplorerCounts(patch);
      refresh();
      await result;
    });
    const count = (kind: ListKind) => entries(kind, this.read(kind)).length;
    const mode = () => ({ skip: 'Skip', merge: 'Merge into list', overwrite: 'Overwrite' })[prefs.bulkExistsMode];
    return [
      {
        name: 'Sidebar',
        icon: 'panels-top-left',
        summary: () => (prefs.showInlineProperties ? 'YAML + Inline' : 'YAML'),
        rows: [
          {
            name: 'Sort properties by',
            aliases: ['Sort by'],
            render: (s) => {
              s.addDropdown((d) =>
                d
                  .addOptions(sortOptions)
                  .setValue(prefs.sort)
                  .onChange(async (value) => {
                    if (prefs.sort !== 'manual') prefs.lastAutomaticSort = prefs.sort;
                    prefs.sort = sortOrder(value);
                    if (prefs.sort !== 'manual') prefs.lastAutomaticSort = prefs.sort;
                    await plugin.save();
                  })
              );
            }
          },
          toggle(
            'Show tooltips',
            'Show hints when you hover over controls.',
            () => prefs.showTooltips,
            (v) => {
              prefs.showTooltips = v;
              plugin.explorerCounts?.refreshDisplay();
              return plugin.save();
            }
          ),
          toggle(
            'Show inline properties',
            'Read field:: value pairs in note bodies in a separate view. Dataview is optional.',
            () => prefs.showInlineProperties,
            (v) => plugin.setShowInlineProperties(v)
          )
        ]
      },
      {
        name: 'Folders & visibility',
        icon: 'eye-off',
        summary: () => {
          const n = count('folders');
          return n + (n === 1 ? ' folder' : ' folders') + ' · ' + (count('yaml') + count('inline')) + ' hidden';
        },
        rows: [
          this.listRow(
            'folders',
            'Excluded folders',
            'Omit folders and subfolders from the tree, copied links and new bulk edits.',
            refresh
          ),
          this.listRow('yaml', 'Hidden YAML properties', 'Hide fields from the YAML tree only.', refresh),
          this.listRow('inline', 'Hidden inline properties', 'Hide fields from the Inline tree only.', refresh)
        ]
      },
      {
        name: 'Note counts',
        icon: 'layers',
        summary: () =>
          [prefs.counts ? 'Sidebar' : '', explorer().enabled ? 'Explorer' : ''].filter(Boolean).join(' + ') ||
          'Off',
        rows: [
          preview(
            {
              ...toggle(
                'Sidebar note counts',
                'Count matching notes beside each property and value.',
                () => prefs.counts,
                (v) => {
                  prefs.counts = v;
                  return plugin.save();
                }
              ),
              aliases: ['Show note counts']
            },
            false
          ),
          preview(master, true),
          ...options.map((row) => ({ ...row, dependent: true }))
        ]
      },
      {
        name: 'Bulk editing',
        icon: 'list-checks',
        summary: mode,
        rows: [
          toggle(
            'Include subfolders',
            'Include nested notes in Add and Remove properties.',
            () => prefs.bulkIncludeSubfolders,
            (v) => {
              prefs.bulkIncludeSubfolders = v;
              return plugin.save();
            }
          ),
          {
            name: 'Existing properties',
            desc: 'When a note already has the property.',
            aliases: ['Default when a note already has the property'],
            render: (s) => {
              s.addDropdown((d) =>
                d
                  .addOptions({ skip: 'Skip', merge: 'Merge into list', overwrite: 'Overwrite' })
                  .setValue(prefs.bulkExistsMode)
                  .onChange(async (v) => {
                    prefs.bulkExistsMode = bulkSettings({ bulkExistsMode: v }).bulkExistsMode;
                    refresh();
                    await plugin.save();
                  })
              );
              const help = s.infoEl.createDiv({ cls: 'pv-pref-help' });
              const explain = () => {
                help.textContent = {
                  skip: 'Keep existing values.',
                  merge: 'Combine existing and new values in a list.',
                  overwrite: 'Replace the existing value after confirmation.'
                }[prefs.bulkExistsMode];
              };
              updates.push(explain);
              explain();
            }
          },
          {
            name: 'List delimiter',
            desc: 'Separate list items with one character.',
            render: (s) => {
              s.addText((t) => {
                t.setValue(prefs.bulkListDelimiter).onChange(async (value) => {
                  if (!value) return;
                  if (!validDelimiter(value)) {
                    t.setValue(prefs.bulkListDelimiter);
                    new Notice('Use exactly one character.');
                    return;
                  }
                  prefs.bulkListDelimiter = value;
                  await plugin.save();
                });
                t.inputEl.addEventListener('blur', () => {
                  t.setValue(prefs.bulkListDelimiter);
                });
                t.inputEl.classList.add('pv-pref-delimiter');
              });
            }
          }
        ]
      },
      {
        name: 'Maintenance',
        icon: 'refresh-cw',
        summary: () => 'Index',
        rows: [
          {
            name: 'Refresh property index',
            desc: 'Rebuild the tree and reread property types. Rescan inline fields when enabled.',
            render: (s) => {
              s.addButton((b) =>
                b.setButtonText('Refresh').onClick(() => {
                  plugin.rebuild(true);
                  new Notice('Property index refresh started.');
                })
              );
            }
          }
        ]
      }
    ];
  }

  // The host indexes these rows on 1.13+. The legacy display path renders the same controls.
  getSettingDefinitions(): Row[] {
    let open = 'Sidebar',
      query = '';
    let search: HTMLInputElement | undefined, empty: HTMLElement | undefined;
    const updates: (() => void)[] = [];
    const refresh = () => {
      for (const update of updates) update();
    };
    const sections = this.groups(refresh, updates);
    const matches = (group: Group) =>
      !query ||
      fold([group.name, ...group.rows.flatMap((r) => [r.name, r.desc, ...(r.aliases ?? [])])].join(' ')).includes(
        query
      );
    const definitions: Row[] = [
      {
        name: 'Search settings',
        searchable: false,
        render: (s) => {
          updates.length = 0;
          const root = s.settingEl;
          root.replaceChildren();
          root.classList.add('pv-pref-search');
          search = findField(root, 'Search settings…');
          search.value = query;
          empty = root.createDiv({ cls: 'pv-pref-help', text: 'No matching settings.', attr: { role: 'status' } });
          const filter = () => {
            empty!.hidden = sections.some(matches);
          };
          updates.push(filter);
          filter();
          search.oninput = () => {
            query = fold(search!.value);
            refresh();
          };
        }
      }
    ];
    for (const group of sections) {
      const expanded = () => (query ? matches(group) : open === group.name);
      definitions.push({
        name: group.name,
        searchable: false,
        render: (s) => {
          const root = s.settingEl;
          root.classList.add('pv-pref-heading');
          root.replaceChildren();
          const button = root.createEl('button', { attr: { type: 'button', 'aria-label': group.name } });
          setIcon(button.createSpan(), group.icon);
          button.createSpan({ text: group.name });
          const summary = button.createSpan({ cls: 'pv-pref-summary' });
          const chevron = button.createSpan();
          button.onclick = () => {
            open = query || open !== group.name ? group.name : '';
            query = '';
            if (search) search.value = '';
            refresh();
            button.scrollIntoView?.({ block: 'nearest' });
          };
          const update = () => {
            root.hidden = !matches(group);
            button.setAttribute('aria-expanded', String(expanded()));
            setIcon(chevron, expanded() ? 'chevron-down' : 'chevron-right');
            summary.textContent = group.summary();
            button.setAttribute('aria-description', summary.textContent);
          };
          updates.push(update);
          update();
        }
      });
      for (const row of group.rows) {
        definitions.push({
          ...row,
          aliases: [group.name, ...(row.aliases ?? [])],
          render: (s) => {
            s.settingEl.classList.add('pv-pref-row');
            if (row.dependent) s.settingEl.classList.add('pv-pref-dependent');
            const update = () => {
              s.settingEl.hidden =
                !expanded() || (!!row.dependent && !this.plugin.explorerCountsSettings().enabled);
            };
            updates.push(update);
            update();
            row.render(s);
            if (s.controlEl?.querySelector('select')) s.settingEl.classList.add('pv-pref-dropdown');
          }
        });
      }
    }
    return definitions;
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
