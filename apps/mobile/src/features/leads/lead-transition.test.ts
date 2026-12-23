import { cardAvatar, flightPath, forgetCardAvatar, leadAnimation, openLeadFromCard, rememberCardAvatar } from "./lead-transition";

const mockPush = jest.fn();
jest.mock("expo-router", () => ({ router: { push: (...args: unknown[]) => mockPush(...args) } }));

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
});
