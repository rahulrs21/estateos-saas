import SegmentedControlModule, { type SegmentedControlProps as NativeProps } from "@react-native-segmented-control/segmented-control";
import type { ComponentType } from "react";
import { Platform, Pressable, StyleSheet, View } from "react-native";

import { useColors, useScheme } from "@/theme";
import { radius, segmentShadow, size } from "@/theme/tokens";

import { Text } from "./text";

// The package declares an old-style class that React 19's JSX types reject; its props are unchanged.
const NativeSegmentedControl = SegmentedControlModule as unknown as ComponentType<NativeProps>;

export interface SegmentedControlProps {
  values: readonly string[];
  selectedIndex: number;
  onChange: (index: number) => void;
  /** 28 pt inside forms (New Lead), 32 elsewhere. */
  compact?: boolean;
  accessibilityLabel?: string;
}

/**
 * The iOS segmented control (UISegmentedControl) on iPhone; the same look drawn from the tokens on
 * Android: a grey track, the selected segment white with a soft shadow.
 */
export function SegmentedControl(props: SegmentedControlProps) {
  return Platform.OS === "ios" ? <IosSegmentedControl {...props} /> : <DrawnSegmentedControl {...props} />;
}

function IosSegmentedControl({ values, selectedIndex, onChange, compact = false, accessibilityLabel }: SegmentedControlProps) {
  const colors = useColors();
  const scheme = useScheme();
  return (
    <NativeSegmentedControl
      values={[...values]}
      selectedIndex={selectedIndex}
      onChange={event => onChange(event.nativeEvent.selectedSegmentIndex)}
      appearance={scheme}
      fontStyle={{ color: colors.label, fontSize: 13, fontWeight: "500" }}
      activeFontStyle={{ color: colors.label, fontSize: 13, fontWeight: "600" }}
      style={{ height: compact ? size.segmentedInForm : size.segmented }}
      accessibilityLabel={accessibilityLabel}
    />
  );
}

/** Exported for tests; screens use SegmentedControl. */
export function DrawnSegmentedControl({ values, selectedIndex, onChange, compact = false, accessibilityLabel }: SegmentedControlProps) {
  const colors = useColors();
  return (
    <View accessibilityRole="tablist" accessibilityLabel={accessibilityLabel} style={[styles.track, { backgroundColor: colors.fill }]}>
      {values.map((value, index) => {
        const selected = index === selectedIndex;
        return (
          <Pressable
            key={value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={value}
            onPress={() => { if (!selected) onChange(index); }}
            style={[
              styles.segment,
              { minHeight: compact ? size.segmentedInForm : size.segmented },
              selected ? [styles.selected, { backgroundColor: colors.segmentSelected }] : null,
            ]}
          >
            <Text variant="footnote" weight={selected ? "600" : "500"} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}>{value}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: "row", borderRadius: radius.segmentTrack, padding: 2 },
  segment: { flex: 1, borderRadius: radius.segment, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 },
  selected: segmentShadow,
});
