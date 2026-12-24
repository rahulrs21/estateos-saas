import { Text as NativeText, type TextProps as NativeTextProps, type TextStyle } from "react-native";

import { textScaleCap, useLargeText } from "@/lib/text-scale";
import { useColors } from "@/theme";
import { type, type ColorToken, type TypeStyle } from "@/theme/tokens";

export interface TextProps extends NativeTextProps {
  /** A type style from the spec (body by default). */
  variant?: TypeStyle;
  /** A colour token (label by default). */
  color?: ColorToken;
  weight?: TextStyle["fontWeight"];
}

/**
 * Text in the system font, sized by the spec's type scale; it grows with the phone's text size, up
 * to its style's cap (lib/text-scale). With large text a one-line text may take two lines, so names
 * and prices are not cut off. Tab names, text that shrinks to fit (`adjustsFontSizeToFit`) and
 * text with its own `maxFontSizeMultiplier` (in a place of fixed height) stay on one.
 */
export function Text({ variant = "body", color = "label", weight, style, ...props }: TextProps) {
  const colors = useColors();
  const large = useLargeText();
  const wraps = large && props.numberOfLines === 1 && !props.adjustsFontSizeToFit && props.maxFontSizeMultiplier === undefined && variant !== "tabLabel";
  return <NativeText maxFontSizeMultiplier={textScaleCap(variant)} {...props} numberOfLines={wraps ? 2 : props.numberOfLines} style={[type[variant], { color: colors[color] }, weight ? { fontWeight: weight } : null, style]} />;
}
