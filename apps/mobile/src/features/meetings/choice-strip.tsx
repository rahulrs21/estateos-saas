import { useRef, type ComponentRef } from "react";
import { ScrollView, StyleSheet, View } from "react-native";

import { FilterPill } from "@/components/ui/pill";
import { Text } from "@/components/ui/text";

/** Choices in one line that scrolls sideways (days, times), opening on the chosen one. */
export function ChoiceStrip({ title, options, value, disabled, onChange }: {
  title: string; options: readonly { value: number; label: string }[]; value: number; disabled?: (value: number) => boolean; onChange: (value: number) => void;
}) {
  const strip = useRef<ComponentRef<typeof ScrollView>>(null);
  const placed = useRef(false);
  return (
    <View style={styles.block}>
      <Text variant="footnote" weight="600" color="secondaryLabel">{title}</Text>
      <ScrollView ref={strip} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip} accessibilityRole="radiogroup" accessibilityLabel={title}>
        {options.map(option => (
          <View
            key={option.value}
            onLayout={option.value === value ? event => {
              // Only once: afterwards the strip stays where the member scrolled it.
              if (placed.current) return;
              placed.current = true;
              strip.current?.scrollTo({ x: Math.max(0, event.nativeEvent.layout.x - 24), animated: false });
            } : undefined}
          >
            <FilterPill choice label={option.label} selected={option.value === value} disabled={option.value !== value && disabled?.(option.value)} onPress={() => onChange(option.value)} />
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: 8 },
  strip: { gap: 8, paddingEnd: 8 },
});
