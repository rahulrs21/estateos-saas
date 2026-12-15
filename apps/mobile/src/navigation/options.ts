import type { NativeStackNavigationOptions } from "expo-router";

import type { Colors } from "@/theme/tokens";

/*
 * Native stack headers in the design's style (DESIGN_SPEC.md, section 2). The system draws them:
 * iOS large titles that collapse on scroll, the tint on bar buttons and the back chevron with the
 * previous screen's title. Large titles are iOS-only: Android shows the standard bar for now, and
 * the shared LargeTitleScreen component (next step) draws the large title there.
 */

/** A tab's root screen: large title over the grouped background, no hairline under it. */
export function largeTitleOptions(colors: Colors, title: string, background: string = colors.groupedBackground): NativeStackNavigationOptions {
  return {
    title,
    headerLargeTitleEnabled: true,
    headerShadowVisible: false,
    headerLargeTitleShadowVisible: false,
    headerTintColor: colors.tint,
    headerStyle: { backgroundColor: background },
    headerLargeStyle: { backgroundColor: background },
    headerTitleStyle: { color: colors.label },
    headerLargeTitleStyle: { color: colors.label },
    contentStyle: { backgroundColor: background },
  };
}

/** A screen pushed over the tabs (the tab bar hides): back chevron with the previous title. */
export function pushOptions(colors: Colors, background: string = colors.groupedBackground): NativeStackNavigationOptions {
  return {
    headerShadowVisible: false,
    headerTintColor: colors.tint,
    headerStyle: { backgroundColor: background },
    headerTitleStyle: { color: colors.label },
    headerBackButtonDisplayMode: "default",
    contentStyle: { backgroundColor: background },
  };
}

/** Account: a page sheet with "Done". */
export function modalOptions(colors: Colors, title: string): NativeStackNavigationOptions {
  return {
    presentation: "modal",
    title,
    headerShadowVisible: false,
    headerTintColor: colors.tint,
    headerStyle: { backgroundColor: colors.groupedBackground },
    headerTitleStyle: { color: colors.label },
    contentStyle: { backgroundColor: colors.groupedBackground },
  };
}

/** New Lead: a form sheet with the grabber, Cancel / title / Add in its header. */
export function formSheetOptions(colors: Colors, title: string): NativeStackNavigationOptions {
  return {
    presentation: "formSheet",
    title,
    sheetGrabberVisible: true,
    sheetAllowedDetents: [1],
    headerShadowVisible: false,
    headerTintColor: colors.tint,
    headerStyle: { backgroundColor: colors.groupedBackground },
    headerTitleStyle: { color: colors.label },
    contentStyle: { backgroundColor: colors.groupedBackground },
  };
}
