import assert from "node:assert/strict";
import test from "node:test";
import { WALLPAPERS, findWallpaper, wallpaperSchema } from "../src/modules/preferences/wallpapers";

test("wallpaper catalogue ids are unique, short and kebab-case", () => {
  const ids = WALLPAPERS.map(item => item.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ids) {
    assert.ok(id.length <= 40, `${id} fits the 40-character column`);
    assert.match(id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
  }
  assert.ok(WALLPAPERS.some(item => item.kind === "photo") && WALLPAPERS.some(item => item.kind === "colour"));
  for (const item of WALLPAPERS) if (item.kind === "colour") { assert.match(item.light, /^#[0-9a-f]{6}$/); assert.match(item.dark, /^#[0-9a-f]{6}$/); }
});

test("only catalogue ids or null are accepted; URLs and extra fields are rejected", () => {
  assert.deepEqual(wallpaperSchema.parse({wallpaper: "sand"}), {wallpaper: "sand"});
  assert.deepEqual(wallpaperSchema.parse({wallpaper: null}), {wallpaper: null});
  for (const bad of [{wallpaper: "https://example.com/a.jpg"}, {wallpaper: "unknown"}, {wallpaper: ""}, {}, {wallpaper: "sand", uid: "someone-else"}, {wallpaper: 3}]) {
    assert.equal(wallpaperSchema.safeParse(bad).success, false, JSON.stringify(bad));
  }
});

test("a stored id that is no longer in the catalogue means no wallpaper", () => {
  assert.equal(findWallpaper("retired-photo"), null);
  assert.equal(findWallpaper(null), null);
  assert.equal(findWallpaper(undefined), null);
  assert.equal(findWallpaper("marina-towers")?.kind, "photo");
});
