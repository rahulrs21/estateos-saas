/**
 * The header bell checks for notifications every 30 seconds. These rules decide
 * what pops up: only unread notifications that were not there at the previous
 * check, never on the first check after the page opens (that would replay old
 * ones), and a single summary when several arrive at once.
 */

export const NOTIFICATION_POLL_MS = 30_000;
/** More new notifications than this at once become one summary pop-up. */
export const MAX_SEPARATE_ALERTS = 3;

type Item = {id: string; readAt: string | null};

/** Unread items not seen at the previous check; none on the first check (`previous` null). */
export function freshNotifications<T extends Item>(previous: ReadonlySet<string> | null, items: readonly T[]): T[] {
  if (!previous) return [];
  return items.filter(item => !item.readAt && !previous.has(item.id));
}

/** What to show for the fresh items: each one separately, or one summary when there are many. */
export function alertPlan<T extends Item>(fresh: readonly T[]): {separate: T[]; summary: number | null} {
  return fresh.length > MAX_SEPARATE_ALERTS ? {separate: [], summary: fresh.length} : {separate: [...fresh], summary: null};
}

/** The badge text: nothing at zero, then the count, capped at "99+". */
export function badgeLabel(unread: number) {
  return unread <= 0 ? null : unread > 99 ? "99+" : String(unread);
}
