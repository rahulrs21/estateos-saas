import type { MobileNotifications } from "@estateos/shared/mobile";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import NotificationsScreen from "@/app/(app)/notifications";

import { pushDestination } from "./push-provider";

jest.mock("@/auth/session", () => ({}));
jest.mock("@/components/ui/toast", () => ({ useToast: () => jest.fn() }));

const mockNavigate = jest.fn();
const mockMarkRead = jest.fn();
const mockMarkAll = jest.fn();
let mockList: MobileNotifications;

jest.mock("expo-router", () => ({
  useIsFocused: () => true, useFocusEffect: () => undefined, router: { navigate: (...args: unknown[]) => mockNavigate(...args), back: jest.fn() }, Stack: { Screen: () => null } }));
jest.mock("@/features/company/active-company", () => ({ useActiveCompany: () => ({ company: { id: "c1", name: "ProPixel", role: "OWNER" } }) }));
jest.mock("@/api/notifications", () => ({
  useNotifications: () => ({ data: mockList, isPending: false, isError: false, dataUpdatedAt: Date.parse("2026-12-11T08:00:00.000Z"), refetch: jest.fn() }),
  useMarkNotificationRead: () => ({ mutate: mockMarkRead }),
  useMarkAllNotificationsRead: () => ({ mutate: mockMarkAll, isPending: false }),
}));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };

describe("tapping a push", () => {
  it("opens the lead, the inbox, or the notification list", () => {
    expect(pushDestination({ notificationId: "n1", organizationId: "c1", type: "LEAD_ASSIGNED", leadId: "l1" })).toEqual({ pathname: "/lead/[leadId]", params: { leadId: "l1" } });
    expect(pushDestination({ notificationId: "n2", organizationId: "c1", type: "INBOX_ASSIGNED" })).toEqual({ pathname: "/inbox" });
    expect(pushDestination({ notificationId: "n3", organizationId: "c1", type: "AUTOMATION" })).toEqual({ pathname: "/notifications" });
    expect(pushDestination({ notificationId: "n4", organizationId: "c1", type: "APPROVAL_REQUESTED", leadId: "l1" })).toEqual({ pathname: "/approvals" });
  });
});

describe("Notifications", () => {
  beforeEach(() => { mockNavigate.mockClear(); mockMarkRead.mockClear(); });

  it("reads a notification and opens its lead when tapped; read ones stay quiet", async () => {
    mockList = {
      total: 2, unread: 1,
      notifications: [
        { id: "n1", type: "LEAD_ASSIGNED", title: "New lead assigned", body: "Omar Haddad", readAt: null, createdAt: "2026-12-11T07:30:00.000Z", lead: { id: "l1", fullName: "Omar Haddad" } },
        { id: "n2", type: "INBOX_ASSIGNED", title: "Conversation assigned", body: "Lina", readAt: "2026-12-10T08:00:00.000Z", createdAt: "2026-12-10T07:00:00.000Z", lead: null },
      ],
    };
    await render(<SafeAreaProvider initialMetrics={metrics}><NotificationsScreen /></SafeAreaProvider>);
    await fireEvent.press(screen.getByRole("button", { name: /^Unread, New lead assigned, Omar Haddad/ }));
    expect(mockMarkRead).toHaveBeenCalledWith("n1");
    expect(mockNavigate).toHaveBeenCalledWith({ pathname: "/lead/[leadId]", params: { leadId: "l1" } });
    await fireEvent.press(screen.getByRole("button", { name: /^Conversation assigned/ }));
    expect(mockMarkRead).toHaveBeenCalledTimes(1);
    expect(mockNavigate).toHaveBeenLastCalledWith("/inbox");
  });

  it("opens the approvals for a request, not the lead it names", async () => {
    mockList = {
      total: 1, unread: 0,
      notifications: [{ id: "n3", type: "APPROVAL_REQUESTED", title: "Approval needed: Idle leads", body: "Reassign Omar Haddad.", readAt: "2026-12-11T07:40:00.000Z", createdAt: "2026-12-11T07:30:00.000Z", lead: { id: "l1", fullName: "Omar Haddad" } }],
    };
    await render(<SafeAreaProvider initialMetrics={metrics}><NotificationsScreen /></SafeAreaProvider>);
    await fireEvent.press(screen.getByRole("button", { name: /^Approval needed/ }));
    expect(mockNavigate).toHaveBeenLastCalledWith("/approvals");
  });

  it("says when there is nothing", async () => {
    mockList = { total: 0, unread: 0, notifications: [] };
    await render(<SafeAreaProvider initialMetrics={metrics}><NotificationsScreen /></SafeAreaProvider>);
    expect(screen.getByText("No Notifications")).toBeOnTheScreen();
  });
});
