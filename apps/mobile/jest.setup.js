// Reanimated runs on the UI thread in the app; under Jest its own mock runs animations synchronously.
jest.mock("react-native-reanimated", () => require("react-native-reanimated/mock"));

// Screens render the offline banner; under Jest the phone is online and network events are not subscribed.
jest.mock("expo-network", () => ({
  useNetworkState: () => ({ isConnected: true, isInternetReachable: true }),
  addNetworkStateListener: () => ({ remove: () => undefined }),
}));

// Gestures do not run under Jest, and Gesture Handler's real module starts native bindings that
// fail there. Detectors render their children, gestures accept any settings: tests check what the
// screen says and does, not finger movements.
jest.mock("react-native-gesture-handler", () => {
  const { View, ScrollView, FlatList, Switch, TextInput } = require("react-native");
  const gesture = () => new Proxy({}, { get: () => () => gesture() });
  return {
    GestureHandlerRootView: View,
    GestureDetector: ({ children }) => children,
    Gesture: new Proxy({}, { get: () => () => gesture() }),
    ScrollView, FlatList, Switch, TextInput,
    State: {},
    Directions: {},
  };
});

// The Action Button shows its success for a moment before the screen moves on; tests check what the
// screen does, so here it moves at once (components/ui/action-button.test.tsx turns the moment on).
require("./src/lib/action-hold").setSuccessHold(0);
