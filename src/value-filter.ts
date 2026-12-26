// SPDX-License-Identifier: MIT
import { dateOperators, datePredicate, isDateOperator, isRelative, type DateOperator, type DateRule } from './date-filter';
import { fold, type PropertyIndex, type PropertyNode, type ValueNode } from './index';

const exact = ['is', 'is not'] as const;
const textOps = ['contains', 'does not contain'] as const;
const numberOps = ['>', '≥', '<', '≤'] as const;
const unary = ['is empty', 'is not empty', 'exists', 'does not exist'] as const;
type InputOperator = typeof textOps[number] | typeof numberOps[number];
type BinaryOperator = typeof exact[number] | InputOperator | DateOperator;
export type Operator = BinaryOperator | typeof unary[number];

export function isOperator(value: unknown): value is Operator {
  return [...exact, ...textOps, ...numberOps, ...dateOperators, ...unary].some(op => op === value);
}

export function needsValue(op: Operator): op is BinaryOperator {
  return !unary.some(item => item === op);
}

export function inputKind(op: Operator): 'text' | 'number' | 'date' | undefined {
  if (isDateOperator(op)) return 'date';
  if (textOps.some(item => item === op)) return 'text';
  if (numberOps.some(item => item === op)) return 'number';
}

export function operatorsFor(property?: PropertyNode, configured?: string): Operator[] {
  if (configured === 'date' || configured === 'datetime') return [...exact, ...dateOperators, ...unary];
  let text = configured === 'text' || configured === 'multitext' || configured === 'aliases' || configured === 'tags';
  let number = configured === 'number';
  if (!configured || configured === 'multitext') {
    for (const id of property?.values.keys() ?? []) {
      const [kind] = JSON.parse(id) as string[];
      if (kind === 'string') text = true;
      if (kind === 'number') number = true;
      if (text && number) break;
    }
  }
  return [...exact, ...text ? textOps : [], ...number ? numberOps : [], ...unary];
}

export type MatchMode = 'any' | 'all';
export type Condition = { property: string; propertyLabel: string } & (
  { operator: BinaryOperator; value: string; label: string } |
  { operator: typeof unary[number] }
);
export interface ValueFilter { conditions: Condition[]; mode: MatchMode; manual?: boolean }
export const emptyId = JSON.stringify(['empty', '']);

export function fromValue(property: PropertyNode, node: ValueNode, exclude = false): Condition {
  const key = { property: property.id, propertyLabel: property.label };
  return node.id === emptyId ? { ...key, operator: exclude ? 'is not empty' : 'is empty' }
    : { ...key, operator: exclude ? 'is not' : 'is', value: node.id, label: node.label };
}

export function changeCondition(current: ValueFilter | null, i: number, next?: Condition): ValueFilter | null {
  const conditions = current?.conditions.slice() ?? [];
  if (next) conditions.splice(i, 1, next);
  else conditions.splice(i, 1);
  if (!conditions.length) return null;
  if (conditions.length === 1) return { conditions, mode: 'all' };
  if (current?.manual) return { ...current, conditions };
  const alternatives = conditions.every(c => c.property === conditions[0].property &&
    (c.operator === 'is' || c.operator === 'contains' || c.operator === 'is on' || c.operator === 'is empty'));
  return { conditions, mode: alternatives ? 'any' : 'all' };
}

function compareValues(property: PropertyNode | undefined, op: InputOperator, value: string): Set<string> {
  const result = new Set<string>();
  const needle = fold(value);
  const limit = Number(needle);
  const negative = op === 'does not contain';
  const candidates = new Set<string>();
  if (!needle) return result;
  for (const node of property?.values.values() ?? []) {
    const [kind, text] = JSON.parse(node.id) as string[];
    let hit = false;
    if (op === 'contains' || negative) {
      if (kind !== 'string') continue;
      if (negative) for (const path of node.paths) candidates.add(path);
      hit = text.includes(needle);
    } else if (kind === 'number') {
      const n = Number(text);
      switch (op) {
        case '>': hit = n > limit; break;
        case '≥': hit = n >= limit; break;
        case '<': hit = n < limit; break;
        case '≤': hit = n <= limit; break;
      }
    }
    if (hit) for (const path of node.paths) result.add(path);
  }
  // A single matching item disqualifies the entire list for a negative condition.
  if (!negative) return result;
  for (const path of result) candidates.delete(path);
  return candidates;
}

export function hasRelativeDates(filter: ValueFilter | null): boolean {
  return !!filter?.conditions.some(c => 'value' in c && isDateOperator(c.operator) &&
    isRelative(JSON.parse(c.value) as DateRule));
}

function matches(index: PropertyIndex, condition: Condition, now: Date): ReadonlySet<string> {
  const property = index.properties.get(condition.property);
  const present = property?.paths ?? new Set<string>();
  if ('value' in condition) {
    if (isDateOperator(condition.operator)) {
      const test = datePredicate(condition.operator, JSON.parse(condition.value) as DateRule, now);
      const result = new Set<string>();
      if (test) for (const node of property?.values.values() ?? []) {
        if (test(node.label)) for (const path of node.paths) result.add(path);
      }
      return result;
    }
    if (condition.operator !== 'is' && condition.operator !== 'is not')
      return compareValues(property, condition.operator, condition.value);
    const equal = property?.values.get(condition.value)?.paths ?? new Set<string>();
    return condition.operator === 'is' ? equal : new Set([...present].filter(path => !equal.has(path)));
  }
  if (condition.operator === 'exists') return present;
  if (condition.operator === 'does not exist')
    return new Set([...index.indexedPaths()].filter(path => !present.has(path)));
  // A list containing both a null and a real item is populated.
  const populated = new Set<string>();
  for (const value of property?.values.values() ?? []) {
    if (value.id !== emptyId) for (const path of value.paths) populated.add(path);
  }
  if (condition.operator === 'is not empty') return populated;
  return new Set([...property?.values.get(emptyId)?.paths ?? []].filter(path => !populated.has(path)));
}

export function matchingNotes(index: PropertyIndex, filter: ValueFilter, now = new Date()): Set<string> {
  const sets = filter.conditions.map(condition => matches(index, condition, now));
  if (filter.mode === 'any') {
    const result = new Set<string>();
    for (const set of sets) for (const path of set) result.add(path);
    return result;
  }
  sets.sort((a, b) => a.size - b.size);
  return new Set([...sets[0] ?? []].filter(path => sets.every(set => set.has(path))));
}
