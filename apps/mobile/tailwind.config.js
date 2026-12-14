// NativeWind (docs/mobile/DESIGN_GUIDE.md). Colours come from src/global.css, generated from the
// web's tokens by scripts/build-theme.mjs, so classes like bg-card and text-muted-foreground match
// the website. Never hard-code a colour in a screen.
const color = name => `rgb(var(--${name}) / <alpha-value>)`;
const pair = name => ({ DEFAULT: color(name), foreground: color(`${name}-foreground`) });

/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        border: color("border"),
        input: color("input"),
        ring: color("ring"),
        background: color("background"),
        foreground: color("foreground"),
        primary: pair("primary"),
        secondary: pair("secondary"),
        destructive: { DEFAULT: color("destructive"), foreground: "rgb(255 255 255 / <alpha-value>)" },
        muted: pair("muted"),
        accent: pair("accent"),
        popover: pair("popover"),
        card: pair("card"),
        chart: Object.fromEntries([1, 2, 3, 4, 5].map(index => [index, color(`chart-${index}`)])),
        series: { ...Object.fromEntries([1, 2, 3, 4, 5].map(index => [index, color(`series-${index}`)])), other: color("series-other") },
        tile: Object.fromEntries(["teal", "green", "amber", "blue", "violet", "rose"].map(tone => [tone, { DEFAULT: color(`tile-${tone}`), fg: color(`tile-${tone}-fg`) }])),
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      fontVariant: {},
    },
  },
  plugins: [],
};
