import { mobileDealSchema, type MobileDeal, type MobileDealDetail, type MobileLeadDeals } from "@estateos/shared/mobile";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import DealDecisionScreen from "@/app/(app)/deal-decision";
import DealFormScreen from "@/app/(app)/deal-form";
import DealNoteScreen from "@/app/(app)/deal-note";
import DealPersonScreen from "@/app/(app)/deal-person";
import DealScreen from "@/app/(app)/deal/[dealId]";
import DealsScreen from "@/app/(app)/deals";

import { LeadDealsCard, PropertyDealsCard } from "./deal-cards";
import { DealRow } from "./deal-row";

const dealId = "22222222-2222-4222-8222-222222222222";
const leadId = "33333333-3333-4333-8333-333333333333";
const propertyId = "44444444-4444-4444-8444-444444444444";
const agentId = "55555555-5555-4555-8555-555555555555";
const mockPush = jest.fn();
const mockBack = jest.fn();
const mockChange = jest.fn();
const mockCreate = jest.fn();
const mockToast = jest.fn();
const mockAsk = jest.fn();
let mockParams: Record<string, string> = {};
let mockFilters: unknown[] = [];
let mockMenu: { title?: string; actions: { label: string; onPress: () => void }[] } | null = null;
let mockList: Record<string, unknown>;
let mockDeal: Record<string, unknown>;
let mockLead: Record<string, unknown>;
let mockChoices: unknown;

jest.mock("@/auth/session", () => ({}));
jest.mock("expo-router", () => ({ router: { push: (...args: unknown[]) => mockPush(...args), back: () => mockBack() }, Stack: { Screen: () => null }, useLocalSearchParams: () => mockParams, useFocusEffect: () => undefined }));
jest.mock("expo-blur", () => ({ BlurView: () => null }));
jest.mock("react-native-maps", () => ({ __esModule: true, default: () => null, Marker: () => null, Circle: () => null }));
jest.mock("@/lib/use-discard-guard", () => ({ useDiscardGuard: () => ({ guarding: false, leave: jest.fn() }) }));
jest.mock("@/lib/ask", () => ({ ask: (...args: unknown[]) => mockAsk(...args) }));
jest.mock("@/features/company/active-company", () => ({ useActiveCompany: () => ({ company: { id: "c1", name: "Demo Realty", role: "OWNER" } }) }));
jest.mock("@/components/ui/toast", () => ({ useToast: () => mockToast }));
jest.mock("@/components/ui/action-sheet", () => ({ useActionSheet: () => ({ show: (request: typeof mockMenu) => { mockMenu = request; }, sheet: null }) }));
jest.mock("@shopify/flash-list", () => ({ FlashList: jest.requireActual("react-native").FlatList }));
jest.mock("@/api/deals", () => ({
  isDealId: (value: string) => value.length === 36,
  papersMissing: (error: { code?: string }) => error.code === "DOCUMENTS_MISSING",
  useDeals: (_company: string, filters: unknown) => { mockFilters.push(filters); return mockList; },
  useDeal: () => mockDeal,
  useLeadDeals: () => mockLead,
  useDealPropertyChoices: (_company: string, term: string) => ({ data: term.length >= 2 ? mockChoices : undefined }),
  useChangeDeal: () => ({ mutate: mockChange, isPending: false }),
  useCreateDeal: () => ({ mutate: mockCreate, isPending: false }),
}));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const show = (element: ReactElement) => render(<SafeAreaProvider initialMetrics={metrics}>{element}</SafeAreaProvider>);
const row = (extra: Partial<MobileDeal> = {}): MobileDeal => mobileDealSchema.parse({
  id: dealId, reference: "D-22222222", type: "READY_SALE", status: "OPEN", stage: "OFFER", revision: 3, leadId, client: "Huda Al Kaabi", property: "P-1 · Unit 4, Marisol", propertyId, price: 200_000_000, currency: "AED",
  expectedCompletion: null, agentId, agent: "Sara", winRequested: false, closedAt: null, ...extra,
});
const detail = (deal: Partial<MobileDealDetail["deal"]> = {}, extra: Partial<MobileDealDetail> = {}): MobileDealDetail => ({
  companyId: "c1", administers: true, members: [{ id: agentId, name: "Sara" }, { id: leadId, name: "Omar" }],
  deal: {
    ...row(), propertyText: null, propertyNote: "Available.", deposit: null, notes: null, lostReason: null, winRequestedBy: null, createdAt: "2027-01-01T08:00:00Z", createdBy: "Sara", canEdit: true,
    lead: { phone: null, email: null, canOpen: true, canLose: true }, parties: [], ...deal,
  },
  events: [{ id: "e1", title: "Deal created", detail: "AED 2,000,000", note: null, createdAt: "2027-01-01T08:00:00Z", actor: "Sara" }],
  commission: { view: "ALL", fees: [] }, documents: [{ name: "Form F", state: "Missing", missing: true }], ...extra,
});
const ready = (data: unknown) => ({ data, isError: false, error: null, isPending: false, isFetching: false, fetchStatus: "idle", refetch: jest.fn() });
const leadDeals = (extra: Partial<MobileLeadDeals> = {}): MobileLeadDeals => ({
  companyId: "c1", administers: true, members: [{ id: agentId, name: "Sara" }], leadId, leadName: "Huda Al Kaabi", leadStatus: "QUALIFIED", blocked: null,
  suggestion: { type: "READY_SALE", price: null, agentId, property: null }, deals: [], ...extra,
});
const press = (label: string) => fireEvent.press(screen.getByRole("button", { name: label }));
/** The button with this text in the last question asked. */
const answer = (text: string) => act(async () => (mockAsk.mock.lastCall![2] as { text: string; onPress?: () => void }[]).find(button => button.text === text)!.onPress!());

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = { dealId }; mockFilters = []; mockMenu = null; mockChoices = undefined;
  mockList = { ...ready({ pages: [{ companyId: "c1", deals: [row()], total: 1, page: 1, hasMore: false }] }), hasNextPage: false, isFetchingNextPage: false, fetchNextPage: jest.fn() };
  mockDeal = ready(detail());
  mockLead = ready(leadDeals());
});

describe("Deals list", () => {
  it("opens a deal, and narrows by how it stands and what is due", async () => {
    await show(<DealsScreen />);
    expect(mockFilters.at(-1)).toEqual({ status: "OPEN", type: "", due: "", search: "" });
    await fireEvent.press(screen.getByText("Huda Al Kaabi"));
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/deal/[dealId]", params: { dealId } });
    await fireEvent.press(screen.getByText("Due"));
    await act(async () => mockMenu!.actions.find(action => action.label === "Waiting for approval")!.onPress());
    expect(mockFilters.at(-1)).toMatchObject({ due: "approval", status: "OPEN" });
    await fireEvent.press(screen.getByText("Won"));
    expect(mockFilters.at(-1)).toMatchObject({ due: "", status: "WON" });
  });

  it("says how to start when there are none", async () => {
    mockList = { ...mockList, data: { pages: [{ companyId: "c1", deals: [], total: 0, page: 1, hasMore: false }] } };
    await show(<DealsScreen />);
    expect(screen.getByText("No Open Deals")).toBeTruthy();
  });
});

describe("Deal page", () => {
  it("moves to the next stage, and asks before going on without papers", async () => {
    await show(<DealScreen />);
    await press("Move to Form F signed");
    expect(mockChange.mock.lastCall![0]).toEqual({ path: "move", body: { action: "STAGE", revision: 3, stage: "FORM_F_SIGNED" } });
    await act(async () => mockChange.mock.lastCall![1].onError(new ApiError(409, "DOCUMENTS_MISSING", "Missing for Form F signed: Form F.")));
    expect(mockAsk.mock.lastCall![1]).toContain("Missing for Form F signed: Form F.");
    await answer("Move Anyway");
    expect(mockChange.mock.lastCall![0].body).toMatchObject({ stage: "FORM_F_SIGNED", acceptMissing: true });
  });

  it("gives the server's reason when it refuses, without offering to go on", async () => {
    await show(<DealScreen />);
    await press("Move to Form F signed");
    await act(async () => mockChange.mock.lastCall![1].onError(new ApiError(409, "CONFLICT", "This property is Sold.")));
    expect(mockAsk).toHaveBeenCalledWith("The deal was not changed", "This property is Sold.");
  });

  it("marks a deal won only after the question is answered", async () => {
    mockDeal = ready(detail({ stage: "NOC_RECEIVED" }));
    await show(<DealScreen />);
    await press("Mark Won");
    expect(mockChange).not.toHaveBeenCalled();
    await answer("Mark Won");
    expect(mockChange.mock.lastCall![0]).toEqual({ path: "move", body: { action: "WIN", revision: 3, acceptMissing: false } });
  });

  it("lets an agent ask for approval, and shows only their own share", async () => {
    mockDeal = ready(detail({ stage: "NOC_RECEIVED" }, { administers: false, members: [], commission: { view: "OWN", shares: [{ id: "s1", amount: 1_000_000, status: "DUE" }] } }));
    await show(<DealScreen />);
    expect(screen.queryByRole("button", { name: "Mark Won" })).toBeNull();
    expect(screen.getByText("Your Commission")).toBeTruthy();
    await press("Ask for Approval");
    await answer("Ask for Approval");
    expect(mockChange.mock.lastCall![0]).toMatchObject({ path: "approval", body: { action: "REQUEST" } });
  });

  it("offers no changes to a colleague with only a share", async () => {
    mockDeal = ready(detail({ canEdit: false }, { administers: false, members: [] }));
    await show(<DealScreen />);
    for (const label of ["Move to Form F signed", "Add Person", "Add Note", "Edit terms"]) expect(screen.queryByRole("button", { name: label })).toBeNull();
  });

  it("gives the deal to another agent", async () => {
    await show(<DealScreen />);
    await press("Responsible, Sara");
    await act(async () => mockMenu!.actions.find(action => action.label === "Omar")!.onPress());
    expect(mockChange.mock.lastCall![0]).toEqual({ path: "agent", method: "PATCH", body: { revision: 3, membershipId: leadId } });
  });
});

describe("Deal sheets", () => {
  it("closes a deal that fell through with its reason", async () => {
    mockParams = { dealId, decision: "LOSE" };
    await show(<DealDecisionScreen />);
    await press("Close Deal");
    expect(mockChange).not.toHaveBeenCalled();
    expect(screen.getByText("Choose why the deal fell through.")).toBeTruthy();
    await fireEvent.press(screen.getByText("Client withdrew"));
    await fireEvent.press(screen.getByRole("switch", { name: "Also mark the lead as Lost" }));
    await press("Close Deal");
    expect(mockChange.mock.lastCall![0]).toEqual({ path: "move", body: { action: "LOSE", revision: 3, reason: "CLIENT_WITHDREW", loseLead: true, note: "" } });
  });

  it("does not open a decision this member cannot take", async () => {
    mockParams = { dealId, decision: "REOPEN" };
    await show(<DealDecisionScreen />);
    expect(screen.getByText("This is no longer possible for this deal.")).toBeTruthy();
  });

  it("creates a deal with a property from inventory, filling in its price", async () => {
    jest.useFakeTimers();
    mockParams = { leadId };
    mockChoices = [{ id: propertyId, label: "P-1 · Unit 4, Marisol", detail: "Available", price: 281_000_000 }];
    await show(<DealFormScreen />);
    await fireEvent.changeText(screen.getByLabelText("Reference, unit, project or community"), "Marisol");
    await act(async () => { jest.advanceTimersByTime(400); });
    await fireEvent.press(screen.getByText("P-1 · Unit 4, Marisol"));
    await press("Create Deal");
    expect(mockCreate.mock.lastCall![0]).toMatchObject({ leadId, propertyId, propertyText: null, price: "2810000", type: "READY_SALE", responsibleMembershipId: agentId });
    await act(async () => mockCreate.mock.lastCall![1].onSuccess({ id: dealId }));
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/deal/[dealId]", params: { dealId } });
    jest.useRealTimers();
  });

  it("keeps a new deal open until price and property are there", async () => {
    mockParams = { leadId };
    await show(<DealFormScreen />);
    await press("Create Deal");
    expect(mockCreate).not.toHaveBeenCalled();
    expect(screen.getByText("Choose a property, or type it in.")).toBeTruthy();
  });

  it("says why a lead cannot have a deal", async () => {
    mockParams = { leadId };
    mockLead = ready(leadDeals({ blocked: "This lead is Lost. Create a new lead for this client first." }));
    await show(<DealFormScreen />);
    expect(screen.getByText(/This lead is Lost/)).toBeTruthy();
  });

  it("saves new terms, and locks the property once it is reserved", async () => {
    mockDeal = ready(detail({ stage: "NOC_RECEIVED" }));
    await show(<DealFormScreen />);
    expect(screen.queryByRole("button", { name: "Choose another property" })).toBeNull();
    await fireEvent.changeText(screen.getByLabelText("Price (AED) *"), "1,950,000");
    await press("Save Changes");
    expect(mockChange.mock.lastCall![0]).toMatchObject({ path: "", method: "PATCH", body: { revision: 3, price: "1,950,000", propertyId } });
  });

  it("adds a person and a note", async () => {
    const person = await show(<DealPersonScreen />);
    await fireEvent.changeText(screen.getByLabelText("Name *"), "Mariam Saleh");
    await press("Add Person");
    expect(mockChange.mock.lastCall![0]).toMatchObject({ path: "parties", body: { role: "SELLER", name: "Mariam Saleh" } });
    await person.unmount();
    await show(<DealNoteScreen />);
    await fireEvent.changeText(screen.getByLabelText("What happened"), " Cheque received ");
    await press("Save Note");
    expect(mockChange.mock.lastCall![0]).toEqual({ path: "notes", body: { note: "Cheque received" } });
  });
});

describe("Deals on a lead and a property", () => {
  it("names the property on the lead, and creates a deal from there", async () => {
    await show(<LeadDealsCard query={ready(leadDeals({ deals: [row()] })) as never} leadId={leadId} />);
    expect(screen.getByText("P-1")).toBeTruthy();
    await press("Create Deal");
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/deal-form", params: { leadId } });
  });

  it("puts the price before a long property name, and does not name the property on its own page", async () => {
    const list = await show(<DealRow deal={row()} />);
    expect(screen.getByText(/^AED 2,000,000 · .+\sP-1 · Unit 4, Marisol$/)).toBeTruthy();
    await list.unmount();
    await show(<PropertyDealsCard deals={[row()]} />);
    expect(screen.getByText("Huda Al Kaabi")).toBeTruthy();
    expect(screen.getByText(/^AED 2,000,000 · .+\sReady property sale · D-22222222$/)).toBeTruthy();
    expect(screen.queryByText(/Marisol/)).toBeNull();
  });

  it("explains a lead that cannot have one, and stays away from a property without deals", async () => {
    const lead = await show(<LeadDealsCard query={ready(leadDeals({ blocked: "This lead is archived." })) as never} leadId={leadId} />);
    expect(screen.getByText("This lead is archived.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Create Deal" })).toBeNull();
    await lead.unmount();
    await show(<PropertyDealsCard deals={[]} />);
    expect(screen.queryByText("Deals")).toBeNull();
  });
});
