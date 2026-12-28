// SPDX-License-Identifier: MIT
import { validNoteDate } from './note-value-operations';

export const dateOperators = ['is on', 'is before', 'is after', 'is on or before', 'is on or after', 'is between'] as const;
export type DateOperator = typeof dateOperators[number];
export const presets = ['Specific date', 'Today', 'Yesterday', 'Tomorrow', 'This week', 'Last week',
  'Next week', 'This month', 'Last month', 'Next month', 'Past N days', 'Next N days'] as const;
export type Preset = typeof presets[number];
export interface Target { preset: Preset; value: string }
export interface DateRule { withTime: boolean; start: Target; end?: Target }

export function isDateOperator(op: string): op is DateOperator {
  return dateOperators.some(item => item === op);
}

export function targetLabel({preset, value}: Target): string {
  if (preset === 'Specific date') return value.replace('T', ' ');
  if (preset === 'Past N days' || preset === 'Next N days')
    return preset.replace('N days', value + (value === '1' ? ' day' : ' days'));
  return preset;
}

export function isRelative(rule: DateRule): boolean {
  return rule.start.preset !== 'Specific date' || (!!rule.end && rule.end.preset !== 'Specific date');
}

// Treat calendar values as local wall time. UTC arithmetic on local calendar
// components keeps day offsets independent of daylight saving transitions.
function bounds(target: Target, withTime: boolean, now: Date): [string, string] | undefined {
  const { preset, value } = target;
  if (preset === 'Specific date') {
    if (!validNoteDate(value, withTime)) return;
    const key = value.slice(0,16);
    return [key,key];
  }
  const day = (offset: number, months = 0, first = false) => {
    const date = new Date(0);
    date.setUTCFullYear(now.getFullYear(), now.getMonth() + months, (first ? 1 : now.getDate()) + offset);
    return date.toISOString().slice(0,10);
  };
  let start: string, end: string;
  switch (preset) {
    case 'Today': case 'Yesterday': case 'Tomorrow':
      start = end = day(preset === 'Today' ? 0 : preset === 'Yesterday' ? -1 : 1);
      break;
    case 'Last week': case 'This week': case 'Next week': {
      const monday = -(now.getDay() + 6) % 7 + (preset === 'Last week' ? -7 : preset === 'Next week' ? 7 : 0);
      start = day(monday);
      end = day(monday + 6);
      break;
    }
    case 'Last month': case 'This month': case 'Next month': {
      const month = preset === 'Last month' ? -1 : preset === 'Next month' ? 1 : 0;
      start = day(0,month,true);
      end = day(-1,month + 1,true);
      break;
    }
    case 'Past N days': case 'Next N days': {
      const n = Number(value);
      if (!Number.isInteger(n) || n < 1 || n > 365000) return;
      start = day(preset === 'Past N days' ? 1 - n : 0);
      end = day(preset === 'Next N days' ? n - 1 : 0);
      break;
    }
  }
  return withTime ? [start + 'T00:00', end + 'T23:59'] : [start,end];
}

/** Share exact local boundaries between the matcher and the filter preview. */
function dateRange(op: DateOperator, rule: DateRule, now: Date) {
  const first = bounds(rule.start,rule.withTime,now);
  const last = op === 'is between' ? rule.end && bounds(rule.end,rule.withTime,now) : first;
  if (!first || !last || first[0] > last[1]) return;
  return {low:first[0],high:last[1]};
}

export function relativeDateHint(op: DateOperator, rule: DateRule, now = new Date()): string {
  if (!isRelative(rule)) return '';
  const range = dateRange(op,rule,now);
  if (!range) return 'No dates in this range';
  const {low,high} = range;
  const format = (key:string) => {
    const [year,month,day] = key.slice(0,10).split('-').map(Number);
    const date = new Date(0);
    date.setFullYear(year,month-1,day);
    const text = date.toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'});
    return key.length > 10 ? text + ' ' + key.slice(11) : text;
  };
  switch (op) {
    case 'is before': return 'Before ' + format(low);
    case 'is after': return 'After ' + format(high);
    case 'is on or before': return 'Through ' + format(high);
    case 'is on or after': return 'From ' + format(low);
  }
  const today = bounds({preset:'Today',value:''},false,now)![0];
  const include = low.slice(0,10) <= today && today <= high.slice(0,10);
  return low === high ? format(low) : format(low) + ' – ' + format(high) + (include ? ' · Includes today' : '');
}

/** Compile once per condition, before walking the distinct indexed values. */
export function datePredicate(op: DateOperator, rule: DateRule, now: Date) {
  const range = dateRange(op,rule,now);
  if (!range) return;
  const {low,high} = range;
  return (value: string): boolean => {
    if (!validNoteDate(value,rule.withTime)) return false;
    const key = value.slice(0,16);
    switch (op) {
      case 'is before': return key < low;
      case 'is after': return key > high;
      case 'is on or before': return key <= high;
      case 'is on or after': return key >= low;
      default: return key >= low && key <= high;
    }
  };
}
