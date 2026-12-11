import { CATEGORY_LABELS, HEADER_MEDIA_TYPES, renderTemplate, selectable, templateValueProblems, type WhatsAppTemplate } from "@estateos/shared/inbox";
import { sendNowMessage, templateQuickFills, type MobileConversation } from "@estateos/shared/mobile";
import { minTouchTarget, radius, spacing } from "@estateos/shared/tokens";
import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import { useConversation, useConversationTemplates, useSendReply } from "@/api/inbox";
import { Button } from "@/design/button";
import { FilterChip } from "@/design/chip";
import { Icon } from "@/design/icon";
import { EmptyState, ErrorState } from "@/design/states";
import { Text } from "@/design/text";
import { TextField } from "@/design/text-field";
import { useTheme } from "@/design/theme";
import { useToast } from "@/design/toast";
import { useActiveCompany } from "@/features/company/active-company";
import { templateTitle } from "@/features/inbox/reply-rules";

/**
 * Sends an approved WhatsApp template, the only kind of message allowed outside the 24-hour
 * window. The blanks are checked with Meta's rules here, then by the server, which reads the
 * template from Meta again before anything is sent.
 */
export default function ConversationTemplateScreen() {
  const { conversationId = "" } = useLocalSearchParams<{ conversationId: string }>();
  const { company } = useActiveCompany();
  const conversation = useConversation(company.id, conversationId);
  if (!conversation.data) return <EmptyState icon="inbox" title="This conversation is unavailable" />;
  if (!conversation.data.composer.templates) return <EmptyState icon="template" title="No templates here" message="Templates are only for real WhatsApp conversations." />;
  return <Templates data={conversation.data} />;
}

function Templates({ data }: { data: MobileConversation }) {
  const { colors } = useTheme();
  const templates = useConversationTemplates(data.companyId, data.conversation.id, true);
  const [chosen, setChosen] = useState<WhatsAppTemplate | null>(null);

  if (chosen) return <Fill data={data} template={chosen} onBack={() => setChosen(null)} />;
  if (templates.isPending) return <ActivityIndicator color={colors.primary} style={styles.spinner} />;
  if (templates.isError) {
    return <ErrorState message={templates.error instanceof ApiError ? templates.error.message : "The templates did not load."} onRetry={() => templates.refetch()} retrying={templates.isRefetching} />;
  }

  const { templates: approved, others } = templates.data;
  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text variant="footnote" tone="muted">Approved templates of this WhatsApp account. Their text is set in Meta; you fill in the blanks.</Text>
      {approved.length ? approved.map(template => {
        // Photo, video and document headers need a file, which is chosen on the web for now.
        const needsFile = Boolean(template.headerMedia);
        const usable = selectable(template) && !needsFile;
        return (
          <Pressable
            key={`${template.name}:${template.language}`}
            accessibilityRole="button"
            accessibilityLabel={`${templateTitle(template.name)}, ${template.language}${usable ? "" : ", not available here"}`}
            accessibilityState={{ disabled: !usable }}
            disabled={!usable}
            onPress={() => setChosen(template)}
            style={({ pressed }) => [styles.card, { backgroundColor: colors.card, borderColor: colors.border }, pressed ? { backgroundColor: colors.muted } : null, usable ? null : styles.disabled]}
          >
            <View style={styles.cardHeading}>
              <Text weight="600" style={styles.fill} numberOfLines={1}>{templateTitle(template.name)}</Text>
              <Text variant="caption" tone="muted">{[CATEGORY_LABELS[template.category], template.language].filter(Boolean).join(" · ")}</Text>
            </View>
            <Text variant="footnote" tone="muted" numberOfLines={3}>{template.body}</Text>
            {needsFile ? <Text variant="caption" tone="muted">{`Its header needs ${HEADER_MEDIA_TYPES[template.headerMedia!].formats}; send it from EstateOS on the web.`}</Text> : null}
          </Pressable>
        );
      }) : <EmptyState icon="template" title="No approved templates" message="Create and get templates approved in Meta's WhatsApp Manager, then they appear here." />}
      {others.length ? (
        <View style={styles.group}>
          <Text variant="footnote" weight="600" tone="muted">Not available</Text>
          {others.map(item => (
            <Text key={`${item.name}:${item.language}`} variant="footnote" tone="muted">
              {`${templateTitle(item.name)} (${item.language}): ${item.reason ?? `${item.status.toLowerCase()} in Meta`}`}
            </Text>
          ))}
        </View>
      ) : null}
    </ScrollView>
  );
}

function Fill({ data, template, onBack }: { data: MobileConversation; template: WhatsAppTemplate; onBack: () => void }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { company, me } = useActiveCompany();
  const send = useSendReply(data.companyId, data.conversation.id);
  const [values, setValues] = useState<Record<string, string>>({});
  const [checked, setChecked] = useState(false);
  const fills = useMemo(() => templateQuickFills({
    customerName: data.conversation.contact?.name ?? (data.conversation.title !== data.conversation.customerIdentity ? data.conversation.title : null),
    memberName: me.user.displayName,
    companyName: company.name,
  }), [data.conversation, me.user.displayName, company.name]);
  const problems = templateValueProblems(template, values);
  const preview = renderTemplate(template, values).text;
  const ready = Object.keys(problems).length === 0;

  function submit() {
    setChecked(true);
    if (!ready || send.isPending) return;
    send.mutate({ template: { name: template.name, language: template.language, values } }, {
      onSuccess: outcome => {
        const result = sendNowMessage(outcome, data.composer.sendMode);
        toast(result.message, result.tone);
        router.back();
      },
      onError: error => toast(error instanceof ApiError ? error.message : "The template could not be sent. Try again.", "error"),
    });
  }

  return (
    <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={Platform.OS === "ios" ? 56 : 0}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.back}>
          <Icon name="template" size={18} color={colors.mutedForeground} />
          <Text weight="600" style={styles.fill} numberOfLines={1}>{templateTitle(template.name)}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Choose another template" onPress={onBack} hitSlop={10} disabled={send.isPending}>
            <Text tone="primary" weight="600">Change</Text>
          </Pressable>
        </View>

        {template.variables.map(variable => (
          <View key={variable.id} style={styles.group}>
            <TextField
              label={`${variable.part === "HEADER" ? "Header" : "Message"} blank {{${variable.key}}}`}
              value={values[variable.id] ?? ""}
              onChangeText={value => setValues(current => ({ ...current, [variable.id]: value }))}
              placeholder={variable.example ? `For example: ${variable.example}` : undefined}
              maxLength={1000}
              error={checked ? problems[variable.id] : null}
              editable={!send.isPending}
            />
            {fills.length ? (
              <View style={styles.chips}>
                {fills.map(fill => (
                  <FilterChip key={fill.label} label={fill.label} selected={values[variable.id] === fill.value} onPress={() => setValues(current => ({ ...current, [variable.id]: fill.value }))} />
                ))}
              </View>
            ) : null}
          </View>
        ))}

        <View style={styles.group}>
          <Text variant="footnote" weight="600" tone="muted">The customer receives</Text>
          <View style={[styles.preview, { backgroundColor: colors.card, borderColor: colors.border }]} accessibilityLabel={`Preview: ${preview}`}>
            <Text selectable>{preview}</Text>
          </View>
          {checked && (problems.HEADER || problems.BODY) ? <Text variant="footnote" tone="destructive">{problems.HEADER ?? problems.BODY}</Text> : null}
        </View>
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: insets.bottom + spacing[3], borderTopColor: colors.border }]}>
        <Button title={data.composer.approvalRequired ? "Send for approval" : "Send template"} loading={send.isPending} onPress={submit} />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  spinner: { margin: spacing[8] },
  content: { padding: spacing[4], gap: spacing[4], paddingBottom: spacing[8] },
  card: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: spacing[4], gap: spacing[1] + 2, minHeight: minTouchTarget },
  cardHeading: { flexDirection: "row", alignItems: "center", gap: spacing[2] },
  disabled: { opacity: 0.5 },
  group: { gap: spacing[2] },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing[2] },
  back: { flexDirection: "row", alignItems: "center", gap: spacing[2] },
  preview: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: spacing[4] },
  footer: { paddingHorizontal: spacing[4], paddingTop: spacing[3], borderTopWidth: StyleSheet.hairlineWidth },
});
