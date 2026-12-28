import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Share } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { readContentStream } from "@/api/ai-content";
import { ApiError } from "@/api/client";
import ContentDraftsScreen from "@/app/(app)/ai-content";
import NewContentScreen from "@/app/(app)/ai-content-new";
import DraftScreen from "@/app/(app)/ai-draft/[draftId]";
import EditDraftScreen from "@/app/(app)/ai-draft-edit";
import RewriteDraftScreen from "@/app/(app)/ai-draft-rewrite";
import DraftVersionScreen from "@/app/(app)/ai-draft-version";

const draftId = "aaaaaaaa-1111-4111-8111-111111111111";
const leadId = "33333333-3333-4333-8333-333333333333";
const companyId = "11111111-1111-4111-8111-111111111111";

const mockRequest = jest.fn();
const mockStream = jest.fn();
const mockRouter = { push: jest.fn(), back: jest.fn(), replace: jest.fn() };
const mockToast = jest.fn();
const mockAsk = jest.fn();
const mockShow = jest.fn();
let mockParams: Record<string, string> = {};
let mockRole = "OWNER";

jest.mock("@/auth/session", () => ({ useSession: () => ({ api: mockApi }) }));
const mockApi = { request: (...args: unknown[]) => mockRequest(...args), stream: (...args: unknown[]) => mockStream(...args) };
jest.mock("@/components/ui/toast", () => ({ useToast: () => mockToast }));
jest.mock("@/components/ui/action-sheet", () => ({ useActionSheet: () => ({ show: mockShow, sheet: null }) }));
jest.mock("@/lib/ask", () => ({ ask: (...args: unknown[]) => mockAsk(...args) }));
jest.mock("@/lib/use-debounced", () => ({ useDebounced: (value: unknown) => value }));
jest.mock("@/lib/use-discard-guard", () => ({ useDiscardGuard: (dirty: boolean) => ({ guarding: dirty, leave: jest.fn() }) }));
jest.mock("@shopify/flash-list", () => ({ FlashList: jest.requireActual("react-native").FlatList }));
jest.mock("expo-keep-awake", () => ({ activateKeepAwakeAsync: async () => undefined, deactivateKeepAwake: async () => undefined }));
jest.mock("expo-router", () => ({
  router: { push: (...a: unknown[]) => mockRouter.push(...a), back: () => mockRouter.back(), replace: (...a: unknown[]) => mockRouter.replace(...a) },
  Stack: { Screen: () => null },
  useLocalSearchParams: () => mockParams,
  useFocusEffect: () => undefined,
}));
jest.mock("@/features/company/active-company", () => ({ useActiveCompany: () => ({ company: { id: "11111111-1111-4111-8111-111111111111", name: "Demo Realty", role: mockRole } }) }));

const summary = (extra = {}) => ({
  id: draftId, title: "Follow-up for Layla", contentType: "WHATSAPP_MESSAGE", purpose: "ENQUIRY_FOLLOW_UP", language: "EN", status: "DRAFT",
  versionCount: 2, revision: 3, updatedAt: "2026-12-28T06:00:00Z", createdBy: "Olivia", isMine: true, ...extra,
});
const texts = { shortVersion: "Hello Layla", professionalVersion: "Dear Layla", friendlyVersion: "" };
const detail = (extra = {}) => ({
  draft: {
    ...summary(), tone: "FRIENDLY", audience: "BUYERS", settings: { length: "SHORT" }, contentData: { schemaVersion: 1, content: { en: texts } },
    validation: {
      generatedAt: "2026-12-28T06:00:00Z", factsReadAt: "2026-12-28T05:59:00Z", sources: [{ kind: "lead", id: leadId, reference: "Layla", updatedAt: null }],
      warnings: [{ code: "UNVERIFIED_NUMBER", locale: "en", field: null, text: "120", message: "Not in the facts." }], missingInformation: [], claimsToReview: [], editedAfterGeneration: false,
    },
    canApprove: true, ...extra,
  },
  versions: [{ id: "bbbbbbbb-1111-4111-8111-111111111111", versionNumber: 1, kind: "GENERATED", title: "First try", createdAt: "2026-12-28T06:00:00Z", createdBy: "Olivia" }],
});
const status = { enabled: true, hasInventoryAccess: true, maxInstructionsChars: 900, usage: { user: { used: 4, limit: 200 }, organization: { used: 9, limit: 1000 } } };

/** Answers by address, through the screen's own schema, as the real client does. */
let answers: Record<string, unknown> = {};
beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  mockRole = "OWNER";
  answers = {
    "/status": status, "/templates": { templates: [], canEdit: true }, "/sources": { options: [{ id: leadId, label: "Layla Haddad", detail: "New" }] },
    "/versions/1": { version: { versionNumber: 1, kind: "GENERATED", title: "First try", createdAt: "2026-12-28T06:00:00Z", contentData: { content: { en: { shortVersion: "The first hello" } } } } },
    "/drafts?": { drafts: [summary()], total: 1, hasNext: false, canViewCompany: true }, "/drafts/": detail(),
  };
  mockRequest.mockImplementation(async (path: string, options: { schema: { parse: (value: unknown) => unknown } }) => {
    const match = ["/content/status", "/templates", "/sources", "/versions/1", "/drafts?", "/drafts/"].find(part => path.includes(part));
    const answer = answers[match === "/content/status" ? "/status" : match ?? ""];
    if (answer instanceof Error) throw answer;
    return options.schema.parse(answer);
  });
});

/** Lets the answers arrive and the screen show them. */
const settle = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 20)); });

const clients: QueryClient[] = [];
afterEach(() => { clients.splice(0).forEach(client => client.clear()); });
const show = async (node: React.ReactElement) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } } });
  clients.push(client);
  await render(
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}>
      <QueryClientProvider client={client}>{node}</QueryClientProvider>
    </SafeAreaProvider>,
  );
  await settle();
};
const press = async (target: Parameters<typeof fireEvent.press>[0]) => { await act(async () => { fireEvent.press(target); }); await settle(); };
const type = async (label: string | RegExp, value: string) => { await act(async () => { fireEvent.changeText(screen.getByLabelText(label), value); }); };
const streamOf = (...lines: object[]) => {
  const chunks = lines.map(line => new TextEncoder().encode(`${JSON.stringify(line)}\n`));
  return { getReader: () => ({ read: async () => { const value = chunks.shift(); return value ? { done: false, value } : { done: true, value: undefined }; } }) } as unknown as ReadableStream<Uint8Array>;
};
const done = { type: "done", draftId, versionNumber: 1, mode: "GENERATE", warnings: 0 };
const sent = (method: string) => mockRequest.mock.calls.filter(([, options]) => options.method === method).map(([path, options]) => [path, options.body, options.organizationId]);

test("the stream gives the saved draft, and says so when it was cut off or refused", async () => {
  await expect(readContentStream(streamOf({ type: "start", requestId: "r" }, done), jest.fn())).resolves.toBe(draftId);
  await expect(readContentStream(streamOf({ type: "stage", stage: "writing" }), jest.fn())).rejects.toMatchObject({ code: "STREAM_INTERRUPTED" });
  await expect(readContentStream(streamOf({ type: "error", code: "AI_QUOTA", message: "Used up", retryable: false }), jest.fn())).rejects.toMatchObject({ message: "Used up" });
});

test("the list shows the member's drafts, and the whole company's only to who may see them", async () => {
  await show(<ContentDraftsScreen />);
  await press(screen.getByLabelText(/^Follow-up for Layla, WhatsApp draft · Follow-up after enquiry/));
  expect(mockRouter.push).toHaveBeenCalledWith({ pathname: "/ai-draft/[draftId]", params: { draftId } });
  await press(screen.getByLabelText("Whole Company"));
  expect(mockRequest.mock.calls.some(([path]) => path.includes("scope=COMPANY"))).toBe(true);
});

test("an agent is not offered the whole company's drafts", async () => {
  answers["/drafts?"] = { drafts: [], total: 0, hasNext: false, canViewCompany: false };
  await show(<ContentDraftsScreen />);
  expect(screen.queryByLabelText("Whole Company")).toBeNull();
  await press(screen.getByText("Write with AI"));
  expect(mockRouter.push).toHaveBeenCalledWith("/ai-content-new");
});

test("with AI off the drafts stay, and nothing new can be written", async () => {
  answers["/status"] = { enabled: false, code: "AI_DISABLED", message: "AI features are turned off.", hasInventoryAccess: true };
  await show(<ContentDraftsScreen />);
  expect(screen.getByText("AI features are turned off. Saved drafts stay available.")).toBeTruthy();
  expect(screen.queryByLabelText("Write a new draft")).toBeNull();
  expect(screen.getByText("Follow-up for Layla")).toBeTruthy();
});

test("opened on a lead, it writes only after the tap, and opens the saved draft", async () => {
  mockParams = { type: "WHATSAPP_MESSAGE", purpose: "ENQUIRY_FOLLOW_UP", kind: "lead", id: leadId };
  mockStream.mockResolvedValue(streamOf({ type: "stage", stage: "writing" }, done));
  await show(<NewContentScreen />);
  expect(screen.getByText("Lead: Layla Haddad")).toBeTruthy();
  expect(mockStream).not.toHaveBeenCalled();
  await type("Style instructions (optional)", " keep it short ");
  await press(screen.getByText("Write Draft"));
  await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith({ pathname: "/ai-draft/[draftId]", params: { draftId } }));
  const [path, options] = mockStream.mock.calls[0]!;
  expect(path).toBe("/api/ai/content/generate");
  expect(options.organizationId).toBe(companyId);
  expect(options.body).toEqual({
    contentType: "WHATSAPP_MESSAGE", purpose: "ENQUIRY_FOLLOW_UP", language: "EN", tone: "PROFESSIONAL", audience: "GENERAL", length: "STANDARD",
    useLeadFirstName: true, leadId, customInstructions: "keep it short",
  });
});

test("without a record it says what is missing and sends nothing", async () => {
  await show(<NewContentScreen />);
  await press(screen.getByText("Write Draft"));
  expect(screen.getByText("Choose a listing or property for listing description.")).toBeTruthy();
  expect(mockStream).not.toHaveBeenCalled();
});

test("a record the member may not use is not chosen, and the form still works", async () => {
  mockParams = { type: "WHATSAPP_MESSAGE", purpose: "ENQUIRY_FOLLOW_UP", kind: "lead", id: leadId };
  answers["/sources"] = new ApiError(404, "SOURCE_UNAVAILABLE", "Unavailable");
  await show(<NewContentScreen />);
  expect(screen.getByText("The record you came from is unavailable, so it was not chosen.")).toBeTruthy();
});

test("a manager is offered messages and emails only", async () => {
  mockRole = "MANAGER";
  answers["/status"] = { ...status, hasInventoryAccess: false };
  await show(<NewContentScreen />);
  expect(screen.getByLabelText("WhatsApp draft")).toBeTruthy();
  expect(screen.getByLabelText("Email draft")).toBeTruthy();
  expect(screen.queryByLabelText("Property description")).toBeNull();
  expect(screen.queryByLabelText("Property")).toBeNull();
});

test("Stop ends the request, keeps the form and says nothing was saved", async () => {
  mockParams = { type: "WHATSAPP_MESSAGE", purpose: "ENQUIRY_FOLLOW_UP", kind: "lead", id: leadId };
  mockStream.mockImplementation((_path: string, { signal }: { signal: AbortSignal }) => new Promise((_resolve, reject) => signal.addEventListener("abort", () => reject(new ApiError(0, "CANCELLED", "Cancelled")))));
  await show(<NewContentScreen />);
  await press(screen.getByText("Write Draft"));
  expect(screen.getByText("Checking the records you chose")).toBeTruthy();
  expect(screen.queryByText("Write Draft")).toBeNull();
  await press(screen.getByText("Stop"));
  await waitFor(() => expect(screen.getByText("You stopped this draft. Nothing was saved.")).toBeTruthy());
  expect(screen.getByText("Lead: Layla Haddad")).toBeTruthy();
  expect(mockRouter.replace).not.toHaveBeenCalled();
});

test("the server's refusal is shown in its own words", async () => {
  mockParams = { type: "WHATSAPP_MESSAGE", purpose: "ENQUIRY_FOLLOW_UP", kind: "lead", id: leadId };
  mockStream.mockRejectedValue(new ApiError(429, "AI_QUOTA_EXCEEDED", "You have used this month's AI requests."));
  await show(<NewContentScreen />);
  await press(screen.getByText("Write Draft"));
  await waitFor(() => expect(screen.getByText("You have used this month's AI requests.")).toBeTruthy());
});

test("a draft shows its texts and checks, and one text is shared on its own", async () => {
  mockParams = { draftId };
  const share = jest.spyOn(Share, "share").mockResolvedValue({ action: "sharedAction", activityType: undefined });
  await show(<DraftScreen />);
  expect(screen.getByText("Figures not found in your records")).toBeTruthy();
  expect(screen.queryByText("Friendly version")).toBeNull();
  await press(screen.getByLabelText("Share Professional version"));
  expect(share).toHaveBeenCalledWith({ message: "Dear Layla" });
  await press(screen.getByLabelText("Lead, Layla"));
  expect(mockRouter.push).toHaveBeenCalledWith({ pathname: "/lead/[leadId]", params: { leadId } });
});

test("approving names the revision the member saw; only owners and administrators are offered it", async () => {
  mockParams = { draftId };
  await show(<DraftScreen />);
  await press(screen.getByText("Approve Internally"));
  expect(sent("POST")).toEqual([[`/api/ai/content/drafts/${draftId}/status`, { expectedRevision: 3, status: "APPROVED" }, companyId]]);
  await screen.unmount();
  answers["/drafts/"] = detail({ canApprove: false });
  await show(<DraftScreen />);
  expect(screen.queryByText("Approve Internally")).toBeNull();
});

test("deleting asks first", async () => {
  mockParams = { draftId };
  await show(<DraftScreen />);
  await press(screen.getByText("Delete"));
  expect(sent("DELETE")).toEqual([]);
  const answersGiven = mockAsk.mock.calls[0]![2] as { text: string; onPress?: () => void }[];
  await act(async () => { answersGiven.find(item => item.text === "Delete")!.onPress!(); });
  await settle();
  expect(sent("DELETE")).toHaveLength(1);
  expect(mockRouter.back).toHaveBeenCalled();
});

test("an edit sends the whole draft with only that text changed", async () => {
  mockParams = { draftId, locale: "en" };
  await show(<EditDraftScreen />);
  await type("Short version", "Hi Layla");
  await type("Draft title", "Follow-up\nfor Layla ");
  await press(screen.getByText("Save"));
  expect(sent("PATCH")).toEqual([[`/api/ai/content/drafts/${draftId}`, { expectedRevision: 3, title: "Follow-up for Layla", content: { en: { ...texts, shortVersion: "Hi Layla" } } }, companyId]]);
  expect(mockRouter.back).toHaveBeenCalled();
});

test("too many lines are caught before sending", async () => {
  mockParams = { draftId, locale: "en" };
  answers["/drafts/"] = detail({ contentType: "SOCIAL_MEDIA", purpose: "PROPERTY_ANNOUNCEMENT", contentData: { content: { en: { hashtags: ["#yas"] } } } });
  await show(<EditDraftScreen />);
  await type("Hashtags. One on each line.", Array(21).fill("#a").join("\n"));
  await press(screen.getByText("Save"));
  expect(screen.getByText("Use up to 20 lines.")).toBeTruthy();
  expect(sent("PATCH")).toEqual([]);
});

test("a new version keeps the draft's length and names the revision", async () => {
  mockParams = { draftId };
  mockStream.mockResolvedValue(streamOf({ ...done, mode: "ALTERNATIVE" }));
  await show(<RewriteDraftScreen />);
  await press(screen.getByText("Write an alternative"));
  await press(screen.getByText("Write Alternative"));
  await waitFor(() => expect(mockRouter.back).toHaveBeenCalled());
  expect(mockStream.mock.calls[0]!.slice(0, 1)).toEqual([`/api/ai/content/drafts/${draftId}/generate`]);
  expect(mockStream.mock.calls[0]![1].body).toEqual({ mode: "ALTERNATIVE", expectedRevision: 3, length: "SHORT" });
});

test("an earlier version is read first and then used again", async () => {
  mockParams = { draftId, version: "1" };
  await show(<DraftVersionScreen />);
  expect(screen.getByText("The first hello")).toBeTruthy();
  await press(screen.getByText("Use This Version"));
  expect(sent("POST")).toEqual([[`/api/ai/content/drafts/${draftId}/restore`, { expectedRevision: 3, versionNumber: 1 }, companyId]]);
});

test("an archived draft cannot be edited, only restored or deleted", async () => {
  mockParams = { draftId };
  answers["/drafts/"] = detail({ status: "ARCHIVED" });
  await show(<DraftScreen />);
  expect(screen.queryByLabelText("Edit the draft")).toBeNull();
  expect(screen.queryByText("Write a New Version")).toBeNull();
  expect(screen.getByText("Restore from Archive")).toBeTruthy();
});
