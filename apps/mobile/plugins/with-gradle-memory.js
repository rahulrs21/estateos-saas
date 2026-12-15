// Keeps the Android build inside the memory of EAS's build machine. With Skia, the build was killed
// twice ("Gradle build daemon disappeared unexpectedly", 2026-12-15), the second time while compiling
// C++ for four processor types at once. So:
// - Only the processor types needed: development builds go to real phones (64-bit ARM, every
//   current Android phone); other builds add 32-bit ARM for older phones. The two x86 types are
//   for emulators only.
// - Fewer Gradle workers, Kotlin compiling inside Gradle's own process, and a moderate Gradle heap
//   so the C++ compiler has memory left.
// - Skia's native code without debug information (the third build died while linking it): its
//   prebuilt libraries are huge, and debug information multiplies the linker's memory. Our own
//   code keeps its debug information.
const { withGradleProperties, withProjectBuildGradle } = require("@expo/config-plugins");

const MARKER = "// estateos: skia without debug information";
const SKIA_BLOCK = `
${MARKER}
subprojects { project ->
  if (project.name == "shopify_react-native-skia") {
    project.afterEvaluate {
      project.android.defaultConfig.externalNativeBuild.cmake.cppFlags "-g0"
      project.android.defaultConfig.externalNativeBuild.cmake.cFlags "-g0"
    }
  }
}
`;

module.exports = function withGradleMemory(config, { architectures = "armeabi-v7a,arm64-v8a" } = {}) {
  const settings = {
    "org.gradle.jvmargs": "-Xmx3072m -XX:MaxMetaspaceSize=768m",
    "org.gradle.workers.max": "2",
    "kotlin.compiler.execution.strategy": "in-process",
    reactNativeArchitectures: architectures,
  };
  config = withGradleProperties(config, gradle => {
    for (const [key, value] of Object.entries(settings)) {
      gradle.modResults = gradle.modResults.filter(item => !(item.type === "property" && item.key === key));
      gradle.modResults.push({ type: "property", key, value });
    }
    return gradle;
  });
  return withProjectBuildGradle(config, build => {
    if (build.modResults.language === "groovy" && !build.modResults.contents.includes(MARKER)) {
      build.modResults.contents += SKIA_BLOCK;
    }
    return build;
  });
};
