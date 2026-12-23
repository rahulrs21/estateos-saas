import { Directory, File, Paths } from "expo-file-system";
import { useCallback, useState } from "react";

/*
 * Recent searches, kept on this phone for each company and list (leads, inbox, inventory, or "all" for the search across them). They
 * can hold client names, so sign-out deletes them with the rest of the company's data.
 */

export type SearchScope = "all" | "leads" | "inbox" | "inventory";

export const RECENT_LIMIT = 6;
const MIN_LENGTH = 2;

const folder = () => new Directory(Paths.document, "recent-searches");
const fileFor = (companyId: string, scope: SearchScope) => new File(folder(), `${encodeURIComponent(companyId)}-${scope}.json`);

/** The newest term first; the same term (any case) only once; at most RECENT_LIMIT. Too short a term is not kept. */
export function addRecent(terms: readonly string[], term: string): string[] {
  const clean = term.trim().replace(/\s+/g, " ");
  if (clean.length < MIN_LENGTH) return [...terms];
  return [clean, ...terms.filter(existing => existing.toLowerCase() !== clean.toLowerCase())].slice(0, RECENT_LIMIT);
}

export function parseRecent(text: string | null): string[] {
  try {
    const value: unknown = text ? JSON.parse(text) : null;
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string").slice(0, RECENT_LIMIT) : [];
  } catch {
    return [];
  }
}

function read(companyId: string, scope: SearchScope): string[] {
  try {
    const file = fileFor(companyId, scope);
    return parseRecent(file.exists ? file.textSync() : null);
  } catch {
    return [];
  }
}

function write(companyId: string, scope: SearchScope, terms: string[]) {
  try {
    const dir = folder();
    if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
    const file = fileFor(companyId, scope);
    if (terms.length) file.write(JSON.stringify(terms));
    else if (file.exists) file.delete();
  } catch {
    // Not kept this time; searching still works.
  }
}

/** Every company's recent searches on this phone: sign-out calls this. */
export function clearAllRecentSearches() {
  try {
    const dir = folder();
    if (dir.exists) dir.delete();
  } catch {
    // Nothing to clear, or the phone refused: they are only search terms.
  }
}

/** A list's recent searches: `remember` a term when it was used, `clear` them all. */
export function useRecentSearches(companyId: string, scope: SearchScope) {
  const [state, setState] = useState(() => ({ key: `${companyId}:${scope}`, terms: read(companyId, scope) }));
  // Another company (or list): its own terms.
  const key = `${companyId}:${scope}`;
  const terms = state.key === key ? state.terms : read(companyId, scope);
  if (state.key !== key) setState({ key, terms });

  const remember = useCallback((term: string) => {
    const next = addRecent(terms, term);
    if (next.join("\n") === terms.join("\n")) return;
    write(companyId, scope, next);
    setState({ key, terms: next });
  }, [companyId, scope, key, terms]);

  const clear = useCallback(() => {
    write(companyId, scope, []);
    setState({ key, terms: [] });
  }, [companyId, scope, key]);

  return { terms, remember, clear };
}
