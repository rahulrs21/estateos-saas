import fs from "node:fs";
import path from "node:path";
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
    // A phone on USB reaches the computer's dev server through `adb reverse tcp:3000 tcp:3000`
    // (npm run start:usb sets it up). Over Wi-Fi, start Metro with EXPO_PUBLIC_API_URL set to
    // the computer's LAN address instead. A development build reads this from Metro at launch.
    apiUrl: "http://localhost:3000",
    firebaseProject: "estateos-development-f8c93",
  },
  staging: {
    name: "EstateOS Staging",
    appId: "com.estateos.app.staging",
    scheme: "estateos-staging",
    apiUrl: "https://estateos-staging--estateos-staging.us-east4.hosted.app",
    firebaseProject: "estateos-staging",
  },
  production: {
    name: "EstateOS",
    appId: "com.estateos.app",
    scheme: "estateos",
    // There is no production backend yet; a production build must name it explicitly.
    apiUrl: null,
    firebaseProject: null,
  },
} as const;

type Variant = keyof typeof VARIANTS;

/**
 * Release builds shrink the Android code (Expo's default). WorkManager, which react-native-maps
 * brings in, creates these classes by name, and the shrinker removed their constructors: the first
 * staging build crashed at launch with "Failed to create an instance of class
 * androidx.work.impl.WorkDatabase" (2026-12-24). Development builds are not shrunk, so only a
 * staging or production build shows a problem like this.
 */
const KEEP_RULES = [
  "-keep class * extends androidx.room.RoomDatabase { <init>(); }",
  "-keep class * extends androidx.work.InputMerger { <init>(); }",
].join("\n");

/** Shown by iPhone when it asks for the microphone or camera; every library that names them must say the same. */
const MICROPHONE_REASON = "EstateOS uses the microphone while you are in a video call or speak a question to the Copilot.";
const CAMERA_REASON = "EstateOS uses the camera in video calls, and when you take a photo for a chat or a property.";

function variantFrom(value: string | undefined): Variant {
  const variant = value ?? "development";
  if (!(variant in VARIANTS)) throw new Error(`APP_VARIANT must be one of ${Object.keys(VARIANTS).join(", ")}; got "${variant}".`);
  return variant as Variant;
}

/**
 * The Firebase app config for this variant's app ID, downloaded from the Firebase console. These
 * files hold public identifiers, not secrets, but stay out of git: EAS builds receive them as file
 * environment variables (GOOGLE_SERVICES_JSON, GOOGLE_SERVICE_INFO_PLIST), and local builds read
 * firebase/<variant>/. Native builds fail at prebuild without them; JS-only commands do not.
 */
function firebaseConfigFile(envName: string, variant: Variant, fileName: string): string | undefined {
  const fromEnv = process.env[envName];
  if (fromEnv) return fromEnv;
  const local = `./firebase/${variant}/${fileName}`;
  return fs.existsSync(path.join(__dirname, local)) ? local : undefined;
}

export default ({ config }: ConfigContext): ExpoConfig => {
  const variant = variantFrom(process.env.APP_VARIANT);
  const settings = VARIANTS[variant];
  // EXPO_PUBLIC_API_URL overrides the default, e.g. a LAN address for a physical phone in development.
  const apiUrl = process.env.EXPO_PUBLIC_API_URL || settings.apiUrl;
  if (!apiUrl) throw new Error(`The ${variant} variant needs EXPO_PUBLIC_API_URL (the EstateOS server it talks to).`);
  const androidMapsKey = process.env.GOOGLE_MAPS_ANDROID_API_KEY?.trim() || null;
  if (variant !== "development" && !apiUrl.startsWith("https://")) throw new Error(`The ${variant} variant must use an https:// API URL.`);

  return {
    ...config,
    name: settings.name,
    slug: "estateos",
    // The EAS project (expo.dev/@estateosapp/estateos). Public identifiers, not secrets.
    owner: "estateosapp",
    version: "0.1.0",
    orientation: "portrait",
    icon: "./assets/images/icon.png",
    scheme: settings.scheme,
    userInterfaceStyle: "automatic",
    platforms: ["ios", "android"],
    ios: {
      bundleIdentifier: settings.appId,
      googleServicesFile: firebaseConfigFile("GOOGLE_SERVICE_INFO_PLIST", variant, "GoogleService-Info.plist"),
      icon: "./assets/expo.icon",
      supportsTablet: true,
      // Push notifications (docs/MOBILE_APP.md#push). Sending to iPhones also needs an APNs key in the Firebase project.
      // audio: a video call goes on when the member opens another app. Copilot voice still ends itself then.
      // CADisableMinimumFrameDurationOnPhone: animations run at 120 fps on ProMotion iPhones.
      infoPlist: { UIBackgroundModes: ["remote-notification", "audio"], CADisableMinimumFrameDurationOnPhone: true },
      entitlements: { "aps-environment": variant === "production" ? "production" : "development" },
    },
    android: {
      package: settings.appId,
      googleServicesFile: firebaseConfigFile("GOOGLE_SERVICES_JSON", variant, "google-services.json"),
      adaptiveIcon: {
        backgroundColor: "#087563",
        foregroundImage: "./assets/images/android-icon-foreground.png",
        backgroundImage: "./assets/images/android-icon-background.png",
        monochromeImage: "./assets/images/android-icon-monochrome.png",
      },
      predictiveBackGestureEnabled: false,
      // Android 13 and later ask before showing notifications; the app asks in context, never at launch.
      // The others are for video calls (docs/VIDEO_CALLS.md#phone-app); the app asks for the camera, the
      // microphone and nearby devices (Bluetooth headsets) when someone joins a call.
      permissions: [
        "android.permission.POST_NOTIFICATIONS",
        "android.permission.CAMERA",
        "android.permission.RECORD_AUDIO",
        "android.permission.MODIFY_AUDIO_SETTINGS",
        "android.permission.ACCESS_NETWORK_STATE",
        "android.permission.BLUETOOTH_CONNECT",
        "android.permission.WAKE_LOCK",
      ],
    },
    plugins: [
      "expo-router",
      "@react-native-firebase/app",
      "@react-native-firebase/auth",
      "@react-native-firebase/messaging",
      // Crash reports (docs/MOBILE_APP.md#crash-reports); settings in firebase.json.
      "@react-native-firebase/crashlytics",
      // The app lock (docs/MOBILE_APP.md#app-lock): the check happens on the phone; EstateOS never sees biometrics.
      ["expo-local-authentication", { faceIDPermission: "EstateOS uses Face ID to unlock the app when you turn on the app lock." }],
      // Copilot voice (docs/mobile/PLAN.md, voice spike): the microphone while the app is open only; no
      // background audio and no foreground service, so the phone never records behind the person's back.
      ["react-native-audio-api", {
        iosBackgroundMode: false,
        iosMicrophonePermission: MICROPHONE_REASON,
        androidPermissions: ["android.permission.RECORD_AUDIO"],
        androidForegroundService: false,
      }],
      // Photos for chats and properties (docs/MOBILE_APP.md#photos). The camera is asked for when the member
      // taps Take Photo; choosing photos uses the phone's own picker, which needs no permission on Android.
      // microphonePermission is never false here: that would take the microphone away from Copilot voice.
      ["expo-image-picker", {
        cameraPermission: CAMERA_REASON,
        photosPermission: "EstateOS uses the photos you choose for a chat or a property.",
        microphonePermission: MICROPHONE_REASON,
      }],
      // Video calls (docs/VIDEO_CALLS.md#phone-app): LiveKit, in the same rooms as the website. "communication"
      // plays the call like a phone call, with echo cancellation. No screen sharing from the phone.
      ["@livekit/react-native-expo-plugin", { android: { audioType: "communication" } }],
      // Touch and hold the app icon (docs/MOBILE_APP.md#shortcuts-and-widget).
      "./plugins/with-app-shortcuts",
      // The Today widget: figures and shortcuts, never a customer's name.
      ["./plugins/with-android-widget", {
        widgets: [{
          name: "TodayWidget",
          displayName: "Today",
          description: "Your overdue and due tasks, with New Lead and Ask AI one tap away.",
          ios: null,
          // No initialLayout: expo-widgets 58.0.35 fails to build it ("__d is not defined"). Without it,
          // only a widget added before the app was ever opened lacks its look, until the first opening.
          android: { minWidth: 250, minHeight: 110, targetCellWidth: 4, targetCellHeight: 2, resizeMode: "both" },
        }],
      }],
      // React Native Firebase v27 needs dynamic frameworks on iOS (static ones fail to build).
      // On Android, its Firebase BoM (35.2.0) ships firebase-auth built with Kotlin 2.4, which
      // React Native's default Kotlin 2.2 compiler cannot read. Kotlin 2.3 reads it; Expo then
      // picks KSP 2.3.x by itself.
      ["expo-build-properties", { ios: { useFrameworks: "dynamic" }, android: { kotlinVersion: "2.3.21", extraProguardRules: KEEP_RULES } }],
      // So the Android build fits EAS's machine: fewer workers, in-process Kotlin, and only the
      // processor types needed (development builds run on real 64-bit phones).
      ["./plugins/with-gradle-memory", { architectures: variant === "development" ? "arm64-v8a" : "armeabi-v7a,arm64-v8a" }],
      // Property detail's map: Apple Maps on iPhone (no key). Android draws Google Maps, which needs a
      // Maps SDK for Android key restricted to this app ID; until GOOGLE_MAPS_ANDROID_API_KEY is set
      // for the build, Android shows the place name instead of a map (extra.androidMaps).
      ["react-native-maps", androidMapsKey ? { androidGoogleMapsApiKey: androidMapsKey } : {}],
      [
        "expo-splash-screen",
        {
          backgroundColor: "#f6f8fa",
          dark: { backgroundColor: "#101b22" },
          image: "./assets/images/splash-icon.png",
          imageWidth: 96,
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
      firebaseProject: settings.firebaseProject,
      androidMaps: Boolean(androidMapsKey),
      eas: { projectId: "ccbba11e-33b5-4321-b7af-6c2e1b73c02e" },
    },
  };
};
