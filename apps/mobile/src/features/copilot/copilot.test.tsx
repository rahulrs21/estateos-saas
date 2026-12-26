import { fireEvent, render, screen } from "@testing-library/react-native";

import { applyEvent, itemsFromHistory, type CopilotItem } from "@/api/copilot";

import { AskAiItem } from "./ask-ai-items";
import { MarkdownView } from "./markdown-view";

jest.mock("@/auth/session", () => ({}));

const mockNavigate = jest.fn();
const mockPush = jest.fn();
jest.mock("expo-router", () => ({
  useIsFocused: () => true,
  router: { navigate: (...args: unknown[]) => mockNavigate(...args), push: (...args: unknown[]) => mockPush(...args) },
}));

const mockProperty = jest.fn((_company: string, _id: string): { data?: unknown } => ({ data: undefined }));
const mockFile = jest.fn((path: string | null) => ({ data: path ? { uri: `https://estateos.test${path}` } : undefined }));
jest.mock("@/features/company/active-company", () => ({ useActiveCompany: () => ({ company: { id: "c1", name: "Demo Realty", role: "OWNER" } }) }));
jest.mock("@/api/inbox", () => ({ useFileSource: (path: string | null) => mockFile(path) }));
jest.mock("@/api/inventory", () => ({ inventoryMediaPath: (id: string) => `/media/${id}`, useProperty: (company: string, id: string) => mockProperty(company, id) }));

const lead = "33333333-3333-4333-8333-333333333333";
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

  it("show the photo of a property and of a listing's property; others have none", async () => {
    const home = "44444444-4444-4444-8444-444444444444", flat = "55555555-5555-4555-8555-555555555555";
    mockProperty.mockImplementation((_company, id) => ({ data: { property: { photoIds: [`cover-${id}`, "second"] } } }));
    const card = { subtitle: null, price: null, fields: {} };
    await render(<AskAiItem item={answer({ status: "done", cards: [
      { ...card, kind: "property", id: home, title: "EST-1", link: `/properties/${home}` },
      { ...card, kind: "listing", id: lead, title: "Marina Gate", link: `/listings/${lead}`, propertyId: flat },
      { ...card, kind: "project", id: lead, title: "Creek Vista", link: `/projects/${lead}` },
    ] })} />);
    expect(mockFile.mock.calls.map(([path]) => path)).toEqual([`/media/cover-${home}`, `/media/cover-${flat}`]);
    expect(screen.queryByText("Photo", { includeHiddenElements: true })).toBeNull();
    // An answer saved before listings named their property keeps the grey slot, and asks for nothing.
    mockProperty.mockClear();
    await render(<AskAiItem item={answer({ status: "done", cards: [{ ...card, kind: "listing", id: lead, title: "Marina Gate", link: `/listings/${lead}` }] })} />);
    expect(mockProperty).not.toHaveBeenCalled();
    expect(screen.getByText("Photo", { includeHiddenElements: true })).toBeTruthy();
  });

  it("show progress, open lead and property cards in the app, and say what was not saved", async () => {
    const onRetry = jest.fn();
    await render(<AskAiItem onRetry={onRetry} item={answer({
      text: "Here is **Omar**.", status: "failed", error: { message: "The connection dropped.", retryable: true },
      tools: [{ id: "t1", label: "Searching leads", state: "done" }],
      cards: [{ kind: "lead", id: lead, title: "Omar Haddad", subtitle: "Qualified", price: "AED 2,000,000", link: `/leads/${lead}`, fields: {} },
        { kind: "property", id: "p1", title: "EST-1042", subtitle: null, price: null, link: `/properties/${lead}`, fields: {} }],
    })} />);
    expect(screen.getByText("Searching leads")).toBeOnTheScreen();
    expect(screen.getByText("The connection dropped. What is shown above was not saved.")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Omar Haddad, Qualified" }));
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/lead/[leadId]", params: { leadId: lead } });
    await fireEvent.press(screen.getByRole("button", { name: "EST-1042" }));
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/property/[propertyId]", params: { propertyId: lead } });
    await fireEvent.press(screen.getByRole("button", { name: "Try Again" }));
    expect(onRetry).toHaveBeenCalled();
  });
});

describe("MarkdownView", () => {
  it("renders the web's safe subset, with lead links opening in the app and unsafe links as text", async () => {
    await render(<MarkdownView source={`## Today\n- [Omar](/leads/${lead})\n- [bad](javascript:void0)\n\nAll **done**.`} />);
    expect(screen.getByRole("header")).toHaveTextContent("Today");
    await fireEvent.press(screen.getByRole("link"));
    expect(mockNavigate).toHaveBeenLastCalledWith({ pathname: "/lead/[leadId]", params: { leadId: lead } });
    expect(screen.queryAllByRole("link")).toHaveLength(1);
    expect(screen.getByText("bad")).toBeOnTheScreen();
  });
});
