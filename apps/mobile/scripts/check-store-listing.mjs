/*
 * Checks the store listing drafts in docs/mobile/STORE_LISTING.md against the stores' character limits.
 * Run from the repository root: node apps/mobile/scripts/check-store-listing.mjs
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const text = readFileSync(join(root, "docs", "mobile", "STORE_LISTING.md"), "utf8").replace(/\r\n/g, "\n");

const failures = [];
function check(label, value, limit) {
  const length = [...value].length;
  const ok = length <= limit;
  if (!ok) failures.push(label);
  console.log(`${ok ? "ok  " : "FAIL"} ${String(length).padStart(4)} / ${limit}  ${label}`);
}

// The "Names" table: | Field | Store | Limit | Draft |
const names = text.slice(text.indexOf("### Names"), text.indexOf("### Description"));
for (const line of names.split("\n")) {
  const cells = line.split("|").map(cell => cell.trim());
  const limit = Number(cells[3]);
  if (cells.length >= 5 && Number.isFinite(limit) && limit > 0) check(`${cells[1]} (${cells[2]})`, cells[4] ?? "", limit);
}

const start = text.indexOf("<!-- description:start -->");
const end = text.indexOf("<!-- description:end -->");
if (start < 0 || end < 0) failures.push("description markers");
else check("Description (both stores)", text.slice(start + "<!-- description:start -->".length, end).trim(), 4000);

const keywords = names.split("\n").find(line => line.startsWith("| Keywords"));
if (keywords && /,\s/.test(keywords.split("|")[4] ?? "")) failures.push("Keywords: no spaces after commas (they count)");

if (failures.length) {
  console.error(`\n${failures.length} problem(s): ${failures.join("; ")}`);
  process.exit(1);
}
console.log("\nAll store listing texts fit.");
