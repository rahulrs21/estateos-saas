import type { MobileDeveloperDetail, MobileDeveloperList, MobileProjectDetail, MobileProjectList, MobileProjectSummary } from "@estateos/shared/mobile";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import DeveloperScreen, { websiteUrl } from "@/app/(app)/developer/[developerId]";
import ProjectScreen, { mapsUrl } from "@/app/(app)/project/[projectId]";
import ProjectsScreen from "@/app/(app)/projects";

import { constructionOf, handoverLabel, unitLines } from "./project-parts";

const mockPush = jest.fn();
type MockList<T> = { data?: { pages: T[] }; isPending: boolean; isError: boolean; error: unknown; refetch: jest.Mock; fetchStatus?: string; isPlaceholderData?: boolean; hasNextPage: boolean; isFetchingNextPage: boolean; fetchNextPage: jest.Mock };
let mockProjects: MockList<MobileProjectList>;
let mockDevelopers: MockList<MobileDeveloperList>;
let mockProject: MobileProjectDetail | undefined;
let mockDeveloper: MobileDeveloperDetail | undefined;

jest.mock("@/auth/session", () => ({}));
jest.mock("expo-router", () => ({
  router: { push: (...args: unknown[]) => mockPush(...args), back: jest.fn() },
  useLocalSearchParams: () => ({ projectId: "22222222-2222-4222-8222-222222222222", developerId: "33333333-3333-4333-8333-333333333333" }),
  useFocusEffect: () => undefined,
}));
jest.mock("@/features/company/active-company", () => ({ useActiveCompany: () => ({ company: { id: "c1", name: "Demo Realty", role: "AGENT" } }) }));
jest.mock("@/api/projects", () => ({
  ...jest.requireActual("@/api/projects"),
  useProjects: () => mockProjects,
  useDevelopers: () => mockDevelopers,
  useProject: () => ({ data: mockProject, isError: false, refetch: jest.fn() }),
  useDeveloper: () => ({ data: mockDeveloper, isError: false, refetch: jest.fn() }),
}));
jest.mock("@shopify/flash-list", () => ({ FlashList: jest.requireActual("react-native").FlatList }));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const wrap = async (node: React.ReactNode) => await render(<SafeAreaProvider initialMetrics={metrics}>{node}</SafeAreaProvider>);

const project: MobileProjectSummary = {
  id: "22222222-2222-4222-8222-222222222222", name: "Marisol Yas Gardens", code: "PRJ-03",
  developer: { id: "33333333-3333-4333-8333-333333333333", name: "Aldar (Demo)" }, place: "Yas Island, Abu Dhabi",
  projectStatus: "ACTIVE", constructionStatus: "UNDER_CONSTRUCTION", startingPrice: "From AED 1,250,000",
  handoverDate: "2027-12-31", handedOver: false, totalUnits: 240, availableUnits: 7,
};
const developer = { id: "33333333-3333-4333-8333-333333333333", name: "Aldar (Demo)", country: "UAE", website: "aldar.example", projectCount: 2, active: true };
const list = <T,>(pages: T[]): MockList<T> => ({ data: { pages }, isPending: false, isError: false, error: null, refetch: jest.fn(), hasNextPage: false, isFetchingNextPage: false, fetchNextPage: jest.fn() });

beforeEach(() => {
  mockPush.mockClear();
  mockProjects = list([{ companyId: "c1", projects: [project], total: 10, page: 1, hasNext: false }]);
  mockDevelopers = list([{ companyId: "c1", developers: [developer], total: 5, page: 1, hasNext: false }]);
  mockProject = {
    companyId: "c1",
    project: { ...project, description: "Waterfront townhouses on Yas Island", address: null, launchDate: "2025-03-01", location: { latitude: 24.49, longitude: 54.6, approximate: true } },
    units: [{ id: "44444444-4444-4444-8444-444444444444", reference: "DEMO-P-007", unitNumber: "C1-33", propertyType: "TOWNHOUSE", bedrooms: 3, building: "Cluster C", status: "RESERVED" }],
    unitsTotal: 31,
  };
  mockDeveloper = { companyId: "c1", developer: { ...developer, description: "Master developer", email: "info@aldar.example", phone: "+97120000000", headOffice: null }, projects: [project], projectsTotal: 2 };
});

describe("Projects model", () => {
  it("words handover, construction and units", () => {
    expect(handoverLabel(project)).toBe("Handover Dec 2027");
    expect(handoverLabel({ handoverDate: "2026-06-30", handedOver: true })).toBe("Handed over Jun 2026");
    expect(handoverLabel({ handoverDate: null, handedOver: false })).toBeNull();
    expect(constructionOf(project)).toEqual({ label: "Under construction", color: "tint" });
    expect(constructionOf({ constructionStatus: "ON_HOLD", projectStatus: "ACTIVE" }).color).toBe("warningText");
    expect(unitLines(mockProject!.units[0]!)).toEqual({ title: "Unit C1-33", subtitle: "3-bed townhouse · Cluster C" });
    expect(unitLines({ ...mockProject!.units[0]!, unitNumber: null, bedrooms: 0, propertyType: "APARTMENT", building: null })).toEqual({ title: "DEMO-P-007", subtitle: "Studio apartment" });
  });

  it("opens maps at the allowed point or the place, and websites over https only", () => {
    expect(mapsUrl({ name: "X", address: null, place: "Dubai", location: { latitude: 25.1, longitude: 55.2 } })).toBe("https://www.google.com/maps/search/?api=1&query=25.1,55.2");
    expect(mapsUrl({ name: "X", address: null, place: "Dubai", location: null })).toBe("https://www.google.com/maps/search/?api=1&query=X%2C%20Dubai");
    expect(mapsUrl({ name: "X", address: null, place: null, location: null })).toBeNull();
    expect(websiteUrl("aldar.example")).toBe("https://aldar.example/");
    expect(websiteUrl("javascript:alert(1)")).toBeNull();
    expect(websiteUrl(null)).toBeNull();
  });
});

describe("Projects screens", () => {
  it("says there is no internet instead of passing the last results off as a new search's", async () => {
    mockProjects = { ...mockProjects, fetchStatus: "paused", isPlaceholderData: true };
    const waiting = await wrap(<ProjectsScreen />);
    expect(screen.getByText("No Internet")).toBeOnTheScreen();
    expect(screen.queryByText("Marisol Yas Gardens")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Try Again" }));
    expect(mockProjects.refetch).toHaveBeenCalled();
    await waiting.unmount();
    // The right results that could not be refreshed stay, with a note.
    mockProjects = { ...mockProjects, isPlaceholderData: false };
    await wrap(<ProjectsScreen />);
    expect(screen.getByText("Marisol Yas Gardens")).toBeOnTheScreen();
    expect(screen.getByText("No internet. This is what loaded last.")).toBeOnTheScreen();
  });

  it("lists projects with their facts, switches to developers, and opens each", async () => {
    await wrap(<ProjectsScreen />);
    expect(screen.getByText("10 projects · 5 developers")).toBeTruthy();
    expect(screen.getByText("Marisol Yas Gardens")).toBeTruthy();
    expect(screen.getByText("7 available")).toBeTruthy();
    expect(screen.getByText("Handover Dec 2027")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(/^Marisol Yas Gardens,/));
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/project/[projectId]", params: { projectId: project.id } });

    await fireEvent.press(screen.getByText("Developers"));
    expect(screen.getByText("UAE · 2 projects")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(/^Aldar \(Demo\),/));
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/developer/[developerId]", params: { developerId: developer.id } });
  });

  it("shows the project's figures, units and developer, and opens a unit as a property", async () => {
    await wrap(<ProjectScreen />);
    expect(screen.getByText("AED 1,250,000")).toBeTruthy();
    expect(screen.getByText("7 of 240")).toBeTruthy();
    expect(screen.getByText("approximate area")).toBeTruthy();
    expect(screen.getByText("Showing 1 of 31. See them all in Inventory.")).toBeTruthy();
    await fireEvent.press(screen.getByText("Unit C1-33"));
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/property/[propertyId]", params: { propertyId: "44444444-4444-4444-8444-444444444444" } });
  });

  it("shows the developer's details and projects", async () => {
    await wrap(<DeveloperScreen />);
    expect(screen.getByText("Master developer")).toBeTruthy();
    expect(screen.getByText("info@aldar.example")).toBeTruthy();
    expect(screen.getByText("Marisol Yas Gardens")).toBeTruthy();
  });
});
