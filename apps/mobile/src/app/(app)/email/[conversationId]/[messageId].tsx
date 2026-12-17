import { emailFrameDocument, hasRemoteEmailContent } from "@estateos/shared/inbox";
import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { ActivityIndicator, Linking, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import { useEmailHtml } from "@/api/inbox";
import { ChipButton } from "@/components/ui/rich-form";
import { GroupedSection } from "@/components/ui/grouped-section";
import { HeroHeader } from "@/components/ui/hero-header";
import { ListRow } from "@/components/ui/list-row";
import { Text } from "@/components/ui/text";
import { useActiveCompany } from "@/features/company/active-company";
import { emailNavigation, webViewPackage } from "@/features/inbox/email-web-view";
import { useColors } from "@/theme";
import { radius, space } from "@/theme/tokens";

/**
 * One email as its sender laid it out, as in a mail app (docs/INBOX_SECURITY.md#safe-rendering).
 * The HTML is the web's cleaned copy, shown in the web's own document and content policy
 * (@estateos/shared/inbox) inside a web view with scripts off: nothing runs, forms cannot submit,
 * remote images (often tracking pixels) load only when the member asks, and a tapped link opens
 * outside the app.
 */
export default function EmailScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { conversationId = "", messageId = "" } = useLocalSearchParams<{ conversationId?: string; messageId?: string }>();
  const { company } = useActiveCompany();
  const email = useEmailHtml(company.id, conversationId, messageId);
  const [showImages, setShowImages] = useState(false);
  const html = email.data?.html ?? null;
  const document = useMemo(() => (html ? emailFrameDocument(html, showImages, { phone: true }) : null), [html, showImages]);
  const WebView = webViewPackage()?.WebView ?? null;

  let body: React.ReactNode;
  if (email.isPending) {
    body = <View style={styles.state}><ActivityIndicator color={colors.secondaryLabel} accessibilityLabel="Loading the email" /></View>;
  } else if (email.isError) {
    body = (
      <View style={styles.padded}>
        <GroupedSection footer={email.error instanceof ApiError ? email.error.message : "The email did not load."}>
          <ListRow title="Try Again" titleColor="tint" accessory="none" onPress={() => { void email.refetch(); }} />
        </GroupedSection>
      </View>
    );
  } else if (!document || !WebView) {
    const why = email.data?.removed
      ? "This email was removed under your company's retention rules."
      : !document ? "This email has no formatted version. Its text is in the conversation." : "Update the app to see formatted emails. Its text is in the conversation.";
    body = <View style={styles.state}><Text variant="subhead" color="secondaryLabel" style={styles.center}>{why}</Text></View>;
  } else {
    body = (
      <View style={styles.fill}>
        {hasRemoteEmailContent(html) && !showImages ? (
          <View style={[styles.imagesBar, { backgroundColor: colors.surface }]}>
            <Text variant="footnote" color="secondaryLabel" style={styles.fill}>Images are hidden to protect your privacy.</Text>
            <ChipButton label="Show images" accessibilityLabel="Show the email's images" onPress={() => setShowImages(true)} />
          </View>
        ) : null}
        <View style={[styles.paper, { marginBottom: insets.bottom + 12 }]}>
          <WebView
            testID="email-web-view"
            accessibilityLabel="Email"
            source={{ html: document, baseUrl: "about:blank" }}
            originWhitelist={["about:*", "data:*"]}
            javaScriptEnabled={false}
            domStorageEnabled={false}
            allowFileAccess={false}
            allowsLinkPreview={false}
            incognito
            mixedContentMode="never"
            setSupportMultipleWindows={false}
            setBuiltInZoomControls
            setDisplayZoomControls={false}
            onShouldStartLoadWithRequest={request => {
              const action = emailNavigation(request.url);
              if (action === "open-outside") void Linking.openURL(request.url).catch(() => undefined);
              return action === "load";
            }}
            style={styles.web}
          />
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.fill, { backgroundColor: colors.groupedBackground }]}>
      <HeroHeader title="Email" subtitle="As it was sent" onBack={() => router.back()} />
      <View style={[styles.sheet, { backgroundColor: colors.groupedBackground }]}>{body}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  sheet: { flex: 1, marginTop: -24, paddingTop: 16, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, overflow: "hidden" },
  padded: { paddingHorizontal: space.screen },
  state: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 32 },
  center: { textAlign: "center" },
  imagesBar: { flexDirection: "row", alignItems: "center", gap: 10, marginHorizontal: space.screen, marginBottom: 10, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 14, borderCurve: "continuous" },
  // The email keeps its own white page, as in a mail app, also in dark mode.
  paper: { flex: 1, marginHorizontal: 8, borderRadius: 16, borderCurve: "continuous", overflow: "hidden", backgroundColor: "#FFFFFF" },
  web: { flex: 1, backgroundColor: "#FFFFFF" },
});
