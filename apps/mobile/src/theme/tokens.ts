import { StyleSheet, type TextStyle, type ViewStyle } from "react-native";

/*
 * The EstateOS mobile design tokens. Screens and components use only these values. Since 2027-01-02
 * the palette is "Ink and Emerald": one family of green-tinted neutrals, the website's own green for
 * actions (globals.css --primary: #087563 light, #6ED4BA dark, with #0D3029 text on it), deep emerald
 * tops and a little champagne gold. It replaces the spec's iOS system greys and bright system colours
 * (estateos-mobile-design/DESIGN_SPEC.md, section 1). tokens.test.ts checks every text colour against
 * its background.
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
  groupedBackground: "#F3F5F2",
  /** Cards, list groups, Inbox and Chat backgrounds. */
  surface: "#FFFFFF",
  label: "#0F1C1A",
  /** Secondary text, section headers, inactive tab labels. */
  secondaryLabel: "#56635F",
  placeholder: "#6B7773",
  /** Hairline list separators (StyleSheet.hairlineWidth). */
  separator: "rgba(18,48,41,0.13)",
  /** The lighter outline of the property card bubble and the Ask AI input. */
  cardBorder: "rgba(18,48,41,0.12)",
  /** Search field and segmented-control track. */
  fill: "rgba(18,60,50,0.07)",
  /** Disclosure chevrons, the empty checkbox ring. */
  chevron: "#B3BDB9",
  /** 40 pt list avatars. */
  monogramBg: "#E3EAE6",
  monogramText: "#33443F",
  /** 46–96 pt avatars (lead header, inbox, chat), with white initials. */
  avatarLargeBg: "#6C827B",
  avatarLargeText: "#FFFFFF",
  /** "Mark as Lost", "Sign Out", Agenda's today circle and "Overdue" heading. */
  destructive: "#C2182B",
  /** Overdue dates and lines. */
  overdueText: "#B3152A",
  /** "Won", "Available", match reasons, the "WhatsApp" channel label. */
  successText: "#17733A",
  /** "Negotiating", "Reserved", "Needs matching". */
  warningText: "#8F5200",
  /** "Email" channel label. */
  infoText: "#1F5FA8",
  /** "Website" channel label. */
  purpleText: "#654A9E",
  /** Tab badge. */
  badge: "#D9342B",
  switchOn: "#1C9A68",
  /** The switch track when off. */
  switchOff: "rgba(18,48,41,0.16)",
  chatIncoming: "#E8EDEA",
  /** Tab bar, chat header, bottom action bar: with a 20 blur. */
  tabBarBg: "rgba(252,253,251,0.95)",
  /** Pressed list rows. */
  rowPressed: "#DEE5E1",
  /** The selected segment of a segmented control. */
  segmentSelected: "#FFFFFF",
  /** Today's New Leads chart: best day, other days with leads, days without. */
  chartPeak: "#087563",
  chartBar: "#7FC2AE",
  chartEmpty: "#E2E8E4",
  /** Image slots while a photo loads, or when there is none. */
  imagePlaceholder: "#E0E7E3",
  /** Selected Agenda day (not today). */
  selectedDay: "#0F1C1A",
  onSelectedDay: "#FFFFFF",
  /** The rich look (2026-12-16): the hero card's deep green gradient, top-left to bottom-right. */
  heroStart: "#0B6F5D",
  heroEnd: "#032B25",
  /** Text on the hero gradient, and its quieter lines. */
  onHero: "#FFFFFF",
  onHeroMuted: "rgba(255,255,255,0.88)",
  /** Soft mint cards (Pipeline overview, Ask AI banner). */
  softStart: "#F0F7F3",
  softEnd: "#DDEEE6",
  /** The quick-access circles. */
  circleFill: "#E4F1EB",
  /** Boxes on a card: fields, unselected choices, quoted notes. */
  inset: "#F2F5F2",
  /** The soft shadow under rich cards (light mode only; dark mode separates by surface colour). */
  cardShadow: "rgba(9,40,33,0.08)",
  /** Champagne gold: what is being negotiated, and the one thing worth a second look. Never an action. */
  goldText: "#7C5A17",
  /** The Action Button (components/ui/action-button): its face, the words on it, and the light when it has worked. */
  actionStart: "#0B806B",
  actionEnd: "#065546",
  onAction: "#FFFFFF",
  actionGlow: "#B4F7E0",
} as const;

export type ColorToken = keyof typeof light;
export type Colors = Record<ColorToken, string>;

const dark: Colors = {
  tint: "#6ED4BA",
  tintPressed: "#4FBFA2",
  tintFill: "rgba(110,212,186,0.16)",
  onTint: "#0D3029",
  groupedBackground: "#0A0E10",
  surface: "#151B1E",
  label: "#F3F6F4",
  secondaryLabel: "#9BA8A5",
  placeholder: "#87938F",
  separator: "rgba(160,190,182,0.16)",
  cardBorder: "rgba(160,190,182,0.14)",
  fill: "rgba(160,190,182,0.12)",
  chevron: "#55625F",
  monogramBg: "#26302F",
  monogramText: "#D8E2DE",
  avatarLargeBg: "#4A5B57",
  avatarLargeText: "#FFFFFF",
  destructive: "#FF7A76",
  overdueText: "#FF8A85",
  successText: "#56D68C",
  warningText: "#F2B45C",
  infoText: "#7DB7F5",
  purpleText: "#C3A9F2",
  badge: "#E5524B",
  switchOn: "#2BB57F",
  switchOff: "rgba(160,190,182,0.22)",
  chatIncoming: "#20282B",
  tabBarBg: "rgba(13,18,20,0.95)",
  rowPressed: "#263033",
  segmentSelected: "#46545A",
  chartPeak: "#6ED4BA",
  chartBar: "#2F7F6B",
  chartEmpty: "#263033",
  imagePlaceholder: "#20282B",
  selectedDay: "#F3F6F4",
  onSelectedDay: "#0A0E10",
  heroStart: "#0D5246",
  heroEnd: "#051A17",
  onHero: "#FFFFFF",
  onHeroMuted: "rgba(255,255,255,0.88)",
  softStart: "#15302A",
  softEnd: "#101F1D",
  circleFill: "#1B2F2B",
  inset: "#0D1214",
  cardShadow: "rgba(0,0,0,0)",
  goldText: "#E9CB8E",
  actionStart: "#0E836D",
  actionEnd: "#0A6253",
  onAction: "#FFFFFF",
  actionGlow: "#B4F7E0",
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
    { color: "#6ED4BA", alpha: 0.46, at: [100, 8], reach: [85, 42] },
    { color: "#8CCFDD", alpha: 0.38, at: [0, 44], reach: [80, 40] },
    { color: "#EACB8E", alpha: 0.34, at: [100, 74], reach: [75, 32] },
  ],
  dark: [
    { color: "#0E8F78", alpha: 0.46, at: [100, 8], reach: [85, 42] },
    { color: "#1B6A86", alpha: 0.38, at: [0, 44], reach: [80, 40] },
    { color: "#8A6526", alpha: 0.3, at: [100, 74], reach: [75, 32] },
  ],
};

const rgba = (hex: string, alpha: number) => `rgba(${[1, 3, 5].map(at => Number.parseInt(hex.slice(at, at + 2), 16)).join(",")},${alpha})`;
const glows = (list: readonly GroundLight[]) => list.map(({ color, alpha, at, reach }) =>
  `radial-gradient(ellipse ${reach[0]}% ${reach[1]}% at ${at[0]}% ${at[1]}%, ${rgba(color, alpha)} 0%, ${rgba(color, 0)} 100%)`).join(", ");
const lights = (scheme: ColorScheme) => glows(groundLights[scheme]);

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
    goldText: "#5F4209",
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
    goldText: "#F3D9A2",
    rowPressed: "rgba(255,255,255,0.14)",
    circleFill: "rgba(255,255,255,0.10)",
    chatIncoming: "rgba(48,56,57,0.66)",
    softStart: "rgba(30,60,53,0.62)",
    softEnd: "rgba(16,44,38,0.62)",
  },
};

/**
 * The top of Today and of every other screen (HeroSurface), in both looks: deep emerald with three
 * soft lights in it (mint, sea blue, champagne). Always dark, so its text is always white; tokens.test.ts checks that under every light.
 */
export const todayBand: Record<ColorScheme, { from: string; to: string; lights: readonly GroundLight[] }> = {
  light: {
    from: "#04362E", to: "#064D40",
    lights: [
      { color: "#1FB894", alpha: 0.34, at: [96, 4], reach: [78, 46] },
      { color: "#1F7F9E", alpha: 0.26, at: [2, 48], reach: [66, 44] },
      { color: "#D9B36A", alpha: 0.16, at: [92, 92], reach: [70, 38] },
    ],
  },
  dark: {
    from: "#031A16", to: "#06342C",
    lights: [
      { color: "#16957A", alpha: 0.32, at: [96, 4], reach: [78, 46] },
      { color: "#1B647F", alpha: 0.26, at: [2, 48], reach: [66, 44] },
      { color: "#C7A15A", alpha: 0.13, at: [92, 92], reach: [70, 38] },
    ],
  },
};
export const bandBackground = (scheme: ColorScheme) => `${glows(todayBand[scheme].lights)}, linear-gradient(180deg, ${todayBand[scheme].from} 0%, ${todayBand[scheme].to} 100%)`;
/** The Action Button when it ends or deletes something: the same glass in red, in both modes. */
export const dangerFace = { start: "#C0303B", end: "#8C1420", glow: "#FFC2B8" } as const;

/** On the band: words, quieter words, the chart's best day, its other days and its empty ones. */
export const onBand = { text: "#FFFFFF", muted: "rgba(255,255,255,0.88)", peak: "#F3D28F", bar: "rgba(168,240,217,0.62)", empty: "rgba(255,255,255,0.16)", pill: "rgba(255,255,255,0.12)", edge: "rgba(255,255,255,0.20)" } as const;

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
    wash: ["rgba(64,214,176,0.20)", "rgba(110,190,205,0.13)", "rgba(226,190,120,0.18)"], shadow: "0px 10px 28px rgba(8,40,34,0.22)",
  },
  dark: {
    veil: "rgba(10,16,16,0.75)", edge: "rgba(10,16,16,0.18)", lens: "rgba(255,255,255,0.08)", lensRim: "rgba(255,255,255,0.42)",
    rim: "rgba(255,255,255,0.50)", rimLow: "rgba(255,255,255,0.20)", depth: "rgba(0,0,0,0.40)",
    wash: ["rgba(64,214,176,0.16)", "rgba(70,150,175,0.10)", "rgba(206,160,84,0.14)"], shadow: "0px 10px 28px rgba(0,0,0,0.55)",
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
  NEW: "#3B7DD8",
  CONTACTED: "#7B8986",
  QUALIFIED: "#0C8C74",
  VIEWING_SCHEDULED: "#8163C9",
  VIEWING_COMPLETED: "#8163C9",
  NEGOTIATION: "#C98E22",
  WON: "#22A05E",
  LOST: "#AAB4B0",
  CONVERTED: "#22A05E",
} as const;

/** Icon tiles in lists, with a white glyph (at least 3:1). */
export const tileColors = {
  red: "#CF3F39",
  purple: "#7759BF",
  blue: "#2F6DC4",
  gray: "#6B7976",
  orange: "#B9690F",
  green: "#1B8456",
  indigo: "#4C56B4",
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
  group: 20,
  widget: 20,
  heroCard: 16,
  tile: 9,
  /** Filled and tinted buttons: round ends, like the Action Button. */
  button: 24,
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
