// Reanimated runs on the UI thread in the app; under Jest its own mock runs animations synchronously.
jest.mock("react-native-reanimated", () => require("react-native-reanimated/mock"));

// Screens render the offline banner; under Jest the phone is online and network events are not subscribed.
jest.mock("expo-network", () => ({
  useNetworkState: () => ({ isConnected: true, isInternetReachable: true }),
  addNetworkStateListener: () => ({ remove: () => undefined }),
}));
