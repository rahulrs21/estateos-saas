import { minTouchTarget, radius, spacing, typography } from "@estateos/shared/tokens";
import * as Haptics from "expo-haptics";
import { useMemo, useState } from "react";
import { FlatList, Modal, Pressable, StyleSheet, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Icon } from "./icon";
import { Text } from "./text";
import { useTheme } from "./theme";

export interface Option {
  value: string;
  label: string;
}

/**
 * A labelled field that opens a full list to pick from (source, branch, agent). Long lists get
 * a search box. The empty choice ("None", "Unassigned") is always first.
 */
export function OptionField({ label, value, options, onChange, emptyLabel, disabled = false, hint }: {
  label: string;
  value: string;
  options: Option[];
  onChange: (value: string) => void;
  /** The label of the empty choice; leave out when a value is required. */
  emptyLabel?: string;
  disabled?: boolean;
  hint?: string;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const choices = useMemo(() => (emptyLabel === undefined ? options : [{ value: "", label: emptyLabel }, ...options]), [options, emptyLabel]);
  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    return term ? choices.filter(choice => choice.label.toLowerCase().includes(term)) : choices;
  }, [choices, search]);
  const selected = choices.find(choice => choice.value === value);

  function pick(next: string) {
    Haptics.selectionAsync().catch(() => undefined);
    onChange(next);
    setOpen(false);
    setSearch("");
  }

  return (
    <View style={styles.wrapper}>
      <Text variant="footnote" weight="600" tone="muted">{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${selected?.label ?? "None"}`}
        accessibilityHint="Opens the list of choices"
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.field, { borderColor: colors.input, backgroundColor: colors.card }, pressed ? styles.pressed : null, disabled ? styles.disabled : null]}
      >
        <Text style={styles.value} numberOfLines={1} tone={selected?.value ? "default" : "muted"}>{selected?.label ?? "None"}</Text>
        <Icon name="chevronDown" size={16} color={colors.mutedForeground} />
      </Pressable>
      {hint ? <Text variant="caption" tone="muted">{hint}</Text> : null}

      <Modal visible={open} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setOpen(false)}>
        <View style={[styles.sheet, { backgroundColor: colors.background, paddingBottom: insets.bottom }]}>
          <View style={[styles.sheetHeader, { borderBottomColor: colors.border }]}>
            <Text variant="headline" accessibilityRole="header">{label}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={12} onPress={() => setOpen(false)}>
              <Text tone="primary" weight="600">Done</Text>
            </Pressable>
          </View>
          {choices.length > 8 ? (
            <View style={[styles.search, { backgroundColor: colors.muted }]}>
              <Icon name="search" size={16} color={colors.mutedForeground} />
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder={`Search ${label.toLowerCase()}`}
                placeholderTextColor={colors.mutedForeground}
                accessibilityLabel={`Search ${label.toLowerCase()}`}
                autoCorrect={false}
                style={[styles.searchInput, { color: colors.foreground }]}
              />
            </View>
          ) : null}
          <FlatList
            data={visible}
            keyExtractor={choice => choice.value || "__none__"}
            keyboardShouldPersistTaps="handled"
            accessibilityRole="radiogroup"
            ListEmptyComponent={<Text tone="muted" style={styles.empty}>Nothing matches “{search.trim()}”.</Text>}
            renderItem={({ item }) => {
              const checked = item.value === value;
              return (
                <Pressable
                  accessibilityRole="radio"
                  accessibilityState={{ checked }}
                  accessibilityLabel={item.label}
                  onPress={() => pick(item.value)}
                  style={({ pressed }) => [styles.option, { borderBottomColor: colors.border }, pressed ? { backgroundColor: colors.muted } : null]}
                >
                  <Text style={styles.value} weight={checked ? "600" : "400"} tone={item.value ? "default" : "muted"}>{item.label}</Text>
                  {checked ? <Icon name="check" size={18} color={colors.primary} /> : null}
                </Pressable>
              );
            }}
          />
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: spacing[1] + 2 },
  field: { minHeight: minTouchTarget + 4, borderWidth: 1, borderRadius: radius.lg, flexDirection: "row", alignItems: "center", gap: spacing[2], paddingHorizontal: spacing[4] },
  value: { flex: 1 },
  pressed: { opacity: 0.7 },
  disabled: { opacity: 0.5 },
  sheet: { flex: 1 },
  sheetHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: spacing[4], paddingVertical: spacing[4], borderBottomWidth: StyleSheet.hairlineWidth },
  search: { flexDirection: "row", alignItems: "center", gap: spacing[2], margin: spacing[4], marginBottom: spacing[2], paddingHorizontal: spacing[3], borderRadius: radius.lg, minHeight: 40 },
  searchInput: { fontSize: typography.body.fontSize, flex: 1, paddingVertical: spacing[2] },
  option: { flexDirection: "row", alignItems: "center", gap: spacing[3], minHeight: minTouchTarget + 8, paddingHorizontal: spacing[4], borderBottomWidth: StyleSheet.hairlineWidth },
  empty: { padding: spacing[4] },
});
