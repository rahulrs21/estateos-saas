import { router } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { useRef, useState, type ComponentRef } from "react";
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, View, type TextInput } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { validateSignIn, type FieldErrors } from "@/auth/policy";
import { useSession } from "@/auth/session";
import { BrandMark } from "@/components/ui/brand-mark";
import { Glyph } from "@/components/ui/glyph";
import { GradientButton } from "@/components/ui/gradient-button";
import { FieldBox, FormCard } from "@/components/ui/rich-form";
import { Text } from "@/components/ui/text";
import { useLightStatusBar } from "@/lib/status-bar";
import { groundStyle, useColors } from "@/theme";
import { radius, space } from "@/theme/tokens";

/** Sign in with the EstateOS email and password, on the brand's green top and a rounded sheet. */
export default function SignInScreen() {
  const colors = useColors();
  useLightStatusBar();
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
    <KeyboardAvoidingView style={[styles.fill, { backgroundColor: colors.groupedBackground }]} behavior="padding">
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.grow} bounces={false}>
        <LinearGradient colors={[colors.heroStart, colors.heroEnd]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.hero, { paddingTop: insets.top + 28 }]}>
          {/* The logo leads to the welcome screen, as it leads to the landing page on the website. */}
          <Pressable
            accessibilityRole="link"
            accessibilityLabel="EstateOS home"
            hitSlop={8}
            onPress={() => (router.canGoBack() ? router.back() : router.replace("/welcome"))}
            style={({ pressed }) => [styles.brand, pressed ? styles.pressed : null]}
          >
            <BrandMark size={44} colors={["#FFFFFF", "#DDF5EE"]} />
            <Text variant="title3" weight="700" style={{ color: colors.onHero }}>EstateOS</Text>
          </Pressable>
          <Text variant="largeTitle" accessibilityRole="header" style={{ color: colors.onHero }}>Welcome back</Text>
          <Text variant="body" style={{ color: colors.onHeroMuted }}>Use the email and password you use for EstateOS on the web.</Text>
        </LinearGradient>

        <View style={[styles.sheet, groundStyle(colors), { paddingBottom: insets.bottom + 24 }]}>
          {notice ? (
            <View style={[styles.notice, { backgroundColor: colors.circleFill }]} accessibilityRole="alert">
              <Glyph name="warning" size={16} color={colors.warningText} />
              <Text variant="footnote" style={styles.fill}>{notice}</Text>
            </View>
          ) : null}

          <FormCard symbol="person" title="Your account">
            <FieldBox
              label="Email"
              value={email}
              onChangeText={setEmail}
              error={fieldErrors.email}
              placeholder="you@agency.com"
              autoCapitalize="none"
              autoComplete="email"
              autoCorrect={false}
              keyboardType="email-address"
              textContentType="username"
              returnKeyType="next"
              onSubmitEditing={() => passwordRef.current?.focus()}
              editable={!submitting}
            />
            <FieldBox
              ref={passwordRef}
              label="Password"
              password
              value={password}
              onChangeText={setPassword}
              error={fieldErrors.password}
              autoComplete="current-password"
              textContentType="password"
              returnKeyType="go"
              onSubmitEditing={() => { void submit(); }}
              editable={!submitting}
            />
            {formError ? <Text variant="footnote" color="destructive" accessibilityLiveRegion="assertive">{formError}</Text> : null}
          </FormCard>

          <GradientButton title="Sign In" busyLabel="Signing in" busy={submitting} onPress={() => { void submit(); }} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Forgot password?"
            accessibilityState={{ disabled: submitting }}
            disabled={submitting}
            hitSlop={8}
            onPress={() => router.push({ pathname: "/forgot-password", params: email.trim() ? { email: email.trim() } : {} })}
            style={({ pressed }) => [styles.link, pressed ? styles.pressed : null]}
          >
            <Text variant="headline" color="tint">Forgot Password?</Text>
          </Pressable>

          <Text variant="footnote" color="secondaryLabel" style={styles.footer}>
            New to EstateOS? Create your company account on the web first, then sign in here.
          </Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  grow: { flexGrow: 1 },
  hero: { paddingHorizontal: 24, paddingBottom: 56, gap: 10 },
  brand: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 18, alignSelf: "flex-start" },
  pressed: { opacity: 0.7 },
  sheet: { flexGrow: 1, marginTop: -28, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, paddingHorizontal: space.screen, paddingTop: 22, gap: 16, maxWidth: 560, width: "100%", alignSelf: "center" },
  notice: { flexDirection: "row", alignItems: "flex-start", gap: 8, borderRadius: 16, borderCurve: "continuous", padding: 12 },
  link: { alignSelf: "center", paddingVertical: 6 },
  footer: { textAlign: "center", marginTop: "auto", paddingTop: 12 },
});
