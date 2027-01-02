import { useRef, type ComponentRef } from "react";
import { ActivityIndicator, Pressable, StyleSheet, type StyleProp, type ViewStyle } from "react-native";

import { openingFrom } from "@/lib/opener";
import { useColors } from "@/theme";
import { PRESSED_OPACITY, radius, size } from "@/theme/tokens";

import { ActionButton } from "./action-button";
import { Glyph, type SymbolName } from "./glyph";
import { Text } from "./text";

export interface ButtonProps {
  title: string;
  onPress: () => void;
  /** large: 50 tall (sheets, bottom bars). inline: 44 tall (inside cards). */
  size?: "large" | "inline";
  loading?: boolean;
  /** What a main action says while it runs ("Approving"); its title otherwise. */
  busyLabel?: string;
  disabled?: boolean;
  /** Fills the row's free space ("Draft Message" next to "Not Now"). */
  grow?: boolean;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
}

function BaseButton({ title, onPress, size: height = "large", loading = false, disabled = false, grow = false, accessibilityHint, style, background, foreground }: ButtonProps & { background: string; foreground: string }) {
  const view = useRef<ComponentRef<typeof Pressable>>(null);
  return (
    <Pressable
      ref={view}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      disabled={disabled || loading}
      onPress={() => openingFrom(view.current, onPress)}
      style={({ pressed }) => [
        styles.button,
        { minHeight: height === "large" ? size.primaryButton : size.inlineButton, backgroundColor: background },
        grow ? styles.grow : null,
        pressed ? styles.pressed : null,
        disabled ? styles.disabled : null,
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={foreground} /> : <Text variant="headline" style={[styles.title, { color: foreground }]} numberOfLines={1} adjustsFontSizeToFit={grow} minimumFontScale={0.5}>{title}</Text>}
    </Pressable>
  );
}

/** The one main action of a card or a page ("Approve", "Join with Video"): the Action Button, by its older name. */
export function PrimaryButton({ loading, ...props }: ButtonProps) {
  return <ActionButton {...props} busy={loading} />;
}

/** Tinted: a quieter action beside a primary one ("Share", "Not Now"). */
export function TintedButton(props: ButtonProps) {
  const colors = useColors();
  return <BaseButton {...props} background={colors.tintFill} foreground={colors.tint} />;
}

export interface HeaderButtonProps {
  onPress: () => void;
  /** Visible text ("Done", "Cancel", "Edit"), or a symbol with an accessibility label. */
  title?: string;
  symbol?: SymbolName;
  accessibilityLabel?: string;
  /** "Done" and "Add" are semibold. */
  bold?: boolean;
  disabled?: boolean;
}

/** A navigation-bar button in the tint, never smaller than 44 × 44. */
export function HeaderButton({ onPress, title, symbol, accessibilityLabel, bold = false, disabled = false }: HeaderButtonProps) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [styles.header, pressed ? styles.pressed : null, disabled ? styles.disabled : null]}
    >
      {symbol ? <Glyph name={symbol} size={22} color={colors.tint} /> : <Text variant="body" color="tint" weight={bold ? "600" : "400"}>{title}</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { borderRadius: radius.button, borderCurve: "continuous", alignItems: "center", justifyContent: "center", paddingHorizontal: 16, paddingVertical: 6 },
  title: { textAlign: "center" },
  grow: { flex: 1 },
  pressed: { opacity: PRESSED_OPACITY },
  disabled: { opacity: 0.4 },
  header: { minWidth: size.touch, minHeight: size.touch, alignItems: "center", justifyContent: "center" },
});
