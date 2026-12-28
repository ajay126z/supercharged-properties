// SPDX-License-Identifier: MIT
import { reviewLayout, editDetails, reviewScope, type EditScope, reviewTabs, searchWarning, notes, noteLabel } from './edit-review';
import { Modal, Notice, type App } from 'obsidian';
import type { InlineEdit } from './inline-edit';
import type { InlinePlan } from './inline-editor';
interface Options {
  scope?: EditScope; edit:InlineEdit; values:Array<{id:string;label:string}>; preview:(edit:InlineEdit)=>Promise<InlinePlan>; apply:(plan:InlinePlan)=>Promise<void> }
export class InlineEditModal extends Modal {
  private dispose?:()=>void;
  private revision=0;
  constructor(app:App,private options:Options){super(app);}
  onOpen():void{
    const edit={...this.options.edit,values:[...(this.options.edit.values??[])]};
    this.titleEl.textContent=edit.mode==='rename-property'?'Rename inline property':edit.mode==='delete-property'?'Delete inline property':'Replace inline values';
    const {fields,dispose} = reviewLayout(this, edit.mode === 'delete-property' ? 'trash-2' : 'pencil');
    this.dispose = dispose;
    reviewScope(fields, this.options.scope, edit.property);
    const controls=fields.createDiv();
    const inputs:HTMLInputElement[]=[];
    if(edit.mode==='replace-values'){
      controls.createEl('p',{text:'Select values to replace with one new text value:'});
      for(const value of this.options.values){
        const label=controls.createEl('label',{cls:'pv-scope-choice'}),input=label.createEl('input');input.type='checkbox';
        const raw=JSON.parse(value.id) as string[],text=raw[0]==='empty'?'':value.label;
        input.checked=edit.values.includes(text);input.setAttribute('aria-label',`Replace ${value.label}`);label.createSpan({text:value.label});inputs.push(input);
        input.addEventListener('change',()=>{edit.values=input.checked?[...edit.values,text]:edit.values.filter(v=>v!==text);invalidate();});
      }
    }
    if(edit.mode!=='delete-property'){
      const label=controls.createEl('label',{cls:'pv-edit-field'});label.createSpan({text:edit.mode==='rename-property'?'New property name':'New value'});
      const input=label.createEl('input');input.type='text';input.value=edit.replacement;input.setAttribute('aria-label',edit.mode==='rename-property'?'New inline property name':'New inline value');inputs.push(input);
      input.addEventListener('input',()=>{edit.replacement=input.value;invalidate();});
    }else controls.createEl('p',{text:'Deletes every occurrence of this inline property and its values. Surrounding prose and other fields are preserved.'});
    const preview=fields.createDiv({cls:'pv-edit-preview'});preview.setAttribute('aria-live','polite');
    editDetails(fields, 'Only inline fields are edited. Tree search does not restrict this batch. Notes changed since preview are skipped.', true);
    const actions=this.contentEl.createDiv({cls:'pv-edit-actions'});
    const cancel=actions.createEl('button',{text:'Cancel'});cancel.addEventListener('click',()=>this.close());
    const inspect=actions.createEl('button',{text:'Preview changes'});
    const apply=actions.createEl('button',{text:'Confirm changes',cls:'mod-cta'});apply.disabled=true;
    let plan:InlinePlan|undefined;
    const invalidate=()=>{this.revision++;plan=undefined;apply.disabled=true;apply.textContent='Confirm changes';preview.replaceChildren();};
    inspect.addEventListener('click',()=>{
      const revision=++this.revision;apply.disabled=true;inspect.disabled=true;preview.textContent='Reading notes…';
      void this.options.preview({...edit,values:[...edit.values]}).then(result=>{
        if(revision!==this.revision)return;plan=result;preview.replaceChildren();
        if (result.error) { preview.textContent=result.error; return; }
        searchWarning(preview, this.options.scope, result.changes);
        const list = reviewTabs(preview, result.changes.length, result.skipped.map(s => s.path + ': ' + s.reason));
        for (const change of result.changes.slice(0,50)) {
          const row = list.createDiv({cls:'pv-edit-change'});
          noteLabel(row, change.path);
          row.createEl('pre',{text:'Before:\n'+change.before+'\nAfter:\n'+change.after});
        }
        apply.classList.toggle('mod-warning',edit.mode==='delete-property');
        apply.textContent = (edit.mode==='delete-property'?'Delete from ':'Apply to ') + notes(result.changes.length);
        if (result.changes.length > 50) list.createEl('p',{text:'Showing the first 50 changes.'});
        apply.disabled=!!result.error||!result.changes.length;
      }).catch(()=>{if(revision===this.revision)preview.textContent='Could not preview inline edits.';}).finally(()=>{inspect.disabled=false;});
    });
    apply.addEventListener('click',()=>{
      if(!plan||apply.disabled)return;apply.disabled=true;inspect.disabled=true;cancel.disabled=true;for(const input of inputs)input.disabled=true;
      void this.options.apply(plan).then(()=>this.close()).catch(error=>{new Notice(error instanceof Error?error.message:'Could not edit inline properties.');invalidate();inspect.disabled=false;cancel.disabled=false;for(const input of inputs)input.disabled=false;});
    });
  }
  onClose():void{this.revision++;this.dispose?.();this.contentEl.replaceChildren();}
}
