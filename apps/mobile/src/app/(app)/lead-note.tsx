import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { ApiError } from "@/api/client";
import { NOTE_MAX_LENGTH, useAddLeadNote, useLead } from "@/api/leads";
import { FieldBox, FormCard } from "@/components/ui/rich-form";
import { RichSheet } from "@/components/ui/rich-sheet";
import { Text } from "@/components/ui/text";
import { useActiveCompany } from "@/features/company/active-company";
import { useFinish } from "@/lib/action-done";

/** Adds a note to a lead's timeline, visible to members who can access the lead (as on the web). */
export default function LeadNoteScreen() {
  const { leadId = "" } = useLocalSearchParams<{ leadId: string }>();
  const { company } = useActiveCompany();
  const lead = useLead(company.id, leadId).data?.lead;
  const addNote = useAddLeadNote(company.id, leadId);
  const finish = useFinish();
  const [note, setNote] = useState("");
  const trimmed = note.trim();

  function save() {
    if (!trimmed || addNote.isPending) return;
    addNote.mutate(trimmed, { onSuccess: () => finish("Note added", () => router.back(), { quiet: true }) });
  }

  const error = addNote.error ? (addNote.error instanceof ApiError ? addNote.error.message : "The note could not be saved. Try again.") : null;

  return (
    <RichSheet
      title="Add Note"
      subtitle={lead ? `For ${lead.name}` : "On this lead's timeline"}
      onClose={() => router.back()}
      message={error}
      action={{ title: "Add Note", busyLabel: "Saving", disabled: !trimmed, busy: addNote.isPending, onPress: save }}
    >
      <FormCard symbol="doc" title="Note" footer="Visible to members who can access this lead.">
        <FieldBox
          label="Note"
          value={note}
          onChangeText={setNote}
          placeholder="A conversation, a preference or a next step"
          multiline
          autoFocus
          maxLength={NOTE_MAX_LENGTH}
          invalid={Boolean(error)}
          editable={!addNote.isPending}
        />
        <View style={styles.count}>
          <Text variant="caption" color="secondaryLabel">{`${note.length}/${NOTE_MAX_LENGTH}`}</Text>
        </View>
      </FormCard>
    </RichSheet>
  );
}

const styles = StyleSheet.create({
  count: { alignItems: "flex-end", marginTop: -6 },
});
