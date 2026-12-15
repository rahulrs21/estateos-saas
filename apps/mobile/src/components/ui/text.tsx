import { Text as NativeText, type TextProps as NativeTextProps, type TextStyle } from "react-native";

import { useColors } from "@/theme";
import { type, type ColorToken, type TypeStyle } from "@/theme/tokens";

export interface TextProps extends NativeTextProps {
  /** A type style from the spec (body by default). */
  variant?: TypeStyle;
  /** A colour token (label by default). */
  color?: ColorToken;
  weight?: TextStyle["fontWeight"];
}

/** Text in the system font, sized by the spec's type scale; it scales with the phone's text size. */
export function Text({ variant = "body", color = "label", weight, style, ...props }: TextProps) {
  const colors = useColors();
  return <NativeText {...props} style={[type[variant], { color: colors[color] }, weight ? { fontWeight: weight } : null, style]} />;
}
