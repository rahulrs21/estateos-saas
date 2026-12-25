import { render, screen } from "@testing-library/react-native";
import { Text } from "react-native";

import { restingSide, SCROLL_AFTER, SWIPE_AFTER, SwipeRow } from "./swipe-row";

describe("SwipeRow", () => {
  it("lets a scroll win over a thumb's sideways drift", () => {
    // Android starts scrolling at 8 pt; the row must have given up by then, long before it would swipe.
    expect(SCROLL_AFTER).toBeLessThanOrEqual(8);
    expect(SWIPE_AFTER).toBeGreaterThan(SCROLL_AFTER * 2);
  });

  it("opens the side it was pulled to, and closes after a short pull or a flick back", () => {
    expect(restingSide(60, 0, 130, 130)).toBe(1);
    expect(restingSide(-60, 0, 130, 130)).toBe(-1);
    expect(restingSide(12, 0, 130, 130)).toBe(0);
    expect(restingSide(60, -2000, 130, 130)).toBe(0);
    expect(restingSide(60, 0, 0, 130)).toBe(0);
  });

  it("keeps the hidden actions away from screen readers", async () => {
    await render(<SwipeRow id="a" left={() => <Text>Call</Text>}><Text>Karim Mansour</Text></SwipeRow>);
    expect(screen.getByText("Karim Mansour")).toBeTruthy();
    expect(screen.queryByText("Call")).toBeNull();
  });
});
