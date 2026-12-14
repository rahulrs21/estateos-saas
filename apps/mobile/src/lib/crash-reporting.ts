import type * as CrashlyticsModule from "@react-native-firebase/crashlytics";
import { TurboModuleRegistry } from "react-native";

/*
 * Crash reporting with Firebase Crashlytics (docs/MOBILE_APP.md#crash-reports). Crashes and
 * unhandled JavaScript errors are reported by the library itself; this adds errors the app
 * catches on purpose (the screen-level error boundary). Reports carry the error, its stack and
 * the app variant; never the member's name, email, company or customer data.
 *
 * Loaded only when the installed build includes Crashlytics, so an older build keeps working.
 */

type Module = typeof CrashlyticsModule;
let cached: { module: Module; instance: ReturnType<Module["getCrashlytics"]> } | null | undefined;

function crashlytics() {
  if (cached === undefined) {
    try {
      if (!TurboModuleRegistry.get("NativeRNFBTurboCrashlytics")) throw new Error("not in this build");
      // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded only when the native module exists
      const module = require("@react-native-firebase/crashlytics") as Module;
      cached = { module, instance: module.getCrashlytics() };
    } catch {
      cached = null;
    }
  }
  return cached;
}

/** Records an error the app caught, with where it happened. Never throws. */
export function reportError(error: unknown, where: string) {
  try {
    const reporter = crashlytics();
    if (!reporter) return;
    reporter.module.log(reporter.instance, `Caught in ${where}`);
    reporter.module.recordError(reporter.instance, error instanceof Error ? error : new Error(String(error)));
  } catch {
    // Reporting must never make things worse.
  }
}

/** Tags reports with the app variant (development, staging or production). Never throws. */
export function tagCrashReports(variant: string) {
  try {
    const reporter = crashlytics();
    if (reporter) void reporter.module.setAttribute(reporter.instance, "variant", variant).catch(() => undefined);
  } catch {
    // ignore
  }
}
