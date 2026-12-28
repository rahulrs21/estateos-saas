import { z } from "zod";

import { canonicalUuid } from "../organizations/server/identifiers";
import {
  CONTENT_AUDIENCES, CONTENT_CATALOG, CONTENT_LANGUAGES, CONTENT_LENGTHS, CONTENT_TONES, CONTENT_TYPES, DRAFT_STATUSES, MAX_PROPOSAL_LISTINGS, purposeFor, sourceProblem,
  type ContentAudience, type ContentLanguage, type ContentLength, type ContentLocale, type ContentTone, type ContentType, type DraftStatus, type SourceKind, type SourceSelection,
} from "../ai/content/catalog";

/**
 * AI Content on the phone (docs/AI_CONTENT_STUDIO.md): the web Content Studio's own endpoints under
 * /api/ai/content, parsed with these schemas. Who may see, edit or approve a draft, which records may
 * be used and the AI allowance all stay the server's rules. Brand settings and templates are managed on
 * the web. tests/mobile-ai-content.test.ts fails to compile if these shapes drift from the web's.
 */

const id = z.string().min(1).transform(canonicalUuid);
const usage = z.object({ used: z.number(), limit: z.number() });

/** A platform's text length: "hard" is enforced by the platform, "recommended" is where it cuts text off. */
const textLimit = z.object({ max: z.number(), kind: z.enum(["hard", "recommended"]) }).nullable();
const adPlatformSchema = z.object({ label: z.string(), primaryText: textLimit, headline: textLimit, description: textLimit });
export type AdLengths = z.infer<typeof adPlatformSchema>;

/** GET /api/ai/content/status */
export const contentStatusSchema = z.object({
  enabled: z.boolean(),
  /** Why it is off, in plain words (only when disabled). */
  message: z.string().optional(),
  hasInventoryAccess: z.boolean(),
  maxInstructionsChars: z.number().int().positive().optional(),
  adLimits: z.record(z.string(), adPlatformSchema).optional(),
  usage: z.object({ user: usage, organization: usage }).optional(),
});
export type ContentStatus = z.infer<typeof contentStatusSchema>;

const draftBase = {
  id, title: z.string(), contentType: z.enum(CONTENT_TYPES), purpose: z.string(), language: z.enum(CONTENT_LANGUAGES), status: z.enum(DRAFT_STATUSES),
  versionCount: z.number().int(), revision: z.number().int(), updatedAt: z.string(), createdBy: z.string().nullable(), isMine: z.boolean(),
};

const draftSummarySchema = z.object(draftBase);
export type DraftSummary = z.infer<typeof draftSummarySchema>;

/** GET /api/ai/content/drafts */
export const draftListAnswerSchema = z.object({ drafts: z.array(draftSummarySchema), total: z.number().int(), hasNext: z.boolean(), canViewCompany: z.boolean() });
export type DraftList = z.infer<typeof draftListAnswerSchema>;

/** One language's text. The fields depend on the content type; `contentParts` reads only the ones it knows. */
const localeContent = z.record(z.string(), z.unknown());
export type LocaleContent = z.infer<typeof localeContent>;
const contentData = z.object({ content: z.object({ en: localeContent.optional(), ar: localeContent.optional() }) });

const sourceRef = z.object({ kind: z.enum(["property", "listing", "project", "lead", "developer"]), id: z.string(), reference: z.string().nullable(), updatedAt: z.string().nullable() });
export type DraftSource = z.infer<typeof sourceRef>;

const warning = z.object({ code: z.string(), locale: z.enum(["en", "ar"]).nullable(), text: z.string(), message: z.string() });

const draftDetailSchema = z.object({
  ...draftBase,
  tone: z.string(), audience: z.string(),
  settings: z.object({ length: z.string() }),
  contentData,
  validation: z.object({
    generatedAt: z.string().nullable(), factsReadAt: z.string().nullable(), sources: z.array(sourceRef), warnings: z.array(warning),
    missingInformation: z.array(z.string()), claimsToReview: z.array(z.object({ claim: z.string(), reason: z.string() })), editedAfterGeneration: z.boolean(),
  }),
  canApprove: z.boolean(),
});
export type DraftDetail = z.infer<typeof draftDetailSchema>;

const versionSummary = z.object({ id, versionNumber: z.number().int(), kind: z.string(), title: z.string(), createdAt: z.string(), createdBy: z.string().nullable() });
export type DraftVersion = z.infer<typeof versionSummary>;

/** GET /api/ai/content/drafts/[id], and the answer to every change of one. */
export const draftAnswerSchema = z.object({ draft: draftDetailSchema, versions: z.array(versionSummary) });
export type DraftAnswer = z.infer<typeof draftAnswerSchema>;

/** GET /api/ai/content/drafts/[id]/versions/[number] */
export const versionAnswerSchema = z.object({ version: z.object({ versionNumber: z.number().int(), kind: z.string(), title: z.string(), createdAt: z.string(), contentData }) });

const sourceOption = z.object({ id, label: z.string(), detail: z.string().nullable() });
export type SourceOption = z.infer<typeof sourceOption>;
/** GET /api/ai/content/sources */
export const sourceOptionsSchema = z.object({ options: z.array(sourceOption) });

const template = z.object({ id, name: z.string(), purpose: z.string().nullish().transform(value => value ?? null) });
export type ContentTemplate = z.infer<typeof template>;
/** GET /api/ai/content/templates */
export const templatesAnswerSchema = z.object({ templates: z.array(template) });

// --- Writing a draft ----------------------------------------------------------

/** One line of the generation stream: progress and the saved draft's identity, never facts or prompts. */
const contentEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("start"), requestId: z.string() }),
  z.object({ type: z.literal("stage"), stage: z.enum(["writing", "checking", "saving"]) }),
  z.object({ type: z.literal("progress"), characters: z.number() }),
  z.object({ type: z.literal("done"), draftId: id, versionNumber: z.number().int(), mode: z.enum(["GENERATE", "REGENERATE", "ALTERNATIVE"]), warnings: z.number() }),
  z.object({ type: z.literal("error"), code: z.string(), message: z.string(), retryable: z.boolean() }),
]);
export type ContentEvent = z.infer<typeof contentEventSchema>;

/** Complete lines of the stream, each checked; an unexpected line is skipped. `rest` is the unfinished one. */
export function decodeContentLines(buffer: string): { events: ContentEvent[]; rest: string } {
  const lines = buffer.split("\n");
  const rest = lines.pop() ?? "";
  const events: ContentEvent[] = [];
  for (const line of lines) {
    if (!line.trim()) continue;
    try {
      const parsed = contentEventSchema.safeParse(JSON.parse(line));
      if (parsed.success) events.push(parsed.data);
    } catch {
      // A malformed line is ignored, as on the web.
    }
  }
  return { events, rest };
}

export type SelectedSources = Partial<Record<SourceKind, SourceOption>> & { listings: SourceOption[] };
export const NO_SOURCES: SelectedSources = { listings: [] };

export interface ContentForm {
  type: ContentType;
  purpose: string;
  language: ContentLanguage;
  tone: ContentTone;
  audience: ContentAudience;
  length: ContentLength;
  sources: SelectedSources;
  useLeadFirstName: boolean;
  templateId: string | null;
  instructions: string;
}

export const firstPurpose = (type: ContentType) => Object.keys(CONTENT_CATALOG[type].purposes)[0] ?? "";

/** What the form starts with, from the record it was opened on. An unknown type or purpose falls back. */
export function initialContentForm(input: { type?: string; purpose?: string } = {}): ContentForm {
  const type = CONTENT_TYPES.find(item => item === input.type) ?? "PROPERTY_DESCRIPTION";
  return {
    type, purpose: input.purpose && purposeFor(type, input.purpose) ? input.purpose : firstPurpose(type),
    language: "EN", tone: "PROFESSIONAL", audience: "GENERAL", length: "STANDARD",
    sources: NO_SOURCES, useLeadFirstName: true, templateId: null, instructions: "",
  };
}

/** The content types a member can write: managers have no inventory access, so only messages and emails. */
export const usableTypes = (hasInventoryAccess: boolean) => CONTENT_TYPES.filter(type => hasInventoryAccess || !CONTENT_CATALOG[type].needsInventory);

/** The kinds of record this purpose can be written from, the needed one first. */
export function sourceKinds(form: Pick<ContentForm, "type" | "purpose">, hasInventoryAccess: boolean): SourceKind[] {
  const rule = purposeFor(form.type, form.purpose)?.sources;
  if (!rule) return [];
  const needed: SourceKind[] = [...(rule.listings ? ["listing" as const] : []), ...(rule.lead ? ["lead" as const] : []), ...(rule.oneOf ?? [])];
  return [...new Set([...needed, ...rule.allowed])].filter(kind => hasInventoryAccess || kind === "lead");
}

/** A client proposal compares several listings; everything else uses one record of a kind. */
export const takesListings = (form: Pick<ContentForm, "type" | "purpose">) => Boolean(purposeFor(form.type, form.purpose)?.sources.listings);

/** Chooses a record. A property and one of its listings are never sent together, so one replaces the other. */
export function chooseSource(form: ContentForm, kind: SourceKind, option: SourceOption): ContentForm {
  const { sources } = form;
  if (kind === "listing" && takesListings(form)) {
    if (sources.listings.length >= MAX_PROPOSAL_LISTINGS || sources.listings.some(item => item.id === option.id)) return form;
    return { ...form, sources: { ...sources, listings: [...sources.listings, option] } };
  }
  const next: SelectedSources = { ...sources, [kind]: option };
  if (kind === "listing") delete next.property;
  if (kind === "property") delete next.listing;
  return { ...form, sources: next };
}

export function removeSource(form: ContentForm, kind: SourceKind, sourceId: string): ContentForm {
  const next: SelectedSources = { ...form.sources };
  if (kind === "listing" && takesListings(form)) next.listings = next.listings.filter(item => item.id !== sourceId);
  else delete next[kind];
  return { ...form, sources: next };
}

/** The chosen records this purpose uses, in the order they are shown. Others stay chosen for another purpose. */
export function chosenSources(form: ContentForm, hasInventoryAccess: boolean): { kind: SourceKind; option: SourceOption }[] {
  return sourceKinds(form, hasInventoryAccess).flatMap(kind => {
    if (kind === "listing" && takesListings(form)) return form.sources.listings.map(option => ({ kind, option }));
    const option = form.sources[kind];
    return option ? [{ kind, option }] : [];
  });
}

/** The request for a new draft, or what is still missing in the server's own words. */
export function generateRequest(form: ContentForm, hasInventoryAccess: boolean): { ok: true; body: Record<string, unknown> } | { ok: false; message: string } {
  const selection: SourceSelection = {};
  if (takesListings(form)) selection.listingIds = form.sources.listings.map(item => item.id);
  for (const { kind, option } of chosenSources(form, hasInventoryAccess)) {
    if (kind === "lead") selection.leadId = option.id;
    else if (kind === "project") selection.projectId = option.id;
    else if (kind === "property") selection.propertyId = option.id;
    else if (!takesListings(form)) selection.listingId = option.id;
  }
  const problem = sourceProblem(form.type, form.purpose, selection);
  if (problem) return { ok: false, message: problem };
  const instructions = form.instructions.trim();
  return {
    ok: true,
    body: {
      contentType: form.type, purpose: form.purpose, language: form.language, tone: form.tone, audience: form.audience, length: form.length,
      useLeadFirstName: form.useLeadFirstName, ...selection,
      ...(form.templateId ? { templateId: form.templateId } : {}), ...(instructions ? { customInstructions: instructions } : {}),
    },
  };
}

export const asLength = (value: string): ContentLength => CONTENT_LENGTHS.find(item => item === value) ?? "STANDARD";
export const asTone = (value: string): ContentTone | null => CONTENT_TONES.find(item => item === value) ?? null;
export const asAudience = (value: string): ContentAudience | null => CONTENT_AUDIENCES.find(item => item === value) ?? null;

// --- Reading and editing a draft ----------------------------------------------

/** One text box of a draft. Lists are edited as one item per line. */
export interface DraftField {
  /** Where the text sits: "body", "variants.0.headlines". */
  key: string;
  label: string;
  /** "Variant 1", or a proposal's listing; null for the type's own fields. */
  group: string | null;
  kind: "line" | "text" | "list";
  value: string;
  /** The server's length limit: of the text, or of each line of a list. */
  max: number;
  /** An advertising platform's own limit, for the text or each line. */
  limit: { max: number; kind: "hard" | "recommended" } | null;
}

const asText = (value: unknown) => (typeof value === "string" ? value : "");
const asLines = (value: unknown) => (Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : []);
const asRecords = (value: unknown) => (Array.isArray(value) ? value.filter((item): item is Record<string, unknown> => typeof item === "object" && item !== null) : []);

const AD_FIELDS = [
  { key: "primaryText", label: "Primary text", kind: "text", max: 1000, limit: "primaryText" },
  { key: "headlines", label: "Headlines", kind: "list", max: 200, limit: "headline" },
  { key: "descriptions", label: "Descriptions", kind: "list", max: 400, limit: "description" },
  { key: "callToAction", label: "Call to action", kind: "line", max: 200, limit: null },
] as const;
const PROPOSAL_FIELDS = [
  { key: "summary", label: "Summary", kind: "text", max: 1500 },
  { key: "priceAndSpecifications", label: "Price and specifications", kind: "text", max: 1500 },
  { key: "locationHighlights", label: "Location", kind: "text", max: 1500 },
  { key: "advantages", label: "Advantages", kind: "list", max: 400 },
] as const;
const read = (kind: DraftField["kind"], value: unknown) => (kind === "list" ? asLines(value).join("\n") : asText(value));

/** Every text of one language version, in the web's order. */
export function draftFields(type: ContentType, content: LocaleContent, platform: AdLengths | null = null): DraftField[] {
  return CONTENT_CATALOG[type].fields.flatMap((field): DraftField[] => {
    if (field.kind === "adVariants") {
      return asRecords(content[field.key]).flatMap((variant, index) => AD_FIELDS.map(part => ({
        key: `${field.key}.${index}.${part.key}`, label: part.label, group: `Variant ${index + 1}`, kind: part.kind, value: read(part.kind, variant[part.key]), max: part.max,
        limit: (part.limit && platform?.[part.limit]) || null,
        // A platform without this text (Google has no primary text) shows it only when something is there.
      })).filter(part => part.value || part.limit || part.label === "Call to action" || !platform));
    }
    if (field.kind === "proposalProperties") {
      return asRecords(content[field.key]).flatMap((property, index) => PROPOSAL_FIELDS.map(part => ({
        key: `${field.key}.${index}.${part.key}`, label: part.label, group: `Option ${index + 1}: ${asText(property.reference)}`, kind: part.kind, value: read(part.kind, property[part.key]), max: part.max, limit: null,
      })));
    }
    return [{ key: field.key, label: field.label, group: null, kind: field.kind, value: read(field.kind, content[field.key]), max: field.max, limit: null }];
  });
}

const MAX_LINES = 20;
const lines = (value: string) => value.split("\n").map(item => item.trim()).filter(Boolean);

/** Why a text cannot be saved, by the server's rules; null when it can. Text boxes already stop at `max`. */
export function fieldProblem(field: Pick<DraftField, "kind" | "max" | "key">, value: string): string | null {
  if (field.kind !== "list") return value.length > field.max ? `Use up to ${field.max} characters.` : null;
  const most = field.key.endsWith("headlines") ? 15 : field.key.endsWith("descriptions") ? 6 : field.key.endsWith("advantages") ? 10 : MAX_LINES;
  const items = lines(value);
  if (items.length > most) return `Use up to ${most} lines.`;
  return items.some(item => item.length > field.max) ? `Use up to ${field.max} characters on each line.` : null;
}

/** The content with the changed texts put back where they came from; everything else is untouched. */
export function applyFields(content: LocaleContent, changes: readonly { field: Pick<DraftField, "key" | "kind">; value: string }[]): LocaleContent {
  const next: LocaleContent = { ...content };
  for (const { field, value } of changes) {
    const stored = field.kind === "list" ? lines(value) : value;
    const [key = "", index, part] = field.key.split(".");
    if (index === undefined || part === undefined) { next[key] = stored; continue; }
    const position = Number(index);
    next[key] = asRecords(next[key]).map((item, at) => (at === position ? { ...item, [part]: stored } : item));
  }
  return next;
}

export interface DraftPart { key: string; title: string; blocks: { label: string | null; text: string; bullets: string[] | null }[]; /** What Share sends. */ text: string }

/** The draft as cards to read and share: one per text, ad variant or proposed listing. Empty texts are left out. */
export function draftParts(type: ContentType, content: LocaleContent): DraftPart[] {
  const parts: DraftPart[] = [];
  for (const field of draftFields(type, content)) {
    const items = field.kind === "list" ? lines(field.value) : null;
    const text = items ? items.join(field.key === "hashtags" ? " " : "\n") : field.value.trim();
    if (!text) continue;
    const block = { label: field.group ? field.label : null, text, bullets: items && field.key !== "hashtags" ? items : null };
    const last = parts.at(-1);
    if (field.group && last?.title === field.group) { last.blocks.push(block); last.text += `\n\n${text}`; continue; }
    parts.push({ key: field.key, title: field.group ?? field.label, blocks: [block], text });
  }
  return parts;
}

/** The languages a draft really has text for. */
export const draftLocales = (draft: Pick<DraftDetail, "contentData">): ContentLocale[] => (["en", "ar"] as const).filter(locale => draft.contentData.content[locale]);

export const purposeLabel = (draft: Pick<DraftSummary, "contentType" | "purpose">) => purposeFor(draft.contentType, draft.purpose)?.label ?? CONTENT_CATALOG[draft.contentType].label;

export type StatusChange = { to: DraftStatus; label: string; done: string };

/** The status changes the web offers for this draft. The server checks each one again. */
export function statusChanges(draft: Pick<DraftDetail, "status" | "canApprove">): StatusChange[] {
  const { status, canApprove } = draft;
  if (status === "ARCHIVED") return [{ to: "DRAFT", label: "Restore from Archive", done: "Restored as a draft" }];
  return [
    ...(status === "DRAFT" ? [{ to: "IN_REVIEW" as const, label: "Submit for Review", done: "Submitted for review" }] : []),
    ...(canApprove && status !== "APPROVED" ? [{ to: "APPROVED" as const, label: "Approve Internally", done: "Approved internally" }] : []),
    ...(status !== "DRAFT" ? [{ to: "DRAFT" as const, label: "Return to Draft", done: "Returned to draft" }] : []),
    { to: "ARCHIVED", label: "Archive", done: "Draft archived" },
  ];
}

const WARNING_TITLES: Record<string, string> = {
  UNVERIFIED_NUMBER: "Figures not found in your records", UNVERIFIED_CONTACT: "Contact details not approved", SENSITIVE_CLAIM: "Claims to check",
  LENGTH_LIMIT: "Too long for the platform", PLACEHOLDER: "Placeholders to fill in", MISSING_DATA: "Missing information", MODEL_REVIEW: "Flagged by Claude",
};

/**
 * A quote from the draft in front of an English note. Arabic is set apart with invisible direction
 * marks (LRM, then FSI and PDI); without them it would turn the whole note right to left.
 */
const quoted = (text: string) => (/[\u0590-\u08FF]/.test(text) ? `\u200E“\u2068${text}\u2069”` : `“${text}”`);

/** What a person should check before using the draft, grouped as on the web. */
export function draftChecks(validation: DraftDetail["validation"]): { title: string; items: string[] }[] {
  const groups = new Map<string, string[]>();
  const add = (title: string, item: string) => groups.set(title, [...(groups.get(title) ?? []), item]);
  validation.missingInformation.forEach(item => add(WARNING_TITLES.MISSING_DATA!, item));
  validation.claimsToReview.forEach(item => add(WARNING_TITLES.MODEL_REVIEW!, `${quoted(item.claim)} ${item.reason}`));
  validation.warnings.forEach(item => add(WARNING_TITLES[item.code] ?? "Other checks", [item.text ? quoted(item.text) : "", item.message].filter(Boolean).join(" ")));
  return [...groups].map(([title, items]) => ({ title, items: [...new Set(items)] }));
}

export const VERSION_KIND_LABELS: Record<string, string> = { GENERATED: "Written by AI", REGENERATED: "Rewritten by AI", ALTERNATIVE: "Alternative by AI", EDITED: "Edited", RESTORED: "Restored" };
export const SOURCE_LABELS: Record<DraftSource["kind"], string> = { property: "Property", listing: "Listing", project: "Project", lead: "Lead", developer: "Developer" };

/** Which statuses the list shows. ACTIVE is everything except the archive. */
export const DRAFT_VIEWS = ["ACTIVE", "IN_REVIEW", "APPROVED", "ARCHIVED"] as const;
export type DraftView = (typeof DRAFT_VIEWS)[number];
export const DRAFT_VIEW_LABELS: Record<DraftView, string> = { ACTIVE: "Active", IN_REVIEW: "In Review", APPROVED: "Approved", ARCHIVED: "Archived" };
