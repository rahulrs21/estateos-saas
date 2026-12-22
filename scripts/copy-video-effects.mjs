import { copyFileSync, existsSync, mkdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/*
 * Video call backgrounds run in the browser with MediaPipe's WebAssembly files. They are copied from
 * the installed package into public/ (git-ignored), so the browser loads them from EstateOS itself and
 * they always match the installed version. Runs before `dev`, `build` and the browser tests.
 */
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const from = join(root, "node_modules", "@mediapipe", "tasks-vision", "wasm"), to = join(root, "public", "video-effects", "wasm");
mkdirSync(to, {recursive: true});
for (const file of ["vision_wasm_internal.js", "vision_wasm_internal.wasm", "vision_wasm_nosimd_internal.js", "vision_wasm_nosimd_internal.wasm"]) {
  const source = join(from, file), target = join(to, file);
  if (!existsSync(target) || statSync(target).size !== statSync(source).size) copyFileSync(source, target);
}
