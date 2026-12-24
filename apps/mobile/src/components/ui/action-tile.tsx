import { Pressable, StyleSheet } from "react-native";

import { useColors } from "@/theme";
import { PRESSED_OPACITY, radius } from "@/theme/tokens";

import { Glyph, type SymbolName } from "./glyph";
import { Text } from "./text";

export interface ActionTileProps {
  symbol: SymbolName;
  /** Lowercase, as in Contacts: "message", "call", "mail", "viewing". */
  label: string;
  onPress: () => void;
  /** For screen readers: "Message Huda Al Kaabi". */
  accessibilityLabel?: string;
  disabled?: boolean;
}

/** Lead detail's quick actions, as in Contacts: white, rounded 12, 62 tall, a glyph over a small label. Four share a row. */
export function ActionTile({ symbol, label, onPress, accessibilityLabel, disabled = false }: ActionTileProps) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.tile, { backgroundColor: colors.surface }, pressed ? styles.pressed : null, disabled ? styles.disabled : null]}
    >
      <Glyph name={symbol} size={22} color={colors.tint} />
      <Text variant="caption2" color="tint" numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: { flex: 1, minHeight: 62, paddingVertical: 6, paddingHorizontal: 4, borderRadius: radius.button, borderCurve: "continuous", alignItems: "center", justifyContent: "center", gap: 4 },
  pressed: { opacity: PRESSED_OPACITY },
  disabled: { opacity: 0.4 },
});
