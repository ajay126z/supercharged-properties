// SPDX-License-Identifier: MIT
import { App, Notice, setIcon } from 'obsidian';
import { fold, natural, type PropertyIndex } from './index';
import { type PropertyProfile, sameKeys } from './profiles';
import { folderChoices, folderPaths, intersectPaths, normalizeFolders } from './folder-filter';
import { FilterEditor } from './filter-editor';
import { changeCondition, matchingNotes, type ValueFilter } from './value-filter';
import { copyFilter, sameFilter } from './saved-filter';
import { placeInGroup, sortByOrder } from './manual-order';
import { attachManualOrderDrag } from './manual-order-drag';
import { usesTouchLayout } from './mobile-layout';

function icon(parent: HTMLElement, name: string) {
  const span = parent.createSpan({cls:'pv-icon'});
  setIcon(span, name);
  return span;
}
function button(parent: HTMLElement, label: string, run: () => void, glyph?: string) {
  const item = parent.createEl('button', {attr:{type:'button','aria-label':label}});
  if (glyph) icon(item,glyph);
  else item.textContent = label;
  item.addEventListener('click', run);
  return item;
}

interface Group {
  name: string;
  builtin: string;
  profiles: () => PropertyProfile[];
  active: string | null;
  count: (profile: PropertyProfile) => number;
}
interface Options {
  app: App;
  source: PropertyIndex;
  active?: PropertyProfile;
  profiles: PropertyProfile[];
  keys: string[];
  folders: string[];
  current: ValueFilter | null;
  order?: string[];
  manual: boolean;
  manualOverride?: boolean;
  pins: Set<string>;
  hidden: Set<string>;
  excluded: string[];
  available: (path: string) => boolean;
  choose: (folders: string[], add: (path:string) => void) => void;
  type: (key:string) => string | undefined;
  glyph: (key:string) => string;
  save: (original: PropertyProfile | undefined, draft: PropertyProfile, changedFilter: boolean) => void;
}

/** This panel owns its draft and its pointer listeners until closed. */
export class ViewPanel {
  private root: HTMLElement;
  private body: HTMLElement;
  private header: HTMLElement;
  private total: HTMLElement;
  private submit: HTMLButtonElement;
  private detach: (() => void)[] = [];
  constructor(private host: HTMLElement, title: string, action: string, save: () => void, close: () => void) {
    host.classList.add('pv-configuring');
    this.root = host.createDiv({cls:'pv-view-editor'});
    this.header = this.root.createDiv({cls:'pv-edit-head'});
    icon(this.header,'panels-top-left');
    this.header.createEl('strong',{text:title});
    button(this.header,'Close without saving',close,'x');
    this.body = this.root.createDiv({cls:'pv-edit-body'});
    const foot = this.root.createDiv({cls:'pv-edit-foot'});
    this.total = foot.createDiv({attr:{role:'status'}});
    button(foot,'Cancel',close);
    this.submit = button(foot,action,save);
    this.submit.classList.add('mod-cta');
    this.root.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !event.isComposing) {
        event.preventDefault(); event.stopPropagation(); close();
      }
    });
    this.header.querySelector('button')?.focus({preventScroll:true});
  }
  private cleanup() { this.detach.splice(0).forEach(dispose => dispose()); }
  destroy() {
    this.cleanup();
    this.root.remove();
    this.host.classList.remove('pv-configuring');
  }

  private rows(list: HTMLElement, keys: string[], label: (key:string) => string,
    move: (order:string[]) => void, decorate: (row:HTMLElement,key:string) => void, glyph?: (key:string) => string) {
    if (!keys.length) return;
    const drop = (key:string, before:string|null) => {
      const result = placeInGroup(keys,key,keys,before);
      move(result);
    };
    const rows = keys.map((key,i) => {
      const row = list.createDiv({cls:'pv-group pv-edit-row'});
      const handle = icon(row,'grip-vertical');
      handle.classList.add('pv-grip');
      handle.tabIndex = -1;
      if (glyph) icon(row,glyph(key));
      row.createSpan({cls:'pv-edit-label',text:label(key)});
      decorate(row,key);
      for (const up of [true,false]) {
        const action = 'Move ' + label(key) + (up ? ' up' : ' down');
        const arrow = button(row,action,() => {
          drop(key,up ? keys[i-1] : keys[i+2] ?? null);
          const next = Array.from(list.querySelectorAll('button')).find(b => b.getAttribute('aria-label') === action);
          (next?.disabled ? next.parentElement?.querySelector<HTMLButtonElement>('button:enabled') : next)?.focus();
        },up ? 'arrow-up' : 'arrow-down');
        arrow.disabled = up ? i === 0 : i === keys.length-1;
      }
      return row;
    });
    this.detach.push(attachManualOrderDrag({rows,keys,scrollEl:list,onDrop:drop}));
  }

  static manage(host:HTMLElement, groups:Group[], save:()=>void, close:()=>void) {
    const initial = groups.map(group => [...group.profiles()]);
    const drafts = initial.map(profiles => [...profiles]);
    const panel = new ViewPanel(host,'Manage views','Save order',() => {
      if (groups.some((g,i) => g.profiles().length !== initial[i].length || g.profiles().some((p,j) => p !== initial[i][j]))) {
        new Notice('Views changed. Reopen Manage views to try again.'); return;
      }
      groups.forEach((g,i) => g.profiles().splice(0,initial[i].length,...drafts[i]));
      save();
    },close);
    const count = drafts.flat().length;
    panel.total.textContent = count + (count === 1 ? ' saved view' : ' saved views');
    const draw = () => {
      panel.cleanup();
      const list = panel.body, top = list.scrollTop;
      list.replaceChildren();
      list.createEl('p',{text:'Move saved views within each group. The default view stays first.'});
      groups.forEach((group,i) => {
        list.createDiv({cls:'pv-view-group',text:group.name});
        const fixed = list.createDiv({cls:'pv-edit-row'});
        icon(fixed,i ? 'text-quote' : 'layers');
        fixed.createSpan({cls:'pv-edit-label',text:group.builtin});
        fixed.createSpan({text:'Default'});
        const byId = new Map(drafts[i].map(p => [p.id,p]));
        panel.rows(list,[...byId.keys()],id => byId.get(id)!.name,order => {
          drafts[i] = order.map(id => byId.get(id)!); draw();
        },(row,id) => {
          row.classList.toggle('is-active',group.active === id);
          row.createSpan({text:String(group.count(byId.get(id)!))});
        });
      });
      list.scrollTop = top;
    };
    draw();
    return panel;
  }

  static edit(host:HTMLElement, o:Options, close:()=>void) {
    let original = o.active;
    const keys = new Set(o.keys);
    let folders = normalizeFolders(o.folders);
    let filter = original?.filter ? copyFilter(original.filter) : original ? null : o.current && copyFilter(o.current);
    let order = o.order?.slice(), manual = o.manual, override = o.manualOverride;
    const panel = new ViewPanel(host,original ? 'Edit view' : 'New view',original ? 'Save changes' : 'Create view',() => {
      const name = input.value.trim();
      if (!name) { new Notice('Enter a name for this view.'); input.focus(); return; }
      if (['all properties','inline properties'].includes(fold(name)) || o.profiles.some(p => p !== original && fold(p.name) === fold(name))) {
        new Notice('A view with that name already exists.'); input.focus(); return;
      }
      if (!keys.size) { new Notice('Please select at least one property.'); return; }
      if (editor.pending) { new Notice('Finish or cancel the pending filter first.'); open(filters); return; }
      if (!folders.length && !filter && sameKeys([...keys],[...o.source.properties.keys()])) {
        new Notice('Choose fewer properties or add a folder or filter to create a distinct view.'); return;
      }
      const draft: PropertyProfile = {id:original?.id ?? host.ownerDocument.defaultView!.crypto.randomUUID(),name,keys:[...keys],folders,
        order,manual:override,filter:filter ? copyFilter(filter) : undefined};
      o.save(original,draft,original?.filter ? !sameFilter(original.filter,filter) : !!filter);
    },close);
    const body = panel.body;
    const nameLabel = body.createEl('label',{cls:'pv-edit-name',text:'View name'});
    const input = nameLabel.createEl('input',{cls:'pv-profile-name',attr:{type:'text',maxlength:'80',placeholder:'View name, e.g. Writing'}});
    input.value = original?.name ?? '';
    input.addEventListener('keydown',e => { if (e.key === 'Enter' && !e.isComposing) panel.submit.click(); });
    const sections: HTMLElement[] = [];
    function open(section?:HTMLElement) {
      sections.forEach(part => {
        const expanded = part === section;
        part.querySelector('button')!.setAttribute('aria-expanded',String(expanded));
        (part.lastElementChild as HTMLElement).hidden = !expanded;
      });
    }
    function section(title:string, glyph:string) {
      const part = body.createDiv({cls:'pv-edit-section'});
      sections.push(part);
      const toggle = button(part,title,() => open(content.hidden ? part : undefined),glyph);
      toggle.createSpan({cls:'pv-edit-label',text:title});
      toggle.createSpan({cls:'pv-edit-info'});
      icon(toggle,'chevron-right');
      const content = part.createDiv({cls:'pv-edit-content'});
      return part;
    }
    const props = section('Properties','panels-top-left'), paths = section('Folders','folder');
    const filters = section('Filters','filter'), ordering = section('Property order','list-ordered');
    const content = (part:HTMLElement) => part.querySelector<HTMLElement>('.pv-edit-content')!;
    const info = (part:HTMLElement,text:string) => { part.querySelector('.pv-edit-info')!.textContent = text; };
    open(props);
    if (original) {
      const duplicate = button(panel.header,'Duplicate',() => {
        const from = original!.name;
        original = undefined;
        duplicate.remove();
        panel.header.querySelector('strong')!.textContent = 'Duplicate view';
        panel.submit.textContent = 'Create view';
        panel.submit.setAttribute('aria-label','Create view');
        const note = body.createDiv({cls:'pv-copy-note',text:'Copy settings from ' + from + '. Changes here won’t affect the original view.'});
        body.prepend(note);
        let number = 1;
        do {
          const suffix = ' copy' + (number === 1 ? '' : ' ' + number);
          input.value = from.slice(0,80-suffix.length) + suffix;
          number++;
        } while (o.profiles.some(p => fold(p.name) === fold(input.value)));
        open(); body.scrollTop = 0;
        if (!usesTouchLayout(host)) input.select();
      },'copy');
      duplicate.createSpan({text:'Duplicate'});
      panel.header.insertBefore(duplicate,panel.header.querySelector('button'));
    } else if (!usesTouchLayout(host)) input.focus();

    const tools = content(props).createDiv({cls:'pv-edit-tools'});
    const search = tools.createEl('input',{attr:{type:'search',placeholder:'Find properties…','aria-label':'Find properties'}});
    button(tools,'All',() => { for (const key of o.source.properties.keys()) keys.add(key); drawChoices(); });
    button(tools,'None',() => { keys.clear(); drawChoices(); });
    const choices = content(props).createDiv();
    search.addEventListener('input',() => drawChoices(false));

    const filterArea = content(filters);
    filterArea.createEl('p',{text:'Apply these filters whenever the view opens.'});
    const temporary = o.current;
    if (original && temporary && !sameFilter(temporary,filter)) {
      button(filterArea,'Use current filters',() => set(copyFilter(temporary)));
    }
    const start = button(filterArea,'Add filter',() => editor.togglePanel());
    const bar = filterArea.createDiv({cls:'pv-filter-bar'});
    const controls = bar.createDiv({cls:'pv-filter-controls'});
    const actions = bar.createDiv({cls:'pv-filter-actions'});
    const add = button(actions,'Add filter',() => editor.addRow());
    button(actions,'Clear',() => set(null));
    filterArea.createEl('p',{text:'Temporary changes stay with this view until you save them.'});
    const editor = new FilterEditor(o.app,bar,controls,start,add,actions,{
      source:() => o.source,propertyIcon:o.glyph,configuredType:o.type,
      match:set,hideNotes:()=>{}, embedded:true,
      change:(i,next) => {
        if (next && filter?.conditions.some((c,j) => i !== j && c.property === next.property &&
          c.operator === next.operator && (!('value' in c) || ('value' in next && c.value === next.value)))) {
          new Notice('This filter already exists.'); return;
        }
        set(changeCondition(filter,i,next));
      }
    });
    function set(next: ValueFilter | null) {
      filter = next;
      editor.sync(filter);
      refresh();
    }
    const mode = content(ordering).createDiv({cls:'pv-order-mode'});
    const auto = button(mode,'Default',() => { override = manual = false; drawOrder(); });
    const custom = button(mode,'Manual',() => { override = manual = true; order ??= [...o.keys]; drawOrder(); });
    const list = content(ordering).createDiv({cls:'pv-edit-list'});
    let eligible: string[] = [], matches: Set<string> | null = null;
    const label = (id:string) => o.source.properties.get(id)?.label ?? id;
    function drawOrder() {
      panel.cleanup();
      const top = list.scrollTop;
      list.replaceChildren();
      auto.setAttribute('aria-pressed',String(!manual));
      custom.setAttribute('aria-pressed',String(manual));
      info(ordering,manual ? 'Manual' : 'Default');
      if (!manual) return;
      const selected = eligible.filter(key => keys.has(key));
      const sorted = sortByOrder(selected.map(id => ({id,label:label(id)})),order ?? o.keys).map(n => n.id);
      for (const pinned of [true,false]) {
        const group = sorted.filter(key => o.pins.has(key) === pinned);
        panel.rows(list,group,label,next => {
          override = true;
          const members = new Set(group);
          const full = [...new Set([...(order ?? []),...sorted])];
          let i = 0;
          order = full.map(key => members.has(key) ? next[i++] : key);
          drawOrder();
        },row => { if (pinned) icon(row,'pin'); },o.glyph);
      }
      list.scrollTop = top;
    }
    function update() {
      const selected = eligible.filter(k => keys.has(k));
      const paths = new Set<string>();
      if (!matches) for (const key of selected) o.source.properties.get(key)?.paths.forEach(path => paths.add(path));
      const n = matches?.size ?? paths.size;
      info(props,selected.length + ' of ' + eligible.length);
      panel.total.replaceChildren();
      panel.total.createEl('strong',{text:selected.length + (selected.length === 1 ? ' property' : ' properties')});
      panel.total.createSpan({text:n + (n === 1 ? ' matching note' : ' matching notes')});
      drawOrder();
    }
    function drawChoices(recount = true) {
      choices.replaceChildren();
      const query = fold(search.value);
      for (const key of eligible) {
        if (!fold(label(key)).includes(query)) continue;
        const row = choices.createEl('label',{cls:'pv-edit-choice'});
        const check = row.createEl('input',{attr:{type:'checkbox'}});
        check.checked = keys.has(key);
        check.addEventListener('change',() => {
          if (check.checked) keys.add(key); else keys.delete(key);
          update();
        });
        icon(row,o.glyph(key));
        row.createSpan({text:label(key)});
      }
      if (!choices.childElementCount) choices.createEl('p',{text:'No matching properties.'});
      if (recount) update();
    }
    function refresh() {
      const holder = content(paths);
      holder.replaceChildren();
      info(paths,folders.length === 1 ? folders[0] : folders.length ? folders.length + ' folders' : 'Entire vault');
      holder.createEl('p',{text:'Include notes in these folders and their subfolders.'});
      const chips = holder.createDiv({cls:'pv-edit-folders'});
      for (const path of folders) {
        const chip = chips.createDiv({cls:'pv-edit-row is-active'});
        icon(chip,'folder');
        chip.createSpan({cls:'pv-edit-label',text:path});
        chip.classList.toggle('is-unavailable',!o.available(path));
        button(chip,'Remove ' + path,() => { folders = folders.filter(p => p !== path); refresh(); },'x');
      }
      const include = (path:string) => {
        if (!panel.root.isConnected) return;
        folders = normalizeFolders([...folders,path]); refresh();
      };
      button(chips,'+ Add folder',() => o.choose(folders,include));
      info(filters,filter ? filter.conditions.length + ' saved' : 'None');
      const included = folders.length ? folderPaths(filter ? o.source.indexedPaths() : o.source.paths(),folders,o.excluded) : null;
      const filtered = filter ? matchingNotes(o.source,filter) : null;
      matches = intersectPaths(included,filtered);
      // Count each path once per ancestor, without scanning all notes for every folder.
      const counts = new Map<string,number>();
      for (const path of filtered ?? o.source.paths()) {
        for (let i = path.indexOf('/'); i >= 0; i = path.indexOf('/',i+1)) {
          const folder = path.slice(0,i);
          counts.set(folder,(counts.get(folder) ?? 0) + 1);
        }
      }
      const suggestions = folderChoices([...counts.keys()],folders,o.excluded)
        .filter(path => !folders.some(f => f.startsWith(path + '/')) && o.available(path))
        .sort((a,b) => counts.get(b)! - counts.get(a)! || natural(a,b));
      for (const path of suggestions.slice(0,3)) {
        const n = counts.get(path)!;
        const option = button(chips,'Include folder ' + path,() => include(path),'folder');
        option.createSpan({cls:'pv-edit-label',text:path});
        option.createSpan({text:n + (n === 1 ? ' note' : ' notes')});
      }
      const omit = new Set(filter?.conditions.map(c => c.property));
      eligible = [...o.source.properties.values()].filter(p => !omit.has(p.id) && !o.hidden.has(p.id) &&
        (!matches || Array.from(p.paths).some(path => matches!.has(path)))).map(p => p.id);
      eligible.sort((a,b) => natural(label(a),label(b)));
      drawChoices();
    }
    set(filter);
    return panel;
  }
}
