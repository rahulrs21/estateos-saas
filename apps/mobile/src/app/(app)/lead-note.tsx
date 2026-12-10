import { spacing } from "@estateos/shared/tokens";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from "react-native";

import { ApiError } from "@/api/client";
import { NOTE_MAX_LENGTH, useAddLeadNote, useLead } from "@/api/leads";
import { Button } from "@/design/button";
import { Text } from "@/design/text";
import { TextField } from "@/design/text-field";
import { useActiveCompany } from "@/features/company/active-company";

/** Adds a note to a lead's timeline, visible to members who can access the lead (as on the web). */
export default function LeadNoteScreen() {
  const { leadId = "" } = useLocalSearchParams<{ leadId: string }>();
  const { company } = useActiveCompany();
  const lead = useLead(company.id, leadId).data?.lead;
  const addNote = useAddLeadNote(company.id, leadId);
  const [note, setNote] = useState("");
  const trimmed = note.trim();

  function save() {
    if (!trimmed || addNote.isPending) return;
    addNote.mutate(trimmed, { onSuccess: () => router.back() });
  }

  const error = addNote.error ? (addNote.error instanceof ApiError ? addNote.error.message : "The note could not be saved. Try again.") : null;

  return (
    <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {lead ? <Text tone="muted">For {lead.name}</Text> : null}
        <TextField
          label="Note"
          value={note}
          onChangeText={setNote}
          placeholder="A conversation, a preference or a next step"
          multiline
          autoFocus
          maxLength={NOTE_MAX_LENGTH}
          textAlignVertical="top"
          style={styles.input}
          error={error}
          editable={!addNote.isPending}
        />
        <View style={styles.meta}>
          <Text variant="caption" tone="muted">Visible to members who can access this lead.</Text>
          <Text variant="caption" tone="muted">{note.length}/{NOTE_MAX_LENGTH}</Text>
        </View>
        <Button title="Add note" loading={addNote.isPending} disabled={!trimmed} onPress={save} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { padding: spacing[4], gap: spacing[3] },
  input: { minHeight: 160 },
  meta: { flexDirection: "row", justifyContent: "space-between", gap: spacing[3] },
});
