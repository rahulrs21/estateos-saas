import { StyleSheet, type TextStyle, type ViewStyle } from "react-native";

/*
 * The EstateOS mobile design tokens (estateos-mobile-design/DESIGN_SPEC.md, section 1). Screens and
 * components use only these values. Light is the spec, value for value. Dark is not in the spec:
 * it uses the matching iOS dark system colours. The greens are the website's own (globals.css
 * --primary: #087563 light, #6ED4BA dark, with #0D3029 text on it); tokens.test.ts checks every
 * text colour against its background.
 */

const light = {
  /** Brand: links, nav-bar buttons, the active tab, primary buttons, outgoing chat bubbles. */
  tint: "#087563",
  tintPressed: "#065C4E",
  /** Tinted (secondary) buttons, AI action chips. */
  tintFill: "rgba(8,117,99,0.12)",
  /** Text and glyphs on a filled tint (primary buttons, outgoing bubbles). */
  onTint: "#FFFFFF",
  /** The screen behind grouped lists. */
  groupedBackground: "#F2F2F7",
  /** Cards, list groups, Inbox and Chat backgrounds. */
  surface: "#FFFFFF",
  label: "#000000",
  /** Secondary text, section headers, inactive tab labels. */
  secondaryLabel: "#6C6C70",
  placeholder: "#8A8A8E",
  /** Hairline list separators (StyleSheet.hairlineWidth). */
  separator: "rgba(60,60,67,0.29)",
  /** The lighter outline of the property card bubble and the Ask AI input. */
  cardBorder: "rgba(60,60,67,0.18)",
  /** Search field and segmented-control track. */
  fill: "rgba(118,118,128,0.12)",
  /** Disclosure chevrons, the empty checkbox ring. */
  chevron: "#C4C4C6",
  /** 40 pt list avatars. */
  monogramBg: "#E5E5EA",
  monogramText: "#3A3A3C",
  /** 46–96 pt avatars (lead header, inbox, chat), with white initials. */
  avatarLargeBg: "#D1D1D6",
  avatarLargeText: "#FFFFFF",
  /** "Mark as Lost", "Sign Out", Agenda's today circle and "Overdue" heading. */
  destructive: "#D70015",
  /** Overdue dates and lines. */
  overdueText: "#C4001A",
  /** "Won", "Available", match reasons, the "WhatsApp" channel label. */
  successText: "#1E7D32",
  /** "Negotiating", "Reserved", "Needs matching". */
  warningText: "#B25000",
  /** "Email" channel label. */
  infoText: "#0060C7",
  /** "Website" channel label. */
  purpleText: "#6E3FC2",
  /** Tab badge. */
  badge: "#FF3B30",
  switchOn: "#34C759",
  /** The switch track when off. */
  switchOff: "rgba(120,120,128,0.16)",
  chatIncoming: "#E9E9EB",
  /** Tab bar, chat header, bottom action bar: with a 20 blur. */
  tabBarBg: "rgba(249,249,249,0.94)",
  /** Pressed list rows. */
  rowPressed: "#D1D1D6",
  /** The selected segment of a segmented control. */
  segmentSelected: "#FFFFFF",
  /** Today's New Leads chart: best day, other days with leads, days without. */
  chartPeak: "#087563",
  chartBar: "#5FB89E",
  chartEmpty: "#E5E5EA",
  /** Image slots while a photo loads, or when there is none. */
  imagePlaceholder: "#E5E5EA",
  /** Selected Agenda day (not today). */
  selectedDay: "#000000",
  onSelectedDay: "#FFFFFF",
  /** The rich look (2026-12-16): the hero card's deep green gradient, top-left to bottom-right. */
  heroStart: "#0A846D",
  heroEnd: "#05493D",
  /** Text on the hero gradient, and its quieter lines. */
  onHero: "#FFFFFF",
  onHeroMuted: "rgba(255,255,255,0.78)",
  /** Soft mint cards (Pipeline overview, Ask AI banner). */
  softStart: "#EAF5F1",
  softEnd: "#D3ECE3",
  /** The quick-access circles. */
  circleFill: "#E9F3EF",
  /** Boxes on a card: fields, unselected choices, quoted notes. */
  inset: "#F2F2F7",
  /** The soft shadow under rich cards (light mode only; dark mode separates by surface colour). */
  cardShadow: "rgba(16,42,52,0.08)",
} as const;

export type ColorToken = keyof typeof light;
export type Colors = Record<ColorToken, string>;

const dark: Colors = {
  tint: "#6ED4BA",
  tintPressed: "#4FBFA2",
  tintFill: "rgba(110,212,186,0.16)",
  onTint: "#0D3029",
  groupedBackground: "#000000",
  surface: "#1C1C1E",
  label: "#FFFFFF",
  secondaryLabel: "#98989F",
  placeholder: "#8D8D93",
  separator: "rgba(84,84,88,0.65)",
  cardBorder: "rgba(84,84,88,0.45)",
  fill: "rgba(118,118,128,0.24)",
  chevron: "#5A5A5E",
  monogramBg: "#3A3A3C",
  monogramText: "#E5E5EA",
  avatarLargeBg: "#636366",
  avatarLargeText: "#FFFFFF",
  destructive: "#FF453A",
  overdueText: "#FF6961",
  successText: "#30D158",
  warningText: "#FF9F0A",
  infoText: "#409CFF",
  purpleText: "#DA8FFF",
  badge: "#FF453A",
  switchOn: "#30D158",
  switchOff: "rgba(120,120,128,0.32)",
  chatIncoming: "#2C2C2E",
  tabBarBg: "rgba(22,22,23,0.94)",
  rowPressed: "#3A3A3C",
  segmentSelected: "#636366",
  chartPeak: "#6ED4BA",
  chartBar: "#2E7D68",
  chartEmpty: "#3A3A3C",
  imagePlaceholder: "#2C2C2E",
  selectedDay: "#FFFFFF",
  onSelectedDay: "#000000",
  heroStart: "#13574C",
  heroEnd: "#0A2A25",
  onHero: "#FFFFFF",
  onHeroMuted: "rgba(255,255,255,0.74)",
  softStart: "#18302B",
  softEnd: "#122420",
  circleFill: "#213C37",
  inset: "#000000",
  cardShadow: "rgba(0,0,0,0)",
};

/** The colours, and what Liquid Glass adds to them (null in the solid look). */
export type Palette = Colors & {
  /** The soft light behind glass cards (a background image over groupedBackground). */
  ground: string | null;
  /** The lit rim of a glass card. */
  glassEdge: ViewStyle | null;
};

const solid = { ground: null, glassEdge: null } as const;
export const colors: Record<"light" | "dark", Palette> = { light: { ...light, ...solid }, dark: { ...dark, ...solid } };
export type ColorScheme = keyof typeof colors;

/*
 * Liquid Glass (Account, Appearance), after Liquid Glass UI's card and layout rules
 * (liquidglass.onemorethink.dev, MIT), which draws glass with WebGL on web pages and cannot run in
 * a native app: a translucent face, a rim lit from above, a soft drop shadow, and colour behind it
 * for the glass to show. The ground is already soft, so cards need no blur of their own and long
 * lists stay smooth. Text is a step darker (light) or lighter (dark) than in the solid look, and
 * tokens.test.ts checks it over the strongest colour that can lie behind.
 */

/** One soft light: its colour and opacity at the middle, its middle and its reach, in % of the screen. */
export interface GroundLight { color: string; alpha: number; at: readonly [number, number]; reach: readonly [number, number] }

/** The lights on the ground, front to back; tokens.test.ts samples them too. */
export const groundLights: Record<ColorScheme, readonly GroundLight[]> = {
  light: [
    { color: "#6ED4BA", alpha: 0.5, at: [100, 8], reach: [85, 42] },
    { color: "#7CB8FF", alpha: 0.38, at: [0, 44], reach: [80, 40] },
    { color: "#B9A2FF", alpha: 0.3, at: [100, 74], reach: [75, 32] },
  ],
  dark: [
    { color: "#0E8F78", alpha: 0.5, at: [100, 8], reach: [85, 42] },
    { color: "#2B62C4", alpha: 0.36, at: [0, 44], reach: [80, 40] },
    { color: "#6A45BE", alpha: 0.32, at: [100, 74], reach: [75, 32] },
  ],
};

const rgba = (hex: string, alpha: number) => `rgba(${[1, 3, 5].map(at => Number.parseInt(hex.slice(at, at + 2), 16)).join(",")},${alpha})`;
const lights = (scheme: ColorScheme) => groundLights[scheme].map(({ color, alpha, at, reach }) =>
  `radial-gradient(ellipse ${reach[0]}% ${reach[1]}% at ${at[0]}% ${at[1]}%, ${rgba(color, alpha)} 0%, ${rgba(color, 0)} 100%)`).join(", ");

/**
 * A thin bright line just inside the edge, and light falling in from the top. No blurred box shadow:
 * with one on every card, a list took 77 ms a frame on a Galaxy A73 instead of 22.
 */
const rim = (line: string, sheen: string): ViewStyle => ({
  outlineWidth: 1, outlineOffset: -1, outlineColor: line,
  experimental_backgroundImage: `linear-gradient(180deg, ${sheen} 0%, ${sheen.replace(/[\d.]+\)$/, "0)")} 45%)`,
});

export const glassColors: Record<ColorScheme, Palette> = {
  light: {
    ...colors.light,
    ground: lights("light"),
    glassEdge: rim("rgba(255,255,255,0.95)", "rgba(255,255,255,0.45)"),
    tint: "#06594B",
    groupedBackground: "#EDF3F2",
    surface: "rgba(255,255,255,0.62)",
    inset: "rgba(255,255,255,0.55)",
    secondaryLabel: "#4A4E52",
    placeholder: "#5F6468",
    separator: "rgba(40,60,60,0.20)",
    chevron: "#8B9296",
    destructive: "#A80010",
    overdueText: "#A00015",
    successText: "#145523",
    warningText: "#7E3800",
    infoText: "#004794",
    purpleText: "#55309C",
    rowPressed: "rgba(16,42,52,0.12)",
    circleFill: "rgba(8,117,99,0.13)",
    softStart: "rgba(255,255,255,0.66)",
    softEnd: "rgba(190,236,222,0.62)",
  },
  dark: {
    ...colors.dark,
    ground: lights("dark"),
    glassEdge: rim("rgba(255,255,255,0.20)", "rgba(255,255,255,0.07)"),
    tint: "#8CE8D0",
    groupedBackground: "#050B0A",
    surface: "rgba(30,38,38,0.62)",
    inset: "rgba(0,0,0,0.32)",
    secondaryLabel: "#C3C8CB",
    placeholder: "#A3A9AC",
    separator: "rgba(255,255,255,0.16)",
    chevron: "#8E9598",
    destructive: "#FF9189",
    overdueText: "#FF9C95",
    successText: "#5CE584",
    warningText: "#FFB74A",
    infoText: "#8AC2FF",
    purpleText: "#E7B5FF",
    rowPressed: "rgba(255,255,255,0.14)",
    circleFill: "rgba(255,255,255,0.10)",
    chatIncoming: "rgba(48,56,57,0.66)",
    softStart: "rgba(30,60,53,0.62)",
    softEnd: "rgba(16,44,38,0.62)",
  },
};

/** The rim of a glass control on the green header or a filled button. No light from the top: it would dim white text. */
export const controlRim: ViewStyle = { outlineWidth: 1, outlineOffset: -1, outlineColor: "rgba(255,255,255,0.38)" };

/**
 * The floating tab bar in Liquid Glass (Android). The page is blurred behind it; `veil` lies over that
 * where the labels are and thins out to `edge` along the rim, so the glass looks clear at its edges
 * and the labels stay readable over any photo (tokens.test.ts). `wash` is the light caught inside.
 */
export const glassBar: Record<ColorScheme, { veil: string; edge: string; lens: string; lensRim: string; rim: string; rimLow: string; depth: string; wash: readonly [string, string, string]; shadow: string }> = {
  light: {
    veil: "rgba(255,255,255,0.52)", edge: "rgba(255,255,255,0.06)", lens: "rgba(255,255,255,0.58)", lensRim: "rgba(255,255,255,0.98)",
    rim: "rgba(255,255,255,1)", rimLow: "rgba(255,255,255,0.62)", depth: "rgba(6,60,50,0.20)",
    wash: ["rgba(64,214,176,0.20)", "rgba(96,168,255,0.12)", "rgba(168,128,255,0.18)"], shadow: "0px 10px 28px rgba(8,40,34,0.22)",
  },
  dark: {
    veil: "rgba(10,16,16,0.75)", edge: "rgba(10,16,16,0.18)", lens: "rgba(255,255,255,0.08)", lensRim: "rgba(255,255,255,0.42)",
    rim: "rgba(255,255,255,0.50)", rimLow: "rgba(255,255,255,0.20)", depth: "rgba(0,0,0,0.40)",
    wash: ["rgba(64,214,176,0.16)", "rgba(96,168,255,0.08)", "rgba(168,128,255,0.16)"], shadow: "0px 10px 28px rgba(0,0,0,0.55)",
  },
};

/**
 * What floats in Liquid Glass: menus, popovers, dialogs and toasts. Nearly opaque, because anything
 * can lie behind it and there is no blur to soften it; tokens.test.ts checks its text over black and
 * over white. `dim` is how dark the page goes behind it.
 */
export const glassPane: Record<ColorScheme, { face: string; edge: string; dim: string; dialogDim: string }> = {
  light: { face: "rgba(247,251,250,0.985)", edge: "rgba(255,255,255,0.95)", dim: "rgba(8,30,26,0.14)", dialogDim: "rgba(8,30,26,0.32)" },
  dark: { face: "rgba(28,35,35,0.985)", edge: "rgba(255,255,255,0.22)", dim: "rgba(0,0,0,0.34)", dialogDim: "rgba(0,0,0,0.5)" },
};

/** The 8 pt dot before a stage name. */
export const stageColors = {
  NEW: "#007AFF",
  CONTACTED: "#8E8E93",
  QUALIFIED: "#087563",
  VIEWING_SCHEDULED: "#AF52DE",
  VIEWING_COMPLETED: "#AF52DE",
  NEGOTIATION: "#FF9500",
  WON: "#34C759",
  LOST: "#C7C7CC",
  CONVERTED: "#34C759",
} as const;

/** Settings-style icon tiles, with a white glyph. */
export const tileColors = {
  red: "#FF3B30",
  purple: "#AF52DE",
  blue: "#007AFF",
  gray: "#8E8E93",
  orange: "#FF9500",
  green: "#34C759",
  indigo: "#5856D6",
} as const;
export type TileColor = keyof typeof tileColors;
export const tileGlyph = "#FFFFFF";

/**
 * Type styles: the system font (SF Pro on iOS), never a custom one; font scaling stays on.
 * Sizes and line heights in points.
 */
export const type = {
  largeTitle: { fontSize: 34, lineHeight: 41, fontWeight: "700", letterSpacing: -0.68 },
  title1: { fontSize: 28, lineHeight: 34, fontWeight: "700" },
  title2: { fontSize: 22, lineHeight: 28, fontWeight: "700" },
  title3: { fontSize: 20, lineHeight: 25, fontWeight: "700" },
  headline: { fontSize: 17, lineHeight: 22, fontWeight: "600" },
  body: { fontSize: 17, lineHeight: 22, fontWeight: "400" },
  subhead: { fontSize: 15, lineHeight: 20, fontWeight: "400" },
  /** Section headers use it UPPERCASE with +0.02em tracking (sectionHeader). */
  footnote: { fontSize: 13, lineHeight: 18, fontWeight: "400" },
  sectionHeader: { fontSize: 13, lineHeight: 18, fontWeight: "400", letterSpacing: 0.26, textTransform: "uppercase" },
  /** Today's eyebrow date ("TUESDAY, 15 DECEMBER"). */
  eyebrow: { fontSize: 13, lineHeight: 18, fontWeight: "600", letterSpacing: 0.26 },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: "400" },
  caption2: { fontSize: 11, lineHeight: 13, fontWeight: "500" },
  tabLabel: { fontSize: 10, lineHeight: 12, fontWeight: "500" },
  /** New Leads count. */
  statLarge: { fontSize: 44, lineHeight: 48, fontWeight: "700", letterSpacing: -1.32 },
  /** Small widget counts. */
  statSmall: { fontSize: 34, lineHeight: 40, fontWeight: "700" },
} as const satisfies Record<string, TextStyle>;
export type TypeStyle = keyof typeof type;

/**
 * Text typed into a field: the body size with no line height. A line height (or `lineHeight:
 * undefined` laid over one) on an Android TextInput can stop typed text from drawing while the
 * placeholder still shows, so fields take this instead of `type.body`.
 */
export const inputText = { fontSize: type.body.fontSize, fontWeight: type.body.fontWeight } as const satisfies TextStyle;

export const space = {
  /** Screen side padding. */
  screen: 16,
  /** Between grouped sections. */
  groupGap: 20,
  /** A section header sits this far above its group. */
  headerGap: 6,
  rowVertical: 11,
  rowHorizontal: 16,
  avatarRowVertical: 10,
} as const;

export const radius = {
  group: 12,
  widget: 20,
  heroCard: 16,
  tile: 7,
  button: 12,
  search: 10,
  segmentTrack: 9,
  segment: 7,
  bubble: 18,
  /** Chat bubbles in the rich look (with a 6 pt tail corner). */
  richBubble: 20,
  /** The rich look's large cards (hero, overview, quick access) and photo cards. */
  richCard: 24,
  photoCard: 20,
  /** The rounded sheet that slides over a hero header (Leads). */
  sheet: 28,
  pill: 999,
} as const;

export const size = {
  /** Never smaller, for anything tappable. */
  touch: 44,
  rowMin: 44,
  primaryButton: 50,
  inlineButton: 44,
  search: 36,
  segmented: 32,
  segmentedInForm: 28,
  iconTile: 29,
  monogram: 40,
  inboxAvatar: 48,
  chatAvatar: 46,
  leadAvatar: 96,
  accountAvatar: 60,
  stageDot: 8,
  thumbnail: 56,
  navBar: 44,
  tabBar: 49,
} as const;

/** Where a separator starts: after the avatar or tile, so it lines up with the text. */
export const separatorInset = {
  plain: 16,
  avatar: 68,
  iconTile: 59,
} as const;

export const hairline = StyleSheet.hairlineWidth;

/** Pressed buttons dim to this opacity. */
export const PRESSED_OPACITY = 0.7;

/** The selected segment's shadow (0 3 8 rgba(0,0,0,0.12)). */
export const segmentShadow = {
  shadowColor: "#000000",
  shadowOpacity: 0.12,
  shadowRadius: 8,
  shadowOffset: { width: 0, height: 3 },
  elevation: 2,
} as const;
