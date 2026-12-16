// babel-preset-expo with its defaults (React Compiler, the Reanimated worklets plugin).
// NativeWind's JSX transform (jsxImportSource "nativewind" and "nativewind/babel") is left out on
// purpose: no screen uses className (AGENTS.md: style with the tokens, no NativeWind), and on
// Android it dropped Pressable styles given as a function ({ pressed }) => …, so rows such as
// ListRow lost their row layout and padding (2026-12-16).
module.exports = function (api) {
  api.cache(true);
  return {
    presets: ["babel-preset-expo"],
  };
};
