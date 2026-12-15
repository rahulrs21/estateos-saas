// babel-preset-expo with its defaults: React Compiler (app.config.ts experiments) and the
// Reanimated worklets plugin.
module.exports = function (api) {
  api.cache(true);
  return { presets: ["babel-preset-expo"] };
};
