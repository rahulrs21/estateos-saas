import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { checkSharedPurity } from "../scripts/check-shared-purity.mjs";

function fixture(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "estateos-shared-"));
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), text);
  }
  return { dir, cleanup: () => fs.rmSync(dir, { recursive: true, force: true }) };
}

test("the real shared package only reaches portable code", () => {
  const sourceDir = path.resolve("packages/shared/src");
  const entries = fs.readdirSync(sourceDir).filter(name => name.endsWith(".ts")).map(name => path.join(sourceDir, name));
  const { files, problems } = checkSharedPurity(entries);
  assert.deepEqual(problems, []);
  assert.ok(files.includes("src/modules/leads/types.ts"), "follows re-exports into the web modules");
});

test("relative imports and zod are allowed, and imports are followed", () => {
  const { dir, cleanup } = fixture({
    "entry.ts": 'export * from "./model";\nimport type { Thing } from "./types";\n',
    "model.ts": 'import { z } from "zod";\nexport const schema = z.string();\n',
    "types.ts": "export interface Thing { window: string }\nexport const pick = (thing: { document: string }) => thing.document;\n",
  });
  try {
    const { files, problems } = checkSharedPurity([path.join(dir, "entry.ts")], { root: dir });
    assert.deepEqual(problems, []);
    assert.deepEqual(files, ["entry.ts", "model.ts", "types.ts"]);
  } finally { cleanup(); }
});

test("framework, server, Node and alias imports are rejected, including type-only ones", () => {
  const { dir, cleanup } = fixture({
    "entry.ts": [
      'import { useState } from "react";',
      'import "server-only";',
      'import { cookies } from "next/headers";',
      'import fs from "node:fs";',
      'import type { Session } from "@/lib/auth/session";',
      'export * from "./deep";',
    ].join("\n"),
    "deep.ts": 'import type { App } from "firebase-admin/app";\nexport type A = App;\n',
  });
  try {
    const { problems } = checkSharedPurity([path.join(dir, "entry.ts")], { root: dir });
    for (const name of ["react", "server-only", "next/headers", "node:fs", "@/lib/auth/session", "firebase-admin/app"]) {
      assert.ok(problems.some(problem => problem.includes(`"${name}"`)), `rejects ${name}`);
    }
  } finally { cleanup(); }
});

test("React files and browser globals are rejected", () => {
  const { dir, cleanup } = fixture({
    "entry.ts": 'export * from "./ui";\nexport * from "./storage";\n',
    "ui.tsx": "export const Badge = () => null;\n",
    "storage.ts": 'export const read = () => window.localStorage.getItem("x");\nexport const title = () => document.title;\n',
  });
  try {
    const { problems } = checkSharedPurity([path.join(dir, "entry.ts")], { root: dir });
    assert.ok(problems.some(problem => problem.startsWith("ui.tsx")), "rejects .tsx");
    assert.ok(problems.some(problem => problem.includes('"window"')), "rejects window");
    assert.ok(problems.some(problem => problem.includes('"document"')), "rejects document");
  } finally { cleanup(); }
});

test("an unresolvable relative import is reported", () => {
  const { dir, cleanup } = fixture({ "entry.ts": 'export * from "./missing";\n' });
  try {
    const { problems } = checkSharedPurity([path.join(dir, "entry.ts")], { root: dir });
    assert.equal(problems.length, 1);
    assert.match(problems[0], /cannot resolve "\.\/missing"/);
  } finally { cleanup(); }
});
