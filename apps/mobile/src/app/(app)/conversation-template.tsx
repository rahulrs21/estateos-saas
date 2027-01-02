import { CATEGORY_LABELS, HEADER_MEDIA_TYPES, renderTemplate, selectable, templateValueProblems, type WhatsAppTemplate } from "@estateos/shared/inbox";
import { sendNowMessage, templateQuickFills, type MobileConversation } from "@estateos/shared/mobile";
import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";

import { ApiError } from "@/api/client";
import { useConversation, useConversationTemplates, useSendReply } from "@/api/inbox";
import { FilterPill } from "@/components/ui/pill";
import { PressScale } from "@/components/ui/press-scale";
import { ChipButton, FieldBox, FormCard } from "@/components/ui/rich-form";
import { RichSheet } from "@/components/ui/rich-sheet";
import { Text } from "@/components/ui/text";
import { useToast } from "@/components/ui/toast";
import { useActiveCompany } from "@/features/company/active-company";
import { templateTitle } from "@/features/inbox/reply-rules";
import { useFinish } from "@/lib/action-done";
import { useColors } from "@/theme";

const close = () => router.back();

/**
 * Sends an approved WhatsApp template, the only kind of message allowed outside the 24-hour
 * window. The blanks are checked with Meta's rules here, then by the server, which reads the
 * template from Meta again before anything is sent.
 */
export default function ConversationTemplateScreen() {
  const { conversationId = "" } = useLocalSearchParams<{ conversationId: string }>();
  const { company } = useActiveCompany();
  const colors = useColors();
  const conversation = useConversation(company.id, conversationId);
  if (!conversation.data) {
    return (
      <RichSheet title="WhatsApp Template" subtitle="Approved messages" onClose={close}>
        <View style={styles.state}>
          {conversation.isPending
            ? <ActivityIndicator color={colors.secondaryLabel} accessibilityLabel="Loading the conversation" />
            : <Text variant="subhead" color="secondaryLabel">This conversation is unavailable</Text>}
        </View>
      </RichSheet>
    );
  }
  if (!conversation.data.composer.templates) {
    return (
      <RichSheet title="WhatsApp Template" subtitle="Approved messages" onClose={close}>
        <FormCard symbol="bubble" title="No templates here">
          <Text variant="subhead" color="secondaryLabel">Templates are only for real WhatsApp conversations.</Text>
        </FormCard>
      </RichSheet>
    );
  }
  return <Templates data={conversation.data} />;
}

function Templates({ data }: { data: MobileConversation }) {
  const colors = useColors();
  const templates = useConversationTemplates(data.companyId, data.conversation.id, true);
  const [chosen, setChosen] = useState<WhatsAppTemplate | null>(null);

  if (chosen) return <Fill data={data} template={chosen} onBack={() => setChosen(null)} />;

  let body: React.ReactNode;
  if (templates.isPending) {
    body = <ActivityIndicator color={colors.secondaryLabel} style={styles.spinner} accessibilityLabel="Loading templates" />;
  } else if (templates.isError) {
    body = (
      <FormCard symbol="warning" title="The templates did not load">
        <Text variant="subhead" color="secondaryLabel">{templates.error instanceof ApiError ? templates.error.message : "Check your connection and try again."}</Text>
        <View style={styles.row}><ChipButton label="Try Again" accessibilityLabel="Try again" disabled={templates.isRefetching} onPress={() => { void templates.refetch(); }} /></View>
      </FormCard>
    );
  } else {
    const { templates: approved, others } = templates.data;
    body = (
      <>
        {approved.length ? approved.map(template => {
          // Photo, video and document headers need a file, which is chosen on the web for now.
          const needsFile = Boolean(template.headerMedia);
          const usable = selectable(template) && !needsFile;
          return (
            <PressScale
              key={`${template.name}:${template.language}`}
              scaleTo={0.98}
              accessibilityRole="button"
              accessibilityLabel={`${templateTitle(template.name)}, ${template.language}${usable ? "" : ", not available here"}`}
              accessibilityState={{ disabled: !usable }}
              disabled={!usable}
              onPress={() => setChosen(template)}
              style={[styles.card, { backgroundColor: colors.surface }, usable ? null : styles.disabled]}
            >
              <View style={styles.cardHeading}>
                <Text variant="headline" style={styles.fill} numberOfLines={1}>{templateTitle(template.name)}</Text>
                <Text variant="caption" color="secondaryLabel">{[CATEGORY_LABELS[template.category], template.language].filter(Boolean).join(" · ")}</Text>
              </View>
              <Text variant="footnote" color="secondaryLabel" numberOfLines={3}>{template.body}</Text>
              {needsFile ? <Text variant="caption" color="secondaryLabel">{`Its header needs ${HEADER_MEDIA_TYPES[template.headerMedia!].formats}; send it from EstateOS on the web.`}</Text> : null}
            </PressScale>
          );
        }) : (
          <FormCard symbol="bubble" title="No approved templates">
            <Text variant="subhead" color="secondaryLabel">{"Create and get templates approved in Meta's WhatsApp Manager, then they appear here."}</Text>
          </FormCard>
        )}
        {others.length ? (
          <FormCard symbol="warning" title="Not available">
            {others.map(item => (
              <Text key={`${item.name}:${item.language}`} variant="footnote" color="secondaryLabel">
                {`${templateTitle(item.name)} (${item.language}): ${item.reason ?? `${item.status.toLowerCase()} in Meta`}`}
              </Text>
            ))}
          </FormCard>
        ) : null}
      </>
    );
  }

  return (
    <RichSheet title="WhatsApp Template" subtitle="Their text is set in Meta; you fill in the blanks." onClose={close}>
      {body}
    </RichSheet>
  );
}

function Fill({ data, template, onBack }: { data: MobileConversation; template: WhatsAppTemplate; onBack: () => void }) {
  const colors = useColors();
  const toast = useToast();
  const finish = useFinish();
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
        if (result.tone === "error") { toast(result.message, "error"); router.back(); }
        else finish(result.message, () => router.back());
      },
      onError: error => toast(error instanceof ApiError ? error.message : "The template could not be sent. Try again.", "error"),
    });
  }

  return (
    <RichSheet
      title={templateTitle(template.name)}
      subtitle="Fill in the blanks"
      onClose={close}
      message={checked && (problems.HEADER || problems.BODY) ? problems.HEADER ?? problems.BODY : null}
      action={{ title: data.composer.approvalRequired ? "Send for Approval" : "Send Template", busyLabel: "Sending", busy: send.isPending, onPress: submit }}
    >
      <View style={styles.row}>
        <ChipButton label="Choose Another" accessibilityLabel="Choose another template" disabled={send.isPending} onPress={onBack} />
      </View>

      {template.variables.length ? (
        <FormCard symbol="compose" title="Blanks">
          {template.variables.map(variable => (
            <View key={variable.id} style={styles.blank}>
              <FieldBox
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
                    <FilterPill key={fill.label} choice label={fill.label} selected={values[variable.id] === fill.value} onPress={() => setValues(current => ({ ...current, [variable.id]: fill.value }))} />
                  ))}
                </View>
              ) : null}
            </View>
          ))}
        </FormCard>
      ) : null}

      <FormCard symbol="bubble" title="The customer receives">
        <View style={[styles.preview, { backgroundColor: colors.inset }]} accessibilityLabel={`Preview: ${preview}`}>
          <Text variant="body" selectable>{preview}</Text>
        </View>
      </FormCard>
    </RichSheet>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  state: { minHeight: 200, alignItems: "center", justifyContent: "center" },
  spinner: { marginTop: 24 },
  row: { flexDirection: "row" },
  card: { borderRadius: 20, borderCurve: "continuous", padding: 16, gap: 6 },
  cardHeading: { flexDirection: "row", alignItems: "center", gap: 8 },
  disabled: { opacity: 0.5 },
  blank: { gap: 8 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  preview: { borderRadius: 14, borderCurve: "continuous", padding: 14 },
});
