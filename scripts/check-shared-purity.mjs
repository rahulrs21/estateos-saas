#!/usr/bin/env node
/**
 * Keeps packages/shared runnable in the mobile app. Starting from each packages/shared/src/*.ts
 * entry, it follows every import (type imports too, since the mobile type check reads them) and
 * fails when a reached file:
 *   - imports a package other than ALLOWED_PACKAGES (react, next, server-only, node:*, firebase...),
 *   - uses the "@/..." alias (it points at a different folder in each app),
 *   - is a .tsx/.jsx file (React UI), or
 *   - reads a browser global (window, document, localStorage, sessionStorage, navigator).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

export const ALLOWED_PACKAGES = new Set(["zod"]);
const BROWSER_GLOBALS = new Set(["window", "document", "localStorage", "sessionStorage", "navigator"]);
const EXTENSIONS = [".ts", ".mts", "/index.ts"];

function resolveRelative(fromFile, specifier) {
  const base = path.resolve(path.dirname(fromFile), specifier);
  if (/\.(m?ts|tsx|jsx?)$/.test(base) && fs.existsSync(base)) return base;
  for (const extension of [...EXTENSIONS, ".tsx", ".jsx", ".js"]) {
    if (fs.existsSync(base + extension)) return base + extension;
  }
  return null;
}

function packageName(specifier) {
  if (specifier.startsWith("@")) return specifier.split("/").slice(0, 2).join("/");
  return specifier.split("/")[0];
}

function browserGlobalUses(sourceFile) {
  const found = [];
  const visit = node => {
    if (ts.isIdentifier(node) && BROWSER_GLOBALS.has(node.text)) {
      const parent = node.parent;
      const isMemberName = parent && ts.isPropertyAccessExpression(parent) && parent.name === node;
      const isDeclarationName = parent && (ts.isPropertyAssignment(parent) || ts.isPropertySignature(parent) || ts.isParameter(parent) || ts.isVariableDeclaration(parent) || ts.isBindingElement(parent)) && parent.name === node;
      if (!isMemberName && !isDeclarationName) {
        const { line } = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile));
        found.push({ name: node.text, line: line + 1 });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return found;
}

/** @returns {{files: string[], problems: string[]}} */
export function checkSharedPurity(entries, { root = process.cwd() } = {}) {
  const problems = [];
  const seen = new Set();
  const queue = entries.map(entry => path.resolve(entry));
  const show = file => path.relative(root, file).replaceAll("\\", "/");

  while (queue.length) {
    const file = queue.shift();
    if (seen.has(file)) continue;
    seen.add(file);
    if (/\.(tsx|jsx)$/.test(file)) {
      problems.push(`${show(file)}: React files (.tsx/.jsx) cannot be shared with the mobile app.`);
      continue;
    }
    const text = fs.readFileSync(file, "utf8");
    const { importedFiles } = ts.preProcessFile(text, true, true);
    for (const { fileName: specifier } of importedFiles) {
      if (specifier.startsWith(".")) {
        const target = resolveRelative(file, specifier);
        if (target) queue.push(target);
        else problems.push(`${show(file)}: cannot resolve "${specifier}".`);
      } else if (specifier.startsWith("@/")) {
        problems.push(`${show(file)}: imports "${specifier}". Use a relative import; "@/" means a different folder in each app.`);
      } else if (!ALLOWED_PACKAGES.has(packageName(specifier))) {
        problems.push(`${show(file)}: imports "${specifier}", which the mobile app cannot run. Allowed packages: ${[...ALLOWED_PACKAGES].join(", ")}.`);
      }
    }
    const sourceFile = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
    for (const use of browserGlobalUses(sourceFile)) {
      problems.push(`${show(file)}:${use.line}: uses the browser global "${use.name}".`);
    }
  }
  return { files: [...seen].map(show).sort(), problems };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const sourceDir = path.join(root, "packages", "shared", "src");
  const entries = fs.readdirSync(sourceDir).filter(name => name.endsWith(".ts")).map(name => path.join(sourceDir, name));
  const { files, problems } = checkSharedPurity(entries, { root });
  if (problems.length) {
    console.error(`packages/shared reaches code the mobile app cannot run:\n${problems.map(problem => `  - ${problem}`).join("\n")}`);
    process.exit(1);
  }
  console.log(`packages/shared is portable (${files.length} files checked).`);
}
