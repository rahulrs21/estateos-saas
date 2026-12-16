// babel-preset-expo with its defaults (React Compiler, the Reanimated worklets plugin), plus
// NativeWind, which compiles className into styles for the gluestack-ui components.
module.exports = function (api) {
  api.cache(true);
  return {
    presets: [["babel-preset-expo", { jsxImportSource: "nativewind" }], "nativewind/babel"],
  };
};
