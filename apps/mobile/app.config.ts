import type { ConfigContext, ExpoConfig } from "expo/config";

/**
 * One codebase, three installable apps. APP_VARIANT is set per EAS build profile (eas.json);
 * locally it defaults to "development". Each variant has its own app ID, so all three can sit
 * on one phone side by side.
 *
 * NOTE: the production app IDs below are permanent once the app is uploaded to the App Store
 * or Google Play. Confirm them before the first store build.
 */
const VARIANTS = {
  development: {
    name: "EstateOS Dev",
    appId: "com.estateos.app.dev",
    scheme: "estateos-dev",
    // The Android emulator reaches the computer running `npm run dev` at 10.0.2.2.
    apiUrl: "http://10.0.2.2:3000",
  },
  staging: {
    name: "EstateOS Staging",
    appId: "com.estateos.app.staging",
    scheme: "estateos-staging",
    apiUrl: "https://estateos-staging--estateos-staging.us-east4.hosted.app",
  },
  production: {
    name: "EstateOS",
    appId: "com.estateos.app",
    scheme: "estateos",
    // There is no production backend yet; a production build must name it explicitly.
    apiUrl: null,
  },
} as const;

type Variant = keyof typeof VARIANTS;

function variantFrom(value: string | undefined): Variant {
  const variant = value ?? "development";
  if (!(variant in VARIANTS)) throw new Error(`APP_VARIANT must be one of ${Object.keys(VARIANTS).join(", ")}; got "${variant}".`);
  return variant as Variant;
}

export default ({ config }: ConfigContext): ExpoConfig => {
  const variant = variantFrom(process.env.APP_VARIANT);
  const settings = VARIANTS[variant];
  // EXPO_PUBLIC_API_URL overrides the default, e.g. a LAN address for a physical phone in development.
  const apiUrl = process.env.EXPO_PUBLIC_API_URL || settings.apiUrl;
  if (!apiUrl) throw new Error(`The ${variant} variant needs EXPO_PUBLIC_API_URL (the EstateOS server it talks to).`);
  if (variant !== "development" && !apiUrl.startsWith("https://")) throw new Error(`The ${variant} variant must use an https:// API URL.`);

  return {
    ...config,
    name: settings.name,
    slug: "estateos",
    version: "0.1.0",
    orientation: "portrait",
    icon: "./assets/images/icon.png",
    scheme: settings.scheme,
    userInterfaceStyle: "automatic",
    platforms: ["ios", "android"],
    ios: {
      bundleIdentifier: settings.appId,
      icon: "./assets/expo.icon",
      supportsTablet: true,
    },
    android: {
      package: settings.appId,
      adaptiveIcon: {
        backgroundColor: "#087563",
        foregroundImage: "./assets/images/android-icon-foreground.png",
        backgroundImage: "./assets/images/android-icon-background.png",
        monochromeImage: "./assets/images/android-icon-monochrome.png",
      },
      predictiveBackGestureEnabled: false,
    },
    plugins: [
      "expo-router",
      [
        "expo-splash-screen",
        {
          backgroundColor: "#f6f8fa",
          dark: { backgroundColor: "#101b22" },
          image: "./assets/images/splash-icon.png",
          imageWidth: 76,
        },
      ],
    ],
    experiments: {
      typedRoutes: true,
      reactCompiler: true,
    },
    extra: {
      variant,
      apiUrl,
    },
  };
};
