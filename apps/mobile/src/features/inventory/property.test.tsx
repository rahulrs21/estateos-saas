import type { MobileLeadList, MobilePropertyDetail, PropertyLeads } from "@estateos/shared/mobile";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Share } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import BookViewingSheet from "@/app/(app)/book-viewing";
import PropertyDetailScreen from "@/app/(app)/property/[propertyId]";
import { demoPropertyDetail } from "@/mocks";

import { detailRows, infoStrip, mapsUrl, matchReasons, placeLine, shareMessage, statusLine } from "./property-model";

const propertyId = "22222222-2222-4222-8222-222222222222";
const mockPush = jest.fn();
const mockBack = jest.fn();
const mockBook = jest.fn();
let mockFrom: { leadId?: string; leadName?: string } = {};
let mockLeads: { data?: PropertyLeads; isError: boolean; error: unknown; refetch: jest.Mock };
let mockDetail: { data?: MobilePropertyDetail; isError: boolean; error: unknown; refetch: jest.Mock };

jest.mock("@/auth/session", () => ({}));
jest.mock("@/components/ui/toast", () => ({ useToast: () => jest.fn() }));
jest.mock("expo-router", () => ({
  useFocusEffect: () => undefined,
  router: { push: (...args: unknown[]) => mockPush(...args), back: () => mockBack() },
  useLocalSearchParams: () => ({ propertyId, title: "3-bed townhouse, Marisol Yas Gardens", ...mockFrom }),
}));
jest.mock("expo-blur", () => ({ BlurView: () => null }));
jest.mock("react-native-maps", () => {
  const { View } = jest.requireActual("react-native");
  const Map = ({ children }: { children?: unknown }) => <View testID="map">{children as never}</View>;
  return { __esModule: true, default: Map, Marker: ({ children }: { children?: unknown }) => <View testID="pin">{children as never}</View>, Circle: () => <View testID="area" /> };
});
jest.mock("@/features/company/active-company", () => ({ useActiveCompany: () => ({ company: { id: "c1", name: "Demo Realty", role: "AGENT" } }) }));
jest.mock("@/api/deals", () => ({ usePropertyDeals: () => ({ data: undefined, isError: false, refetch: jest.fn() }) }));
jest.mock("@/api/inventory-forms", () => ({ useListingStep: () => ({ mutate: jest.fn(), isPending: false }) }));
jest.mock("@/api/inbox", () => ({ useFileSource: () => ({ data: undefined }) }));
jest.mock("@/api/inventory", () => ({
  ...jest.requireActual("@/api/inventory"),
  useProperty: () => mockDetail,
  usePropertyLeads: () => mockLeads,
  useBookViewing: () => ({ mutate: mockBook, isPending: false }),
}));
const leadPage: MobileLeadList = {
  companyId: "c1", membershipId: "44444444-4444-4444-8444-444444444444", role: "AGENT", total: 1, page: 1, hasNext: false,
  metrics: { total: 1, new: 0, qualified: 0, won: 0 }, stages: [], assignees: [],
  leads: [{ id: "33333333-3333-4333-8333-333333333333", name: "Huda Al Kaabi", phone: null, email: null, status: "VIEWING_COMPLETED", stage: "Viewed", priority: "NORMAL",
    assignee: null, interest: null, budget: "AED 2.25M – 3.23M", location: "Yas Island", channel: null, campaign: null, followUpAt: null, createdAt: "2026-11-17T08:00:00.000Z", archived: false, contactId: null, topBudget: null }],
};
jest.mock("@/api/leads", () => ({
  ...jest.requireActual("@/api/leads"),
  useLeadList: () => ({ data: { pages: [leadPage] }, isPending: false, isError: false, refetch: jest.fn() }),
}));

const property = { ...demoPropertyDetail.property, id: propertyId };
const now = new Date("2026-12-15T06:00:00.000Z");
const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };

describe("Property detail model", () => {
  it("words the header and the info strip as the design does", () => {
    expect(statusLine(property)).toEqual({ text: "AVAILABLE · FOR SALE · OFF PLAN", color: "successText" });
    expect(placeLine(property)).toBe("Yas Island, Abu Dhabi · Unit C1-33");
    expect(infoStrip(property)).toEqual([
      { label: "BEDS", value: "3" }, { label: "BATHS", value: "4" }, { label: "SQ FT", value: "2,350" }, { label: "AED/SQ FT", value: "1,196" },
    ]);
    expect(detailRows(property).map(row => row.value)).toEqual(["DEMO-P-023", "Marisol Yas Gardens", "Marisol Bay Developers", "Unassigned"]);
  });

  it("shares what identifies the property, never an internal link", () => {
    expect(shareMessage(property)).toBe("3-bed townhouse, Marisol Yas Gardens\nAED 2,810,000\nYas Island, Abu Dhabi · Unit C1-33\nRef DEMO-P-023");
    expect(mapsUrl({ precision: "EXACT", latitude: 24.4888, longitude: 54.6042, radiusMeters: null }, "Yas Island", "ios")).toBe("https://maps.apple.com/?ll=24.4888,54.6042&q=Yas%20Island");
  });
});

describe("Property detail screen", () => {
  beforeEach(() => {
    mockLeads = { data: { matches: [], totalMatches: 0, note: null }, isError: false, error: null, refetch: jest.fn() };
    jest.clearAllMocks();
    mockDetail = { data: { ...demoPropertyDetail, property }, isError: false, error: null, refetch: jest.fn() };
  });

  it("shows the property, its map pin and the bottom bar", async () => {
    await render(<SafeAreaProvider initialMetrics={metrics}><PropertyDetailScreen /></SafeAreaProvider>);
    expect(screen.getByText("AVAILABLE · FOR SALE · OFF PLAN")).toBeOnTheScreen();
    expect(screen.getByRole("header", { name: "AED 2,810,000" })).toBeOnTheScreen();
    expect(screen.getByLabelText("beds 3, baths 4, sq ft 2,350, aed/sq ft 1,196")).toBeOnTheScreen();
    expect(screen.getByTestId("pin")).toBeOnTheScreen();
  });

  it("shares, books a viewing and goes back", async () => {
    const share = jest.spyOn(Share, "share").mockResolvedValue({ action: "sharedAction", activityType: undefined });
    await render(<SafeAreaProvider initialMetrics={metrics}><PropertyDetailScreen /></SafeAreaProvider>);
    await fireEvent.press(screen.getAllByRole("button", { name: "Share" })[0]!);
    expect(share).toHaveBeenCalledWith({ message: shareMessage(property) });
    await fireEvent.press(screen.getByRole("button", { name: "Book Viewing" }));
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/book-viewing", params: { propertyId, title: property.title } });
    await fireEvent.press(screen.getByRole("button", { name: "Back" }));
    expect(mockBack).toHaveBeenCalled();
  });

  it("hides an approximate location's exact point, and the map when there is none", async () => {
    mockDetail = { data: { ...demoPropertyDetail, property, location: { precision: "APPROXIMATE", latitude: 24.5, longitude: 54.6, radiusMeters: 1000 } }, isError: false, error: null, refetch: jest.fn() };
    const { rerender } = await render(<SafeAreaProvider initialMetrics={metrics}><PropertyDetailScreen /></SafeAreaProvider>);
    expect(screen.getByTestId("area")).toBeOnTheScreen();
    expect(screen.queryByTestId("pin")).toBeNull();
    mockDetail = { data: { ...demoPropertyDetail, property, location: null }, isError: false, error: null, refetch: jest.fn() };
    await rerender(<SafeAreaProvider initialMetrics={metrics}><PropertyDetailScreen /></SafeAreaProvider>);
    expect(screen.queryByText("Location")).toBeNull();
  });
});

describe("Book Viewing", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers({ now });
  });
  afterEach(() => { jest.useRealTimers(); });

  it("books the chosen lead for tomorrow at 10 AM in Dubai, with the member attending", async () => {
    await render(<SafeAreaProvider initialMetrics={metrics}><BookViewingSheet /></SafeAreaProvider>);
    expect(screen.getByText("3-bed townhouse, Marisol Yas Gardens")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Book Viewing" })).toBeDisabled();
    await fireEvent.press(screen.getByRole("button", { name: "Huda Al Kaabi" }));
    expect(screen.getByRole("button", { name: "Huda Al Kaabi, selected" })).toBeSelected();
    await fireEvent.press(screen.getByRole("button", { name: "Book Viewing" }));
    expect(mockBook.mock.calls[0]?.[0]).toEqual({
      leadId: "33333333-3333-4333-8333-333333333333", propertyId, scheduledAt: "2026-12-16T06:00:00.000Z",
      assignedMembershipId: "44444444-4444-4444-8444-444444444444", notes: null,
    });
    await act(async () => { mockBook.mock.calls[0]?.[1].onSuccess(); });
    expect(mockBack).toHaveBeenCalled();
  });
});

describe("Book Viewing from a lead's shortlist", () => {
  it("has the lead chosen already", async () => {
    jest.clearAllMocks();
    mockFrom = { leadId: "55555555-5555-4555-8555-555555555555", leadName: "Omar Haddad" };
    await render(<SafeAreaProvider initialMetrics={metrics}><BookViewingSheet /></SafeAreaProvider>);
    mockFrom = {};
    expect(screen.getByText("Omar Haddad")).toBeOnTheScreen();
    expect(screen.queryByLabelText("Search leads")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Book Viewing" }));
    expect(mockBook.mock.calls[0]?.[0]).toMatchObject({ leadId: "55555555-5555-4555-8555-555555555555", propertyId });
  });
});

describe("Matching leads on a property", () => {
  const match = (index: number, reasons: string[]): PropertyLeads["matches"][number] => ({ leadId: `33333333-3333-4333-8333-33333333333${index}`, name: `Lead ${index}`, status: "QUALIFIED", reasons });
  const show = () => render(<SafeAreaProvider initialMetrics={metrics}><PropertyDetailScreen /></SafeAreaProvider>);
  beforeEach(() => {
    jest.clearAllMocks();
    mockDetail = { data: { ...demoPropertyDetail, property }, isError: false, error: null, refetch: jest.fn() };
    mockLeads = { data: { matches: [], totalMatches: 0, note: null }, isError: false, error: null, refetch: jest.fn() };
  });

  it("keeps the reasons that say something about the lead", () => {
    expect(matchReasons(["Available inventory", "Location matches Yas Island", "Active sale listing", "Within the AED budget"])).toBe("Location matches Yas Island · Within the AED budget");
    expect(matchReasons(["Available inventory", "Active sale listing", "Price quoted in AED; no budget limit set"])).toBe("No requirements recorded yet");
  });

  it("shows the best three, all on a tap, and opens a lead", async () => {
    mockLeads.data = { matches: [1, 2, 3, 4].map(index => match(index, ["Location matches Yas Island"])), totalMatches: 4, note: null };
    await show();
    expect(screen.queryByText("Lead 4")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Show All 4" }));
    await fireEvent.press(screen.getByRole("button", { name: /^Lead 4/ }));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: "/lead/[leadId]", params: { leadId: match(4, []).leadId } });
  });

  it("says when nothing fits, retries a failure, and is not there without access", async () => {
    const first = await show();
    expect(screen.getByText("No open lead's requirements fit this property yet.")).toBeOnTheScreen();
    await first.unmount();
    mockLeads = { data: undefined, isError: true, error: new Error("offline"), refetch: jest.fn() };
    const second = await show();
    await fireEvent.press(screen.getByRole("button", { name: /^Try Again/ }));
    expect(mockLeads.refetch).toHaveBeenCalled();
    await second.unmount();
    mockLeads = { data: undefined, isError: true, error: new ApiError(403, "FORBIDDEN", "No access."), refetch: jest.fn() };
    await show();
    expect(screen.queryByText("Matching Leads")).toBeNull();
  });

  it("asks AI about the property by its reference", async () => {
    await show();
    await fireEvent.press(screen.getByRole("button", { name: "Ask AI about this property" }));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: "/ask-about", params: { kind: "property", name: property.reference } });
  });
});
