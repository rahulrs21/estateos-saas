import { Box, Column, Row, Spacer, Text } from "@expo/ui/jetpack-compose";
import { background, cornerRadius, fillMaxSize, fillMaxWidth, height, openURL, padding, width, wrapContentWidth } from "@expo/ui/jetpack-compose/modifiers";
import { createWidget, type WidgetEnvironment } from "expo-widgets";

import type { TodayWidgetProps } from "./widget-model";

/**
 * The Today widget (Android). The "widget" directive cuts this function out of the app: it runs in
 * a small runtime of its own, so it uses only its two arguments and Expo UI's components, with no
 * hooks, constants or helpers from this file. Before the app has ever run there are no props.
 */
const TodayWidget = (props: Partial<TodayWidgetProps>, environment: WidgetEnvironment) => {
  "widget";
  const colors = environment.colorScheme === "dark" ? props.dark : props.light;
  const links = props.links;
  if (!colors || !links) {
    return (
      <Box modifiers={[fillMaxSize(), background("#FFFFFF"), cornerRadius(24)]} contentAlignment="center">
        <Text color="#6C6C70" style={{ fontSize: 14 }}>Open EstateOS once to start.</Text>
      </Box>
    );
  }
  const figures = props.figures ?? [];
  return (
    <Column modifiers={[fillMaxSize(), background(colors.surface), cornerRadius(24), padding(16, 12, 16, 12), openURL(links.today)]} verticalArrangement="center">
      <Row modifiers={[fillMaxWidth()]} verticalAlignment="center">
        <Text color={colors.label} maxLines={1} style={{ fontSize: 14, fontWeight: "700" }}>{props.title ?? "EstateOS"}</Text>
        <Spacer modifiers={[width(8)]} />
        <Text color={colors.secondary} maxLines={1} style={{ fontSize: 12 }}>{props.asOf ?? ""}</Text>
      </Row>
      <Spacer modifiers={[height(8)]} />
      {figures.length ? (
        <Row modifiers={[fillMaxWidth(), openURL(links.agenda)]}>
          {figures.map(figure => (
            <Column key={figure.label} modifiers={[width(92)]}>
              <Text color={figure.alert ? colors.alert : colors.label} maxLines={1} style={{ fontSize: 24, fontWeight: "700" }}>{figure.value}</Text>
              <Text color={colors.secondary} maxLines={1} style={{ fontSize: 12 }}>{figure.label}</Text>
            </Column>
          ))}
        </Row>
      ) : (
        <Text color={colors.secondary} maxLines={2} style={{ fontSize: 14 }}>{props.message ?? ""}</Text>
      )}
      <Spacer modifiers={[height(10)]} />
      <Row>
        <Box modifiers={[wrapContentWidth(), height(36), background(colors.button), cornerRadius(18), padding(16, 0, 16, 0), openURL(links.newLead)]} contentAlignment="center">
          <Text color={colors.onButton} maxLines={1} style={{ fontSize: 14, fontWeight: "700" }}>New Lead</Text>
        </Box>
        <Spacer modifiers={[width(8)]} />
        <Box modifiers={[wrapContentWidth(), height(36), background(colors.tintFill), cornerRadius(18), padding(16, 0, 16, 0), openURL(links.askAi)]} contentAlignment="center">
          <Text color={colors.tint} maxLines={1} style={{ fontSize: 14, fontWeight: "700" }}>Ask AI</Text>
        </Box>
      </Row>
    </Column>
  );
};

/** The name matches app.config.ts. */
export default createWidget<Partial<TodayWidgetProps>>("TodayWidget", TodayWidget);
