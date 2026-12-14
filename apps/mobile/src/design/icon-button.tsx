import { minTouchTarget } from "@estateos/shared/tokens";
import * as Haptics from "expo-haptics";
import { StyleSheet, View } from "react-native";

import { ON_WHITE } from "./brand";
import { Gradient } from "./gradient";
import { GlassSurface } from "./glass";
import { Icon, type IconName } from "./icon";
import { PressScale } from "./motion";
import { useTheme } from "./theme";

/**
 * A round button with one icon, for headers and toolbars: glass, the brand gradient
 * (`tone="brand"`), or solid white for a brand header band (`tone="onBrand"`).
 */
export function IconButton({ icon, label, onPress, tone = "glass", size = minTouchTarget, hint, disabled = false }: {
  icon: IconName;
  label: string;
  onPress: () => void;
  tone?: "glass" | "brand" | "onBrand";
  size?: number;
  hint?: string;
  disabled?: boolean;
}) {
  const { colors, materials } = useTheme();
  const radius = size / 2;
  return (
    <PressScale
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={6}
      haptic={false}
      scaleTo={0.9}
      onPress={() => {
        Haptics.selectionAsync().catch(() => undefined);
        onPress();
      }}
      style={{ width: size, height: size, opacity: disabled ? 0.4 : 1 }}
    >
      {tone === "onBrand" ? (
        <View style={[styles.fill, styles.onBrand, { borderRadius: radius }]}>
          <Icon name={icon} size={Math.round(size * 0.45)} color={ON_WHITE.brand} />
        </View>
      ) : tone === "brand" ? (
        <Gradient colors={materials.brand} style={[styles.fill, { borderRadius: radius }]}>
          <Icon name={icon} size={Math.round(size * 0.45)} color={materials.brandText} />
        </Gradient>
      ) : (
        <GlassSurface radius={radius} weight="strong" style={styles.fill}>
          <Icon name={icon} size={Math.round(size * 0.45)} color={colors.foreground} />
        </GlassSurface>
      )}
    </PressScale>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  onBrand: { backgroundColor: "#ffffff", overflow: "visible", shadowColor: "#000000", shadowOpacity: 0.2, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 4 },
});
