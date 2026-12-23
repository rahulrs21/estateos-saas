import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    ".tmp/**",
    ".agents/**",
    ".claude/**",
    ".dataconnect/**",
    "dataconnect/.dataconnect/**",
    "src/dataconnect-admin-generated/**",
    "src/dataconnect-admin-generated-messaging/**",
    "src/dataconnect-generated/**",
    "next-env.d.ts",
    // The Expo app has its own ESLint config and dependencies (npm run mobile:lint).
    "apps/**",
    // Copied from node_modules by scripts/copy-video-effects.mjs
    "public/video-effects/**",
  ]),
]);

export default eslintConfig;
