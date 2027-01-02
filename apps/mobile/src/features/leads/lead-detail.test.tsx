import { leadPropertiesSchema, type LeadProperties, type MobileCallHistory, MobileLeadDetail, MobileLeadInsights } from "@estateos/shared/mobile";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { ActionSheetIOS, Alert, Linking } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import LeadDetailScreen from "@/app/(app)/lead/[leadId]";

import { activityRows, createdFooter, languageName, lookingFor, pipelineView, requirementRows, stageChoiceFor } from "./lead-detail-model";

const leadId = "33333333-3333-4333-8333-333333333333";
const mockPush = jest.fn();
const mockMove = jest.fn();
const mockNote = jest.fn();
const mockAnalyze = jest.fn();
const mockBrief = jest.fn();
let mockAnalyzeState: { isPending: boolean; error: unknown } = { isPending: false, error: null };
let mockDetail: { data?: MobileLeadDetail; isError: boolean; error: unknown; refetch: jest.Mock };
let mockInsights: { data?: MobileLeadInsights; refetch: jest.Mock };
let mockConversation: string | null = null;
let mockCalls: MobileCallHistory | undefined;
let mockProperties: LeadProperties | undefined;
const mockToast = jest.fn();
const mockCalendar = jest.fn();
const mockContact = jest.fn();
const mockProperty = jest.fn();
const mockFile = jest.fn();

jest.mock("@/auth/session", () => ({}));
jest.mock("expo-router", () => ({
  router: { push: (...args: unknown[]) => mockPush(...args) },
  Stack: { Screen: () => null },
  useLocalSearchParams: () => ({ leadId }),
  useFocusEffect: () => undefined,
}));
jest.mock("@/features/company/active-company", () => ({ useActiveCompany: () => ({ company: { id: "c1", name: "Demo Realty", role: "OWNER" } }) }));
jest.mock("@/api/inbox", () => ({ useLeadConversation: () => ({ data: mockConversation }), useFileSource: (path: string | null) => mockFile(path) }));
jest.mock("@/api/inventory", () => ({ inventoryMediaPath: (id: string) => `/media/${id}`, useProperty: (...args: unknown[]) => mockProperty(...args) }));
jest.mock("@/api/calls", () => ({ useCallHistory: () => ({ data: mockCalls, refetch: jest.fn() }) }));
jest.mock("@/api/deals", () => ({ useLeadDeals: () => ({ data: undefined, isError: false, refetch: jest.fn() }) }));
jest.mock("@/api/lead-properties", () => ({ useLeadProperties: () => ({ data: mockProperties, isError: false, refetch: jest.fn() }), useSaveInterest: () => ({ mutate: jest.fn(), isPending: false }) }));
jest.mock("@/api/meetings", () => ({ useMeetings: () => ({ data: undefined, isError: false, refetch: jest.fn() }) }));
jest.mock("@/api/video-calls", () => ({ useSubjectVideoCalls: () => ({ data: undefined, isError: false, refetch: jest.fn() }) }));
jest.mock("@/components/ui/toast", () => ({ useToast: () => mockToast }));
jest.mock("@/lib/phone-cards", () => ({ addToCalendar: (...args: unknown[]) => mockCalendar(...args), saveToContacts: (...args: unknown[]) => mockContact(...args) }));
jest.mock("@/api/leads", () => ({
  isLeadId: (value: string) => value === leadId,
  useLead: () => mockDetail,
  useLeadPreview: () => undefined,
  useLeadInsights: () => mockInsights,
  useMoveLeadStage: () => ({ mutate: mockMove, isPending: false }),
  useAnalyzeLead: () => ({ mutate: mockAnalyze, ...mockAnalyzeState }),
  useViewingBrief: () => ({ mutate: mockBrief, isPending: false, error: null }),
  useAddLeadNote: () => ({ mutate: mockNote, isPending: false }),
}));

const names = ["New", "Contacted", "Qualified", "Viewing Scheduled", "Viewing Completed", "Negotiation", "Won", "Lost"];
const statuses = ["NEW", "CONTACTED", "QUALIFIED", "VIEWING_SCHEDULED", "VIEWING_COMPLETED", "NEGOTIATION", "WON", "LOST"];
const stageId = (index: number) => `5555555${index}-5555-4555-8555-555555555555`;

const detail = (overrides: Partial<MobileLeadDetail["lead"]> = {}): MobileLeadDetail => ({
  companyId: "c1", membershipId: "m1", role: "OWNER",
  lead: {
    id: leadId, name: "Huda Al Kaabi", phone: "+44 7700 900047", email: "huda.alkaabi.demo@example.net", status: "VIEWING_COMPLETED", stage: "Viewing Completed",
    priority: "URGENT", assignee: null, interest: "Townhouse · Yas Island", budget: "AED 2,250,000 – 3,230,000", location: "Yas Island", channel: "MANUAL", campaign: null,
    followUpAt: null, createdAt: "2026-11-17T07:00:00.000Z", archived: false, contactId: null, topBudget: null, leadNumber: null, pipelineId: "p1", pipelineStageId: stageId(4), archivedAt: null,
    alternatePhone: null, nationality: "Emirati", preferredLanguage: "ar", source: null, branch: null, transactionType: "BUY", propertyType: "Townhouse",
    preferredLocation: "Yas Island", propertyInterest: null, bedrooms: "3", budgetShort: "AED 2.25M – 3.23M", followUpNote: null, updatedAt: "2026-12-07T06:44:00.000Z",
    ...overrides,
  },
  pipelines: [{ id: "p1", isDefault: true, stages: names.map((name, index) => ({ id: stageId(index), name, position: index, status: statuses[index]! })) }],
  timeline: [
    { id: "a1", kind: "LEAD_STATUS_CHANGED", title: "Moved to Viewing Completed", actor: "Rahul DXB", description: null, note: null, createdAt: "2026-12-07T06:44:00.000Z" },
    { id: "a2", kind: "LEAD_NOTE_ADDED", title: "Note added", actor: "Rahul DXB", description: null, note: "Interested in a second viewing with family.", createdAt: "2026-11-17T07:57:00.000Z" },
  ],
  hasMoreActivities: false, followUps: [], followUpTotal: 0, enquiry: null, canManageAssignments: true, assignees: [],
});

const insights: MobileLeadInsights = {
  companyId: "c1", score: 70,
  nextStep: { title: "Follow up after the viewing", detail: "She wants a second viewing with family.", severity: "HIGH", message: true },
  match: { reviewed: 22, matched: 1, best: { propertyId: "22222222-2222-4222-8222-222222222222", price: "AED 2,810,000", title: "Marisol Yas Gardens · DEMO-P-023", reason: "In budget · Yas Island · 3 beds" } },
  canAnalyze: true, analysis: null, viewing: null,
};
const analysis: NonNullable<MobileLeadInsights["analysis"]> = {
  summary: "A serious buyer who liked the last viewing.",
  nextActions: [
    { title: "Call about the second viewing", reason: "Family wants to come.", type: "CALL" },
    { title: "Book the second viewing", reason: "Asked for this week.", type: "SCHEDULE_VIEWING" },
    { title: "Record the outcome", reason: "The last viewing has none.", type: "RECORD_VIEWING_OUTCOME" },
    { title: "Update the budget", reason: "It is two weeks old.", type: "UPDATE_REQUIREMENTS" },
  ],
  questions: ["When do you want to move?"], followUp: "Call within two days.",
  properties: [{ propertyId: "22222222-2222-4222-8222-222222222222", title: "Marisol Yas Gardens · DEMO-P-023", price: "AED 2,810,000", why: "Three bedrooms." }],
  caveats: [], createdAt: "2026-12-07T07:00:00.000Z", createdBy: "Rahul DXB", outdated: false,
};

describe("Lead detail model", () => {
  it("draws the path to a sale and knows the next step and Lost", () => {
    const view = pipelineView(stageChoiceFor(detail()));
    expect(view.steps.map(step => step.done)).toEqual([true, true, true, true, true, false, false]);
    expect(view.next?.name).toBe("Negotiation");
    expect(view.lost?.status).toBe("LOST");
  });

  it("stops at the end, and never moves a closed or archived lead", () => {
    const won = pipelineView(stageChoiceFor(detail({ status: "WON", stage: "Won", pipelineStageId: stageId(6) })));
    expect(won.next).toBeNull();
    expect(won.lost).toBeNull();
    const archived = pipelineView(stageChoiceFor(detail({ archivedAt: "2026-12-10T00:00:00.000Z" })));
    expect(archived.next).toBeNull();
  });

  it("words requirements, language and activity like the design", () => {
    expect(requirementRows(detail().lead)).toEqual([
      { label: "Budget", value: "AED 2.25M – 3.23M" }, { label: "Looking for", value: "3-bed townhouse" },
      { label: "Transaction", value: "Buy" }, { label: "Location", value: "Yas Island" },
    ]);
    expect(lookingFor({ bedrooms: "Studio", propertyType: "Apartment", propertyInterest: null })).toBe("Studio apartment");
    expect(lookingFor({ bedrooms: null, propertyType: null, propertyInterest: "Something near the beach" })).toBe("Something near the beach");
    expect(languageName("ar")).toBe("Arabic");
    expect(languageName("Malayalam")).toBe("Malayalam");
    expect(activityRows(detail().timeline)).toEqual([
      { id: "a1", title: "Moved to Viewing Completed", meta: "7 Dec, 10:44 AM · Rahul DXB" },
      { id: "a2", title: "“Interested in a second viewing with family.”", meta: "Note · 17 Nov, 11:57 AM · Rahul DXB" },
    ]);
    expect(createdFooter(detail().lead)).toBe("Lead created 17 Nov 2026 · Added by hand");
  });
});

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const Screen = () => <SafeAreaProvider initialMetrics={metrics}><LeadDetailScreen /></SafeAreaProvider>;

describe("Lead detail screen", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockDetail = { data: detail(), isError: false, error: null, refetch: jest.fn() };
    mockInsights = { data: insights, refetch: jest.fn() };
    mockConversation = null;
    mockCalls = undefined;
    mockCalendar.mockResolvedValue(undefined);
    mockContact.mockResolvedValue(undefined);
    mockAnalyzeState = { isPending: false, error: null };
    mockProperty.mockReturnValue({ data: undefined });
    mockFile.mockReturnValue({ data: undefined });
  });

  it("shows the lead as the design lays it out", async () => {
    await render(<Screen />);
    expect(screen.getByRole("header", { name: "Huda Al Kaabi" })).toBeOnTheScreen();
    expect(screen.getByText("Urgent")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "mobile, +44 7700 900047" })).toBeOnTheScreen();
    expect(screen.getByLabelText("nationality, Emirati, language, Arabic")).toBeOnTheScreen();
    expect(screen.getAllByText("Score 70/100")).toHaveLength(2);
    expect(screen.getByText("BEST MATCH · 1 OF 22 AVAILABLE")).toBeOnTheScreen();
    expect(screen.getByText("Lead created 17 Nov 2026 · Added by hand")).toBeOnTheScreen();
  });

  it("moves the lead one stage on, and writes with AI or marks it lost from More", async () => {
    const sheet = jest.spyOn(ActionSheetIOS, "showActionSheetWithOptions").mockImplementation(() => undefined);
    await render(<Screen />);
    await fireEvent.press(screen.getByRole("button", { name: "Move to Negotiation" }));
    expect(mockMove.mock.calls[0]?.[0].option.name).toBe("Negotiation");
    await fireEvent.press(screen.getByRole("button", { name: "More actions" }));
    expect(sheet.mock.calls[0]?.[0]).toMatchObject({ options: ["Write WhatsApp Message with AI", "Write Email with AI", "Mark as Lost", "Cancel"], destructiveButtonIndex: [2] });
    expect(mockMove).toHaveBeenCalledTimes(1);
    sheet.mock.calls[0]?.[1](0);
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: "/ai-content-new", params: expect.objectContaining({ type: "WHATSAPP_MESSAGE", purpose: "ENQUIRY_FOLLOW_UP", kind: "lead" }) });
    sheet.mock.calls[0]?.[1](1);
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: "/ai-content-new", params: expect.objectContaining({ type: "EMAIL", purpose: "FOLLOW_UP", kind: "lead" }) });
    expect(mockMove).toHaveBeenCalledTimes(1);
    sheet.mock.calls[0]?.[1](2);
    expect(mockMove.mock.calls[1]?.[0].option.status).toBe("LOST");
  });

  it("messages in the app when there is a conversation, else on WhatsApp", async () => {
    const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    const { rerender } = await render(<Screen />);
    await fireEvent.press(screen.getByRole("button", { name: "Message Huda Al Kaabi" }));
    expect(openURL).toHaveBeenCalledWith("https://wa.me/447700900047");
    mockConversation = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
    await rerender(<Screen />);
    await fireEvent.press(screen.getByRole("button", { name: "Message Huda Al Kaabi" }));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: "/chat/[conversationId]", params: { conversationId: mockConversation } });
    await fireEvent.press(screen.getByRole("button", { name: "Draft Message" }));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: "/chat/[conversationId]", params: { conversationId: mockConversation } });
  });

  it("adds a note, and opens the best match, the agent and the viewing sheet", async () => {
    await render(<Screen />);
    await fireEvent.changeText(screen.getByLabelText("Add a note"), "Prefers mornings");
    await fireEvent.press(screen.getByRole("button", { name: "Save note" }));
    expect(mockNote.mock.calls[0]?.[0]).toBe("Prefers mornings");
    await fireEvent.press(screen.getByRole("button", { name: "AED 2,810,000, Marisol Yas Gardens · DEMO-P-023, In budget · Yas Island · 3 beds" }));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: "/property/[propertyId]", params: { propertyId: "22222222-2222-4222-8222-222222222222" } });
    await fireEvent.press(screen.getByRole("button", { name: "Agent, Unassigned" }));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: "/lead-assign", params: { leadId } });
    await fireEvent.press(screen.getByRole("button", { name: "Schedule Follow-up" }));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: "/lead-follow-up", params: { leadId } });
    await fireEvent.press(screen.getByRole("button", { name: "Schedule a viewing with Huda Al Kaabi" }));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: "/lead-follow-up", params: { leadId, title: "Viewing with Huda Al Kaabi" } });
  });

  it("shows the best match's cover photo, and the grey slot without one", async () => {
    await render(<Screen />);
    expect(mockFile).toHaveBeenLastCalledWith(null);
    expect(screen.getByText("Photo", { includeHiddenElements: true })).toBeTruthy();
    mockProperty.mockReturnValue({ data: { property: { photoIds: ["cover", "second"] } } });
    mockFile.mockReturnValue({ data: { uri: "https://estateos.test/media/cover" } });
    await render(<Screen />);
    expect(mockProperty).toHaveBeenLastCalledWith("c1", "22222222-2222-4222-8222-222222222222");
    expect(mockFile).toHaveBeenLastCalledWith("/media/cover");
    expect(screen.queryByText("Photo", { includeHiddenElements: true })).toBeNull();
  });

  it("hides the AI card on Not Now, and keeps the screen useful without insights", async () => {
    await render(<Screen />);
    await fireEvent.press(screen.getByRole("button", { name: "Not Now" }));
    expect(screen.queryByText("Suggested next step")).toBeNull();
    mockInsights = { data: undefined, refetch: jest.fn() };
    await render(<Screen />);
    expect(screen.queryByText(/BEST MATCH/)).toBeNull();
  });

  it("opens Ask AI about this lead", async () => {
    await render(<Screen />);
    await fireEvent.press(screen.getByRole("button", { name: "Ask AI about Huda Al Kaabi" }));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: "/ask-about", params: { kind: "lead", name: "Huda Al Kaabi" } });
  });

  it("asks Claude for a summary only on a tap, and says why when it is refused", async () => {
    await render(<Screen />);
    expect(mockAnalyze).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole("button", { name: "Summarize Lead" }));
    expect(mockAnalyze).toHaveBeenCalledTimes(1);
    mockAnalyzeState = { isPending: false, error: new ApiError(429, "AI_QUOTA_EXCEEDED", "This month's allowance is used up.") };
    await render(<Screen />);
    expect(screen.getByText("This month's allowance is used up.")).toBeOnTheScreen();
  });

  it("shows the last summary, opens what each action needs, and the rest on Show More", async () => {
    mockInsights = { data: { ...insights, analysis: { ...analysis, outdated: true } }, refetch: jest.fn() };
    await render(<Screen />);
    expect(screen.getByText("A serious buyer who liked the last viewing.")).toBeOnTheScreen();
    expect(screen.getByText("The lead has changed since this was written.")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Book the second viewing, Asked for this week." }));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: "/lead-follow-up", params: { leadId, title: "Viewing with Huda Al Kaabi" } });
    // No viewing waits for a result, so it is words here, not a button.
    expect(screen.queryByRole("button", { name: /^Record the outcome/ })).toBeNull();
    expect(screen.queryByText("When do you want to move?")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Show More" }));
    expect(screen.getByText("When do you want to move?")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Update the budget, It is two weeks old." }));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: "/lead-form", params: { leadId } });
    expect(screen.getByRole("button", { name: "Update Summary" })).toBeOnTheScreen();
  });

  it("opens the viewing that has no result from the suggested action", async () => {
    const viewingId = "66666666-6666-4666-8666-666666666666";
    const property = { id: viewingId, propertyReference: "DEMO-P-001", propertyType: "VILLA", bedrooms: 4, inventoryStatus: "AVAILABLE" };
    mockProperties = leadPropertiesSchema.parse({
      organizationId: "c1", shortlist: [], viewingAssignees: [], matches: [],
      viewings: [{ id: viewingId, propertyId: viewingId, scheduledAt: "2026-12-01T06:00:00Z", status: "SCHEDULED", customerConfirmation: "CONFIRMED", updatedAt: "2026-12-01T06:00:00Z", property }],
    });
    mockInsights = { data: { ...insights, analysis }, refetch: jest.fn() };
    await render(<Screen />);
    mockProperties = undefined;
    await fireEvent.press(screen.getByRole("button", { name: /^Record the outcome/ }));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: "/viewing-update", params: { leadId, viewingId } });
  });

  it("keeps a stored summary readable when AI is off, and hides the card when there is nothing to show", async () => {
    mockInsights = { data: { ...insights, canAnalyze: false, analysis }, refetch: jest.fn() };
    const { unmount } = await render(<Screen />);
    expect(screen.getByText("AI Summary")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Update Summary" })).toBeNull();
    await unmount();
    mockInsights = { data: { ...insights, canAnalyze: false }, refetch: jest.fn() };
    await render(<Screen />);
    expect(screen.queryByText("AI Summary")).toBeNull();
  });

  it("prepares the next viewing", async () => {
    const viewing = { id: "77777777-7777-4777-8777-777777777777", property: "DEMO-P-023", scheduledAt: "2027-01-10T10:00:00.000Z", brief: null };
    mockInsights = { data: { ...insights, viewing }, refetch: jest.fn() };
    await render(<Screen />);
    await fireEvent.press(screen.getByRole("button", { name: "Prepare with AI" }));
    expect(mockBrief).toHaveBeenCalledWith(viewing.id);
  });

  it("puts the next viewing in the phone's calendar, also for members without AI", async () => {
    const viewing = { id: "77777777-7777-4777-8777-777777777777", property: "DEMO-P-023", scheduledAt: "2027-01-10T10:00:00.000Z", brief: null };
    mockInsights = { data: { ...insights, canAnalyze: false, viewing }, refetch: jest.fn() };
    await render(<Screen />);
    expect(screen.queryByRole("button", { name: "Prepare with AI" })).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Add to Calendar" }));
    expect(mockCalendar).toHaveBeenCalledWith(expect.objectContaining({ id: viewing.id, title: "Viewing with Huda Al Kaabi", startsAt: viewing.scheduledAt }));
  });

  it("saves the lead to the phone's contacts, and says when the phone cannot", async () => {
    mockContact.mockRejectedValue(new Error("no app"));
    await render(<Screen />);
    await fireEvent.press(screen.getByRole("button", { name: "Save to Phone Contacts" }));
    expect(mockContact).toHaveBeenCalledWith(expect.objectContaining({ name: "Huda Al Kaabi", phone: "+44 7700 900047" }));
    await waitFor(() => expect(mockToast).toHaveBeenCalledWith("This phone could not open its contacts", "error"));
  });

  it("asks before calling a lead on the do-not-call list", async () => {
    mockCalls = { subject: { name: "Huda Al Kaabi", archived: false }, numbers: [{ choice: "PRIMARY", number: "+44 7700 900047", doNotCall: true, noMarketing: false }], calls: [], total: 0 };
    const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    await render(<Screen />);
    await fireEvent.press(screen.getByRole("button", { name: "Call Huda Al Kaabi" }));
    expect(openURL).not.toHaveBeenCalled();
    expect(alert.mock.calls[0]![0]).toBe("Do Not Call");
    openURL.mockRestore();
    alert.mockRestore();
  });

  it("says a lead given to someone else is unavailable, with nothing to retry or ask about", async () => {
    mockDetail = { data: undefined, isError: true, error: new ApiError(403, "FORBIDDEN", "You do not have permission to access this company data."), refetch: jest.fn() };
    await render(<Screen />);
    expect(screen.getByText("This lead is unavailable")).toBeOnTheScreen();
    expect(screen.queryByText("Try Again")).toBeNull();
    expect(screen.queryByRole("button", { name: /Ask AI/ })).toBeNull();
  });

  it("says there is no internet instead of loading a lead without end", async () => {
    mockDetail = { data: undefined, isError: false, error: null, fetchStatus: "paused", refetch: jest.fn() } as typeof mockDetail;
    await render(<Screen />);
    expect(screen.getByText("No Internet")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Try Again" }));
    expect(mockDetail.refetch).toHaveBeenCalled();
  });

  it("offers a retry when the lead does not load", async () => {
    mockDetail = { data: undefined, isError: true, error: new Error("offline"), refetch: jest.fn() };
    await render(<Screen />);
    expect(screen.getByText("This lead did not load.")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Try Again" }));
    expect(mockDetail.refetch).toHaveBeenCalled();
  });
});
