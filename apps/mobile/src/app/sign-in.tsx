import { radius, spacing } from "@estateos/shared/tokens";
import { router } from "expo-router";
import { useRef, useState, type ComponentRef } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View, type TextInput } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { validateSignIn, type FieldErrors } from "@/auth/policy";
import { useSession } from "@/auth/session";
import { BrandMark } from "@/design/brand-mark";
import { Button } from "@/design/button";
import { GlassSurface } from "@/design/glass";
import { Aurora } from "@/design/gradient";
import { Text } from "@/design/text";
import { TextField } from "@/design/text-field";
import { useTheme } from "@/design/theme";

export default function SignInScreen() {
  const { tiles, materials } = useTheme();
  const insets = useSafeAreaInsets();
  const { state, signIn } = useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors<"email" | "password">>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);
  const notice = state.status === "signedOut" ? state.notice : null;

  async function submit() {
    if (submitting) return;
    const valid = validateSignIn({ email, password });
    setFormError(null);
    if (!valid.ok) {
      setFieldErrors(valid.errors);
      return;
    }
    setFieldErrors({});
    setSubmitting(true);
    const error = await signIn(valid.data.email, valid.data.password);
    // On success the navigator replaces this screen; only failures need handling here.
    if (error) {
      setFormError(error);
      setSubmitting(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: materials.canvas }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Aurora colors={materials.aurora} height={520} />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing[12], paddingBottom: insets.bottom + spacing[6] }]}
      >
        {/* The logo leads to the welcome screen, as it leads to the landing page on the website. */}
        <Pressable
          accessibilityRole="link"
          accessibilityLabel="EstateOS home"
          hitSlop={8}
          onPress={() => (router.canGoBack() ? router.back() : router.replace("/welcome"))}
          style={({ pressed }) => [styles.brand, pressed ? styles.pressed : null]}
        >
          <BrandMark size={48} colors={materials.brand} />
          <Text variant="title3" weight="800">EstateOS</Text>
        </Pressable>

        <View style={styles.heading}>
          <Text variant="largeTitle" accessibilityRole="header">Welcome back</Text>
          <Text tone="muted">Use the email and password you use for EstateOS on the web.</Text>
        </View>

        {notice ? (
          <View style={[styles.notice, { backgroundColor: tiles.amber.bg }]} accessibilityRole="alert">
            <Text variant="footnote" style={{ color: tiles.amber.fg }}>{notice}</Text>
          </View>
        ) : null}

        <GlassSurface weight="strong" style={styles.form}>
          <TextField
            label="Email"
            value={email}
            onChangeText={setEmail}
            error={fieldErrors.email}
            autoCapitalize="none"
            autoComplete="email"
            autoCorrect={false}
            keyboardType="email-address"
            textContentType="username"
            returnKeyType="next"
            onSubmitEditing={() => passwordRef.current?.focus()}
            editable={!submitting}
          />
          <TextField
            ref={passwordRef}
            label="Password"
            password
            value={password}
            onChangeText={setPassword}
            error={fieldErrors.password}
            autoComplete="current-password"
            textContentType="password"
            returnKeyType="go"
            onSubmitEditing={submit}
            editable={!submitting}
          />
          {formError ? <Text variant="footnote" tone="destructive" accessibilityLiveRegion="assertive">{formError}</Text> : null}
          <Button title="Sign in" loading={submitting} onPress={submit} />
          <Button
            title="Forgot password?"
            variant="plain"
            disabled={submitting}
            onPress={() => router.push({ pathname: "/forgot-password", params: email.trim() ? { email: email.trim() } : {} })}
          />
        </GlassSurface>

        <Text variant="footnote" tone="muted" align="center" style={styles.footer}>
          New to EstateOS? Create your company account on the web first, then sign in here.
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, paddingHorizontal: spacing[6], gap: spacing[6], maxWidth: 520, width: "100%", alignSelf: "center" },
  brand: { flexDirection: "row", alignItems: "center", gap: spacing[3] },
  pressed: { opacity: 0.7 },
  heading: { gap: spacing[2] },
  notice: { borderRadius: radius.md, padding: spacing[3] },
  form: { gap: spacing[4], padding: spacing[5] },
  footer: { marginTop: "auto" },
});
