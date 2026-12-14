/*
 * The brand hero's colours: the website hero's deep teal (src/modules/marketing/components/landing),
 * the same in light and dark mode. Used by the welcome screen and the header bands of Home,
 * Leads, Inbox and Tasks. White text on every stop passes 4.5:1.
 */
export const HERO_BAND = ["#032e27", "#05574a", "#0a7a64"] as const;
/** The light drifting behind hero areas (FloatingOrbs). */
export const HERO_GLOW = ["#2dd4bf", "#38bdf8", "#a7f3d0"] as const;
/** The website's mint accent, for highlights on the band. */
export const MINT = "#b9f7df";
/** Text that sits on white controls placed on the band (search bar, selected chip). */
export const ON_WHITE = { text: "#182c34", muted: "#60717c", brand: "#05574a" } as const;
