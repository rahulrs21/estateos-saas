// The app icon's shortcuts on Android: touch and hold the icon for New Lead, Search, Ask AI and
// Agenda. They are static (written into the app), so they work before the app has ever run, and
// each opens one of the app's own links; signed-out members land on the welcome screen as usual.
//
// Our own plugin because the community package (expo-quick-actions) does not follow this Expo
// version. iPhone needs code in the app delegate as well, so it waits for the first iPhone build.
const fs = require("node:fs");
const path = require("node:path");
const { AndroidConfig, withAndroidManifest, withDangerousMod } = require("@expo/config-plugins");

const META = "android.app.shortcuts";
const GREEN = "#087563";
const MINT = "#E9F3EF";

/** At most four: launchers show no more. The first sits closest to the icon. Glyphs: Material Icons (Apache 2.0). */
const SHORTCUTS = [
  { id: "new_lead", label: "New Lead", path: "new-lead", glyph: "M15,12c2.21,0 4,-1.79 4,-4s-1.79,-4 -4,-4 -4,1.79 -4,4 1.79,4 4,4zM6,10V7H4v3H1v2h3v3h2v-3h3v-2H6zM15,14c-2.67,0 -8,1.34 -8,4v2h16v-2c0,-2.66 -5.33,-4 -8,-4z" },
  { id: "search", label: "Search", path: "search", glyph: "M15.5,14h-0.79l-0.28,-0.27C15.41,12.59 16,11.11 16,9.5 16,5.91 13.09,3 9.5,3S3,5.91 3,9.5 5.91,16 9.5,16c1.61,0 3.09,-0.59 4.23,-1.57l0.27,0.28v0.79l5,4.99L20.49,19l-4.99,-5zM9.5,14C7.01,14 5,11.99 5,9.5S7.01,5 9.5,5 14,7.01 14,9.5 11.99,14 9.5,14z" },
  { id: "ask_ai", label: "Ask AI", path: "ask-ai", glyph: "M19,9l1.25,-2.75L23,5l-2.75,-1.25L19,1l-1.25,2.75L15,5l2.75,1.25L19,9zM11.5,9.5L9,4 6.5,9.5 1,12l5.5,2.5L9,20l2.5,-5.5L17,12l-5.5,-2.5zM19,15l-1.25,2.75L15,19l2.75,1.25L19,23l1.25,-2.75L23,19l-2.75,-1.25L19,15z" },
  { id: "agenda", label: "Agenda", path: "agenda", glyph: "M19,4h-1V2h-2v2H8V2H6v2H5c-1.11,0 -1.99,0.9 -1.99,2L3,20c0,1.1 0.89,2 2,2h14c1.1,0 2,-0.9 2,-2V6c0,-1.1 -0.9,-2 -2,-2zM19,20H5V10h14v10zM19,8H5V6h14v2z" },
];

const HEAD = '<?xml version="1.0" encoding="utf-8"?>\n';

/** res/xml/shortcuts.xml. The intent names this app's own activity, so no other app can take it. */
function shortcutsXml(androidPackage, scheme) {
  return `${HEAD}<shortcuts xmlns:android="http://schemas.android.com/apk/res/android">
${SHORTCUTS.map(({ id, path: link }) => `  <shortcut
    android:shortcutId="${id}"
    android:enabled="true"
    android:icon="@drawable/estateos_shortcut_${id}"
    android:shortcutShortLabel="@string/estateos_shortcut_${id}">
    <intent
      android:action="android.intent.action.VIEW"
      android:data="${scheme}://${link}"
      android:targetPackage="${androidPackage}"
      android:targetClass="${androidPackage}.MainActivity" />
  </shortcut>`).join("\n")}
</shortcuts>
`;
}

const stringsXml = () => `${HEAD}<resources>
${SHORTCUTS.map(({ id, label }) => `  <string name="estateos_shortcut_${id}">${label}</string>`).join("\n")}
</resources>
`;

/** A mint circle with the green glyph, as the app's own icon circles. */
const iconXml = glyph => `${HEAD}<vector xmlns:android="http://schemas.android.com/apk/res/android"
  android:width="48dp" android:height="48dp" android:viewportWidth="48" android:viewportHeight="48">
  <path android:fillColor="${MINT}" android:pathData="M24,2a22,22 0,1 1,0 44a22,22 0,1 1,0 -44z" />
  <group android:translateX="12" android:translateY="12">
    <path android:fillColor="${GREEN}" android:pathData="${glyph}" />
  </group>
</vector>
`;

function addShortcutsMetaData(manifest) {
  const activity = AndroidConfig.Manifest.getMainActivityOrThrow(manifest);
  activity["meta-data"] = [
    ...(activity["meta-data"] ?? []).filter(item => item.$["android:name"] !== META),
    { $: { "android:name": META, "android:resource": "@xml/estateos_shortcuts" } },
  ];
  return manifest;
}

module.exports = function withAppShortcuts(config) {
  const androidPackage = config.android?.package;
  const scheme = Array.isArray(config.scheme) ? config.scheme[0] : config.scheme;
  if (!androidPackage || !scheme) throw new Error("App shortcuts need android.package and scheme in the app config.");
  config = withAndroidManifest(config, mod => { addShortcutsMetaData(mod.modResults); return mod; });
  return withDangerousMod(config, ["android", mod => {
    const res = path.join(mod.modRequest.platformProjectRoot, "app/src/main/res");
    const write = (file, text) => {
      fs.mkdirSync(path.dirname(path.join(res, file)), { recursive: true });
      fs.writeFileSync(path.join(res, file), text);
    };
    write("xml/estateos_shortcuts.xml", shortcutsXml(androidPackage, scheme));
    write("values/estateos_shortcuts.xml", stringsXml());
    for (const { id, glyph } of SHORTCUTS) write(`drawable/estateos_shortcut_${id}.xml`, iconXml(glyph));
    return mod;
  }]);
};
Object.assign(module.exports, { SHORTCUTS, shortcutsXml, addShortcutsMetaData });
