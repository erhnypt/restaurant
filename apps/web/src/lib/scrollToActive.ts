/**
 * Yatay şeritte etkin öğeyi ortaya kaydırır. `scrollIntoView` kullanılmaz: klavye gezinme
 * başlangıcını da o öğeye taşır ("İçeriğe geç" atlanır).
 */
export function scrollToActive(box: HTMLElement | null, selector: string): void {
  const active = box?.querySelector<HTMLElement>(selector);
  if (!box || !active || box.scrollWidth <= box.clientWidth) return;
  const a = active.getBoundingClientRect();
  const c = box.getBoundingClientRect();
  box.scrollLeft += a.left + a.width / 2 - (c.left + c.width / 2);
}
