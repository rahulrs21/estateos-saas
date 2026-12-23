import type { MobileNotifications } from "@estateos/shared/mobile";
import { QueryClient } from "@tanstack/react-query";

import { markLocally, notificationKeys } from "./notifications";

jest.mock("@/auth/session", () => ({}));

const item = (id: string, readAt: string | null) => ({
  id, type: "LEAD_ASSIGNED" as const, title: "New lead", body: "Karim Mansour", readAt, createdAt: "2026-12-16T06:00:00.000Z", lead: null,
});
const list = (): MobileNotifications => ({ notifications: [item("a", null), item("b", null), item("c", "2026-12-16T07:00:00.000Z")], total: 3, unread: 2 });

// No garbage-collection timer, so Jest can exit when the tests end.
const newClient = () => new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });

describe("Reading notifications at once", () => {
  it("marks one read and lowers the count, keeping the old list to put back", async () => {
    const client = newClient();
    client.setQueryData(notificationKeys.all("c1"), list());
    const { previous } = await markLocally(client, "c1", entry => entry.id === "a");
    const now = client.getQueryData<MobileNotifications>(notificationKeys.all("c1"))!;
    expect(now.unread).toBe(1);
    expect(now.notifications[0]!.readAt).not.toBeNull();
    expect(now.notifications[1]!.readAt).toBeNull();
    expect(previous?.unread).toBe(2);
  });

  it("reads all without counting the already-read ones again", async () => {
    const client = newClient();
    client.setQueryData(notificationKeys.all("c1"), list());
    await markLocally(client, "c1", () => true);
    const now = client.getQueryData<MobileNotifications>(notificationKeys.all("c1"))!;
    expect(now.unread).toBe(0);
    expect(now.notifications.every(entry => entry.readAt)).toBe(true);
    expect(now.notifications[2]!.readAt).toBe("2026-12-16T07:00:00.000Z");
  });
});
