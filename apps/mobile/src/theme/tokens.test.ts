import type { ViewStyle } from "react-native";

import { colors, controlRim, glassBar, glassColors, glassPane, groundLights, type ColorToken, type Colors } from "./tokens";

// React Native's own parsers: a gradient or shadow they cannot read is silently not drawn.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const processBackgroundImage = require("react-native/Libraries/StyleSheet/processBackgroundImage").default as (value: unknown) => readonly unknown[];

/* WCAG 2 contrast for opaque hex colours. */
function luminance(hex: string) {
  const channels = [1, 3, 5].map(index => Number.parseInt(hex.slice(index, index + 2), 16) / 255)
    .map(value => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
  const [r = 0, g = 0, b = 0] = channels;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string) {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (high + 0.05) / (low + 0.05);
}

/** Every text colour, on every background it sits on. Placeholder text follows the spec's value as given. */
const TEXT: ColorToken[] = ["label", "secondaryLabel", "tint", "destructive", "overdueText", "successText", "warningText", "infoText", "purpleText"];
const BACKGROUNDS: ColorToken[] = ["surface", "groupedBackground"];

describe.each(["light", "dark"] as const)("%s tokens", scheme => {
  const palette: Colors = colors[scheme];

  it.each(TEXT.flatMap(text => BACKGROUNDS.map(background => [text, background] as const)))("%s on %s is at least 4.5:1", (text, background) => {
    expect(contrast(palette[text], palette[background])).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps titles readable on the green hero, at both ends of its gradient (sheets, Sign In, App Lock)", () => {
    expect(contrast(palette.onHero, palette.heroStart)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(palette.onHero, palette.heroEnd)).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps text on filled tint readable (primary buttons, outgoing bubbles)", () => {
    expect(contrast(palette.onTint, palette.tint)).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps the selected Agenda day readable", () => {
    expect(contrast(palette.onSelectedDay, palette.selectedDay)).toBeGreaterThanOrEqual(4.5);
  });
});

it("light tokens are the spec's values, with the website's green", () => {
  expect(colors.light).toMatchObject({
    tint: "#087563", tintPressed: "#065C4E", tintFill: "rgba(8,117,99,0.12)", groupedBackground: "#F2F2F7", surface: "#FFFFFF",
    label: "#000000", secondaryLabel: "#6C6C70", placeholder: "#8A8A8E", separator: "rgba(60,60,67,0.29)", fill: "rgba(118,118,128,0.12)",
    chevron: "#C4C4C6", monogramBg: "#E5E5EA", monogramText: "#3A3A3C", avatarLargeBg: "#D1D1D6", destructive: "#D70015",
    overdueText: "#C4001A", successText: "#1E7D32", warningText: "#B25000", badge: "#FF3B30", switchOn: "#34C759",
    chatIncoming: "#E9E9EB", tabBarBg: "rgba(249,249,249,0.94)",
  });
});

/* Liquid Glass: colours are see-through, so each is checked over everything that can lie behind it. */
type Rgb = [number, number, number];
const parse = (value: string): { rgb: Rgb; alpha: number } => {
  if (value.startsWith("#")) return { rgb: [1, 3, 5].map(at => Number.parseInt(value.slice(at, at + 2), 16)) as Rgb, alpha: 1 };
  const [r = 0, g = 0, b = 0, alpha = 1] = value.replace(/rgba?\(|\)/g, "").split(",").map(Number);
  return { rgb: [r, g, b], alpha };
};
const over = (top: string, behind: string, alpha = parse(top).alpha): string => {
  const [a, b] = [parse(top).rgb, parse(behind).rgb];
  return `#${a.map((value, index) => Math.round(value * alpha + b[index]! * (1 - alpha)).toString(16).padStart(2, "0")).join("")}`;
};

const sheenOf = (rim: ViewStyle) => /rgba\([^)]+\)/.exec(rim.experimental_backgroundImage as string)![0];

describe.each(["light", "dark"] as const)("Liquid Glass in %s mode", scheme => {
  const palette = glassColors[scheme];
  const lights = groundLights[scheme];
  // The ground as it is drawn, sampled over the whole screen, back light first.
  const steps = Array.from({ length: 21 }, (_, index) => index * 5);
  const grounds = [...new Set(steps.flatMap(x => steps.map(y => [...lights].reverse().reduce((behind, { color, alpha, at, reach }) => {
    const distance = Math.hypot((x - at[0]) / reach[0], (y - at[1]) / reach[1]);
    return over(color, behind, alpha * Math.max(0, 1 - distance));
  }, palette.groupedBackground))))];
  // Cards, plain and under the light at their top.
  const plain = grounds.map(ground => over(palette.surface, ground));
  const cards = [...plain, ...plain.map(card => over(sheenOf(palette.glassEdge!), card))];
  const worst = (text: string, backgrounds: string[]) => Math.min(...backgrounds.map(background => contrast(text, background)));

  it.each(TEXT)("%s stays readable on glass cards and on the ground", token => {
    expect(worst(palette[token], cards)).toBeGreaterThanOrEqual(4.5);
    expect(worst(palette[token], grounds)).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps text readable in boxes, chips, soft cards and chat bubbles on the glass", () => {
    const boxes = cards.map(card => over(palette.inset, card));
    const chips = cards.map(card => over(palette.circleFill, card));
    const soft = grounds.flatMap(ground => [over(palette.softStart, ground), over(palette.softEnd, ground)]);
    const bubbles = grounds.map(ground => over(scheme === "dark" ? palette.chatIncoming : palette.surface, ground));
    for (const token of ["label", "secondaryLabel", "tint"] as const) {
      for (const backgrounds of [boxes, chips, soft, bubbles]) expect(worst(palette[token], backgrounds)).toBeGreaterThanOrEqual(4.5);
    }
    expect(worst(palette.placeholder, boxes)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(palette.onTint, palette.tint)).toBeGreaterThanOrEqual(4.5);
  });

  it("draws a ground the phone understands, one light for each colour", () => {
    expect(processBackgroundImage(palette.ground)).toHaveLength(lights.length);
    expect(processBackgroundImage(palette.glassEdge!.experimental_backgroundImage)).toHaveLength(1);
    // A blurred shadow on every card made lists choppy on a real phone (77 ms a frame).
    for (const rim of [palette.glassEdge!, controlRim]) expect(rim).not.toHaveProperty("boxShadow");
  });
});

it.each(["light", "dark"] as const)("keeps menus, dialogs and toasts readable over anything in %s mode", scheme => {
  const palette = glassColors[scheme];
  for (const behind of ["#000000", "#FFFFFF"]) {
    const pane = over(glassPane[scheme].face, behind);
    for (const token of ["label", "secondaryLabel", "tint", "destructive"] as const) {
      expect(contrast(palette[token], pane)).toBeGreaterThanOrEqual(4.5);
      // Pressed rows and the soft answer buttons.
      expect(contrast(palette[token], over(palette.fill, pane))).toBeGreaterThanOrEqual(4.5);
    }
  }
  // The words on the slide's colour while it works.
  expect(contrast(palette.onTint, palette.destructive)).toBeGreaterThanOrEqual(4.5);
});

it.each(["light", "dark"] as const)("keeps the %s glass tab bar readable over a black and a white page", scheme => {
  const palette = glassColors[scheme];
  for (const behind of ["#000000", "#FFFFFF"]) {
    const bar = over(glassBar[scheme].veil, behind);
    expect(contrast(palette.label, bar)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(palette.tint, over(glassBar[scheme].lens, bar))).toBeGreaterThanOrEqual(4.5);
  }
});

it("the solid look has no glass", () => {
  for (const scheme of ["light", "dark"] as const) expect(colors[scheme]).toMatchObject({ ground: null, glassEdge: null });
});

it("keeps the search pill on the green header readable as glass", () => {
  for (const hero of [glassColors.light.heroStart, glassColors.light.heroEnd]) {
    expect(contrast(glassColors.light.secondaryLabel, over("rgba(255,255,255,0.82)", hero))).toBeGreaterThanOrEqual(4.5);
  }
});
