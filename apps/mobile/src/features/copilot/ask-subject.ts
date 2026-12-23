import { router } from "expo-router";

/** What a question can be about. The Copilot's tools find each of these by its name or reference. */
const ASK_KINDS = ["lead", "property", "contact", "project", "pipeline"] as const;
export type AskKind = (typeof ASK_KINDS)[number];

export interface AskSubject {
  kind: AskKind;
  /** The lead's, contact's or project's name, or the property's reference. */
  name: string;
}

/** The subject from a screen's address, or null for anything unknown (the chat then opens as usual). */
export function askSubject(kind: string | undefined, name: string | undefined): AskSubject | null {
  const known = ASK_KINDS.find(item => item === kind);
  if (!known) return null;
  const clean = (name ?? "").replace(/\s+/g, " ").trim().slice(0, 120);
  if (known === "pipeline") return { kind: known, name: "your pipeline" };
  return clean ? { kind: known, name: clean } : null;
}

/** Opens Ask AI over the current screen, about this record. */
export function askAbout(kind: AskKind, name = "") {
  router.push({ pathname: "/ask-about", params: { kind, name } });
}

/** What the message box starts with, so whatever is typed after it names the record. */
export function askOpening({ kind, name }: AskSubject): string {
  return kind === "pipeline" ? "" : `About ${kind} ${name}: `;
}

/** Ready questions the Copilot's read-only tools can answer for each kind of record. */
export function askQuestions({ kind, name }: AskSubject): string[] {
  switch (kind) {
    case "lead":
      return [`Where does lead ${name} stand, and what should I do next?`, `Which properties match lead ${name}?`, `What should I still ask lead ${name}?`];
    case "property":
      return [`Summarize property ${name} for a client`, `Which of my leads could suit property ${name}?`, `What is the listing status and price of property ${name}?`];
    case "contact":
      return [`Which leads does ${name} have, and where do they stand?`, `What is the next follow-up with ${name}?`];
    case "project":
      return [`Summarize project ${name} for a client`, `What payment plans does project ${name} offer?`, `Which units are available in project ${name}?`];
    case "pipeline":
      return ["Which leads need my attention first?", "Which follow-ups are overdue?", "Which leads are in negotiation?"];
  }
}
