import { createContext, useContext, type ReactNode } from "react";
import { useWindowDimensions } from "react-native";

import type { TypeStyle } from "@/theme/tokens";

/** Text follows the phone's text size up to twice its design size; layouts are checked at that size. */
export const MAX_TEXT_SCALE = 2;

/**
 * Styles that are already large grow less, as iOS's own large titles do: a 34 pt title at twice its
 * size fits one short word. Tab names hardly grow, since five share the width (screen readers read them).
 */
const CAPS: Partial<Record<TypeStyle, number>> = { largeTitle: 1.35, statLarge: 1.35, statSmall: 1.35, title1: 1.5, title2: 1.6, title3: 1.7, tabLabel: 1.15 };

export const textScaleCap = (variant: TypeStyle) => CAPS[variant] ?? MAX_TEXT_SCALE;

/** From here, content side by side no longer fits and stacks instead. */
const LARGE_TEXT = 1.3;

export const isLargeText = (fontScale: number) => fontScale >= LARGE_TEXT;

const LargeText = createContext(false);

/** Follows the phone's text size once for the whole app (every Text reads it). */
export function TextScaleProvider({ children }: { children: ReactNode }) {
  return <LargeText.Provider value={isLargeText(useWindowDimensions().fontScale)}>{children}</LargeText.Provider>;
}

/** Whether the phone's text size is large enough that rows should stack and one-line text may wrap. */
export const useLargeText = () => useContext(LargeText);
