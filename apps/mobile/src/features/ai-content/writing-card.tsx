import { requireOptionalNativeModule } from "expo";
import { useEffect } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";

import type { WritingProgress } from "@/api/ai-content";
import { TintedButton } from "@/components/ui/buttons";
import { Glyph } from "@/components/ui/glyph";
import { FormCard } from "@/components/ui/rich-form";
import { Text } from "@/components/ui/text";
import { useColors } from "@/theme";

const STAGES: readonly { stage: WritingProgress["stage"]; label: string }[] = [
  { stage: "starting", label: "Checking the records you chose" },
  { stage: "writing", label: "Writing from your records" },
  { stage: "checking", label: "Checking figures and claims" },
  { stage: "saving", label: "Saving the draft" },
];

const AWAKE = "ai-content";

/** The screen-on module, or null in an app build that does not have it: loading it there would show as a crash. */
function keepAwake() {
  if (!requireOptionalNativeModule("ExpoKeepAwake")) return null;
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- only once the native side is known to be there
  return require("expo-keep-awake") as typeof import("expo-keep-awake");
}

/** Keeps the screen on while Claude writes: a phone that locks itself would cut the draft off. */
function useScreenOn() {
  useEffect(() => {
    const module = keepAwake();
    if (!module) return;
    module.activateKeepAwakeAsync(AWAKE).catch(() => undefined);
    return () => { module.deactivateKeepAwake(AWAKE).catch(() => undefined); };
  }, []);
}

/** How far the draft is, with a way to stop it. */
export function WritingCard({ progress, onStop }: { progress: WritingProgress; onStop: () => void }) {
  const colors = useColors();
  useScreenOn();
  const current = STAGES.findIndex(item => item.stage === progress.stage);
  return (
    <FormCard symbol="sparkles" title="Writing Your Draft" footer="Keep EstateOS open. This can take a minute or two.">
      <View style={styles.stages}>
        {STAGES.map((item, index) => (
          <View key={item.stage} style={styles.stage} accessible accessibilityLiveRegion={index === current ? "polite" : "none"} accessibilityLabel={`${item.label}${index < current ? ", done" : index === current ? ", in progress" : ""}`}>
            <View style={styles.mark}>
              {index < current ? <Glyph name="checkmark" size={16} color={colors.tint} weight="bold" /> : index === current ? <ActivityIndicator size="small" color={colors.tint} /> : null}
            </View>
            <Text variant="subhead" weight={index === current ? "600" : "400"} color={index > current ? "secondaryLabel" : "label"} style={styles.grow}>
              {item.stage === "writing" && index === current && progress.characters ? `${item.label} (${progress.characters.toLocaleString("en-GB")} characters)` : item.label}
            </Text>
          </View>
        ))}
      </View>
      <TintedButton title="Stop" size="inline" onPress={onStop} accessibilityHint="Stops writing. Nothing is saved." />
    </FormCard>
  );
}

const styles = StyleSheet.create({
  stages: { gap: 12 },
  stage: { flexDirection: "row", alignItems: "center", gap: 10 },
  mark: { width: 24, alignItems: "center" },
  grow: { flex: 1, minWidth: 0 },
});
