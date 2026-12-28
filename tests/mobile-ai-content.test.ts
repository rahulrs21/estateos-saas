import assert from "node:assert/strict";
import { test } from "node:test";
import { CONTENT_CATALOG, CONTENT_TYPES, DRAFT_STATUSES, type ContentType } from "../src/modules/ai/content/catalog";
import type * as web from "../src/modules/ai/content/client";
import { allowedStatusChange, generateRequestSchema } from "../src/modules/ai/content/policy";
import { encodeContentEvent, type ContentStreamEvent } from "../src/modules/ai/content/protocol";
import { contentZod } from "../src/modules/ai/content/schemas";
import {
  applyFields, chooseSource, chosenSources, contentStatusSchema, decodeContentLines, draftAnswerSchema, draftChecks, draftFields, draftListAnswerSchema, draftParts, fieldProblem,
  generateRequest, initialContentForm, removeSource, sourceKinds, statusChanges, usableTypes, versionAnswerSchema,
  type ContentForm, type LocaleContent, type SourceOption,
} from "../src/modules/mobile/ai-content";

// The web's own answers must fit what the phone reads; a renamed or removed field fails to compile.
type Input<T extends { _zod: { input: unknown } }> = T["_zod"]["input"];
const status = (value: web.StudioStatus): Input<typeof contentStatusSchema> => value;
const list = (value: Awaited<ReturnType<typeof web.listDrafts>>): Input<typeof draftListAnswerSchema> => value;
const detail = (value: Awaited<ReturnType<typeof web.getDraft>>): Input<typeof draftAnswerSchema> => value;
const version = (value: Awaited<ReturnType<typeof web.getVersion>>): Input<typeof versionAnswerSchema> => value;
void [status, list, detail, version];

const option = (digit: string): SourceOption => ({ id: `${digit.repeat(8)}-1111-4111-8111-111111111111`, label: `Record ${digit}`, detail: null });
const form = (type: ContentType, purpose?: string, extra: Partial<ContentForm> = {}): ContentForm => ({ ...initialContentForm({ type, purpose }), ...extra });
const accepted = (value: ContentForm, inventory = true) => {
  const request = generateRequest(value, inventory);
  assert.ok(request.ok, JSON.stringify(request));
  // The server's own schema takes exactly what the phone sends.
  return generateRequestSchema(1500).parse(request.body);
};

test("the form opens on what it was asked for, and falls back when that is unknown", () => {
  assert.equal(form("WHATSAPP_MESSAGE", "ENQUIRY_FOLLOW_UP").purpose, "ENQUIRY_FOLLOW_UP");
  assert.deepEqual([initialContentForm({ type: "NOPE", purpose: "constructor" }).type, initialContentForm({ type: "EMAIL", purpose: "constructor" }).purpose], ["PROPERTY_DESCRIPTION", "ENQUIRY_RESPONSE"]);
});

test("managers get only what needs no inventory, written from leads", () => {
  assert.deepEqual(usableTypes(false), ["WHATSAPP_MESSAGE", "EMAIL"]);
  assert.deepEqual(usableTypes(true), [...CONTENT_TYPES]);
  assert.deepEqual(sourceKinds(form("WHATSAPP_MESSAGE", "VIEWING_REMINDER"), false), ["lead"]);
  assert.deepEqual(sourceKinds(form("WHATSAPP_MESSAGE", "VIEWING_REMINDER"), true), ["lead", "property", "listing", "project"]);
  const chosen = chooseSource(chooseSource(form("EMAIL", "FOLLOW_UP"), "lead", option("1")), "property", option("2"));
  assert.equal(accepted(chosen, false).propertyId, undefined);
});

test("a property and a listing replace each other, and the server accepts the result", () => {
  const both = chooseSource(chooseSource(form("PROPERTY_DESCRIPTION"), "property", option("1")), "listing", option("2"));
  assert.deepEqual(chosenSources(both, true).map(item => item.kind), ["listing"]);
  assert.equal(accepted({ ...both, instructions: "  sea view first " }).customInstructions, "sea view first");
  const missing = generateRequest(removeSource(both, "listing", option("2").id), true);
  assert.deepEqual(missing, { ok: false, message: "Choose a listing or property for listing description." });
});

test("a proposal takes up to five different listings", () => {
  let proposal = form("CLIENT_PROPOSAL");
  assert.equal(generateRequest(proposal, true).ok, false);
  for (const digit of ["1", "1", "2", "3", "4", "5", "6"]) proposal = chooseSource(proposal, "listing", option(digit));
  proposal = chooseSource(proposal, "lead", option("7"));
  const sent = accepted(proposal);
  assert.equal(sent.listingIds?.length, 5);
  assert.deepEqual([sent.listingId, sent.leadId], [undefined, option("7").id]);
  assert.equal(removeSource(proposal, "listing", option("1").id).sources.listings.length, 4);
});

test("a record that the new purpose cannot use is not sent, but is kept", () => {
  const post = chooseSource(form("SOCIAL_MEDIA", "PROPERTY_ANNOUNCEMENT"), "property", option("1"));
  const update = { ...post, purpose: "PROJECT_UPDATE" };
  assert.deepEqual(chosenSources(update, true), []);
  assert.equal(accepted(chooseSource(update, "project", option("2"))).propertyId, undefined);
  assert.equal(update.sources.property?.id, option("1").id);
});

const ads: LocaleContent = { variants: [
  { primaryText: "See it", headlines: ["Sea view", "Two beds"], descriptions: [], callToAction: "Call us" },
  { primaryText: "", headlines: ["Quiet"], descriptions: ["Near the marina"], callToAction: "" },
] };
const proposal: LocaleContent = { introduction: "Hello", comparisonSummary: "", properties: [{ reference: "L-1", summary: "Bright", priceAndSpecifications: "AED 1", locationHighlights: "Yas", advantages: ["Pool"] }], nextSteps: "Visit" };

test("every kind of text can be edited and still fits the server's shape", () => {
  const edit = (type: ContentType, content: LocaleContent) => {
    const changes = draftFields(type, content).map(field => ({ field, value: field.kind === "list" ? " one \n\ntwo" : "new" }));
    const next = applyFields(content, changes);
    assert.ok(contentZod(type).safeParse(next).success, type);
    return next;
  };
  for (const type of CONTENT_TYPES) {
    if (type === "ADVERTISING" || type === "CLIENT_PROPOSAL") continue;
    edit(type, Object.fromEntries(CONTENT_CATALOG[type].fields.map(field => [field.key, field.kind === "list" ? [] : ""])));
  }
  assert.deepEqual((edit("ADVERTISING", ads).variants as unknown[])[1], { primaryText: "new", headlines: ["one", "two"], descriptions: ["one", "two"], callToAction: "new" });
  // The listing's reference is a record's name, not text to edit.
  assert.deepEqual((edit("CLIENT_PROPOSAL", proposal).properties as unknown[])[0], { reference: "L-1", summary: "new", priceAndSpecifications: "new", locationHighlights: "new", advantages: ["one", "two"] });
  assert.equal((ads.variants as { primaryText: string }[])[0]!.primaryText, "See it");
});

test("the phone's length limits are the server's", () => {
  for (const [type, content] of [["ADVERTISING", ads], ["CLIENT_PROPOSAL", proposal], ["EMAIL", { subject: "", previewText: "", body: "", callToAction: "" }], ["SOCIAL_MEDIA", Object.fromEntries(CONTENT_CATALOG.SOCIAL_MEDIA.fields.map(field => [field.key, field.kind === "list" ? [] : ""]))]] as const) {
    for (const field of draftFields(type, content)) {
      const fits = (value: string) => contentZod(type).safeParse(applyFields(content, [{ field, value }])).success;
      const check = (value: string) => assert.equal(fieldProblem(field, value) === null, fits(value), `${type} ${field.key} ${value.length}`);
      check("x".repeat(field.max));
      check("x".repeat(field.max + 1));
      if (field.kind === "list") for (const count of [6, 7, 10, 11, 15, 16, 20, 21]) check(Array(count).fill("x").join("\n"));
    }
  }
});

test("reading shows filled texts only, and a variant or listing as one card", () => {
  assert.deepEqual(draftParts("ADVERTISING", ads).map(part => [part.title, part.text]), [["Variant 1", "See it\n\nSea view\nTwo beds\n\nCall us"], ["Variant 2", "Quiet\n\nNear the marina"]]);
  assert.deepEqual(draftParts("CLIENT_PROPOSAL", proposal).map(part => part.title), ["Introduction", "Option 1: L-1", "Suggested next steps"]);
  assert.deepEqual(draftParts("SOCIAL_MEDIA", { hashtags: ["#yas", "#home"], instagramCaption: 5 }), [{ key: "hashtags", title: "Hashtags", blocks: [{ label: null, text: "#yas #home", bullets: null }], text: "#yas #home" }]);
});

test("an ad shows the platform's limits and leaves out texts the platform does not have", () => {
  const google = { label: "Google", primaryText: null, headline: { max: 30, kind: "hard" as const }, description: { max: 90, kind: "hard" as const } };
  assert.deepEqual(draftFields("ADVERTISING", ads, google).filter(field => field.group === "Variant 2").map(field => [field.label, field.limit?.max ?? null]), [["Headlines", 30], ["Descriptions", 90], ["Call to action", null]]);
});

test("every status change offered is one the server allows", () => {
  for (const from of DRAFT_STATUSES) for (const canApprove of [true, false]) {
    const offered = statusChanges({ status: from, canApprove });
    assert.ok(offered.length);
    for (const { to } of offered) assert.ok(allowedStatusChange(from, to, canApprove), `${from} to ${to}`);
  }
  assert.ok(!statusChanges({ status: "DRAFT", canApprove: false }).some(change => change.to === "APPROVED"));
});

test("the stream is read in pieces, and unknown lines are skipped", () => {
  const events: ContentStreamEvent[] = [
    { type: "start", requestId: "r" }, { type: "stage", stage: "writing" }, { type: "progress", characters: 12 },
    { type: "done", draftId: option("1").id, versionNumber: 1, mode: "GENERATE", warnings: 0 }, { type: "error", code: "AI_TIMEOUT", message: "Too slow", retryable: true },
  ];
  const text = events.map(encodeContentEvent).join("");
  const first = decodeContentLines(text.slice(0, 40));
  const second = decodeContentLines(first.rest + text.slice(40));
  assert.deepEqual([...first.events, ...second.events], events);
  assert.deepEqual(decodeContentLines('{"type":"facts"}\nnot json\n'), { events: [], rest: "" });
});

test("checks are grouped, and the same one is not repeated", () => {
  const figure = { code: "UNVERIFIED_NUMBER", locale: "en" as const, text: "120", message: "Not in the facts." };
  assert.deepEqual(draftChecks({ generatedAt: null, factsReadAt: null, sources: [], warnings: [figure, figure], missingInformation: ["Service charge"], claimsToReview: [{ claim: "Best view", reason: "Opinion." }], editedAfterGeneration: false }), [
    { title: "Missing information", items: ["Service charge"] }, { title: "Flagged by Claude", items: ["“Best view” Opinion."] }, { title: "Figures not found in your records", items: ["“120” Not in the facts."] },
  ]);
  // An Arabic quote stays inside its English note instead of turning it right to left.
  const arabic = { ...figure, text: "[هاتف الوكيل]" };
  assert.deepEqual(draftChecks({ generatedAt: null, factsReadAt: null, sources: [], warnings: [arabic], missingInformation: [], claimsToReview: [], editedAfterGeneration: false })[0]?.items, ["\u200E“\u2068[هاتف الوكيل]\u2069” Not in the facts."]);
});
