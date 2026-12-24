/**
 * Pages of a list joined into one, each item once. When something is added or moves up while
 * someone scrolls, the server's next page starts with items the last one already had.
 */
export function uniqueById<T extends { id: string }>(items: readonly T[]): T[] {
  const seen = new Set<string>();
  return items.filter(item => !seen.has(item.id) && Boolean(seen.add(item.id)));
}
