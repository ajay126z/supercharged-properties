// SPDX-License-Identifier: MIT
import { Modal, Notice, type App } from 'obsidian';
import { notes } from './edit-review';

export interface BatchHistory {
  readonly revision: number;
  canUndo(): boolean;
}

interface EditReport {
  verb: string;
  updated: number;
  skipped: number;
  failed: number;
  details: string[];
  summary?: string;
}

class EditIssues extends Modal {
  constructor(app: App, private readonly details: string[]) { super(app); }
  onOpen(): void {
    this.titleEl.textContent = 'Edit details';
    const list = this.contentEl.createDiv({cls:'pv-review-skipped'});
    const more = this.contentEl.createEl('button',{text:'Show more'});
    let shown = 0;
    const render = () => {
      for (const text of this.details.slice(shown, shown + 50)) list.createEl('p',{text});
      shown += 50;
      more.hidden = shown >= this.details.length;
    };
    more.addEventListener('click', render);
    render();
  }
}

/** Check the captured batch again on click, before starting any asynchronous work. */
export function editNotice(app: App, report: EditReport, undo?: () => Promise<void>): void {
  const fragment = createFragment();
  const root = fragment.createDiv({cls:'pv-edit-notice'});
  const totals = [report.verb + ' ' + notes(report.updated)];
  if (report.skipped) totals.push(report.skipped + ' skipped');
  if (report.failed) totals.push(report.failed + ' failed');
  root.createEl('strong', {text:totals.join(' · ')});
  if (report.summary) root.createDiv({text:report.summary,cls:'pv-notice-summary'});
  const actions = root.createDiv({cls:'pv-notice-actions'});
  const notice = new Notice(fragment, 10000);
  const button = (text: string, run: () => void) => {
    const control = actions.createEl('button', {text, attr:{type:'button'}});
    control.addEventListener('click', event => { event.stopPropagation(); run(); });
    return control;
  };
  if (report.details.length) button('View details', () => new EditIssues(app, report.details).open());
  if (undo) {
    const restore = button('Undo', () => {
      restore.disabled = true;
      void undo().then(() => notice.hide()).catch(error => {
        restore.disabled = false;
        new Notice(error instanceof Error ? error.message : 'Could not undo this edit.');
      });
    });
    restore.classList.add('pv-notice-undo');
  }
}
