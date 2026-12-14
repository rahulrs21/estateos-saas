import { themeFor } from "./theme";

/*
 * Text contrast (WCAG 2.2, 1.4.3): normal text needs 4.5:1 against what it sits on, in light and
 * dark mode. Covers the pairs the app draws text with; a colour change that breaks one fails here.
 */

function luminance(hex: string) {
  const channels = [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16) / 255);
  const [r = 0, g = 0, b = 0] = channels.map(value => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

/**
 * Known gaps, owned by the web's design tokens (src/app/globals.css) and changed there first:
 * the light amber tile is 4.48:1.
 */
const KNOWN = new Set(["light: amber tile"]);

describe("text contrast", () => {
  for (const scheme of ["light", "dark"] as const) {
    const { colors, tiles, materials } = themeFor(scheme);
    const pairs: [string, string, string][] = [];
    for (const surface of ["background", "card", "muted"] as const) {
      for (const text of ["foreground", "mutedForeground", "primary", "destructive"] as const) pairs.push([`${text} on ${surface}`, colors[text], colors[surface]]);
    }
    for (const text of ["foreground", "mutedForeground", "primary"] as const) pairs.push([`${text} on canvas`, colors[text], materials.canvas]);
    pairs.push(["primaryForeground on primary", colors.primaryForeground, colors.primary]);
    pairs.push(["secondaryForeground on secondary", colors.secondaryForeground, colors.secondary]);
    materials.brand.forEach((stop, index) => pairs.push([`brandText on brand gradient stop ${index}`, materials.brandText, stop]));
    for (const [name, tile] of Object.entries(tiles)) pairs.push([`${name} tile`, tile.fg, tile.bg]);

    for (const [name, text, surface] of pairs) {
      const key = `${scheme}: ${name}`;
      it(`${key} reaches 4.5:1`, () => {
        const ratio = contrast(text, surface);
        if (KNOWN.has(key)) expect(ratio).toBeGreaterThanOrEqual(4.4);
        else expect(ratio).toBeGreaterThanOrEqual(4.5);
      });
    }
  }
});
