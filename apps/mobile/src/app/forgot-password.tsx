import { spacing } from "@estateos/shared/tokens";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from "react-native";

import { validateEmail } from "@/auth/policy";
import { useSession } from "@/auth/session";
import { Button } from "@/design/button";
import { EmptyState } from "@/design/states";
import { Text } from "@/design/text";
import { TextField } from "@/design/text-field";

export default function ForgotPasswordScreen() {
  const { sendPasswordReset } = useSession();
  const params = useLocalSearchParams<{ email?: string }>();
  const [email, setEmail] = useState(typeof params.email === "string" ? params.email : "");
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  async function submit() {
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
      <View style={styles.sent}>
        <EmptyState
          icon="mail"
          title="Check your email"
          message={`If an EstateOS account uses ${sentTo}, a link to reset the password is on its way.`}
          action={<Button title="Back to sign in" block={false} onPress={() => router.back()} />}
        />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <Text tone="muted">Enter your account email and EstateOS will send you a link to choose a new password.</Text>
        <TextField
          label="Email"
          value={email}
          onChangeText={setEmail}
          error={error}
          autoCapitalize="none"
          autoComplete="email"
          autoCorrect={false}
          autoFocus
          keyboardType="email-address"
          textContentType="username"
          returnKeyType="send"
          onSubmitEditing={submit}
          editable={!sending}
        />
        <Button title="Send reset link" loading={sending} onPress={submit} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing[6], gap: spacing[5], maxWidth: 520, width: "100%", alignSelf: "center" },
  sent: { flex: 1, justifyContent: "center" },
});
