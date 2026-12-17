import { minTouchTarget, radius, spacing, typography } from "@estateos/shared/tokens";
import { forwardRef, useId, useState, type ComponentRef } from "react";
import { Pressable, StyleSheet, TextInput, View, type TextInputProps } from "react-native";

import { Icon } from "./icon";
import { Text } from "./text";
import { useTheme } from "./theme";

export interface TextFieldProps extends TextInputProps {
  label: string;
  error?: string | null;
  /** Adds a show/hide control and hides the text by default. */
  password?: boolean;
}

/** "Full name *" becomes "field-full-name": a stable ID for UI tests (Maestro), unless one is given. */
export function fieldTestId(label: string) {
  return `field-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")}`;
}

/** A labelled input with an error line under it, announced to screen readers. */
export const TextField = forwardRef<ComponentRef<typeof TextInput>, TextFieldProps>(function TextField({ label, error, password = false, style, ...props }, ref) {
  const { colors } = useTheme();
  const [hidden, setHidden] = useState(password);
  const [focused, setFocused] = useState(false);
  const errorId = useId();
  const borderColor = error ? colors.destructive : focused ? colors.ring : colors.input;

  return (
    <View style={styles.wrapper}>
      <Text variant="footnote" weight="600" tone="muted">{label}</Text>
      <View style={[styles.field, { borderColor, backgroundColor: colors.card }]}>
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          accessibilityHint={error ?? undefined}
          aria-describedby={error ? errorId : undefined}
          placeholderTextColor={colors.mutedForeground}
          selectionColor={colors.primary}
          secureTextEntry={hidden}
          maxFontSizeMultiplier={2}
          testID={fieldTestId(label)}
          {...props}
          onFocus={event => { setFocused(true); props.onFocus?.(event); }}
          onBlur={event => { setFocused(false); props.onBlur?.(event); }}
          style={[styles.input, { color: colors.foreground }, style]}
        />
        {password ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={hidden ? "Show password" : "Hide password"}
            hitSlop={8}
            onPress={() => setHidden(value => !value)}
            style={styles.reveal}
          >
            <Icon name={hidden ? "eye" : "eyeSlash"} color={colors.mutedForeground} />
          </Pressable>
        ) : null}
      </View>
      {error ? <Text nativeID={errorId} variant="footnote" tone="destructive" accessibilityLiveRegion="polite">{error}</Text> : null}
    </View>
  );
});

const styles = StyleSheet.create({
  wrapper: { gap: spacing[1] + 2 },
  field: { minHeight: minTouchTarget + 4, borderWidth: 1, borderRadius: radius.lg, flexDirection: "row", alignItems: "center" },
  input: { fontSize: typography.bodyLarge.fontSize, flex: 1, paddingHorizontal: spacing[4], paddingVertical: spacing[3] },
  reveal: { paddingHorizontal: spacing[3], minHeight: minTouchTarget, justifyContent: "center" },
});
