// SPDX-License-Identifier: MIT
import { setIcon, type Modal } from 'obsidian';
import { fitModalViewport } from './modal-layout';
import type { ValueEditChange, ValueEditFailure } from './value-editor';

export interface EditScope {
  label: string;
  search?: string;
  visible?: ReadonlySet<string>;
}

export const notes = (count: number) => count + (count === 1 ? ' note' : ' notes');

export function reviewLayout(modal: Modal, icon: string) {
  const { containerEl, modalEl, contentEl, titleEl } = modal;
  containerEl.classList.add('pv-note-modal-container', 'pv-review-container');
  modalEl.classList.add('pv-note-value-modal', 'pv-review-modal');
  contentEl.classList.add('pv-edit-modal', 'pv-note-edit');
  const symbol = titleEl.createSpan({cls:'pv-review-symbol'});
  setIcon(symbol, icon);
  titleEl.prepend(symbol);
  const fields = contentEl.createDiv({cls:'pv-note-edit-scroll'});
  const disposeViewport = fitModalViewport(containerEl);
  const win = contentEl.ownerDocument.defaultView!;
  let frame: number | undefined;
  const reveal = () => {
    if (frame !== undefined) win.cancelAnimationFrame(frame);
    frame = win.requestAnimationFrame(() => {
      frame = undefined;
      const active = contentEl.ownerDocument.activeElement;
      if (!active || !fields.contains(active)) return;
      const field = active.getBoundingClientRect(), area = fields.getBoundingClientRect();
      if (field.bottom > area.bottom) fields.scrollTop += field.bottom - area.bottom;
      else if (field.top < area.top) fields.scrollTop -= area.top - field.top;
    });
  };
  win.visualViewport?.addEventListener('resize', reveal);
  win.visualViewport?.addEventListener('scroll', reveal);
  win.addEventListener('resize', reveal);
  fields.addEventListener('focusin', reveal);
  return { fields, dispose: () => {
    disposeViewport();
    if (frame !== undefined) win.cancelAnimationFrame(frame);
    win.visualViewport?.removeEventListener('resize', reveal);
    win.visualViewport?.removeEventListener('scroll', reveal);
    win.removeEventListener('resize', reveal);
    fields.removeEventListener('focusin', reveal);
  }};
}

export function reviewScope(parent: HTMLElement, scope?: EditScope, prefix?: string): void {
  const line = parent.createDiv({cls:'pv-review-scope'});
  setIcon(line.createSpan(), scope?.search ? 'search' : 'folder');
  line.createSpan({text:[prefix, scope?.label ?? 'All included folders'].filter(Boolean).join(' · ')});
}

export function currentField(parent: HTMLElement, name: string, value: string): HTMLElement {
  const pair = parent.createDiv({cls:'pv-review-pair'});
  const field = pair.createDiv({cls:'pv-edit-field'});
  field.createSpan({text:name});
  field.createDiv({cls:'pv-current',text:value});
  return pair;
}

export function editDetails(parent: HTMLElement, text: string, inline = false): void {
  const info = parent.createEl('details', {cls:'pv-review-info'});
  info.createEl('summary', {text:'Edit details'});
  info.createEl('p', {text});
  info.createEl('p', {text:inline
    ? 'Undo last inline property edit restores the last successful inline batch. Notes edited afterward are skipped.'
    : 'Undo last property edit restores the last successful batch. Later edits are protected. YAML comments and quoting may change.'});
  const line = parent.createDiv({cls:'pv-review-undo'});
  setIcon(line.createSpan(), 'undo-2');
  line.createSpan({text:'Undo lasts until the next successful ' + (inline ? 'inline ' : '') + 'edit or plugin reload.'});
}

export function warning(parent: HTMLElement, message: string, danger = false): void {
  const box = parent.createDiv({cls:danger ? 'pv-review-warning is-danger' : 'pv-review-warning'});
  setIcon(box.createSpan(), danger ? 'trash-2' : 'alert-triangle');
  box.createSpan({text:message});
}

export function noteLabel(parent: HTMLElement, path: string): void {
  const slash = path.lastIndexOf('/');
  const note = parent.createDiv({cls:'pv-edit-path', attr:{title:path}});
  setIcon(note.createSpan(), 'file-text');
  const name = note.createDiv();
  name.createEl('strong', {text:path.slice(slash + 1).replace(/\.md$/i, '')});
  if (slash >= 0) name.createEl('small', {text:path.slice(0,slash)});
}

export function diff(parent: HTMLElement, before: string, after: string, removed = false): void {
  parent.classList.add('pv-with-diff');
  const values = parent.createDiv({cls:'pv-edit-values'});
  values.createSpan({text:before});
  values.createSpan({text:'→',cls:'pv-diff-arrow'});
  values.createSpan({text:after,cls:removed ? 'pv-diff-removed' : 'pv-diff-after'});
}

export function reviewTabs(parent: HTMLElement, total: number, issues: readonly string[], unchanged = 0): HTMLElement {
  const tabs = parent.createDiv({cls:'pv-review-tabs'});
  const changes = parent.createDiv({cls:'pv-review-changes'});
  const skipped = parent.createDiv({cls:'pv-review-skipped'});
  const show = (problems: boolean) => {
    changes.hidden = problems;
    skipped.hidden = !problems;
    first.setAttribute('aria-pressed', String(!problems));
    second.setAttribute('aria-pressed', String(problems));
  };
  const first = tabs.createEl('button', {text:'Changes ' + total, attr:{type:'button'}});
  const second = tabs.createEl('button', {text:'Skipped ' + issues.length, attr:{type:'button'}});
  second.disabled = !issues.length;
  first.addEventListener('click', () => show(false));
  second.addEventListener('click', () => show(true));
  if (unchanged) tabs.createSpan({text:unchanged + ' already match'});
  if (issues.length) {
    let shown = 0;
    const list = skipped.createDiv();
    const more = skipped.createEl('button', {text:'Show more skipped notes', attr:{type:'button'}});
    const render = () => {
      for (const text of issues.slice(shown, shown + 50)) list.createEl('p', {text});
      shown += 50;
      more.hidden = shown >= issues.length;
    };
    more.addEventListener('click', render);
    render();
  }
  show(!total && !!issues.length);
  return changes;
}

export function searchWarning(parent: HTMLElement, scope: EditScope | undefined, changes: readonly {path:string}[]): void {
  if (!scope?.search || !scope.visible) return;
  const visible = scope.visible;
  const hidden = changes.filter(c => !visible.has(c.path));
  if (hidden.length) warning(parent, 'This edit includes ' + notes(hidden.length) + ' hidden by “' + scope.search + '”' +
    (hidden.length === 1 ? ' (' + hidden[0].path + ')' : '') + '.');
}

export function reviewChanges(parent: HTMLElement, plan: {changes: ValueEditChange[]; conflicts?: ValueEditFailure[]; unchanged?: number},
  scope?: EditScope, deletion = false): void {
  const conflicts = plan.conflicts ?? [];
  searchWarning(parent, scope, plan.changes);
  if (conflicts.length) warning(parent, conflicts.length === 1 ? conflicts[0].path + ': ' + conflicts[0].message : notes(conflicts.length) + ' will be skipped. Review the reasons under Skipped.');
  const list = reviewTabs(parent, plan.changes.length, conflicts.map(c => c.path + ': ' + c.message), plan.unchanged);
  let shown = 0;
  const rows = list.createDiv();
  const more = list.createEl('button', {text:'Show more changes', attr:{type:'button'}});
  const render = () => {
    for (const change of plan.changes.slice(shown, shown + 50)) {
      const row = rows.createDiv({cls:'pv-edit-change'});
      noteLabel(row, change.path);
      const before = deletion || change.targetKey ? change.key + ': ' + change.before : change.before;
      const after = change.targetKey ? change.targetKey + ': ' + change.before : deletion ? 'Removed' : change.after === 'null' ? '(empty)' : change.after;
      diff(row, before, after, deletion || change.remove);
    }
    shown += 50;
    more.hidden = shown >= plan.changes.length;
  };
  more.addEventListener('click', render);
  render();
}
