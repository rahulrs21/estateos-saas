import { leadPropertiesSchema, type LeadProperties } from "@estateos/shared/mobile";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import { useBookViewing } from "@/api/inventory";
import LeadShortlistAddScreen from "@/app/(app)/lead-shortlist-add";
import LeadShortlistItemScreen from "@/app/(app)/lead-shortlist-item";
import ViewingUpdateScreen from "@/app/(app)/viewing-update";
import { TintedButton } from "@/components/ui/buttons";

import { ShortlistCard, ViewingsCard } from "./lead-properties-cards";

const leadId = "33333333-3333-4333-8333-333333333333";
const saved = "aaaaaaaa-2222-4222-8222-222222222222";
const fresh = "cccccccc-2222-4222-8222-222222222222";
const viewingId = "66666666-6666-4666-8666-666666666666";
const owner = "44444444-4444-4444-8444-444444444444";
const at = "2026-12-20T06:00:00.123456Z";
const now = new Date("2026-12-28T06:00:00.000Z");

const mockRequest = jest.fn();
const mockPush = jest.fn();
const mockBack = jest.fn();
const mockToast = jest.fn();
let mockParams: Record<string, string> = {};

jest.mock("@/auth/session", () => ({ useSession: () => ({ api: { request: mockRequest } }), useIdentity: () => ({ uid: "u1" }) }));
jest.mock("@/components/ui/toast", () => ({ useToast: () => mockToast }));
jest.mock("@/lib/use-discard-guard", () => ({ useDiscardGuard: (dirty: boolean) => ({ guarding: dirty, leave: jest.fn() }) }));
jest.mock("expo-router", () => ({
  router: { push: (...args: unknown[]) => mockPush(...args), back: () => mockBack() },
  Stack: { Screen: () => null },
  useLocalSearchParams: () => mockParams,
  useFocusEffect: () => undefined,
}));
jest.mock("@/features/company/active-company", () => ({ useActiveCompany: () => ({ company: { id: "11111111-1111-4111-8111-111111111111", name: "Demo Realty", role: "OWNER" } }) }));
jest.mock("@/features/inventory/inventory-parts", () => ({ PropertyPhoto: () => null, InventoryPhoto: () => null }));

const property = (id: string, extra = {}) => ({
  id, propertyReference: "DEMO-P-001", project: { projectName: "Marisol Yas Gardens" }, propertyType: "TOWNHOUSE", bedrooms: 3, community: "Yas Island", inventoryStatus: "AVAILABLE", archivedAt: null, ...extra,
});
const viewing = (extra = {}) => ({
  id: viewingId, propertyId: saved, scheduledAt: "2026-12-27T06:00:00Z", status: "SCHEDULED", viewingNotes: null, customerConfirmation: "PENDING", outcome: null, updatedAt: at,
  property: property(saved), assignedMembershipId: owner, assignedMembership: null, ...extra,
});
const answer = (extra = {}) => ({
  organizationId: "11111111-1111-4111-8111-111111111111",
  shortlist: [{ propertyId: saved, status: "INTERESTED", notes: "Likes the garden", updatedAt: at, property: property(saved) }],
  viewings: [viewing()], leadAssignedMembershipId: null, viewingAssignees: [{ id: owner, role: "OWNER", name: "Olivia" }],
  matches: [{ property: property(fresh, { project: { projectName: "Palm Court" } }), listing: { askingPriceMinor: "281000000", currency: "AED" } }],
  ...extra,
});
const data = (extra = {}): LeadProperties => leadPropertiesSchema.parse(answer(extra));
const query = (extra: object = {}) => ({ data: data(), isError: false, error: null, refetch: jest.fn(), ...extra }) as unknown as Parameters<typeof ShortlistCard>[0]["query"];

/** As the inventory answers: property IDs without dashes. */
const inventory = {
  companyId: "11111111-1111-4111-8111-111111111111", view: "properties", page: 1, total: 2, hasNext: false, counts: { properties: 2, listings: 0 },
  items: [[saved, "DEMO-P-001"], [fresh, "DEMO-P-002"]].map(([id, reference]) => ({
    id: id!.replaceAll("-", ""), kind: "property", propertyId: id!.replaceAll("-", ""), reference, name: "Yas Gardens", price: "AED 1,000,000", rentalPeriod: null, propertyType: "VILLA",
    marketType: "SECONDARY", purpose: null, bedrooms: 3, bathrooms: 3, area: 2000, areaUnit: "SQFT", place: "Yas Island", status: "AVAILABLE", coverMediaId: null,
  })),
};

/** The server: reads answer with `current`, changes with an empty object unless told otherwise. */
let current: unknown;
const path = `/api/leads/${leadId}/properties`;
const changes = () => mockRequest.mock.calls.filter(([, options]) => options.method).map(([address, options]) => [options.method, address, options.body]);
const show = (screenNode: React.ReactNode) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { gcTime: 0, retry: false }, mutations: { gcTime: 0 } } })}>
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}>{screenNode}</SafeAreaProvider>
  </QueryClientProvider>,
);

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = { leadId };
  current = answer();
  mockRequest.mockImplementation(async (address: string, options: { method?: string; schema: { parse: (value: unknown) => unknown } }) => {
    if (options.method) return {};
    if (address === path) return options.schema.parse(current);
    if (address.startsWith("/api/mobile/inventory?")) return options.schema.parse(inventory);
    throw new ApiError(404, "NOT_FOUND", "Not here.");
  });
});

describe("Shortlist and viewings on a lead", () => {
  it("shows what was saved, opens the property, and offers the rest behind More", async () => {
    const actions = jest.fn(), remove = jest.fn();
    await show(<ShortlistCard query={query()} leadId={leadId} leadName="Huda" onRemove={remove} show={actions} />);
    await fireEvent.press(screen.getByRole("button", { name: /^3-bed townhouse, Marisol Yas Gardens, DEMO-P-001, Interested, Likes the garden/ }));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: "/property/[propertyId]", params: { propertyId: saved } });
    await fireEvent.press(screen.getByRole("button", { name: /^More for/ }));
    const [feedback, book, removal] = actions.mock.calls[0][0].actions;
    feedback.onPress();
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: "/lead-shortlist-item", params: { leadId, propertyId: saved } });
    book.onPress();
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: "/book-viewing", params: expect.objectContaining({ propertyId: saved, leadId, leadName: "Huda" }) });
    removal.onPress();
    expect(remove).toHaveBeenCalledWith(expect.objectContaining({ propertyId: saved }));
  });

  it("says when a saved property is gone, and does not offer to book it", async () => {
    const actions = jest.fn();
    const sold = data({ shortlist: [{ propertyId: saved, status: "SAVED", notes: null, updatedAt: at, property: property(saved, { inventoryStatus: "SOLD" }) }] });
    await show(<ShortlistCard query={query({ data: sold })} leadId={leadId} leadName="Huda" onRemove={jest.fn()} show={actions} />);
    expect(screen.getByText("Saved · No longer available")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: /^More for/ }));
    expect(actions.mock.calls[0][0].actions.map((action: { label: string }) => action.label)).toEqual(["Interest and Feedback", "Remove from Shortlist"]);
  });

  it("is not there without inventory access, and can be tried again after a failure", async () => {
    const card = (extra: object) => <ShortlistCard query={query({ data: undefined, isError: true, ...extra })} leadId={leadId} leadName="Huda" onRemove={jest.fn()} show={jest.fn()} />;
    const manager = await show(card({ error: new ApiError(403, "FORBIDDEN", "No access.") }));
    expect(screen.queryByText("Shortlist")).toBeNull();
    await manager.unmount();
    const refetch = jest.fn();
    await show(card({ error: new ApiError(500, "SERVER", "Down."), refetch }));
    await fireEvent.press(screen.getByRole("button", { name: /^Try Again/ }));
    expect(refetch).toHaveBeenCalled();
  });

  it("opens a viewing without a result; one that has a result is only read", async () => {
    const both = data({ viewings: [viewing({ id: owner, status: "COMPLETED", outcome: "POSITIVE" }), viewing()] });
    await show(<ViewingsCard query={query({ data: both })} leadId={leadId} now={now} />);
    expect(screen.getAllByRole("button")).toHaveLength(1);
    expect(screen.getByText("Took place · Positive")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: /Result not recorded$/ }));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: "/viewing-update", params: { leadId, viewingId } });
  });
});

describe("Add Property", () => {
  it("offers what fits the requirements and saves on a tap, staying open", async () => {
    await show(<LeadShortlistAddScreen />);
    await fireEvent.press(await screen.findByRole("button", { name: "Save 3-bed townhouse, Palm Court" }));
    expect(changes()).toEqual([["POST", path, { propertyId: fresh, status: "SAVED", notes: null }]]);
    expect(mockBack).not.toHaveBeenCalled();
  });
});

describe("Add Property from the inventory", () => {
  it("marks what is on the shortlist already, and what was just saved, as Saved", async () => {
    current = answer({ matches: [] });
    await show(<LeadShortlistAddScreen />);
    expect(await screen.findByText("Saved")).toBeOnTheScreen();
    const save = screen.getByRole("button", { name: /^Save / });
    current = answer({ matches: [], shortlist: [saved, fresh].map(id => ({ propertyId: id, status: "SAVED", notes: null, updatedAt: at, property: property(id) })) });
    await act(async () => { await fireEvent.press(save); });
    expect(changes()).toEqual([["POST", path, { propertyId: fresh, status: "SAVED", notes: null }]]);
    expect(await screen.findAllByText("Saved")).toHaveLength(2);
  });
});

describe("Interest and Feedback", () => {
  it("saves the interest and feedback against the version it opened with", async () => {
    mockParams = { leadId, propertyId: saved };
    await show(<LeadShortlistItemScreen />);
    await fireEvent.press(await screen.findByRole("radio", { name: "Not interested" }));
    await fireEvent.changeText(screen.getByLabelText("What the customer said"), "Too small");
    await fireEvent.press(screen.getByRole("button", { name: "Save" }));
    expect(changes()).toEqual([["POST", path, { propertyId: saved, status: "NOT_INTERESTED", notes: "Too small", expectedUpdatedAt: at }]]);
    expect(mockBack).toHaveBeenCalled();
  });

  it("allows only Not interested for a property that is no longer available", async () => {
    mockParams = { leadId, propertyId: saved };
    current = answer({ shortlist: [{ propertyId: saved, status: "SAVED", notes: null, updatedAt: at, property: property(saved, { inventoryStatus: "SOLD" }) }] });
    await show(<LeadShortlistItemScreen />);
    expect(await screen.findByRole("radio", { name: "Interested" })).toBeDisabled();
    expect(screen.getByRole("radio", { name: "Not interested" })).toBeChecked();
  });
});

describe("Viewing result", () => {
  beforeEach(() => { mockParams = { leadId, viewingId }; });

  it("waits for a choice once the time has passed, then records how it went", async () => {
    current = answer({ viewings: [viewing({ scheduledAt: "2020-01-01T06:00:00Z" })] });
    await show(<ViewingUpdateScreen />);
    expect(await screen.findByRole("button", { name: "Save" })).toBeDisabled();
    await fireEvent.press(screen.getByRole("radio", { name: "Took place" }));
    await fireEvent.press(screen.getByRole("radio", { name: "Positive" }));
    await fireEvent.press(screen.getByRole("button", { name: "Save" }));
    expect(changes()).toEqual([["PATCH", `/api/leads/${leadId}/viewings/${viewingId}`, {
      status: "COMPLETED", outcome: "POSITIVE", customerConfirmation: "PENDING", notes: null, assignedMembershipId: owner, expectedUpdatedAt: at, followUp: null,
    }]]);
    expect(mockToast).toHaveBeenCalledWith("Viewing result saved");
  });

  it("keeps the form and says why when the server refuses", async () => {
    current = answer({ viewings: [viewing({ scheduledAt: "2020-01-01T06:00:00Z" })] });
    await show(<ViewingUpdateScreen />);
    await fireEvent.press(await screen.findByRole("radio", { name: "Did not attend" }));
    mockRequest.mockRejectedValueOnce(new ApiError(409, "CONFLICT", "This record changed."));
    await fireEvent.press(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("This record changed.")).toBeOnTheScreen();
    expect(mockBack).not.toHaveBeenCalled();
  });

  it("does not open a viewing that already has a result", async () => {
    current = answer({ viewings: [viewing({ status: "CANCELLED" })] });
    await show(<ViewingUpdateScreen />);
    expect(await screen.findByText("This viewing already has a result, which cannot be changed.")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
  });
});

describe("Booking a viewing", () => {
  function Book({ propertyId }: { propertyId: string }) {
    const book = useBookViewing("11111111-1111-4111-8111-111111111111");
    return <TintedButton title="Book" onPress={() => book.mutate({ leadId, propertyId, scheduledAt: "2027-01-01T06:00:00.000Z", assignedMembershipId: owner, notes: null })} />;
  }
  const book = async (propertyId: string) => {
    await show(<Book propertyId={propertyId} />);
    await act(async () => { await fireEvent.press(screen.getByRole("button", { name: "Book" })); });
    return changes().map(([, address, body]) => [address, (body as { status?: string }).status]);
  };

  it("saves the property to the shortlist first, because the server books only saved ones", async () => {
    expect(await book(fresh)).toEqual([[path, "SAVED"], [`/api/leads/${leadId}/viewings`, undefined]]);
  });

  it("leaves a property that is already saved as it is", async () => {
    expect(await book(saved)).toEqual([[`/api/leads/${leadId}/viewings`, undefined]]);
  });
});
