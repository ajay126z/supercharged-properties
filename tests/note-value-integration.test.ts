// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
vi.mock('obsidian', () => ({
  AbstractInputSuggest: class {close(){}}, TFolder: class {},
  FuzzySuggestModal: class {}, Plugin: class {}, ItemView: class {}, PluginSettingTab: class {}, Modal: class {}, Notice: class {
    el = document.createElement('div');
    constructor(content: string | DocumentFragment) {
      this.el.append(content); document.body.append(this.el);
    }
    hide() { this.el.remove(); }
  }, TFile: class {} }));
const dialog = vi.hoisted(() => ({ options: undefined as any }));
vi.mock('../src/note-value-dialog', () => ({ NoteValueModal: class {
  constructor(_app: unknown, options: unknown) { dialog.options = options; }
  open() {}
} }));
import Plugin from '../src/main';
import { ValueEditor } from '../src/value-editor';
import { PropertyIndex } from '../src/index';
import { TFile } from 'obsidian';
it('wires only the selected property and paths into the dialog, type recheck and shared undo', async () => {
  const plugin = new Plugin({} as any, {} as any);
  const data: Record<string, any> = { 'a.md': { status: 'active', author: 'Ada' }, 'b.md': { status: 'todo' } };
  const files = Object.fromEntries(Object.keys(data).map(path => [path, Object.assign(new TFile(), { path })]));
  const app = {
    vault: { getAbstractFileByPath: (path: string) => files[path] },
    metadataCache: { getFileCache: (file: TFile) => ({ frontmatter: data[file.path] }) },
    fileManager: { processFrontMatter: async (file: TFile, callback: any) => { const next = structuredClone(data[file.path]); callback(next); data[file.path] = next; } }
  };
  let text = true;
  const index = new PropertyIndex();
  for (const [path, value] of Object.entries(data)) index.update(path, value);
  const load = vi.fn(async () => {});
  Object.assign(plugin, { app, index, valueEditor: new ValueEditor(app as any, () => true, () => text ? 'text' : 'number'), typeResolver: { typeFor: () => text ? 'text' : 'number', load }, rebuild: vi.fn() });
  const complete = vi.fn();
  plugin.changeNoteValue(index.properties.get('status')!, ['a.md', 'a.md'], complete);
  expect(dialog.options.values).toEqual(['active', 'todo']);
  expect(dialog.options.count).toBe(1);
  const plan = dialog.options.preview({ type: 'text', mode: 'set', value: 'closed' });
  expect(plan.changes.map((change: any) => change.path)).toEqual(['a.md']);
  await dialog.options.apply(plan);
  expect(load).toHaveBeenCalledOnce(); expect(complete).toHaveBeenCalledOnce();
  expect(data).toEqual({ 'a.md': { status: 'closed', author: 'Ada' }, 'b.md': { status: 'todo' } });
  await plugin.undoValueEdit(); expect(data['a.md'].status).toBe('active');
  const stale = dialog.options.preview({ type: 'text', mode: 'set', value: 'closed' });
  load.mockImplementationOnce(async () => { text = false; });
  await dialog.options.apply(stale);
  expect(data['a.md'].status).toBe('active');
});

it('binds notification Undo to the exact batch, including replacements by external edits', async () => {
  document.body.replaceChildren();
  const file = Object.assign(new TFile(), {path:'A.md'});
  const fm = {status:'draft'};
  const app = {
    vault:{getAbstractFileByPath:()=>file},
    metadataCache:{getFileCache:()=>({frontmatter:fm})},
    fileManager:{processFrontMatter:async (_file:unknown, update:(value:unknown)=>void)=>update(fm)}
  };
  const plugin = new Plugin({} as any, {} as any);
  const editor = new ValueEditor(app as any);
  Object.assign(plugin, {app, valueEditor:editor, rebuild:vi.fn()});
  const apply = (text:string) => plugin.applyValueEdit(editor.previewNoteValue('status', text, ['A.md']));
  const undo = () => [...document.querySelectorAll<HTMLButtonElement>('.pv-notice-undo')].at(-1)!;
  await apply('active');
  const first = undo();
  await apply('closed');
  first.click();
  await vi.waitFor(()=>expect(document.body.textContent).toContain('no longer available'));
  expect(fm.status).toBe('closed');
  undo().click();
  await vi.waitFor(()=>expect(fm.status).toBe('active'));
  await apply('archived');
  const obsolete=undo();
  const external = vi.fn(async()=>({restored:1, skipped:0, failures:[]}));
  editor.rememberUndo(external);
  obsolete.click();
  await Promise.resolve();
  expect(external).not.toHaveBeenCalled();
  await editor.undo();
  expect(external).toHaveBeenCalledOnce();
});

it('reports drift without offering Undo for a zero-write batch', async () => {
  document.body.replaceChildren();
  const plugin=new Plugin({} as any,{} as any);
  const valueEditor={apply: async (_:unknown, drift:string[])=>{
    drift.push('Changed.md'); return {updated:0,unchanged:1,failures:[]};
  }};
  Object.assign(plugin,{valueEditor,app:{},rebuild:vi.fn()});
  await plugin.applyValueEdit({changes:[],total:0});
  expect(document.body.textContent).toContain('Changed.md');
  expect(document.body.textContent).toContain('View details');
  expect(document.querySelector('.pv-notice-undo')).toBeNull();
});
