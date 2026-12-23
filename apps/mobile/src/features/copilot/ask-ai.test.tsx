import { fireEvent, render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import type { CopilotItem } from "@/api/copilot";
import AskAiScreen from "@/app/(app)/(tabs)/ask-ai/index";

import { AskAiView } from "./ask-ai-view";
import { askOpening, askQuestions, askSubject } from "./ask-subject";
import { allowanceLine } from "./ask-ai-model";

const mockSend = jest.fn();
const mockStop = jest.fn();
const mockReset = jest.fn();
const mockPush = jest.fn();
const mockVoiceStart = jest.fn();
let mockStatus: unknown;
let mockBusy = false;
let mockItems: CopilotItem[] = [];

jest.mock("@/auth/session", () => ({}));
jest.mock("@/components/ui/toast", () => ({ useToast: () => jest.fn() }));
jest.mock("expo-router", () => ({
  router: { push: (...args: unknown[]) => mockPush(...args), navigate: jest.fn() },
  Stack: { Screen: () => null },
  useLocalSearchParams: () => ({}),
  useFocusEffect: () => undefined,
}));
jest.mock("@/features/company/active-company", () => ({ useActiveCompany: () => ({ company: { id: "c1", name: "Demo Realty", role: "AGENT" } }) }));
jest.mock("@tanstack/react-query", () => ({ ...jest.requireActual("@tanstack/react-query"), useQueryClient: () => ({ invalidateQueries: jest.fn() }) }));
jest.mock("@/api/copilot", () => ({
  ...jest.requireActual("@/api/copilot"),
  useCopilotStatus: () => ({ data: mockStatus, isError: false, refetch: jest.fn() }),
  useCopilotConversation: () => ({ data: undefined, isPending: false }),
  useCopilotChat: () => ({ items: mockItems, conversationId: null, busy: mockBusy, send: mockSend, stop: mockStop, load: jest.fn(), reset: mockReset }),
  useCopilotConversationLoader: () => jest.fn(),
}));
jest.mock("@/features/voice/use-voice-mode", () => ({
  useVoiceMode: () => ({ state: "idle", caption: "", notice: null, cards: [], muted: false, getLevel: () => 0, start: mockVoiceStart, tap: jest.fn(), toggleMute: jest.fn(), end: jest.fn() }),
}));
jest.mock("@/features/voice/voice-overlay", () => ({ VoiceOverlay: () => null }));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const renderAskAi = () => render(<SafeAreaProvider initialMetrics={metrics}><AskAiScreen /></SafeAreaProvider>);
const enabled = (voice = false) => ({ enabled: true, maxInputChars: 4000, usage: { user: { used: 58, limit: 300 } }, voice: { enabled: voice } });

describe("Ask AI", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockStatus = enabled();
    mockBusy = false;
    mockItems = [];
  });

  it("words the allowance as the design does", () => {
    expect(allowanceLine("Demo Realty", { used: 58, limit: 300 })).toBe("Read-only answers from Demo Realty's CRM · 58 of 300 this month");
    expect(allowanceLine("Demo Realty", null)).toBe("Read-only answers from Demo Realty's CRM");
  });

  it("asks a suggested question, or a typed one", async () => {
    await renderAskAi();
    expect(screen.getByText("Read-only answers from Demo Realty's CRM · 58 of 300 this month")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Summarize today's lead follow-ups" }));
    expect(mockSend).toHaveBeenLastCalledWith("Summarize today's lead follow-ups");
    await fireEvent.changeText(screen.getByLabelText("Ask EstateOS AI"), "Who is overdue?");
    await fireEvent.press(screen.getByRole("button", { name: "Send" }));
    expect(mockSend).toHaveBeenLastCalledWith("Who is overdue?");
  });

  it("shows the conversation, and stops a streaming answer", async () => {
    mockBusy = true;
    mockItems = [
      { key: "q", role: "user", text: "Which properties match Huda Al Kaabi?", cards: [], tools: [], status: "done", error: null },
      { key: "a", role: "assistant", text: "", cards: [], tools: [{ id: "t", label: "Searching listings", state: "running" }], status: "streaming", error: null },
    ];
    await renderAskAi();
    expect(screen.getByText("Which properties match Huda Al Kaabi?")).toBeOnTheScreen();
    expect(screen.getByText("Searching listings")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Summarize today's lead follow-ups" })).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Stop the answer" }));
    expect(mockStop).toHaveBeenCalled();
  });

  it("welcomes an empty chat, opens History, and starts a new chat from the header", async () => {
    await renderAskAi();
    expect(screen.getByText("How can I help today?")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "History" }));
    expect(mockPush).toHaveBeenCalledWith("/copilot-history");
    mockItems = [{ key: "q", role: "user", text: "Who is overdue?", cards: [], tools: [], status: "done", error: null }];
    await renderAskAi();
    expect(screen.queryByText("How can I help today?")).toBeNull();
    await fireEvent.press(screen.getAllByRole("button", { name: "New chat" }).at(-1)!);
    expect(mockReset).toHaveBeenCalled();
  });

  it("offers voice only when the server has it set up", async () => {
    await renderAskAi();
    expect(screen.queryByRole("button", { name: "Dictate" })).toBeNull();
    mockStatus = enabled(true);
    await renderAskAi();
    await fireEvent.press(screen.getAllByRole("button", { name: "Dictate" }).at(-1)!);
    expect(mockVoiceStart).toHaveBeenCalled();
  });

  it("says when Ask AI is off", async () => {
    mockStatus = { enabled: false, message: "AI is not turned on for this company." };
    await renderAskAi();
    expect(screen.getByText("Ask AI is off")).toBeOnTheScreen();
    expect(screen.getByText("AI is not turned on for this company.")).toBeOnTheScreen();
  });
});

describe("Ask AI about a record", () => {
  const subject = askSubject("lead", "  Huda   Al Kaabi ")!;
  const onBack = jest.fn();
  beforeEach(() => { jest.clearAllMocks(); mockStatus = enabled(); mockBusy = false; mockItems = []; });
  const show = () => render(<SafeAreaProvider initialMetrics={metrics}><AskAiView subject={subject} onBack={onBack} /></SafeAreaProvider>);

  it("accepts only known subjects, and names the record in every question", () => {
    expect(subject).toEqual({ kind: "lead", name: "Huda Al Kaabi" });
    expect(askSubject("invoice", "X")).toBeNull();
    expect(askSubject("lead", " ")).toBeNull();
    expect(askSubject("pipeline", undefined)).toEqual({ kind: "pipeline", name: "your pipeline" });
    for (const kind of ["lead", "property", "contact", "project"] as const) {
      for (const question of askQuestions({ kind, name: "DEMO-1" })) expect(question).toContain("DEMO-1");
      expect(askOpening({ kind, name: "DEMO-1" })).toContain("DEMO-1");
    }
  });

  it("is ready to ask but sends nothing by itself, nor the opening alone", async () => {
    await show();
    expect(screen.getByText("About Huda Al Kaabi")).toBeOnTheScreen();
    expect(screen.getByLabelText("Ask EstateOS AI").props.value).toBe("About lead Huda Al Kaabi: ");
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
    await fireEvent.press(screen.getByRole("button", { name: "Send" }));
    expect(mockSend).not.toHaveBeenCalled();
    await fireEvent.changeText(screen.getByLabelText("Ask EstateOS AI"), "About lead Huda Al Kaabi: what is her budget?");
    await fireEvent.press(screen.getByRole("button", { name: "Send" }));
    expect(mockSend).toHaveBeenCalledWith("About lead Huda Al Kaabi: what is her budget?");
  });

  it("asks a ready question on a tap, and goes back to the record", async () => {
    await show();
    await fireEvent.press(screen.getByRole("button", { name: "Which properties match lead Huda Al Kaabi?" }));
    expect(mockSend).toHaveBeenCalledWith("Which properties match lead Huda Al Kaabi?");
    await fireEvent.press(screen.getByRole("button", { name: "Back" }));
    expect(onBack).toHaveBeenCalled();
  });
});
