import { typography } from "@estateos/shared/tokens";
import { Text as NativeText, type TextProps as NativeTextProps, type TextStyle } from "react-native";

import { useTheme, type Theme } from "./theme";

export type TextVariant = keyof typeof typography | "headline";
export type TextTone = "default" | "muted" | "primary" | "destructive" | "inverse";

const VARIANTS: Record<TextVariant, TextStyle> = {
  ...typography,
  headline: { ...typography.body, fontWeight: "600" },
  title1: { ...typography.title1, fontWeight: "700" },
  title2: { ...typography.title2, fontWeight: "700" },
  title3: { ...typography.title3, fontWeight: "600" },
};

function toneColor(tone: TextTone, { colors }: Theme) {
  switch (tone) {
    case "muted": return colors.mutedForeground;
    case "primary": return colors.primary;
    case "destructive": return colors.destructive;
    case "inverse": return colors.primaryForeground;
    default: return colors.foreground;
  }
}

export interface TextProps extends NativeTextProps {
  variant?: TextVariant;
  tone?: TextTone;
  weight?: TextStyle["fontWeight"];
  align?: TextStyle["textAlign"];
}

/** All app text. Follows the phone's text size setting, capped so layouts stay usable. */
export function Text({ variant = "body", tone = "default", weight, align, style, ...props }: TextProps) {
  const theme = useTheme();
  return (
    <NativeText
      maxFontSizeMultiplier={1.6}
      {...props}
      style={[VARIANTS[variant], { color: toneColor(tone, theme) }, weight ? { fontWeight: weight } : null, align ? { textAlign: align } : null, style]}
    />
  );
}
