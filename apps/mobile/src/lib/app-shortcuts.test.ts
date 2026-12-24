import fs from "node:fs";
import path from "node:path";

import { emptyWidget } from "@/features/widget/widget-model";

// eslint-disable-next-line @typescript-eslint/no-require-imports -- a config plugin, plain CommonJS
const { SHORTCUTS, shortcutsXml, addShortcutsMetaData } = require("../../plugins/with-app-shortcuts") as {
  SHORTCUTS: { id: string; label: string; path: string }[];
  shortcutsXml: (androidPackage: string, scheme: string) => string;
  addShortcutsMetaData: (manifest: unknown) => { manifest: { application: { activity: Record<string, { $: Record<string, string> }[]>[] }[] } };
};

const APP = path.join(__dirname, "../app/(app)");
const isScreen = (link: string) => ["", "(tabs)/"].some(folder => [`${link}.tsx`, `${link}/index.tsx`].some(file => fs.existsSync(path.join(APP, folder + file))));

describe("links from outside the app", () => {
  it("every icon shortcut and widget button opens a screen that exists", () => {
    expect(SHORTCUTS.length).toBeLessThanOrEqual(4);
    const { agenda, newLead, askAi } = emptyWidget("estateos").links;
    for (const link of [...SHORTCUTS.map(shortcut => shortcut.path), ...[agenda, newLead, askAi].map(url => url.replace("estateos://", ""))]) {
      expect([link, isScreen(link)]).toEqual([link, true]);
    }
  });

  it("opens this build's own app, never another one with the same links", () => {
    const xml = shortcutsXml("com.estateos.app.staging", "estateos-staging");
    expect(xml).toContain('android:data="estateos-staging://new-lead"');
    expect(xml.match(/android:targetPackage="com\.estateos\.app\.staging"/g)).toHaveLength(SHORTCUTS.length);
  });

  it("is added to the app's opening screen once, however often the project is prepared", () => {
    const main = { $: { "android:name": ".MainActivity" }, "intent-filter": [{ action: [{ $: { "android:name": "android.intent.action.MAIN" } }], category: [{ $: { "android:name": "android.intent.category.LAUNCHER" } }] }] };
    const manifest = { manifest: { application: [{ $: { "android:name": ".MainApplication" }, activity: [main] }] } };
    addShortcutsMetaData(manifest);
    const twice = addShortcutsMetaData(manifest);
    expect(twice.manifest.application[0]?.activity[0]?.["meta-data"]).toEqual([{ $: { "android:name": "android.app.shortcuts", "android:resource": "@xml/estateos_shortcuts" } }]);
  });
});
