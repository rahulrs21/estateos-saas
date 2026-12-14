import { cssInterop } from "nativewind";
import Animated from "react-native-reanimated";

/*
 * NativeWind styles React Native's own components; animated views must be registered once to take
 * className too. Imported for its side effect by the root layout and by components that use it.
 */
cssInterop(Animated.View, { className: "style" });
