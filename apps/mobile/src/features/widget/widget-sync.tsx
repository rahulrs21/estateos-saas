import { requireOptionalNativeModule } from "expo";
import Constants from "expo-constants";
import { useEffect, useRef } from "react";
import { Platform } from "react-native";

import { useDashboard } from "@/api/dashboard";
import { useActiveCompany } from "@/features/company/active-company";
import { useAppLock } from "@/features/lock/app-lock";
import { reportError } from "@/lib/crash-reporting";

import type todayWidgetModule from "./today-widget";
import { emptyWidget, lockedWidget, todayWidget, type TodayWidgetProps } from "./widget-model";

type TodayWidget = typeof todayWidgetModule;
let cached: TodayWidget | null | undefined;

/** The widget, on Android builds that include it (an older development build does not). */
function widget(): TodayWidget | null {
  if (cached === undefined) {
    try {
      cached = Platform.OS === "android" && requireOptionalNativeModule("ExpoWidgets")
        // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded only when the native module exists
        ? (require("./today-widget") as { default: TodayWidget }).default
        : null;
    } catch (error) {
      reportError(error, "the home screen widget");
      cached = null;
    }
  }
  return cached;
}

/** This build's own link scheme, so the widget opens the app it came from. */
const scheme = () => {
  const value = Constants.expoConfig?.scheme;
  return (Array.isArray(value) ? value[0] : value) ?? "estateos";
};

/** The widget is a convenience: it never gets in the way of the app. */
function show(props: TodayWidgetProps) {
  try { widget()?.updateSnapshot(props); } catch (error) { reportError(error, "the home screen widget"); }
}

/** Takes every figure off the home screen: signed out, or no company. */
export const clearWidget = () => show(emptyWidget(scheme()));

/**
 * Keeps the widget at the figures Today shows, for the company on screen. It shares Today's
 * request, so it costs no other; while the app is closed the widget keeps its last figures, with
 * their time. Draws nothing.
 */
export function WidgetSync() {
  return Platform.OS === "android" ? <Sync /> : null;
}

function Sync() {
  const { company } = useActiveCompany();
  const { enabled: locked } = useAppLock();
  const { data, dataUpdatedAt, isPlaceholderData } = useDashboard(company.id, "30d");
  const shown = useRef(company.id);

  useEffect(() => {
    if (locked) { show(lockedWidget(scheme())); return; }
    // Another company's figures must not stay up while this one's load.
    if (shown.current !== company.id) { shown.current = company.id; clearWidget(); }
    if (!data || isPlaceholderData || data.companyId !== company.id) return;
    const next = todayWidget(scheme(), company.name, data, dataUpdatedAt);
    if (next) show(next);
  }, [company.id, company.name, data, dataUpdatedAt, isPlaceholderData, locked]);

  return null;
}
