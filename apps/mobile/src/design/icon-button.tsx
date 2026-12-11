import { minTouchTarget } from "@estateos/shared/tokens";
import * as Haptics from "expo-haptics";
import { Pressable, StyleSheet } from "react-native";

import { Gradient } from "./gradient";
import { GlassSurface } from "./glass";
import { Icon, type IconName } from "./icon";
import { useTheme } from "./theme";

/** A round glass button with one icon, for headers and toolbars. `tone="brand"` fills it with the brand gradient. */
export function IconButton({ icon, label, onPress, tone = "glass", size = minTouchTarget, hint, disabled = false }: {
  icon: IconName;
  label: string;
  onPress: () => void;
  tone?: "glass" | "brand";
  size?: number;
  hint?: string;
  disabled?: boolean;
}) {
  const { colors, materials } = useTheme();
  const radius = size / 2;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={6}
      onPress={() => {
        Haptics.selectionAsync().catch(() => undefined);
        onPress();
      }}
      style={({ pressed }) => [{ width: size, height: size, opacity: pressed ? 0.75 : disabled ? 0.4 : 1 }]}
    >
      {tone === "brand" ? (
        <Gradient colors={materials.brand} style={[styles.fill, { borderRadius: radius }]}>
          <Icon name={icon} size={Math.round(size * 0.45)} color={materials.brandText} />
        </Gradient>
      ) : (
        <GlassSurface radius={radius} weight="strong" style={styles.fill}>
          <Icon name={icon} size={Math.round(size * 0.45)} color={colors.foreground} />
        </GlassSurface>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, alignItems: "center", justifyContent: "center", overflow: "hidden" },
});
