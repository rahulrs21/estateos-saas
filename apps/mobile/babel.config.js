// babel-preset-expo with its defaults (React Compiler, the Reanimated worklets plugin).
// Screens are styled with StyleSheet and the tokens in src/theme (AGENTS.md); there is no class-name
// styling. NativeWind's JSX transform, once here, dropped Pressable styles given as a function on
// Android, so rows lost their layout (2026-12-16); NativeWind was removed on 2026-12-17.
module.exports = function (api) {
  api.cache(true);
  return {
    presets: ["babel-preset-expo"],
  };
};
