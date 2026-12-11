import { render, screen } from "@testing-library/react-native";
import { Text } from "react-native";

import { Avatar, avatarIndex } from "./avatar";
import { GlassSurface } from "./glass";
import { Gradient } from "./gradient";
import { IconButton } from "./icon-button";

describe("visual effects", () => {
  it("draw a gradient with its content on top", async () => {
    await render(<Gradient colors={["#12a483", "#087563"]} style={{ height: 10 }}><Text>Inside</Text></Gradient>);
    expect(screen.getByText("Inside")).toBeOnTheScreen();
  });

  it("puts content on a glass surface", async () => {
    await render(<GlassSurface><Text>On glass</Text></GlassSurface>);
    expect(screen.getByText("On glass")).toBeOnTheScreen();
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
