import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { validateEmail } from "@/auth/policy";
import { useSession } from "@/auth/session";
import { FieldBox, FormCard } from "@/components/ui/rich-form";
import { RichSheet } from "@/components/ui/rich-sheet";
import { EmptyState } from "@/components/ui/states";
import { TintedButton } from "@/components/ui/buttons";

/** Sends a password reset link to the account's email (Firebase), as on the web. */
export default function ForgotPasswordScreen() {
  const { sendPasswordReset } = useSession();
  const params = useLocalSearchParams<{ email?: string }>();
  const [email, setEmail] = useState(typeof params.email === "string" ? params.email : "");
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  async function submit() {
    if (sending) return;
    const valid = validateEmail(email);
    if (!valid.ok) {
      setError(valid.error);
      return;
    }
    setError(null);
    setSending(true);
    const failure = await sendPasswordReset(valid.email);
    setSending(false);
    if (failure) setError(failure);
    else setSentTo(valid.email);
  }

  if (sentTo) {
    return (
      <RichSheet title="Check Your Email" subtitle="A reset link is on its way" onClose={() => router.back()}>
        <View style={styles.sent}>
          <EmptyState
            icon="envelope"
            title="Check your email"
            message={`If an EstateOS account uses ${sentTo}, a link to reset the password is on its way.`}
            action={<TintedButton title="Back to Sign In" size="inline" onPress={() => router.back()} />}
          />
        </View>
      </RichSheet>
    );
  }

  return (
    <RichSheet
      title="Reset Password"
      subtitle="We email you a link to choose a new one"
      onClose={() => router.back()}
      action={{ title: "Send Reset Link", busyLabel: "Sending", busy: sending, onPress: () => { void submit(); } }}
    >
      <FormCard symbol="envelope" title="Account email" footer="Use the email you sign in to EstateOS with.">
        <FieldBox
          label="Email"
          value={email}
          onChangeText={setEmail}
          error={error}
          placeholder="you@agency.com"
          autoCapitalize="none"
          autoComplete="email"
          autoCorrect={false}
          autoFocus
          keyboardType="email-address"
          textContentType="username"
          returnKeyType="send"
          onSubmitEditing={() => { void submit(); }}
          editable={!sending}
        />
      </FormCard>
    </RichSheet>
  );
}

const styles = StyleSheet.create({
  sent: { paddingTop: 24 },
});
