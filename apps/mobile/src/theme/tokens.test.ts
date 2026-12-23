import { colors, type ColorToken, type Colors } from "./tokens";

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
