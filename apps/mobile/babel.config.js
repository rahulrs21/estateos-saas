// NativeWind compiles className into styles (docs/mobile/DESIGN_GUIDE.md). babel-preset-expo keeps
// its defaults: React Compiler (app.config.ts experiments) and the Reanimated worklets plugin.
module.exports = function (api) {
  api.cache(true);
  return {
    presets: [["babel-preset-expo", { jsxImportSource: "nativewind" }], "nativewind/babel"],
  };
};
