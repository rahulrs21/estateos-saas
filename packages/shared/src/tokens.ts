/**
 * EstateOS design tokens for native apps. The colour values mirror src/app/globals.css
 * (the web's :root and .dark blocks); change both together.
 */

export const colors = {
  light: {
    background: "#f6f8fa",
    foreground: "#182c34",
    card: "#ffffff",
    cardForeground: "#182c34",
    popover: "#ffffff",
    primary: "#087563",
    primaryForeground: "#ffffff",
    secondary: "#e9f3ef",
    secondaryForeground: "#126453",
    muted: "#eff3f5",
    mutedForeground: "#60717c",
    accent: "#e9f3ef",
    accentForeground: "#126453",
    destructive: "#b42336",
    border: "#e3e9ed",
    input: "#d1dbe0",
    ring: "#188775",
  },
  dark: {
    background: "#101b22",
    foreground: "#e6edf0",
    card: "#17262e",
    cardForeground: "#e6edf0",
    popover: "#1c2d36",
    primary: "#6ed4ba",
    primaryForeground: "#0d3029",
    secondary: "#213c37",
    secondaryForeground: "#a6e5d5",
    muted: "#21323b",
    mutedForeground: "#a0b2bd",
    accent: "#213c37",
    accentForeground: "#a6e5d5",
    destructive: "#ff9aa5",
    border: "#2b3d47",
    input: "#3b505a",
    ring: "#6ed4ba",
  },
} as const;

export type ColorScheme = keyof typeof colors;
export type ColorToken = keyof typeof colors.light;

/**
 * Categorical chart series, as on the web dashboard (--series-1 to --series-5 and --series-other in
 * src/app/globals.css): validated for colour-blind separation and 3:1 contrast on cards.
 */
export const series = {
  light: ["#0f8a74", "#e46a2e", "#3d7fd9", "#c98500", "#9085e9"],
  dark: ["#199e83", "#d95926", "#3987e5", "#c98500", "#9085e9"],
} as const;
export const seriesOther = { light: "#9aa8b1", dark: "#5d6f7a" } as const;

/** Tinted tiles (background + foreground), as on the web dashboard. */
export const tiles = {
  light: {
    teal: { bg: "#e3f4ef", fg: "#087563" },
    green: { bg: "#e5f5e8", fg: "#1d7a3a" },
    amber: { bg: "#fdf1dc", fg: "#a35f00" },
    blue: { bg: "#e6effc", fg: "#2b62b8" },
    violet: { bg: "#efecfc", fg: "#5b4bc4" },
    rose: { bg: "#fde9ec", fg: "#b42336" },
  },
  dark: {
    teal: { bg: "#133a36", fg: "#6ed4ba" },
    green: { bg: "#173826", fg: "#7ad49a" },
    amber: { bg: "#3a2d14", fg: "#f0bf6a" },
    blue: { bg: "#172f4d", fg: "#8db8f2" },
    violet: { bg: "#2a2650", fg: "#b8aef5" },
    rose: { bg: "#3d1d24", fg: "#ff9aa5" },
  },
} as const;

/**
 * Pipeline stage dot colours, matching STATUS_DOTS in
 * src/modules/leads/components/lead-filter-bar.tsx (Tailwind palette values).
 */
export const leadStatusDots = {
  NEW: "#3b82f6",
  CONTACTED: "#f59e0b",
  QUALIFIED: "#8b5cf6",
  VIEWING_SCHEDULED: "#6366f1",
  VIEWING_COMPLETED: "#0891b2",
  NEGOTIATION: "#f97316",
  WON: "#10b981",
  LOST: "#94a3b8",
  CONVERTED: "#059669",
} as const;

/** The web radius is 0.75rem (12 px); the steps follow its sm/md/lg/xl scale. */
export const radius = { sm: 7, md: 10, lg: 12, xl: 17, full: 999 } as const;

/** A 4-point spacing scale. */
export const spacing = { 0: 0, 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32, 10: 40, 12: 48 } as const;

/** Text sizes in points, with line heights; platforms scale them with the user's text size setting. */
export const typography = {
  caption: { fontSize: 12, lineHeight: 16 },
  footnote: { fontSize: 13, lineHeight: 18 },
  body: { fontSize: 15, lineHeight: 21 },
  bodyLarge: { fontSize: 17, lineHeight: 24 },
  title3: { fontSize: 20, lineHeight: 25 },
  title2: { fontSize: 22, lineHeight: 28 },
  title1: { fontSize: 28, lineHeight: 34 },
} as const;

/** The smallest comfortable touch target (Apple HIG 44 pt, Material 48 dp). */
export const minTouchTarget = 44;
