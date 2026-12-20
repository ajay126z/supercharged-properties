// SPDX-License-Identifier: MIT
import type { PropertyIndex, PropertyNode, ValueNode } from './index';

export const operators = ['is', 'is not', 'is empty', 'is not empty', 'exists', 'does not exist'] as const;
export type Operator = typeof operators[number];
export type MatchMode = 'any' | 'all';
export type Condition = { property: string; propertyLabel: string } & (
  { operator: 'is' | 'is not'; value: string; label: string } |
  { operator: Exclude<Operator, 'is' | 'is not'> }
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
    (c.operator === 'is' || c.operator === 'is empty'));
  return { conditions, mode: alternatives ? 'any' : 'all' };
}

function matches(index: PropertyIndex, condition: Condition): ReadonlySet<string> {
  const property = index.properties.get(condition.property);
  const present = property?.paths ?? new Set<string>();
  if ('value' in condition) {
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

export function matchingNotes(index: PropertyIndex, filter: ValueFilter): Set<string> {
  const sets = filter.conditions.map(condition => matches(index, condition));
  if (filter.mode === 'any') {
    const result = new Set<string>();
    for (const set of sets) for (const path of set) result.add(path);
    return result;
  }
  sets.sort((a, b) => a.size - b.size);
  return new Set([...sets[0] ?? []].filter(path => sets.every(set => set.has(path))));
}
