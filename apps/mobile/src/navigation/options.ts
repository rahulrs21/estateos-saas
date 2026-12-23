import { DarkTheme, DefaultTheme, type NativeStackNavigationOptions, type Theme as NavigationTheme } from "expo-router";
import { Platform } from "react-native";

import type { Colors } from "@/theme/tokens";

/*
 * Native stack headers in the design's style (DESIGN_SPEC.md, section 2). The system draws them:
 * iOS large titles that collapse on scroll, the tint on bar buttons and the back chevron with the
 * previous screen's title. Large titles are iOS-only: on Android the bar keeps its buttons but no
 * title, and LargeTitleScreen draws the large title in the content. `title` still names the screen
 * for back buttons and the screen reader.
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
    ...(Platform.OS === "android" ? { headerTitle: "" } : null),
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

/** Account: a page sheet with "Done" and a large title. */
export function modalOptions(colors: Colors, title: string): NativeStackNavigationOptions {
  return { ...largeTitleOptions(colors, title), presentation: "modal" };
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

/**
 * A task sheet drawn in the rich look (components/ui/rich-sheet): a modal whose own green top
 * replaces the native header. Android shows it full screen; the sheet makes room for the status bar.
 */
export function richSheetOptions(colors: Colors, title: string): NativeStackNavigationOptions {
  return { presentation: "modal", title, headerShown: false, contentStyle: { backgroundColor: colors.groupedBackground } };
}

/** React Navigation's colours (screen backgrounds, native bars, transitions) from the app's tokens. */
export function navigationTheme(colors: Colors, dark: boolean): NavigationTheme {
  const base = dark ? DarkTheme : DefaultTheme;
  return {
    ...base,
    colors: { ...base.colors, primary: colors.tint, background: colors.groupedBackground, card: colors.surface, text: colors.label, border: colors.separator, notification: colors.destructive },
  };
}
