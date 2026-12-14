import { fireEvent, render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { applyEvent, itemsFromHistory, type CopilotItem } from "@/api/copilot";
import CopilotScreen from "@/app/(app)/copilot";
import { ToastProvider } from "@/design/toast";

import { ChatItem } from "./chat-item";
import { MarkdownView } from "./markdown-view";

jest.mock("@/auth/session", () => ({}));

const mockNavigate = jest.fn();
const mockSend = jest.fn();
const mockStop = jest.fn();
let mockStatus: unknown;
let mockBusy = false;
let mockItems: CopilotItem[] = [];
const mockVoiceStart = jest.fn();
const mockVoiceEnd = jest.fn();
const mockVoiceTap = jest.fn();
const mockToggleMute = jest.fn();
let mockVoiceState = "idle";
let mockMuted = false;

jest.mock("expo-router", () => ({
  useIsFocused: () => true,
  router: { navigate: (...args: unknown[]) => mockNavigate(...args), push: jest.fn() },
  Stack: { Screen: () => null },
  useLocalSearchParams: () => ({}),
}));
jest.mock("@/features/company/active-company", () => ({ useActiveCompany: () => ({ company: { id: "c1", name: "ProPixel", role: "AGENT" } }) }));
jest.mock("@/api/copilot", () => ({
  ...jest.requireActual("@/api/copilot"),
  useCopilotStatus: () => ({ data: mockStatus, isPending: false, isError: false }),
  useCopilotConversation: () => ({ data: undefined, isPending: false }),
  useCopilotChat: () => ({ items: mockItems, conversationId: null, busy: mockBusy, send: mockSend, stop: mockStop, load: jest.fn(), reset: jest.fn() }),
  useCopilotConversationLoader: () => jest.fn(),
}));
jest.mock("@tanstack/react-query", () => ({ ...jest.requireActual("@tanstack/react-query"), useQueryClient: () => ({ invalidateQueries: jest.fn() }) }));
jest.mock("@/features/voice/use-voice-mode", () => ({
  useVoiceMode: () => ({
    state: mockVoiceState, caption: mockVoiceState === "listening" ? "Show my overdue follow-ups" : "", notice: null, cards: [], muted: mockMuted,
    getLevel: () => 0.4, start: mockVoiceStart, tap: mockVoiceTap, toggleMute: mockToggleMute, end: mockVoiceEnd,
  }),
}));

const lead = "33333333-3333-4333-8333-333333333333";
const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const answer = (overrides: Partial<CopilotItem>): CopilotItem => ({ key: "a", role: "assistant", text: "", cards: [], tools: [], status: "streaming", error: null, ...overrides });

describe("Copilot answers", () => {
  it("grow from the stream: text, tool progress (updated in place), cards, then done", () => {
    let item = answer({});
    item = applyEvent(item, { type: "tool", id: "t1", label: "Searching leads", state: "running" });
    item = applyEvent(item, { type: "text", text: "You have " });
    item = applyEvent(item, { type: "text", text: "**3** overdue leads." });
    item = applyEvent(item, { type: "tool", id: "t1", label: "Searching leads", state: "done" });
    item = applyEvent(item, { type: "cards", cards: [{ kind: "lead", id: lead, title: "Omar Haddad", subtitle: "Qualified", price: null, link: `/leads/${lead}`, fields: {} }] });
    item = applyEvent(item, { type: "done", conversationId: "c1", title: "Overdue", saved: true, usage: { inputTokens: 1, outputTokens: 1 } });
    expect(item.text).toBe("You have **3** overdue leads.");
    expect(item.tools).toEqual([{ id: "t1", label: "Searching leads", state: "done" }]);
    expect(item.cards).toHaveLength(1);
    expect(item.status).toBe("done");
  });

  it("fail with the server's reason and whether a retry can help", () => {
    const item = applyEvent(answer({ text: "Partial" }), { type: "error", code: "AI_RATE_LIMITED", message: "Too many questions. Wait a minute.", retryable: true, partialTextShown: true });
    expect(item).toMatchObject({ status: "failed", error: { message: "Too many questions. Wait a minute.", retryable: true } });
  });

  it("load from history as finished turns", () => {
    const items = itemsFromHistory({ conversation: { id: "c1", title: "Leads" }, messages: [
      { id: "m1", role: "USER", content: "Any new leads?", cards: [], createdAt: "2026-12-11T06:00:00.000Z" },
      { id: "m2", role: "ASSISTANT", content: "Two today.", cards: [], createdAt: "2026-12-11T06:00:05.000Z" },
    ] });
    expect(items.map(item => [item.role, item.status])).toEqual([["user", "done"], ["assistant", "done"]]);
  });

  it("show progress, open lead cards in the app, and say what was not saved", async () => {
    const onRetry = jest.fn();
    await render(<ChatItem onRetry={onRetry} item={answer({
      text: "Here is **Omar**.", status: "failed", error: { message: "The connection dropped.", retryable: true },
      tools: [{ id: "t1", label: "Searching leads", state: "done" }],
      cards: [{ kind: "lead", id: lead, title: "Omar Haddad", subtitle: "Qualified", price: "AED 2,000,000", link: `/leads/${lead}`, fields: {} },
        { kind: "property", id: "p1", title: "EST-1042", subtitle: null, price: null, link: `/properties/${lead}`, fields: {} }],
    })} />);
    expect(screen.getByText("Searching leads")).toBeOnTheScreen();
    expect(screen.getByText("The connection dropped. What is shown above was not saved.")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Omar Haddad, Qualified, AED 2,000,000" }));
    expect(mockNavigate).toHaveBeenCalledWith({ pathname: "/leads/[leadId]", params: { leadId: lead } });
    expect(screen.getByText("On the web")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalled();
  });
});

describe("MarkdownView", () => {
  it("renders the web's safe subset, with lead links opening in the app and unsafe links as text", async () => {
    await render(<MarkdownView source={`## Today\n- [Omar](/leads/${lead})\n- [bad](javascript:void0)\n\nAll **done**.`} />);
    expect(screen.getByRole("header")).toHaveTextContent("Today");
    await fireEvent.press(screen.getByRole("link"));
    expect(mockNavigate).toHaveBeenLastCalledWith({ pathname: "/leads/[leadId]", params: { leadId: lead } });
    expect(screen.queryAllByRole("link")).toHaveLength(1);
    expect(screen.getByText("bad")).toBeOnTheScreen();
  });
});

describe("Copilot screen", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockBusy = false;
    mockItems = [];
    mockVoiceState = "idle";
    mockMuted = false;
  });

  it("welcomes with starter questions and the month's allowance", async () => {
    mockStatus = { enabled: true, maxInputChars: 4000, usage: { user: { used: 12, limit: 300 }, organization: { used: 40, limit: 2000 } } };
    await render(<SafeAreaProvider initialMetrics={metrics}><ToastProvider><CopilotScreen /></ToastProvider></SafeAreaProvider>);
    expect(screen.getByText("288 questions left for you this month.")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("togglebutton", { name: "Summarize today's lead follow-ups" }));
    expect(mockSend).toHaveBeenCalledWith("Summarize today's lead follow-ups");
  });

  it("asks, and becomes a stop button while an answer streams", async () => {
    mockStatus = { enabled: true, maxInputChars: 4000 };
    mockBusy = true;
    mockItems = [answer({ key: "q", role: "user", text: "Hi", status: "done" }), answer({ text: "Hel" })];
    await render(<SafeAreaProvider initialMetrics={metrics}><ToastProvider><CopilotScreen /></ToastProvider></SafeAreaProvider>);
    await fireEvent.press(screen.getByRole("button", { name: "Stop the answer" }));
    expect(mockStop).toHaveBeenCalled();
  });

  it("explains when the Copilot is off", async () => {
    mockStatus = { enabled: false, message: "The AI Copilot is turned off for this EstateOS environment." };
    await render(<SafeAreaProvider initialMetrics={metrics}><ToastProvider><CopilotScreen /></ToastProvider></SafeAreaProvider>);
    expect(screen.getByText("The AI Copilot is turned off for this EstateOS environment.")).toBeOnTheScreen();
  });

  it("keeps a send button when voice mode is not set up on the server", async () => {
    mockStatus = { enabled: true, maxInputChars: 4000, voice: { enabled: false } };
    await render(<SafeAreaProvider initialMetrics={metrics}><ToastProvider><CopilotScreen /></ToastProvider></SafeAreaProvider>);
    expect(screen.queryByRole("button", { name: "Talk to the Copilot" })).toBeNull();
    expect(screen.getByRole("button", { name: "Ask" })).toBeDisabled();
  });

  it("offers voice when the message box is empty, and opens voice mode", async () => {
    mockStatus = { enabled: true, maxInputChars: 4000, voice: { enabled: true } };
    await render(<SafeAreaProvider initialMetrics={metrics}><ToastProvider><CopilotScreen /></ToastProvider></SafeAreaProvider>);
    await fireEvent.press(screen.getByRole("button", { name: "Talk to the Copilot" }));
    expect(mockVoiceStart).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Copilot voice")).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: "Start voice mode" }));
    expect(mockVoiceStart).toHaveBeenCalledTimes(2);
    await fireEvent.press(screen.getAllByRole("button", { name: "End voice mode" })[0]!);
    expect(mockVoiceEnd).toHaveBeenCalled();
    expect(screen.queryByText("Copilot voice")).toBeNull();
  });

  it("shows what voice mode heard, and the orb and mute control it", async () => {
    mockStatus = { enabled: true, maxInputChars: 4000, voice: { enabled: true } };
    await render(<SafeAreaProvider initialMetrics={metrics}><ToastProvider><CopilotScreen /></ToastProvider></SafeAreaProvider>);
    mockVoiceState = "listening";
    await fireEvent.press(screen.getByRole("button", { name: "Talk to the Copilot" }));
    expect(screen.getByText("Listening")).toBeOnTheScreen();
    expect(screen.getByText("Show my overdue follow-ups")).toBeOnTheScreen();
    expect(screen.getByText("Tap the orb when you have finished.")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Finish the question" }));
    expect(mockVoiceTap).toHaveBeenCalled();
    await fireEvent.press(screen.getByRole("togglebutton", { name: "Mute the microphone" }));
    expect(mockToggleMute).toHaveBeenCalled();
  });
});
