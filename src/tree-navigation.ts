// SPDX-License-Identifier: MIT
const rows = '.pv-node, .pv-file, .pv-values > button, .pv-notes > button';

/** Work within one property at a time so navigation never expands the whole search. */
export function navigateTree(event: KeyboardEvent, flush: (branch: HTMLElement) => void): void {
  if (event.defaultPrevented || event.isComposing || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return;
  const key = event.key;
  if (!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End'].includes(key)) return;
  const button = event.target as HTMLElement;
  const group = button.closest<HTMLElement>('.pv-group');
  if (!group || !button.matches(rows)) return;
  event.preventDefault();
  event.stopPropagation();
  const property = (element: Element) => element.querySelector<HTMLElement>('.pv-property-row .pv-node');
  const last = (element: HTMLElement) => {
    flush(element);
    const items = element.querySelectorAll<HTMLElement>(rows);
    return items[items.length-1];
  };
  if (key === 'Home' || key === 'End') {
    const tree = group.parentElement!;
    const groups = tree.querySelectorAll<HTMLElement>(':scope > .pv-group');
    (key === 'Home' ? property(groups[0]) : last(groups[groups.length-1]))?.focus();
    return;
  }
  if (key === 'ArrowLeft') {
    if (button.getAttribute('aria-expanded') === 'true') button.click();
    else {
      const parent = button.closest('.pv-notes')?.closest('.pv-value-group')?.querySelector<HTMLElement>('.pv-node');
      (parent ?? property(group))?.focus();
    }
    return;
  }
  if (key === 'ArrowRight' && button.getAttribute('aria-expanded') !== 'true') {
    if (button.hasAttribute('aria-expanded')) button.click();
    return;
  }
  flush(group);
  const items = Array.from(group.querySelectorAll<HTMLElement>(rows));
  const index = items.indexOf(button);
  const next = items[index + (key === 'ArrowUp' ? -1 : 1)];
  if (next) {
    if (key !== 'ArrowRight' || button.parentElement?.parentElement?.contains(next)) next.focus();
    return;
  }
  if (key === 'ArrowRight') return;
  const previous = key === 'ArrowUp';
  const adjacent = previous ? group.previousElementSibling : group.nextElementSibling;
  if (adjacent?.matches('.pv-group')) (previous ? last(adjacent as HTMLElement) : property(adjacent))?.focus();
}
