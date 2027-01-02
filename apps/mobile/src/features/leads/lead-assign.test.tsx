import type { MobileLeadDetail } from "@estateos/shared/mobile";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import LeadAssignScreen from "@/app/(app)/lead-assign";

const mockMutate = jest.fn();
// Only the fields the screen reads; the rest of the lead is irrelevant here.
let mockDetail: Omit<Partial<MobileLeadDetail>, "lead"> & { lead: Partial<MobileLeadDetail["lead"]> };

jest.mock("expo-router", () => ({
  useFocusEffect: () => undefined,
  useIsFocused: () => true, router: { back: jest.fn() }, useLocalSearchParams: () => ({ leadId: "33333333-3333-4333-8333-333333333333" }) }));
jest.mock("@/components/ui/toast", () => ({ useToast: () => jest.fn() }));
jest.mock("@/features/company/active-company", () => ({ useActiveCompany: () => ({ company: { id: "c1", name: "ProPixel", role: "OWNER" } }) }));
jest.mock("@/api/leads", () => ({
  useLead: () => ({ data: mockDetail }),
  useAssignLead: () => ({ mutate: mockMutate, isPending: false }),
}));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const show = () => render(<SafeAreaProvider initialMetrics={metrics}><LeadAssignScreen /></SafeAreaProvider>);

beforeEach(() => {
  mockMutate.mockClear();
  mockDetail = {
    companyId: "c1",
    role: "MANAGER",
    canManageAssignments: true,
    assignees: [{ id: "11111111-1111-4111-8111-111111111111", name: "Aisha Rahman" }, { id: "22222222-2222-4222-8222-222222222222", name: "Sam Lee" }],
    lead: { id: "33333333-3333-4333-8333-333333333333", name: "Omar Haddad", status: "QUALIFIED", archivedAt: null, assignee: { id: "11111111-1111-4111-8111-111111111111", name: "Aisha Rahman" } },
  };
});

describe("Assign lead", () => {
  it("reassigns with the default reason, as the web does", async () => {
    await show();
    expect(screen.getByRole("radio", { name: "Aisha Rahman, current" })).toHaveProp("accessibilityState", expect.objectContaining({ checked: true }));
    expect(screen.getByRole("button", { name: "Save Assignment" })).toBeDisabled();
    await fireEvent.press(screen.getByRole("radio", { name: "Sam Lee" }));
    await fireEvent.press(screen.getByRole("button", { name: "Save Assignment" }));
    expect(mockMutate).toHaveBeenCalledWith({ assignedMembershipId: "22222222-2222-4222-8222-222222222222", reason: "Manual assignment", overrideClosed: false }, expect.anything());
  });

  it("can move a lead to the unassigned queue", async () => {
    await show();
    await fireEvent.press(screen.getByRole("radio", { name: "Unassigned" }));
    await fireEvent.press(screen.getByRole("button", { name: "Save Assignment" }));
    expect(mockMutate).toHaveBeenCalledWith(expect.objectContaining({ assignedMembershipId: null }), expect.anything());
  });

  it("offers the closed-lead override only to owners and administrators", async () => {
    mockDetail = { ...mockDetail, lead: { ...mockDetail.lead, status: "WON" } };
    await show();
    expect(screen.getByText("This lead is closed. Only an owner or administrator can reassign it.")).toBeOnTheScreen();
    expect(screen.queryByRole("switch")).toBeNull();

    mockDetail = { ...mockDetail, role: "ADMIN" };
    await show();
    expect(screen.getByLabelText("Allow this explicit reassignment on a closed lead")).toBeOnTheScreen();
  });

  it("explains why agents cannot reassign", async () => {
    mockDetail = { ...mockDetail, role: "AGENT", canManageAssignments: false };
    await show();
    expect(screen.getByText("You cannot reassign this lead")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Save Assignment" })).toBeNull();
  });
});
