import { fireEvent, render, screen } from "@testing-library/react-native";

import { Button } from "./button";
import { ListRow, ListSection } from "./list";
import { TextField } from "./text-field";

describe("Button", () => {
  it("is announced as a button and reports presses", async () => {
    const onPress = jest.fn();
    await render(<Button title="Sign in" onPress={onPress} />);
    await fireEvent.press(screen.getByRole("button", { name: "Sign in" }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("ignores presses and says it is busy while loading", async () => {
    const onPress = jest.fn();
    await render(<Button title="Sign in" loading onPress={onPress} />);
    const button = screen.getByRole("button", { name: "Sign in" });
    expect(button).toBeDisabled();
    expect(button).toBeBusy();
    await fireEvent.press(button);
    expect(onPress).not.toHaveBeenCalled();
  });
});

describe("TextField", () => {
  it("shows its error under the field", async () => {
    await render(<TextField label="Email" value="" error="Enter a valid email address." />);
    expect(screen.getByText("Enter a valid email address.")).toBeOnTheScreen();
  });

  it("hides a password until the person asks to see it", async () => {
    await render(<TextField label="Password" password value="secret" />);
    expect(screen.getByLabelText("Password")).toHaveProp("secureTextEntry", true);
    await fireEvent.press(screen.getByRole("button", { name: "Show password" }));
    expect(screen.getByLabelText("Password")).toHaveProp("secureTextEntry", false);
    expect(screen.getByRole("button", { name: "Hide password" })).toBeOnTheScreen();
  });
});

describe("ListRow", () => {
  it("is a button only when it does something", async () => {
    const onPress = jest.fn();
    await render(
      <ListSection title="Company">
        <ListRow title="Demo Realty" onPress={onPress} />
        <ListRow title="Version" detail="0.1.0" />
      </ListSection>,
    );
    await fireEvent.press(screen.getByRole("button", { name: "Demo Realty" }));
    expect(onPress).toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: /Version/ })).toBeNull();
    expect(screen.getByLabelText("Version, 0.1.0")).toBeOnTheScreen();
  });
});
