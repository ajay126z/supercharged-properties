// SPDX-License-Identifier: MIT
import { Modal, type App } from 'obsidian';
import type { Condition, ValueFilter } from './value-filter';

export function describeFilter(condition: Condition): string {
  return [condition.propertyLabel,condition.operator,'label' in condition ? condition.label : ''].join(' ').trim();
}

/** The clock opens a read-only summary. Restoring affects only this pane's filter. */
export class FilterDetails extends Modal {
  constructor(app:App, private saved:ValueFilter | undefined, private cleared:boolean,
    private restore:()=>void, private add:()=>void) { super(app); }

  onOpen(): void {
    this.containerEl.classList.add('pv-filter-sheet');
    this.titleEl.textContent = this.cleared ? 'Filters cleared' : 'Temporary filters';
    const body = this.contentEl;
    if (this.saved) {
      const mode = this.saved.conditions.length > 1 ? (this.saved.mode === 'all' ? ' · All (AND)' : ' · Any (OR)') : '';
      body.createEl('strong',{text:'Saved filters' + mode});
      const list = body.createEl('ul');
      for (const condition of this.saved.conditions) list.createEl('li',{text:describeFilter(condition)});
      const restore = body.createEl('button',{cls:'mod-cta',text:'Restore saved filters'});
      restore.onclick = () => { this.close(); this.restore(); };
    } else {
      body.createEl('p',{text:'This view has no saved filters. Clear the temporary filters to show the original view.'});
    }
    if (this.cleared) {
      const add = body.createEl('button',{text:'Add filter'});
      add.onclick = () => { this.close(); this.add(); };
    }
    body.createEl('button',{text:'Cancel'}).onclick = () => this.close();
  }

  onClose(): void { this.contentEl.replaceChildren(); }
}
