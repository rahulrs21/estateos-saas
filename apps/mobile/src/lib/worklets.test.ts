import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/*
 * What runs on every frame runs on the UI thread, where only worklets exist. Calling a plain function
 * there crashes the app on a phone, and every other test passes, because Jest has one thread.
 */
const SOURCE = join(__dirname, "..");
const files = readdirSync(SOURCE, { recursive: true, encoding: "utf8" }).filter(name => /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name));
const texts = files.map(name => ({ name, text: readFileSync(join(SOURCE, name), "utf8") }));

/** Reanimated's own, and what JavaScript has everywhere. */
const KNOWN = new Set(["interpolate", "interpolateColor", "withSpring", "withTiming", "withDelay", "withSequence", "scheduleOnRN", "Number", "String", "if", "for", "while", "switch", "return"]);
const worklets = new Set(texts.flatMap(({ text }) => [...text.matchAll(/(?:function (\w+)\([^{]*\{|const (\w+) = (?:useCallback\()?\([^{]*\{)\s*"worklet"/g)].map(match => match[1] ?? match[2]!)));

/** The text between a call's round brackets. */
function inside(text: string, open: number) {
  let depth = 0;
  for (let at = open; at < text.length; at += 1) {
    if (text[at] === "(") depth += 1;
    if (text[at] === ")" && (depth -= 1) === 0) return text.slice(open + 1, at);
  }
  return "";
}

it("calls only worklets while something moves", () => {
  const animated = texts.flatMap(({ name, text }) => [...text.matchAll(/\b(?:useAnimatedStyle|useAnimatedProps|useDerivedValue)\(/g)].map(match => ({ name, body: inside(text, match.index + match[0].length - 1) })));
  expect(animated.length).toBeGreaterThan(20);
  const plain = animated.flatMap(({ name, body }) => [...body.matchAll(/(?<![.\w])([a-zA-Z_]\w*)\(/g)].map(match => match[1]!).filter(called => !KNOWN.has(called) && !worklets.has(called)).map(called => `${name}: ${called}`));
  expect(plain).toEqual([]);
});
