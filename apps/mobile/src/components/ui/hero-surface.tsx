import type { ReactNode } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";

import { useScheme } from "@/theme";
import { bandBackground, todayBand } from "@/theme/tokens";

/**
 * The deep emerald top every screen shares with Today: three soft still lights in it, dark in both
 * modes, so what lies on it is always white (tokens.test.ts checks it under every light).
 */
export function HeroSurface({ style, children }: { style?: StyleProp<ViewStyle>; children?: ReactNode }) {
  const scheme = useScheme();
  return <View style={[style, { backgroundColor: todayBand[scheme].from, experimental_backgroundImage: bandBackground(scheme) }]}>{children}</View>;
}
