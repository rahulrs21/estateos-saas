import { Image, type ImageSource } from "expo-image";
import { StyleSheet, View, type DimensionValue } from "react-native";

import { useColors } from "@/theme";

import { Text } from "./text";

export interface PhotoProps {
  /** A listing photo; without one, the grey slot shows its label as in the design ("Photo"). */
  source?: ImageSource | null;
  width: DimensionValue;
  height: DimensionValue;
  radius?: number;
  /** Shown in the empty slot: "Photo", "Listing photo". */
  placeholder?: string;
  /** Describes the photo for screen readers; decorative when left out. */
  accessibilityLabel?: string;
}

/** A photo slot from the design: grey while loading or when there is no photo. */
export function Photo({ source, width, height, radius = 0, placeholder = "Photo", accessibilityLabel }: PhotoProps) {
  const colors = useColors();
  return (
    <View style={[styles.slot, { width, height, borderRadius: radius, backgroundColor: colors.imagePlaceholder }]}>
      {source ? (
        <Image
          source={source}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={0}
          cachePolicy="memory"
          accessible={Boolean(accessibilityLabel)}
          accessibilityLabel={accessibilityLabel}
        />
      ) : (
        <Text variant="caption2" color="secondaryLabel" weight="400" accessibilityElementsHidden importantForAccessibility="no">{placeholder}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  slot: { overflow: "hidden", alignItems: "center", justifyContent: "center", borderCurve: "continuous", flexShrink: 0 },
});
