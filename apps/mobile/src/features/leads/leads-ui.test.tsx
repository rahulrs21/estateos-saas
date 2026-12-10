import type { MobileLeadSummary } from "@estateos/shared/mobile";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Pressable, Text } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { FilterChip } from "@/design/chip";
import { StatTile } from "@/features/home/stat-tile";
import { OptionField } from "@/design/option-field";
import { TOAST_DURATION_MS, ToastProvider, useToast } from "@/design/toast";

import { FollowUpRow } from "./follow-up-row";
import { LeadRow } from "./lead-row";

const now = new Date("2026-12-09T10:00:00.000Z");
const lead: MobileLeadSummary = {
  id: "33333333-3333-4333-8333-333333333333",
  name: "Omar Haddad",
  phone: "+971501234567",
  email: null,
  status: "QUALIFIED",
  stage: "Qualified",
  priority: "URGENT",
  assignee: { id: "m1", name: "Aisha Rahman" },
  interest: "Apartment · Dubai Marina",
  channel: null,
  campaign: null,
  followUpAt: "2026-12-09T08:00:00.000Z",
  createdAt: "2026-12-08T06:00:00.000Z",
  archived: false,
};

describe("LeadRow", () => {
  it("reads as one button with the facts an agent needs", async () => {
    const onPress = jest.fn();
    await render(<LeadRow lead={lead} onPress={onPress} now={now} />);
    const row = screen.getByRole("button", {
      name: "Omar Haddad, Qualified, urgent priority, follow-up overdue, Apartment · Dubai Marina, assigned to Aisha Rahman",
    });
    expect(screen.getByText("Yesterday")).toBeOnTheScreen();
    expect(screen.getByText("Overdue")).toBeOnTheScreen();
    await fireEvent.press(row);
    expect(onPress).toHaveBeenCalledWith(lead.id);
  });

  it("stays quiet about normal priority and archived follow-ups", async () => {
    await render(<LeadRow lead={{ ...lead, priority: "NORMAL", archived: true, assignee: null, interest: null }} onPress={jest.fn()} now={now} />);
    expect(screen.queryByText("Normal")).toBeNull();
    expect(screen.queryByText("Overdue")).toBeNull();
    expect(screen.getByText("Unassigned")).toBeOnTheScreen();
    expect(screen.getByText("+971501234567")).toBeOnTheScreen();
  });
});

describe("FilterChip", () => {
  it("is a toggle that reports whether it is on", async () => {
    const onPress = jest.fn();
    await render(<FilterChip label="Mine" selected onPress={onPress} />);
    const chip = screen.getByRole("togglebutton", { name: "Mine" });
    expect(chip).toHaveProp("accessibilityState", { checked: true, disabled: false });
    await fireEvent.press(chip);
    expect(onPress).toHaveBeenCalled();
  });
});

describe("Toast", () => {
  function Trigger() {
    const toast = useToast();
    return <Pressable accessibilityRole="button" onPress={() => toast("Moved to Qualified")}><Text>Move</Text></Pressable>;
  }

  it("shows a confirmation, then hides it on its own", async () => {
    jest.useFakeTimers();
    const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
    await render(<SafeAreaProvider initialMetrics={metrics}><ToastProvider><Trigger /></ToastProvider></SafeAreaProvider>);
    await fireEvent.press(screen.getByRole("button", { name: "Move" }));
    expect(screen.getByRole("alert", { name: "Moved to Qualified" })).toBeOnTheScreen();
    await act(async () => { jest.advanceTimersByTime(TOAST_DURATION_MS + 50); });
    expect(screen.queryByRole("alert")).toBeNull();
    jest.useRealTimers();
  });
});

describe("OptionField", () => {
  it("shows the choice, and picks another from the list", async () => {
    const onChange = jest.fn();
    const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
    await render(
      <SafeAreaProvider initialMetrics={metrics}>
        <OptionField label="Assigned agent" value="" emptyLabel="Unassigned" options={[{ value: "m1", label: "Aisha Rahman" }]} onChange={onChange} />
      </SafeAreaProvider>,
    );
    await fireEvent.press(screen.getByRole("button", { name: "Assigned agent: Unassigned" }));
    await fireEvent.press(screen.getByRole("radio", { name: "Aisha Rahman" }));
    expect(onChange).toHaveBeenCalledWith("m1");
  });
});

describe("FollowUpRow", () => {
  const followUp = { id: "f1", title: "Call back", dueAt: "2020-01-01T06:00:00.000Z", status: "PENDING" as const, completedAt: null, assignee: "Aisha Rahman" };

  it("completes a pending follow-up with one tap, and says it is overdue", async () => {
    const onComplete = jest.fn();
    await render(<FollowUpRow followUp={followUp} onComplete={onComplete} />);
    expect(screen.getByText("Overdue")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Complete follow-up: Call back" }));
    expect(onComplete).toHaveBeenCalled();
  });

  it("keeps completed follow-ups for the record, without a button", async () => {
    await render(<FollowUpRow followUp={{ ...followUp, status: "COMPLETED", completedAt: "2020-01-01T07:00:00.000Z" }} onComplete={jest.fn()} />);
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByText("Completed")).toBeOnTheScreen();
  });

  it("is busy while the completion is being saved", async () => {
    await render(<FollowUpRow followUp={followUp} onComplete={jest.fn()} completing />);
    expect(screen.getByRole("button", { name: "Complete follow-up: Call back" })).toBeBusy();
  });
});

describe("StatTile", () => {
  it("is a button with its number when it opens a list", async () => {
    const onPress = jest.fn();
    await render(<StatTile label="Overdue follow-ups" icon="clock" tone="rose" value={3} onPress={onPress} />);
    await fireEvent.press(screen.getByRole("button", { name: "Overdue follow-ups, 3" }));
    expect(onPress).toHaveBeenCalled();
  });

  it("stays plain text when it does nothing", async () => {
    await render(<StatTile label="Unread conversations" icon="chat" tone="blue" value={null} />);
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByLabelText("Unread conversations, unavailable")).toBeOnTheScreen();
  });
});
