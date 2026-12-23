import { act, renderHook } from "@testing-library/react-native";

import { DURATION } from "@/lib/motion";

import { cardAvatar, flightPath, forgetCardAvatar, leadAnimation, openLeadFromCard, rememberCardAvatar, useScreenShown } from "./lead-transition";

const mockPush = jest.fn();
let mockTransition: ((event: { data: { closing: boolean } }) => void) | null = null;
const mockNavigation = {
  addListener: (_type: string, listener: typeof mockTransition) => { mockTransition = listener; return () => { mockTransition = null; }; },
};
jest.mock("expo-router", () => ({ router: { push: (...args: unknown[]) => mockPush(...args) }, useNavigation: () => mockNavigation }));

describe("Moving from a lead's card into the lead", () => {
  it("fades from a card, and keeps the platform's transition from anywhere else", () => {
    openLeadFromCard("l1");
    const { params } = mockPush.mock.calls[0]![0] as { params: object };
    expect(params).toEqual({ leadId: "l1", from: "card" });
    expect(leadAnimation(params)).toMatchObject({ animation: "fade" });
    expect(leadAnimation({ leadId: "l1" })).toBeNull();
    expect(leadAnimation(undefined)).toBeNull();
  });

  it("remembers only the card just pressed", () => {
    const frame = { x: 30, y: 400, size: 46 };
    rememberCardAvatar("l1", frame);
    expect(cardAvatar("l1")).toEqual(frame);
    expect(cardAvatar("l2")).toBeNull();
    forgetCardAvatar();
    expect(cardAvatar("l1")).toBeNull();
  });

  it("starts the avatar centred on the card's, at its size, wherever the screen's corner is", () => {
    const path = flightPath({ x: 30, y: 400, size: 44 }, { x: 151, y: 110, size: 88 }, { x: 0, y: 24 });
    expect(path).toEqual({ left: 151, top: 86, dx: 52 - 195, dy: 422 - 154, scale: 0.5 });
  });

  describe("waiting for the screen", () => {
    beforeEach(() => { jest.useFakeTimers(); });
    afterEach(() => { jest.useRealTimers(); });

    it("holds the avatar until the lead's screen is on the display", async () => {
      const { result } = await renderHook(() => useScreenShown());
      expect(result.current).toBe(false);
      await act(async () => { mockTransition!({ data: { closing: true } }); });
      expect(result.current).toBe(false);
      await act(async () => { mockTransition!({ data: { closing: false } }); });
      expect(result.current).toBe(true);
    });

    it("moves anyway when the phone never reports the transition", async () => {
      const { result } = await renderHook(() => useScreenShown());
      await act(async () => { jest.advanceTimersByTime(DURATION.enter); });
      expect(result.current).toBe(true);
    });
  });
});
