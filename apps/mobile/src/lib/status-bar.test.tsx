import { act, render, screen } from "@testing-library/react-native";
import { Text } from "react-native";

import { useLightStatusBar, useLightTop } from "./status-bar";

jest.mock("expo-router", () => ({ useFocusEffect: (effect: () => () => void) => jest.requireActual("react").useEffect(effect, [effect]) }));

function Green() { useLightStatusBar(); return null; }
function Root() { return <Text>{useLightTop() ? "light" : "usual"}</Text>; }

it("stays light when the old green screen leaves after the new one arrived", async () => {
  const view = await render(<><Root /><Green key="a" /></>);
  expect(screen.getByText("light")).toBeTruthy();
  await act(async () => { await view.rerender(<><Root /><Green key="a" /><Green key="b" /></>); });
  await act(async () => { await view.rerender(<><Root /><Green key="b" /></>); });
  expect(screen.getByText("light")).toBeTruthy();
  await act(async () => { await view.rerender(<><Root /></>); });
  expect(screen.getByText("usual")).toBeTruthy();
});
