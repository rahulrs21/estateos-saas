import { useCallback, useState } from "react";
import { Keyboard, StyleSheet, View } from "react-native";

import type { useActionSheet } from "@/components/ui/action-sheet";
import { GlassPopup } from "@/components/ui/glass-popup";
import { PressScale } from "@/components/ui/press-scale";
import { ChipButton } from "@/components/ui/rich-form";
import { Text } from "@/components/ui/text";
import { Wheel, Wheels } from "@/components/ui/wheel";
import { currentOpener, whereIs, type Rect } from "@/lib/opener";
import { useLargeText } from "@/lib/text-scale";
import { useColors, useGlass } from "@/theme";

import { hourLabel, REMINDER_HOURS, reminderDateLabel, reminderDays } from "./new-lead-model";

export interface When { day: number; hour: number }

const HOURS = REMINDER_HOURS.map(option => ({ value: option.hour, label: option.label }));

/**
 * A Dubai day and hour in the next week ("Remind me", "Viewing"): two chips that open a choice, or
 * in Liquid Glass one chip that unfolds into two wheels.
 */
export function WhenPicker({ title, name, now, value, onChange, show }: {
  title: string;
  /** What is planned, for screen readers and the choices' titles ("Viewing"). */
  name: string;
  now: Date;
  value: When;
  onChange: (value: When) => void;
  show: ReturnType<typeof useActionSheet>["show"];
}) {
  const glass = useGlass();
  const large = useLargeText();
  const days = reminderDays(now);
  if (glass) return <WheelPicker title={title} name={name} days={days} value={value} onChange={onChange} />;
  return (
    <View style={large ? styles.stacked : styles.row}>
      <Text variant="body" style={large ? null : styles.grow}>{title}</Text>
      <ChipButton
        label={reminderDateLabel(value.day)}
        accessibilityLabel={`${name} date, ${reminderDateLabel(value.day)}`}
        onPress={() => show({ title: `${title} on`, actions: days.map(day => ({ label: day.label, selected: day.day === value.day, onPress: () => onChange({ ...value, day: day.day }) })) })}
      />
      <ChipButton
        label={hourLabel(value.hour)}
        accessibilityLabel={`${name} time, ${hourLabel(value.hour)}, Dubai time`}
        onPress={() => show({ title: `${title} at (Dubai time)`, actions: REMINDER_HOURS.map(option => ({ label: option.label, selected: option.hour === value.hour, onPress: () => onChange({ ...value, hour: option.hour }) })) })}
      />
    </View>
  );
}

/**
 * One chip that unfolds into the wheels. They are not in the page itself, because scrolling past
 * them there turned them and changed the date unnoticed.
 */
function WheelPicker({ title, name, days, value, onChange }: { title: string; name: string; days: ReturnType<typeof reminderDays>; value: When; onChange: (value: When) => void }) {
  const colors = useColors();
  const large = useLargeText();
  const [state, setState] = useState<{ from: Rect; closing: boolean } | null>(null);
  const day = days.find(option => option.day === value.day)?.label ?? reminderDateLabel(value.day);
  const label = `${day}, ${hourLabel(value.hour)}`;
  const open = () => {
    const chip = currentOpener();
    Keyboard.dismiss();
    if (chip) whereIs(chip, from => { if (from) setState({ from, closing: false }); });
  };
  const close = useCallback(() => setState(current => (current ? { ...current, closing: true } : null)), []);
  const gone = useCallback(() => setState(null), []);
  return (
    <View style={large ? styles.stacked : styles.row}>
      <Text variant="body" style={large ? null : styles.grow}>{title}</Text>
      <ChipButton label={label} accessibilityLabel={`${name}, ${label}, Dubai time`} onPress={open} />
      {state ? (
        <GlassPopup from={state.from} width={320} label={`${name}, Dubai time`} closing={state.closing} onClose={close} onGone={gone}>
          <View style={styles.pane}>
            <Text variant="footnote" weight="600" color="secondaryLabel" style={styles.heading}>{`${title} (Dubai time)`}</Text>
            <Wheels>
              <Wheel label={`${name} date`} grow={1.3} options={days.map(option => ({ value: option.day, label: option.label }))} value={value.day} onChange={next => onChange({ ...value, day: next })} />
              <Wheel label={`${name} time`} options={HOURS} value={value.hour} onChange={next => onChange({ ...value, hour: next })} />
            </Wheels>
            <PressScale accessibilityRole="button" hitSlop={0} swellTo={1.03} onPress={close} style={[styles.done, { backgroundColor: colors.tint }]}>
              <Text variant="subhead" weight="600" style={{ color: colors.onTint }}>Done</Text>
            </PressScale>
          </View>
        </GlassPopup>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  pane: { padding: 12, gap: 10 },
  heading: { paddingHorizontal: 8, paddingTop: 4 },
  done: { minHeight: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  row: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8 },
  grow: { flex: 1 },
  // Large text: beside the chip the title would have no room left.
  stacked: { alignItems: "flex-start", gap: 8 },
});
