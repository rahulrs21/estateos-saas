// The Today widget on the Android home screen, through expo-widgets. Its plugin also adds a widget
// extension and an app group to the iPhone app whenever the config has an iPhone app ID; there is
// no iPhone widget yet, and those need their own signing, so it only ever sees the Android half.
// (package.json, expo.autolinking, leaves the library out of the iPhone app for the same reason.)
const withWidgets = require("expo-widgets/app.plugin");

const plugin = withWidgets.default ?? withWidgets;

module.exports = function withAndroidWidget(config, props) {
  const { ios, ...android } = config;
  const result = plugin(android, { ...props, enableAndroid: true });
  return ios ? { ...result, ios } : result;
};
