// Metro bundles code from outside this folder: packages/shared and the pure web modules it
// re-exports from src/modules (see scripts/check-shared-purity.mjs). This app is not an npm
// workspace of the repo, so it has its own node_modules.
const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");
const { withNativeWind } = require("nativewind/metro");

const projectRoot = __dirname;
const repoRoot = path.resolve(projectRoot, "../..");
const sharedRoot = path.join(repoRoot, "packages/shared");

const config = getDefaultConfig(projectRoot);

config.watchFolders = [sharedRoot, path.join(repoRoot, "src/modules")];

// Native build output is never bundled. On Windows, Metro's fallback watcher walks and watches
// every folder; Gradle creates thousands of folders here (android/, and build, .cxx and .gradle
// inside each native package), and a build running alongside Metro made watch mode time out.
const escapeRegExp = value => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
config.resolver.blockList = [
  ...[config.resolver.blockList ?? []].flat(),
  new RegExp(`^${escapeRegExp(path.join(projectRoot, "android"))}(?:[\\\\/]|$)`),
  /[\\/]node_modules[\\/](?:.*[\\/])?android[\\/](?:build|\.cxx|\.gradle)(?:[\\/]|$)/,
];

// "@estateos/shared/<module>" maps to packages/shared/src/<module>.ts (as in tsconfig.json).
const SHARED_PREFIX = "@estateos/shared/";
const isOutsideApp = file => path.relative(projectRoot, file).startsWith("..");
const isPackageImport = name => !name.startsWith(".") && !path.isAbsolute(name);

config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName.startsWith(SHARED_PREFIX)) {
    const target = path.join(sharedRoot, "src", `${moduleName.slice(SHARED_PREFIX.length)}.ts`);
    return { type: "sourceFile", filePath: target };
  }
  // Shared files resolve packages (e.g. zod) from this app's node_modules, so the app bundles
  // one copy at the version it installed, not the web app's copy.
  if (isPackageImport(moduleName) && context.originModulePath && isOutsideApp(context.originModulePath)) {
    return context.resolveRequest({ ...context, originModulePath: path.join(projectRoot, "package.json") }, moduleName, platform);
  }
  return context.resolveRequest(context, moduleName, platform);
};

// NativeWind turns src/global.css (generated from the web's tokens) and className into styles.
module.exports = withNativeWind(config, { input: "./src/global.css", inlineRem: 16 });
