// SPDX-License-Identifier: MIT
import { isDateOperator, presets, targetLabel, type DateRule, type Target } from './date-filter';
import { fold } from './index';
import { parseNoteNumber, validNoteDate } from './note-value-operations';
import { inputKind, isOperator, needsValue, type Condition, type ValueFilter } from './value-filter';

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function validTarget(raw: unknown, withTime: boolean): raw is Target {
  if (!record(raw) || typeof raw.value !== 'string' || !presets.some(p => p === raw.preset)) return false;
  if (raw.preset === 'Specific date') return validNoteDate(raw.value, withTime);
  if (raw.preset === 'Past N days' || raw.preset === 'Next N days') {
    const days = Number(raw.value);
    return Number.isInteger(days) && days >= 1 && days <= 365000;
  }
  return raw.value === '';
}

// Validate the rule itself, not today's ordering of its bounds. A moving
// endpoint may pass a fixed endpoint and later become valid again.
function validRule(raw: unknown, range: boolean): raw is DateRule {
  return record(raw) && typeof raw.withTime === 'boolean' && validTarget(raw.start, raw.withTime)
    && (range ? validTarget(raw.end, raw.withTime) : raw.end === undefined);
}

function loadCondition(raw: unknown): Condition | undefined {
  if (!record(raw) || typeof raw.propertyLabel !== 'string' || !fold(raw.propertyLabel)
    || raw.property !== fold(raw.propertyLabel) || !isOperator(raw.operator)) return;
  const {propertyLabel, operator} = raw;
  const key = {property:fold(propertyLabel),propertyLabel};
  if (!needsValue(operator)) return {...key,operator};
  const {value,label} = raw;
  if (typeof value !== 'string' || !value || typeof label !== 'string' || !label.trim()) return;
  if (isDateOperator(operator)) {
    const rule: unknown = JSON.parse(value);
    if (!validRule(rule,operator === 'is between')) return;
    return {...key,operator,value,label:targetLabel(rule.start) + (rule.end ? ' – ' + targetLabel(rule.end) : '')};
  }
  if (inputKind(operator) === 'number') {
    if (parseNoteNumber(label)?.toString() !== value) return;
  } else if (inputKind(operator) === 'text') {
    if (fold(label) !== value) return;
  } else {
    const id: unknown = JSON.parse(value);
    if (!Array.isArray(id) || id.length !== 2 || typeof id[0] !== 'string' || !['string','number','boolean'].includes(id[0])
      || id[1] !== fold(label)) return;
  }
  return {...key,operator,value,label};
}

/** Never silently drop a single condition from an AND/OR group. */
export function loadFilter(raw: unknown): ValueFilter | undefined {
  if (!record(raw) || (raw.mode !== 'any' && raw.mode !== 'all')
    || !Array.isArray(raw.conditions) || !raw.conditions.length) return;
  const conditions: Condition[] = [];
  try {
    for (const item of raw.conditions) {
      const condition = loadCondition(item);
      if (!condition) return;
      conditions.push(condition);
    }
  } catch { return; } // Invalid encoded value or date rule.
  return {conditions,mode:raw.mode,...(raw.manual === true ? {manual:true} : {})};
}

export function copyFilter(filter: ValueFilter): ValueFilter {
  return {...filter,conditions:filter.conditions.map(condition => ({...condition}))};
}

export function sameFilter(saved: ValueFilter, current: ValueFilter | null): boolean {
  return !!current && saved.mode === current.mode && !!saved.manual === !!current.manual &&
    saved.conditions.length === current.conditions.length && saved.conditions.every((a,i) => {
      const b = current.conditions[i];
      return a.property === b.property && a.operator === b.operator &&
        (!('value' in a) || ('value' in b && a.value === b.value));
    });
}
