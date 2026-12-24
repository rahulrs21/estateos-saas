import type { MobileInvitation, MobileTeamMember } from "@estateos/shared/mobile";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { Alert, Share } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import { teamChangeRequest, teamPath } from "@/api/team";
import TeamInviteScreen from "@/app/(app)/team-invite";
import TeamScreen from "@/app/(app)/team";

const mockPush = jest.fn();
const mockBack = jest.fn();
const mockChange = jest.fn();
const mockInvite = jest.fn();
const mockToast = jest.fn();
const mockShow = jest.fn();
let mockRole = "OWNER";
let mockQueries: unknown[] = [];
let mockList: Record<string, unknown>;

jest.mock("@/auth/session", () => ({}));
jest.mock("expo-router", () => ({
  router: { push: (...args: unknown[]) => mockPush(...args), back: () => mockBack() },
  Stack: { Screen: () => null },
  usePreventRemove: () => () => undefined,
  useFocusEffect: () => undefined,
}));
jest.mock("@/features/company/active-company", () => ({ useActiveCompany: () => ({ company: { id: "c1", name: "Demo Realty", role: mockRole } }) }));
jest.mock("@/components/ui/toast", () => ({ useToast: () => mockToast }));
jest.mock("@/components/ui/action-sheet", () => ({ useActionSheet: () => ({ show: mockShow, sheet: null }) }));
jest.mock("@/api/team", () => ({
  ...jest.requireActual("@/api/team"),
  useTeam: (_company: string, filters: unknown, enabled: boolean) => { mockQueries.push([filters, enabled]); return mockList; },
  useTeamChange: () => ({ mutate: mockChange, isPending: false }),
  useInvite: () => ({ mutate: mockInvite, isPending: false }),
}));
jest.mock("@shopify/flash-list", () => ({ FlashList: jest.requireActual("react-native").FlatList }));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const show = (element: ReactElement) => render(<SafeAreaProvider initialMetrics={metrics}>{element}</SafeAreaProvider>);
const member = (extra: Partial<MobileTeamMember> = {}): MobileTeamMember => ({ id: "m1", name: "Sara Khan", email: "sara@example.com", role: "AGENT", status: "ACTIVE", isYou: false, canManage: true, ...extra });
const invitation = (extra: Partial<MobileInvitation> = {}): MobileInvitation => ({ id: "i1", email: "omar@example.com", role: "MANAGER", state: "PENDING", delivery: "PREVIEW", expiresAt: "2026-12-31T08:00:00.000Z", canRenew: true, canReinvite: false, ...extra });
const list = (members: MobileTeamMember[], invitations: MobileInvitation[] = []) => ({
  data: { pages: [{ companyId: "c1", page: 1, total: members.length, hasNext: false, members, invitations }] }, isPending: false, isError: false, error: null,
  refetch: jest.fn(), hasNextPage: false, isFetchingNextPage: false, fetchNextPage: jest.fn(),
});
type Choice = { label?: string; text?: string; onPress?: () => void };
const pick = (choices: Choice[], name: string) => act(async () => choices.find(choice => (choice.label ?? choice.text) === name)!.onPress!());
const choices = () => mockShow.mock.calls.at(-1)[0].actions as Choice[];

let alert: jest.SpyInstance;
const answers = () => alert.mock.calls.at(-1)[2] as Choice[];
beforeEach(() => {
  jest.clearAllMocks();
  mockRole = "OWNER"; mockQueries = []; mockList = list([member()]);
  alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
});
afterEach(() => alert.mockRestore());

describe("Team", () => {
  it("changes a role only after asking, and offers just the other roles below the member's own", async () => {
    await show(<TeamScreen />);
    await fireEvent.press(screen.getByRole("button", { name: "Sara Khan, sara@example.com, Agent" }));
    expect(choices().map(choice => choice.label)).toEqual(["Make Admin", "Make Manager", "Suspend"]);
    await pick(choices(), "Make Manager");
    expect(alert.mock.calls[0][0]).toBe("Make Sara Khan a manager?");
    expect(mockChange).not.toHaveBeenCalled();
    await pick(answers(), "Change Role");
    expect(mockChange.mock.calls[0][0]).toEqual({ kind: "role", membershipId: "m1", role: "MANAGER" });
  });

  it("does not offer an administrator the Admin role", async () => {
    mockRole = "ADMIN";
    await show(<TeamScreen />);
    await fireEvent.press(screen.getByRole("button", { name: /^Sara/ }));
    expect(choices().map(choice => choice.label)).toEqual(["Make Manager", "Suspend"]);
  });

  it("says before suspending that it cannot be undone, and passes on the server's refusal", async () => {
    await show(<TeamScreen />);
    await fireEvent.press(screen.getByRole("button", { name: /^Sara/ }));
    await pick(choices(), "Suspend");
    expect(alert.mock.calls[0][1]).toMatch(/lose access to Demo Realty.*cannot bring a suspended member back/);
    await pick(answers(), "Suspend");
    expect(mockChange.mock.calls[0][0]).toEqual({ kind: "suspend", membershipId: "m1" });
    await act(async () => mockChange.mock.calls[0][1].onError(new ApiError(403, "FORBIDDEN", "You do not have permission.")));
    expect(alert).toHaveBeenLastCalledWith("The change was not saved", "You do not have permission.");
    expect(mockToast).not.toHaveBeenCalled();
  });

  it("gives no menu for the member themselves or anyone the server protects", async () => {
    mockList = list([member({ id: "me", name: "Rahul", role: "OWNER", isYou: true, canManage: false }), member({ canManage: false, status: "SUSPENDED" })]);
    await show(<TeamScreen />);
    expect(screen.getByText("Rahul (You)")).toBeOnTheScreen();
    expect(screen.getByText("Agent · Suspended")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: /^(Rahul|Sara)/ })).toBeNull();
  });

  it("makes a new link and lets the member share it when no email was sent", async () => {
    const share = jest.spyOn(Share, "share").mockResolvedValue({ action: "sharedAction", activityType: undefined });
    await show(<TeamScreen />);
    mockList = list([], [invitation()]);
    await fireEvent.press(screen.getByText("Invitations"));
    expect(mockQueries.at(-1)).toEqual([{ view: "invitations", search: "", status: null }, true]);
    await fireEvent.press(screen.getByRole("button", { name: /^omar@example.com, Manager · Waiting, Link to share, no email sent, Until/ }));
    expect(choices().map(choice => choice.label)).toEqual(["New Link", "Revoke Invitation"]);
    await pick(choices(), "New Link");
    await pick(answers(), "New Link");
    expect(mockInvite.mock.calls[0][0]).toEqual({ renew: "reissue", membershipId: "i1" });
    await act(async () => mockInvite.mock.calls[0][1].onSuccess({ delivery: { mode: "preview", message: "", previewUrl: "https://estateos.test/invite/accept#t" } }));
    await pick(answers(), "Share Link");
    expect(share).toHaveBeenCalledWith({ message: "https://estateos.test/invite/accept#t" });
    share.mockRestore();
  });

  it("only offers to invite a revoked person again", async () => {
    mockList = list([], [invitation({ state: "REVOKED", canRenew: false, canReinvite: true })]);
    await show(<TeamScreen />);
    await fireEvent.press(screen.getByRole("button", { name: "omar@example.com, Manager · Revoked" }));
    expect(choices().map(choice => choice.label)).toEqual(["Invite Again"]);
    await pick(choices(), "Invite Again");
    expect(mockInvite.mock.calls[0][0]).toEqual({ renew: "reinvite", membershipId: "i1" });
  });

  it("asks the server for nothing when a manager or agent gets here", async () => {
    mockRole = "MANAGER";
    await show(<TeamScreen />);
    expect(mockQueries).toEqual([[{ view: "members", search: "", status: null }, false]]);
    expect(screen.getByText("Not Available")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Invite" })).toBeNull();
    expect(screen.queryByText("Sara Khan")).toBeNull();
  });

  it("offers another try after a failure", async () => {
    mockList = { ...list([]), data: undefined, isError: true, error: new ApiError(0, "OFFLINE", "You are offline.") };
    await show(<TeamScreen />);
    expect(screen.getByText("You are offline.")).toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Try Again"));
    expect(mockList.refetch).toHaveBeenCalled();
  });
});

describe("Invite", () => {
  it("sends nothing until the address is one, then invites with the chosen role", async () => {
    await show(<TeamInviteScreen />);
    await fireEvent.changeText(screen.getByLabelText("Email"), "sara");
    await fireEvent.press(screen.getByRole("button", { name: "Invite" }));
    expect(screen.getByText("Enter a full email address.")).toBeOnTheScreen();
    expect(mockInvite).not.toHaveBeenCalled();
    await fireEvent.changeText(screen.getByLabelText("Email"), " Sara@Example.com ");
    await fireEvent.press(screen.getByRole("radio", { name: "Manager" }));
    await fireEvent.press(screen.getByRole("button", { name: "Invite" }));
    expect(mockInvite.mock.calls[0][0]).toEqual({ email: "sara@example.com", role: "MANAGER" });
    await act(async () => mockInvite.mock.calls[0][1].onSuccess({ delivery: { mode: "accepted", message: "" } }));
    expect(mockBack).toHaveBeenCalled();
    expect(mockToast).toHaveBeenCalledWith("Invitation emailed to sara@example.com");
  });

  it("keeps the form open with the server's reason when it refuses", async () => {
    await show(<TeamInviteScreen />);
    await fireEvent.changeText(screen.getByLabelText("Email"), "sara@example.com");
    await fireEvent.press(screen.getByRole("button", { name: "Invite" }));
    await act(async () => mockInvite.mock.calls[0][1].onError(new ApiError(409, "INVITATION_PENDING", "An invitation for this email is already pending.")));
    expect(screen.getByText("An invitation for this email is already pending.")).toBeOnTheScreen();
    expect(mockBack).not.toHaveBeenCalled();
  });

  it("offers an administrator only managers and agents, and an agent nothing", async () => {
    mockRole = "ADMIN";
    const view = await show(<TeamInviteScreen />);
    expect(screen.queryByRole("radio", { name: "Admin" })).toBeNull();
    expect(screen.getByRole("radio", { name: "Manager" })).toBeOnTheScreen();
    await view.unmount();
    mockRole = "AGENT";
    await show(<TeamInviteScreen />);
    expect(screen.queryByLabelText("Email")).toBeNull();
  });
});

it("uses the web's endpoints", () => {
  expect(teamPath({ view: "members", search: "sa ra", status: "ACTIVE" }, 2)).toMatch(/^\/api\/mobile\/team\?view=members&search=sa(\+|%20)ra&status=ACTIVE&page=2$/);
  expect(teamChangeRequest({ kind: "role", membershipId: "m1", role: "AGENT" })).toEqual({ path: "/api/team/members/role", method: "PATCH", body: { membershipId: "m1", role: "AGENT" } });
  expect(teamChangeRequest({ kind: "suspend", membershipId: "m1" })).toEqual({ path: "/api/team/members/suspend", method: "POST", body: { membershipId: "m1", status: "SUSPENDED" } });
  expect(teamChangeRequest({ kind: "revoke", membershipId: "m1" }).path).toBe("/api/team/invitations/revoke");
});
