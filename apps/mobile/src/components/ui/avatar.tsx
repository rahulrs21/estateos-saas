import { StyleSheet, View } from "react-native";

import { useColors } from "@/theme";
import { radius, tileColors, tileGlyph, type TileColor } from "@/theme/tokens";

import { Glyph, type SymbolName } from "./glyph";
import { Text } from "./text";

/** Initials size for each avatar size in the design. */
function initialsSize(size: number) {
  if (size >= 90) return 38;
  if (size >= 60) return 24;
  if (size >= 48) return 18;
  if (size >= 46) return 17;
  if (size >= 40) return 15;
  return 14;
}

export interface MonogramProps {
  /** Up to two letters; null for an unknown person (a person glyph). */
  initials: string | null;
  /** 40 in lists, 46 in Chat, 48 in Inbox, 60 in Account, 96 on Lead detail, 36 for the Today avatar button. */
  size?: number;
  /** list: grey on grey (40 pt rows). large: white on grey (46 pt and up). brand: white on the tint (the signed-in member). soft: the tint on mint (the rich look's cards). */
  tone?: "list" | "large" | "brand" | "soft";
}

/** A round avatar with initials. Decorative: the row or button it sits in names the person. */
export function Monogram({ initials, size = 40, tone = size >= 46 ? "large" : "list" }: MonogramProps) {
  const colors = useColors();
  const background = tone === "list" ? colors.monogramBg : tone === "brand" ? colors.tint : tone === "soft" ? colors.circleFill : colors.avatarLargeBg;
  const foreground = tone === "list" ? colors.monogramText : tone === "brand" ? colors.onTint : tone === "soft" ? colors.tint : colors.avatarLargeText;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.round, { width: size, height: size, borderRadius: size / 2, backgroundColor: background }]}
    >
      {initials ? (
        <Text
          allowFontScaling={false}
          style={[{ fontSize: initialsSize(size), lineHeight: initialsSize(size) * 1.2, fontWeight: "600", color: foreground }, tone === "large" ? styles.shadow : null]}
        >
          {initials.slice(0, 2).toUpperCase()}
        </Text>
      ) : (
        <Glyph name="person" size={Math.round(size * 0.5)} color={foreground} />
      )}
    </View>
  );
}

export interface IconTileProps {
  symbol: SymbolName;
  color: TileColor;
  /** 29 in Settings-style lists (Account), 30 in Today's Up Next. */
  size?: 29 | 30;
}

/** A Settings-style coloured tile with a white glyph. */
export function IconTile({ symbol, color, size = 29 }: IconTileProps) {
  return (
    <View style={[styles.tile, { width: size, height: size, backgroundColor: tileColors[color] }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Glyph name={symbol} size={size === 30 ? 17 : 16} color={tileGlyph} weight="medium" />
    </View>
  );
}

const styles = StyleSheet.create({
  round: { alignItems: "center", justifyContent: "center", overflow: "hidden" },
  shadow: { textShadowColor: "rgba(0,0,0,0.25)", textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 2 },
  tile: { borderRadius: radius.tile, borderCurve: "continuous", alignItems: "center", justifyContent: "center" },
});
