import { render, screen } from "@testing-library/react-native";
import { AccessibilityInfo, Switch, Text } from "react-native";

import { Avatar, avatarIndex } from "./avatar";
import { GlassSurface } from "./glass";
import { Gradient } from "./gradient";
import { IconButton } from "./icon-button";
import { ListRow } from "./list";
import { useReduceTransparency } from "./reduce-transparency";

describe("visual effects", () => {
  it("draw a gradient with its content on top", async () => {
    await render(<Gradient colors={["#12a483", "#087563"]} style={{ height: 10 }}><Text>Inside</Text></Gradient>);
    expect(screen.getByText("Inside")).toBeOnTheScreen();
  });

  it("puts content on a glass surface", async () => {
    await render(<GlassSurface><Text>On glass</Text></GlassSurface>);
    expect(screen.getByText("On glass")).toBeOnTheScreen();
  });

  it("follows the iPhone's Reduce Transparency setting (glass turns solid)", async () => {
    const spy = jest.spyOn(AccessibilityInfo, "isReduceTransparencyEnabled").mockResolvedValue(true);
    function Probe() {
      return <Text>{useReduceTransparency() ? "Solid" : "Glass"}</Text>;
    }
    await render(<Probe />);
    expect(await screen.findByText("Solid")).toBeOnTheScreen();
    spy.mockRestore();
  });
});

describe("ListRow", () => {
  it("keeps a switch reachable by screen readers, apart from the row's text", async () => {
    await render(<ListRow title="App lock" subtitle="Face ID" control={<Switch accessibilityLabel="App lock switch" value={false} />} />);
    expect(screen.getByLabelText("App lock, Face ID")).toBeOnTheScreen();
    expect(screen.getByRole("switch", { name: "App lock switch" })).toBeOnTheScreen();
  });
});

describe("Avatar", () => {
  it("gives the same name the same colour, whatever its spacing or case", () => {
    expect(avatarIndex("Omar Haddad", 8)).toBe(avatarIndex("  omar haddad ", 8));
    expect(avatarIndex("Omar Haddad", 8)).toBeGreaterThanOrEqual(0);
    expect(avatarIndex("Omar Haddad", 8)).toBeLessThan(8);
  });

  it("shows initials, hidden from screen readers (the row names the person)", async () => {
    await render(<Avatar name="Aisha Rahman" />);
    expect(screen.getByText("AR", { includeHiddenElements: true })).toBeOnTheScreen();
  });
});

describe("IconButton", () => {
  it("is a named button", async () => {
    const onPress = jest.fn();
    await render(<IconButton icon="plus" label="New lead" tone="brand" onPress={onPress} />);
    expect(screen.getByRole("button", { name: "New lead" })).toBeOnTheScreen();
  });
});
