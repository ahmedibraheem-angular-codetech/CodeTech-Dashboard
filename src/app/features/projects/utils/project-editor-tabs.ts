/** The tab to keep active after the tab at `removed` is deleted from a list now `length` long. */
export function tabAfterRemoval(active: number, removed: number, length: number): number {
  const next = active === removed ? removed - 1 : active > removed ? active - 1 : active;
  return Math.max(0, Math.min(next, length - 1));
}
