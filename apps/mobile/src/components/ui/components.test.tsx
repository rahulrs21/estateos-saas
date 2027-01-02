import { fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import GalleryScreen from "@/app/(app)/gallery";
import { demoToday } from "@/mocks";

import { ActionTile } from "./action-tile";
import { Monogram } from "./avatar";
import { Bubble, Composer, SuggestedReplyChip } from "./chat";
import { GroupedSection } from "./grouped-section";
import { HeroSearch } from "./hero-header";
import { ListRow } from "./list-row";
import { PressScale, splitPressStyle } from "./press-scale";
import { FieldBox } from "./rich-form";
import { SearchField } from "./search-field";
import { Text } from "./text";
import { DrawnSegmentedControl, SegmentedControl } from "./segmented-control";
import { StageLabel } from "./stage-label";
import { barHeights, BarSparkline, StatWidget } from "./stat-widget";

let mockVariant = "development";
jest.mock("@/lib/app-config", () => ({ appConfig: () => ({ variant: mockVariant, apiUrl: "http://localhost:3000", androidMaps: false }) }));
const mockRedirect = jest.fn((_props: { href: string }) => null);
jest.mock("@/components/ui/toast", () => ({ ...jest.requireActual("@/components/ui/toast"), useToast: () => jest.fn() }));
jest.mock("expo-router", () => ({ Redirect: (props: { href: string }) => mockRedirect(props) }));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };

describe("GroupedSection", () => {
  it("puts a hairline between rows, never before the first or after the last", async () => {
    await render(
      <GroupedSection header="REQUIREMENTS" footer="Small print">
        <ListRow title="Budget" value="AED 2.25M – 3.23M" />
        <ListRow title="Transaction" value="Buy" />
        <ListRow title="Location" value="Yas Island" />
      </GroupedSection>,
    );
    expect(screen.getAllByTestId("separator")).toHaveLength(2);
    expect(screen.getByRole("header")).toHaveTextContent("REQUIREMENTS");
    expect(screen.getByText("Small print")).toBeOnTheScreen();
  });
});

describe("ListRow", () => {
  it("is one button named by everything it shows", async () => {
    const onPress = jest.fn();
    await render(<ListRow title="Agent" value="Unassigned" onPress={onPress} />);
    await fireEvent.press(screen.getByRole("button", { name: "Agent, Unassigned" }));
    expect(onPress).toHaveBeenCalled();
  });

  it("is plain text when it does nothing", async () => {
    await render(<ListRow title="Stage" value="Viewing Completed" />);
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByLabelText("Stage, Viewing Completed")).toBeOnTheScreen();
  });

  it("with a switch, is a switch the whole row toggles", async () => {
    const onValueChange = jest.fn();
    await render(<ListRow title="Schedule follow-up" toggle={{ value: true, onValueChange }} />);
    const row = screen.getByRole("switch", { name: "Schedule follow-up" });
    expect(row).toBeChecked();
    await fireEvent.press(row);
    expect(onValueChange).toHaveBeenCalledWith(false);
  });

  it("lays out as a padded row when pressable (the style Pressable gets from a function)", async () => {
    await render(<ListRow title="Discuss for viewing" onPress={jest.fn()} />);
    expect(screen.getByRole("button", { name: "Discuss for viewing" })).toHaveStyle({ flexDirection: "row", paddingHorizontal: 16 });
  });
});

describe("PressScale", () => {
  it("puts placement (flex, margins) on the pressable, so flex: 1 reaches the parent's row", async () => {
    await render(
      <PressScale accessibilityRole="button" accessibilityLabel="Schedule Follow-up" onPress={jest.fn()} style={{ flex: 1, marginTop: 4, padding: 10, borderRadius: 22 }}>
        <Text>Schedule Follow-up</Text>
      </PressScale>,
    );
    const button = screen.getByRole("button", { name: "Schedule Follow-up" });
    expect(button).toHaveStyle({ flex: 1, marginTop: 4 });
    expect(button).not.toHaveStyle({ padding: 10 });
  });

  it("splits a style: placement outside, the look inside, and a growing button fills its space", () => {
    expect(splitPressStyle([{ flex: 1, width: 80 }, { padding: 10, backgroundColor: "red" }])).toEqual({
      outer: { flex: 1, width: 80 },
      inner: { padding: 10, backgroundColor: "red", flexGrow: 1 },
    });
    expect(splitPressStyle({ borderRadius: 28 })).toEqual({ outer: {}, inner: { borderRadius: 28 } });
  });
});

describe("SegmentedControl", () => {
  it("drawn (Android): tabs that say which is selected, and change on tap", async () => {
    const onChange = jest.fn();
    await render(<DrawnSegmentedControl values={["All 67", "New 30"]} selectedIndex={0} onChange={onChange} accessibilityLabel="Stage" />);
    expect(screen.getByRole("tab", { name: "All 67" })).toBeSelected();
    await fireEvent.press(screen.getByRole("tab", { name: "All 67" }));
    expect(onChange).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole("tab", { name: "New 30" }));
    expect(onChange).toHaveBeenCalledWith(1);
  });

  it("uses the native control on iOS", async () => {
    await render(<SegmentedControl values={["Buy", "Rent"]} selectedIndex={0} onChange={jest.fn()} />);
    expect(screen.queryByRole("tab")).toBeNull();
  });
});

describe("StatWidget and BarSparkline", () => {
  it("scales bars to the best day, keeps quiet days visible and empty days a stub", () => {
    expect(barHeights([0, 50, 1, 25], 52)).toEqual([3, 52, 4, 26]);
    expect(barHeights([0, 0], 52)).toEqual([3, 3]);
  });

  it("reads as one button with its figures; the chart itself is hidden from screen readers", async () => {
    const onPress = jest.fn();
    await render(
      <StatWidget size="large" symbol="person" label="New Leads" labelColor="tint" value={67} caption="2.2 per day" aside="Last 30 days" onPress={onPress}>
        <BarSparkline values={demoToday.newLeads.daily} labels={["16 Nov", "Best day: 17 Nov, 50 leads", "15 Dec"]} />
      </StatWidget>,
    );
    await fireEvent.press(screen.getByRole("button", { name: "New Leads, 67, 2.2 per day, Last 30 days" }));
    expect(onPress).toHaveBeenCalled();
  });
});

describe("small pieces", () => {
  it("Monogram shows up to two letters, and a glyph for an unknown person", async () => {
    await render(<><Monogram initials="hak" /><Monogram initials={null} size={48} /></>);
    // Decorative: hidden from screen readers, so the query includes hidden elements.
    expect(screen.getByText("HA", { includeHiddenElements: true })).toBeOnTheScreen();
  });

  it("StageLabel names the stage", async () => {
    await render(<StageLabel status="VIEWING_COMPLETED" name="Viewed" />);
    expect(screen.getByText("Viewed")).toBeOnTheScreen();
  });

  it("ActionTile is a button", async () => {
    const onPress = jest.fn();
    await render(<ActionTile symbol="phone" label="call" accessibilityLabel="Call Huda Al Kaabi" onPress={onPress} />);
    await fireEvent.press(screen.getByRole("button", { name: "Call Huda Al Kaabi" }));
    expect(onPress).toHaveBeenCalled();
  });

  it("Bubble shows its delivery status", async () => {
    await render(<Bubble direction="outgoing" text="See you Saturday" status="Delivered" />);
    expect(screen.getByText("Delivered")).toBeOnTheScreen();
  });

  it("SuggestedReplyChip sends its text", async () => {
    const onPress = jest.fn();
    await render(<SuggestedReplyChip label="Yes, see you Sat 11 AM" onPress={onPress} />);
    await fireEvent.press(screen.getByRole("button", { name: "Yes, see you Sat 11 AM" }));
    expect(onPress).toHaveBeenCalled();
  });
});

describe("Composer", () => {
  it("Ask AI: send stays off until there is a question", async () => {
    const onSend = jest.fn();
    const { rerender } = await render(<Composer variant="ai" value="" onChangeText={jest.fn()} placeholder="Ask about leads, listings, tasks" accessibilityLabel="Ask EstateOS AI" onSend={onSend} onMic={jest.fn()} />);
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
    await rerender(<Composer variant="ai" value="Overdue follow-ups?" onChangeText={jest.fn()} placeholder="Ask about leads, listings, tasks" accessibilityLabel="Ask EstateOS AI" onSend={onSend} onMic={jest.fn()} />);
    await fireEvent.press(screen.getByRole("button", { name: "Send" }));
    expect(onSend).toHaveBeenCalled();
  });

  it("Chat: the mic, until there is text to send", async () => {
    const { rerender } = await render(<Composer value="" onChangeText={jest.fn()} placeholder="WhatsApp" accessibilityLabel="WhatsApp message" onSend={jest.fn()} onMic={jest.fn()} onAttach={jest.fn()} />);
    expect(screen.getByRole("button", { name: "Dictate" })).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Send" })).toBeNull();
    await rerender(<Composer value="Hi" onChangeText={jest.fn()} placeholder="WhatsApp" accessibilityLabel="WhatsApp message" onSend={jest.fn()} onMic={jest.fn()} onAttach={jest.fn()} />);
    expect(screen.getByRole("button", { name: "Send" })).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Dictate" })).toBeNull();
  });
});

describe("Component gallery", () => {
  beforeEach(() => { mockVariant = "development"; });

  it("works like the design: the stage advances, the reply sends, the switch toggles", async () => {
    await render(<SafeAreaProvider initialMetrics={metrics}><GalleryScreen /></SafeAreaProvider>);
    await fireEvent.press(screen.getByRole("button", { name: "Move to Negotiation" }));
    expect(screen.getByLabelText("Stage, Negotiation")).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: "Yes, see you Sat 11 AM" }));
    expect(screen.getByText("Yes, it's available. See you Saturday at 11 AM!")).toBeOnTheScreen();
    expect(screen.getByText("Delivered")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Yes, see you Sat 11 AM" })).toBeNull();

    const followUp = screen.getByRole("switch", { name: "Schedule follow-up" });
    expect(followUp).toBeChecked();
    await fireEvent.press(followUp);
    expect(screen.getByRole("switch", { name: "Schedule follow-up" })).not.toBeChecked();
  });

  it("is never shown outside development builds", async () => {
    mockVariant = "staging";
    await render(<GalleryScreen />);
    expect(mockRedirect).toHaveBeenCalledWith({ href: "/" });
    expect(screen.queryByText("Components")).toBeNull();
  });
});

describe("Text fields", () => {
  // A line height on an Android TextInput (or `lineHeight: undefined` laid over one) stops typed
  // text from drawing while the placeholder still shows, so no field may carry one.
  it("never give their text a line height", async () => {
    await render(
      <SafeAreaProvider initialMetrics={metrics}>
        <HeroSearch value="Karim" onChangeText={() => undefined} placeholder="Search" accessibilityLabel="Search leads" />
        <SearchField value="Karim" onChangeText={() => undefined} accessibilityLabel="Search" />
        <FieldBox label="First name" value="Karim" onChangeText={() => undefined} />
        <Composer value="Hello" placeholder="Message" accessibilityLabel="Message" onChangeText={() => undefined} onSend={() => undefined} />
      </SafeAreaProvider>,
    );
    const inputs = [...screen.getAllByDisplayValue("Karim"), screen.getByDisplayValue("Hello")];
    expect(inputs).toHaveLength(4);
    for (const input of inputs) {
      const style = StyleSheet.flatten(input.props.style) ?? {};
      expect("lineHeight" in style).toBe(false);
      expect(style.fontSize).toBe(17);
      expect(style.color).toEqual(expect.any(String));
    }
  });
});
