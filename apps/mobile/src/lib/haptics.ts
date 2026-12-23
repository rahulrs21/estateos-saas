import * as Haptics from "expo-haptics";

/*
 * The app vibrates for one thing only: the server accepted a change the member made (a lead saved,
 * a stage moved, a reply sent). Taps, menus, messages at the top of the screen, refusals and
 * incoming notifications are silent.
 *
 * A change opts in where it is written, with `meta: SAVES` on its useMutation, and the query
 * client vibrates when it succeeds (api/query-client.ts). Nothing else calls this.
 */

/** Marks a mutation as a change worth feeling. */
export const SAVES = { saves: () => true } as const;

/** For answers that can be a success without the change being made (a reply the checks held back). */
export const savesWhen = <T>(accepted: (result: T) => boolean) => ({ saves: (result: unknown) => accepted(result as T) });

export function vibrateForSave() {
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
}
