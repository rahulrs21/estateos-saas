// Reanimated runs on the UI thread in the app; under Jest its own mock runs animations synchronously.
jest.mock("react-native-reanimated", () => require("react-native-reanimated/mock"));
