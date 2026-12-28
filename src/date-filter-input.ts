// SPDX-License-Identifier: MIT
import { relativeDateHint, datePredicate, presets, targetLabel, type DateOperator, type DateRule, type Preset, type Target } from './date-filter';

export function dateFilterInput(parent: HTMLElement, op: DateOperator, withTime: boolean,
  initial: DateRule | undefined, commit: (item: {id: string; label: string}) => void): () => DateRule {
  const group = parent.createDiv({cls:'pv-date-filter'});
  const range = op === 'is between';
  function endpoint(name: string, previous?: Target): () => Target {
    const line = group.createDiv({cls:'pv-date-endpoint'});
    const select = line.createEl('select',{cls:'pv-rule-value'});
    select.setAttribute('aria-label',name + ' choice');
    for (const preset of presets) select.createEl('option',{text:preset}).value = preset;
    select.value = previous?.preset ?? 'Specific date';
    const field = line.createEl('input');
    const inputs = new Map<string, string>();
    if (previous) inputs.set(previous.preset,previous.value);
    const configure = () => {
      const absolute = select.value === 'Specific date';
      field.hidden = !absolute && !select.value.includes('N days');
      field.type = absolute ? withTime ? 'datetime-local' : 'date' : 'number';
      field.setAttribute('aria-label', absolute ? name : name + ' number of days');
      field.min = absolute ? '' : '1';
      field.step = absolute && withTime ? '60' : '1';
      field.value = inputs.get(select.value) ?? (absolute ? '' : '7');
    };
    configure();
    select.onchange = () => { configure(); validate(); };
    field.oninput = () => { inputs.set(select.value,field.value); validate(); };
    return () => ({preset:select.value as Preset, value:field.hidden ? '' : field.value});
  }
  const start = endpoint(range ? 'Start date' : 'Filter date',initial?.start);
  if (range) group.createSpan({text:'Through'});
  const end = range ? endpoint('End date',initial?.end) : undefined;
  const read = (): DateRule => ({withTime,start:start(),end:end?.()});
  const hint = group.createDiv({cls:'pv-date-hint',attr:{role:'status'}});
  const error = group.createEl('small');
  const apply = group.createEl('button',{text:'Apply',cls:'pv-rule-apply'});
  apply.type = 'button';
  apply.setAttribute('aria-label','Apply filter value');
  function validate(): boolean {
    const rule = read();
    apply.disabled = !datePredicate(op,rule,new Date());
    hint.textContent = apply.disabled ? '' : relativeDateHint(op,rule);
    hint.hidden = !hint.textContent;
    error.hidden = !apply.disabled || [rule.start,rule.end].some(t => t?.preset === 'Specific date' && !t.value);
    error.textContent = range ? 'Check the dates, day counts and range order.' : 'Choose a valid date or positive whole day count.';
    return !apply.disabled;
  }
  validate();
  apply.onclick = () => {
    if (!validate()) return;
    const rule = read();
    commit({id:JSON.stringify(rule),label:targetLabel(rule.start) + (rule.end ? ' – ' + targetLabel(rule.end) : '')});
  };
  group.onkeydown = event => {
    if (event.key === 'Enter' && !event.isComposing && (event.target as Element)?.tagName === 'INPUT') {
      event.preventDefault();
      apply.click();
    }
  };
  return read;
}
