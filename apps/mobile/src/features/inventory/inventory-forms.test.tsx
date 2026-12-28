import { listingRecordSchema, propertyRecordSchema, type ListingRecord, type MobilePropertyDetail, type PropertyRecord } from "@estateos/shared/mobile";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import ListingFormScreen from "@/app/(app)/listing-form";
import PropertyFormScreen from "@/app/(app)/property-form";
import { ask } from "@/lib/ask";
import { demoPropertyDetail } from "@/mocks";

import { listingLine, PropertyListingsCard } from "./property-listings-card";

const org = "11111111-1111-4111-8111-111111111111", propertyId = "22222222-2222-4222-8222-222222222222", agentId = "55555555-5555-4555-8555-555555555555", listingId = "66666666-6666-4666-8666-666666666666";
const mockPush = jest.fn(), mockBack = jest.fn(), mockToast = jest.fn(), mockShow = jest.fn(), mockSaveProperty = jest.fn(), mockSaveListing = jest.fn(), mockStep = jest.fn();
type MockQuery<T> = { data?: T; isPending: boolean; isFetching: boolean; isError: boolean; error?: unknown; fetchStatus?: string; refetch: jest.Mock };
const mockLoaded = <T,>(data?: T): MockQuery<T> => ({ data, isPending: data === undefined, isFetching: false, isError: false, refetch: jest.fn() });
let mockRole = "OWNER";
let mockParams: Record<string, string> = {};
let mockProperty: MockQuery<PropertyRecord>, mockListing: MockQuery<ListingRecord>;

jest.mock("@/auth/session", () => ({}));
jest.mock("expo-router", () => ({
  router: { push: (...args: unknown[]) => mockPush(...args), back: () => mockBack() },
  Stack: { Screen: () => null },
  useLocalSearchParams: () => mockParams,
  useFocusEffect: () => undefined,
}));
jest.mock("expo-blur", () => ({ BlurView: () => null }));
jest.mock("react-native-maps", () => ({ __esModule: true, default: () => null, Marker: () => null, Circle: () => null }));
jest.mock("@/lib/use-discard-guard", () => ({ useDiscardGuard: () => ({ guarding: false, leave: jest.fn() }) }));
jest.mock("@/lib/ask", () => ({ ask: jest.fn() }));
jest.mock("@/components/ui/toast", () => ({ useToast: () => mockToast }));
jest.mock("@/components/ui/action-sheet", () => ({ useActionSheet: () => ({ show: mockShow, sheet: null }) }));
jest.mock("@/features/company/active-company", () => ({ useActiveCompany: () => ({ company: { id: "11111111-1111-4111-8111-111111111111", name: "Demo Realty", role: mockRole } }) }));
jest.mock("@/api/projects", () => ({ useProjects: () => ({ ...mockLoaded({ pages: [{ projects: [{ id: "p2", name: "Qasr Shores", developer: { id: "d", name: "Qasr" } }] }] }), isPlaceholderData: false }) }));
jest.mock("@/api/inventory-forms", () => ({
  usePropertyRecord: () => mockProperty,
  useListingRecord: () => mockListing,
  useInventoryOptions: () => mockLoaded({ companyId: "c", role: mockRole, membershipId: "55555555-5555-4555-8555-555555555555", agents: [{ id: "a9", name: "Noor" }] }),
  useProjectBuildings: () => mockLoaded([{ id: "b1", name: "Tower B" }]),
  useSaveProperty: () => ({ mutate: mockSaveProperty, isPending: false }),
  useSaveListing: () => ({ mutate: mockSaveListing, isPending: false }),
  useListingStep: () => ({ mutate: mockStep, isPending: false }),
}));

const property = propertyRecordSchema.parse({
  id: propertyId, organizationId: org, propertyReference: "DEMO-P-030", projectId: null, buildingId: null, propertyType: "APARTMENT", marketType: "OFF_PLAN", bedrooms: 2, areaUnit: "SQFT",
  mapDisplayMode: "APPROXIMATE", referencePriceMinor: "203500000", occupancyStatus: "VACANT", inventoryStatus: "SOLD",
});
const listing = (listingStatus: string) => listingRecordSchema.parse({
  id: listingId, organizationId: org, propertyId, listingReference: "DEMO-L-030", listingPurpose: "SALE", marketType: "SECONDARY", title: "Sea view", askingPriceMinor: "100000",
  currency: "AED", listingStatus, publicationStatus: "NOT_PUBLISHED",
});
const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const show = async (ui: React.ReactElement) => { await render(<SafeAreaProvider initialMetrics={metrics}>{ui}</SafeAreaProvider>); };
const press = async (label: string) => { await fireEvent.press(screen.getByLabelText(label)); };
const menu = () => (mockShow.mock.calls.at(-1)![0] as { actions: { label: string; onPress: () => void }[] }).actions;
const choose = async (label: string) => { await act(async () => menu().find(action => action.label === label)!.onPress()); };

beforeEach(() => {
  jest.clearAllMocks();
  mockRole = "OWNER"; mockParams = {};
  mockProperty = mockLoaded<PropertyRecord>(); mockListing = mockLoaded<ListingRecord>();
});

describe("Property form", () => {
  it("adds a property with its price in fils, then opens it", async () => {
    await show(<PropertyFormScreen />);
    await press("Add Property");
    expect(screen.getByText("This is required.")).toBeTruthy();
    expect(mockSaveProperty).not.toHaveBeenCalled();
    await fireEvent.changeText(screen.getByLabelText("Reference *"), "P-9");
    await fireEvent.changeText(screen.getByLabelText("Reference price (AED)"), "2,810,000");
    expect(screen.getByText("AED 2,810,000")).toBeTruthy();
    await press("Assigned agent, Unassigned");
    await choose("Noor");
    await press("Choose project");
    await press("Qasr Shores");
    await press("Building, None");
    await choose("Tower B");
    await press("Add Property");
    const [request, { onSuccess }] = mockSaveProperty.mock.calls[0];
    expect(request.opened).toBeNull();
    expect(request.body).toMatchObject({ propertyReference: "P-9", referencePriceMinor: "281000000", inventoryStatus: "DRAFT", assignedMembershipId: "a9", projectId: "p2", buildingId: "b1" });
    await act(async () => onSuccess({ id: "new", changed: true }));
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/property/[propertyId]", params: { propertyId: "new" } });
  });

  it("edits a property, offering only the statuses that may follow, and shows why a save failed", async () => {
    mockParams = { propertyId };
    mockProperty = mockLoaded(property);
    await show(<PropertyFormScreen />);
    expect(screen.getByLabelText("Reference price (AED)").props.value).toBe("2035000");
    await press("Status, Sold");
    expect(menu().map(action => action.label)).toEqual(["Sold", "Inactive"]);
    await press("Save Changes");
    const [request, { onError }] = mockSaveProperty.mock.calls[0];
    expect(request.opened).toEqual(property);
    await act(async () => onError(new ApiError(409, "CONFLICT", "Someone else changed the price while you were editing.")));
    expect(screen.getByText("Someone else changed the price while you were editing.")).toBeTruthy();
    expect(mockBack).not.toHaveBeenCalled();
  });

  it("is closed to agents and managers, and says when there is no internet", async () => {
    mockRole = "AGENT";
    await show(<PropertyFormScreen />);
    expect(screen.getByText("Only owners and administrators can add or edit properties.")).toBeTruthy();
    expect(screen.queryByLabelText("Reference *")).toBeNull();
    await screen.unmount();
    mockRole = "OWNER"; mockParams = { propertyId };
    mockProperty = { ...mockLoaded<PropertyRecord>(), fetchStatus: "paused" };
    await show(<PropertyFormScreen />);
    expect(screen.getByText("No Internet")).toBeTruthy();
  });
});

describe("Listing form", () => {
  it("starts from the property, and asks for a rental period only for rent", async () => {
    mockParams = { propertyId, title: "2-bed apartment, Marisol" };
    mockProperty = mockLoaded(property);
    await show(<ListingFormScreen />);
    expect(screen.getByLabelText("Title *").props.value).toBe("2-bed apartment, Marisol");
    expect(screen.queryByLabelText("Per month")).toBeNull();
    await press("For rent");
    await press("Per month");
    await fireEvent.changeText(screen.getByLabelText("Reference *"), "L-9");
    await fireEvent.changeText(screen.getByLabelText("Rent (AED) *"), "9500");
    await press("Add Listing");
    expect(mockSaveListing.mock.calls[0][0]).toMatchObject({ opened: null, propertyId, body: { listingPurpose: "RENT", rentalPeriod: "MONTHLY", askingPriceMinor: "950000", marketType: "OFF_PLAN" } });
  });

  it("assigns an agent's new listing to them, and leaves approved ones to administrators", async () => {
    mockRole = "AGENT"; mockParams = { propertyId, title: "2-bed apartment" };
    mockProperty = mockLoaded(property);
    await show(<ListingFormScreen />);
    expect(screen.queryByLabelText(/^Assigned agent/)).toBeNull();
    await fireEvent.changeText(screen.getByLabelText("Reference *"), "L-9");
    await press("Add Listing");
    expect(mockSaveListing.mock.calls[0][0].body.assignedMembershipId).toBe(agentId);
    await screen.unmount();
    mockParams = { listingId };
    mockListing = mockLoaded(listing("ACTIVE"));
    await show(<ListingFormScreen />);
    expect(screen.getByText("This listing is past review, so only an owner or administrator can change it.")).toBeTruthy();
    expect(screen.queryByLabelText("Save Changes")).toBeNull();
  });
});

describe("Listings on a property", () => {
  const detail = (status: "DRAFT" | "ACTIVE" | "APPROVED"): MobilePropertyDetail => ({
    ...demoPropertyDetail, listings: [{ id: listingId, reference: "DEMO-L-030", title: "Sea view", purpose: "RENT", price: "AED 95,000", rentalPeriod: "YEARLY", status }],
  });
  const card = (role: "OWNER" | "AGENT" | "MANAGER", status: "DRAFT" | "ACTIVE" | "APPROVED") => <PropertyListingsCard companyId={org} role={role} detail={detail(status)} show={mockShow} />;

  it("pauses at once, and asks before closing for good", async () => {
    await show(card("OWNER", "ACTIVE"));
    expect(screen.getByText("For rent · AED 95,000 per year · DEMO-L-030")).toBeTruthy();
    await fireEvent.press(screen.getByText("Sea view"));
    expect(menu().map(action => action.label)).toEqual(["Edit Listing", "Pause", "Close", "Archive"]);
    await choose("Pause");
    expect(mockStep.mock.calls[0][0]).toEqual({ listingId, from: "ACTIVE", to: "PAUSED" });
    await choose("Archive");
    expect(mockStep).toHaveBeenCalledTimes(1);
    const [title, message, answers] = (ask as jest.Mock).mock.calls[0];
    expect([title, message]).toEqual(["Archive this listing?", "Archived listings cannot be reopened."]);
    answers[1].onPress();
    expect(mockStep.mock.calls[1][0].to).toBe("ARCHIVED");
  });

  it("lets agents submit their drafts only", async () => {
    await show(card("AGENT", "DRAFT"));
    await fireEvent.press(screen.getByText("Sea view"));
    expect(menu().map(action => action.label)).toEqual(["Edit Listing", "Submit for Review"]);
    await press("Add a listing for this property");
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/listing-form", params: { propertyId: demoPropertyDetail.property.id, title: demoPropertyDetail.property.title } });
    await screen.unmount();
    mockShow.mockClear();
    await show(card("AGENT", "APPROVED"));
    await fireEvent.press(screen.getByText("Sea view"));
    expect(mockShow).not.toHaveBeenCalled();
  });

  it("words a sale without a period", () => {
    expect(listingLine({ ...detail("DRAFT").listings[0]!, purpose: "SALE", rentalPeriod: null, price: null })).toBe("For sale · DEMO-L-030");
  });
});
