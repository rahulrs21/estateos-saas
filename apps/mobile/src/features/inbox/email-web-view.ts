import { TurboModuleRegistry } from "react-native";
import type * as WebViewPackage from "react-native-webview";

/**
 * react-native-webview, only when this build of the app contains its native part. The package
 * requires that part as soon as it loads, so a build made before it was added would crash on
 * import; such a build gets null, and emails stay as text until the app is updated.
 */
let loaded: typeof WebViewPackage | null | undefined;

export function webViewPackage(): typeof WebViewPackage | null {
  if (loaded === undefined) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- only when the native module exists
    loaded = TurboModuleRegistry.get("RNCWebViewModule") ? (require("react-native-webview") as typeof WebViewPackage) : null;
  }
  return loaded;
}

export const canShowFormattedEmail = () => webViewPackage() !== null;

/**
 * What an email's web view may load itself: only the document it was given. Every other address
 * (a link the member tapped) opens outside the app, in the phone's browser or mail app.
 */
export function emailNavigation(url: string): "load" | "open-outside" | "block" {
  if (url === "about:blank" || url.startsWith("about:blank#") || url.startsWith("data:")) return "load";
  return /^(https?:|mailto:|tel:)/i.test(url) ? "open-outside" : "block";
}
