import { MutationObserver, type QueryClient } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";

import { SAVES, savesWhen } from "@/lib/haptics";

import { createQueryClient } from "./query-client";

jest.mock("expo-haptics", () => ({
  NotificationFeedbackType: { Success: "success", Error: "error" },
  notificationAsync: jest.fn(() => Promise.resolve()),
}));

const vibrate = jest.mocked(Haptics.notificationAsync);

describe("Vibration on saves", () => {
  let client: QueryClient;
  beforeEach(() => { vibrate.mockClear(); client = createQueryClient(); });
  afterEach(() => client.clear());

  it("vibrates once when a save succeeds", async () => {
    await new MutationObserver(client, { mutationFn: async () => "ok", meta: SAVES }).mutate();
    expect(vibrate.mock.calls).toEqual([["success"]]);
  });

  it("stays silent when the server refuses", async () => {
    const save = new MutationObserver(client, { mutationFn: async () => { throw new Error("refused"); }, meta: SAVES });
    await expect(save.mutate()).rejects.toThrow("refused");
    expect(vibrate).not.toHaveBeenCalled();
  });

  it("stays silent for requests that are not saves, like marking a conversation read", async () => {
    await new MutationObserver(client, { mutationFn: async () => "ok" }).mutate();
    expect(vibrate).not.toHaveBeenCalled();
  });

  it("asks the answer when a success may not be a save", async () => {
    const meta = savesWhen<{ sent: boolean }>(result => result.sent);
    await new MutationObserver(client, { mutationFn: async () => ({ sent: false }), meta }).mutate();
    expect(vibrate).not.toHaveBeenCalled();
    await new MutationObserver(client, { mutationFn: async () => ({ sent: true }), meta }).mutate();
    expect(vibrate).toHaveBeenCalledTimes(1);
  });
});
