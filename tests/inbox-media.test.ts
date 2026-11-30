import assert from "node:assert/strict";
import { test } from "node:test";
import { sniffAttachment } from "../src/modules/inbox/attachments";
import { validateOutbound, type ValidationFacts } from "../src/modules/inbox/outbound";
import { MAX_CAPTION_CHARS, MEDIA_LIMITS, decodeFileNameHeader, mediaCaption, mediaPreviewText, outboundMediaPath, whatsappMediaKind } from "../src/modules/inbox/outbound-media";

// Phase 7G.2 (docs/WHATSAPP_MEDIA_PLAN.md): which files a WhatsApp reply may carry, decided by the content check and
// Meta's limits, and how a file reply is checked. Fictional data only; nothing contacts Meta.
const NOW = Date.parse("2026-11-27T10:00:00Z");
const MB = 1024 * 1024;
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");
const pdf = Buffer.from("%PDF-1.4\n% fictional brochure\n");
const mp4 = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from("ftypisom"), Buffer.alloc(16)]);
const webp = Buffer.concat([Buffer.from("RIFF"), Buffer.alloc(4), Buffer.from("WEBPVP8 "), Buffer.alloc(8)]);
const program = Buffer.from("MZ\u0090\u0000\u0003 This program cannot be run in DOS mode");
const voice = Buffer.concat([Buffer.from("OggS"), Buffer.alloc(60, 1)]);

test("Phase 7G.2: a file's WhatsApp kind comes from its content, never its name", () => {
  assert.deepEqual(whatsappMediaKind(sniffAttachment(png, "floor-plan.png"), png.length), {ok: true, kind: "IMAGE"});
  assert.deepEqual(whatsappMediaKind(sniffAttachment(pdf, "brochure.pdf"), pdf.length), {ok: true, kind: "DOCUMENT"});
  assert.deepEqual(whatsappMediaKind(sniffAttachment(mp4, "tour.mp4"), mp4.length), {ok: true, kind: "VIDEO"});
  // A photo renamed as a PDF is still a photo; a program renamed as a PDF is refused.
  assert.deepEqual(whatsappMediaKind(sniffAttachment(png, "brochure.pdf"), png.length), {ok: true, kind: "IMAGE"});
  const disguised = whatsappMediaKind(sniffAttachment(program, "brochure.pdf"), program.length);
  assert.equal(disguised.ok, false);
  assert.match(disguised.ok ? "" : disguised.message, /not a photo, video or document/);
});

test("Phase 7G.2: WebP photos, audio and unknown types are refused with what to do instead", () => {
  const photo = whatsappMediaKind(sniffAttachment(webp, "view.webp"), webp.length);
  assert.match(photo.ok ? "" : photo.message, /JPEG or PNG/);
  const audio = whatsappMediaKind(sniffAttachment(voice, "note.ogg"), voice.length);
  assert.match(audio.ok ? "" : audio.message, /Audio files/);
  assert.equal(whatsappMediaKind({mimeType: "text/html"}, 10).ok, false);
  assert.equal(whatsappMediaKind({mimeType: "image/png"}, 0).ok, false, "an empty file");
});

test("Phase 7G.2: Meta's size limits per kind (documents capped at EstateOS's 25 MB)", () => {
  assert.equal(MEDIA_LIMITS.IMAGE.bytes, 5 * MB);
  assert.equal(MEDIA_LIMITS.VIDEO.bytes, 16 * MB);
  assert.equal(MEDIA_LIMITS.DOCUMENT.bytes, 25 * MB);
  assert.equal(whatsappMediaKind({mimeType: "image/jpeg"}, 5 * MB).ok, true);
  const big = whatsappMediaKind({mimeType: "image/jpeg"}, 5 * MB + 1);
  assert.match(big.ok ? "" : big.message, /Photos can be at most 5 MB/);
  assert.equal(whatsappMediaKind({mimeType: "video/mp4"}, 17 * MB).ok, false);
  assert.equal(whatsappMediaKind({mimeType: "application/pdf"}, 25 * MB).ok, true);
  assert.equal(whatsappMediaKind({mimeType: "application/pdf"}, 25 * MB + 1).ok, false);
  assert.equal(whatsappMediaKind({mimeType: "application/vnd.openxmlformats-officedocument.presentationml.presentation"}, MB).ok, true, "PowerPoint");
});

test("Phase 7G.2: captions are optional and at most 1,024 characters", () => {
  assert.deepEqual(mediaCaption("  Floor plan for unit 1204  "), {ok: true, caption: "Floor plan for unit 1204"});
  assert.deepEqual(mediaCaption(undefined), {ok: true, caption: ""});
  assert.equal(mediaCaption("x".repeat(MAX_CAPTION_CHARS)).ok, true);
  assert.equal(mediaCaption("x".repeat(MAX_CAPTION_CHARS + 1)).ok, false);
});

test("Phase 7G.2: a file reply is checked like text: the caption may be empty, the window and opt-outs still apply", () => {
  const facts = (overrides: Partial<ValidationFacts> = {}): ValidationFacts => ({
    channel: "WHATSAPP", provider: "WHATSAPP_CLOUD", connectionStatus: "VERIFIED", deliverable: true, optedOut: false, suppressed: false,
    lastInboundAt: new Date(NOW - 3_600_000).toISOString(), content: "", source: "AGENT", edited: false, unsupportedNumbers: [], now: NOW, attachmentKind: "IMAGE", ...overrides,
  });
  const codes = (overrides: Partial<ValidationFacts>) => validateOutbound(facts(overrides)).problems.map(problem => problem.code);
  assert.equal(validateOutbound(facts()).sendable, true, "a photo with no caption");
  assert.deepEqual(codes({attachmentKind: null}), ["EMPTY"], "no file and no text");
  assert.deepEqual(codes({content: "y".repeat(MAX_CAPTION_CHARS + 1)}), ["TOO_LONG"]);
  assert.deepEqual(codes({lastInboundAt: new Date(NOW - 25 * 3_600_000).toISOString()}), ["WINDOW_CLOSED"], "files are free-form: only within 24 hours");
  assert.deepEqual(codes({optedOut: true}), ["OPTED_OUT"]);
  assert.deepEqual(codes({suppressed: true}), ["SUPPRESSED"]);
  assert.ok(codes({channel: "EMAIL", provider: "GMAIL"}).includes("ATTACHMENT_CHANNEL"), "files go on WhatsApp only");
  assert.equal(validateOutbound(facts({channel: "EMAIL", provider: "GMAIL"})).valid, false);
  // Text replies keep their own limit.
  assert.deepEqual(codes({attachmentKind: null, content: "z".repeat(2000)}), []);
});

test("Phase 7G.2: stored paths come from IDs only; names and previews are display text", () => {
  assert.equal(outboundMediaPath("org-1", "reply-1", "pdf"), "organizations/org-1/inbox/outbound/reply-1.pdf");
  assert.equal(decodeFileNameHeader(encodeURIComponent("Marina Gate – brochure.pdf")), "Marina Gate – brochure.pdf");
  assert.equal(decodeFileNameHeader("%E0%A4%A"), null, "a malformed name is ignored");
  assert.equal(decodeFileNameHeader(null), null);
  assert.equal(mediaPreviewText("IMAGE", "view.png", ""), "Photo");
  assert.equal(mediaPreviewText("DOCUMENT", "brochure.pdf", "As promised"), "Document: brochure.pdf · As promised");
});

test("Phase 7G.3: a template with a header file is checked as a template, not as a caption", () => {
  const facts: ValidationFacts = {channel: "WHATSAPP", provider: "WHATSAPP_CLOUD", connectionStatus: "VERIFIED", deliverable: true, optedOut: false, suppressed: false,
    lastInboundAt: null, content: "w".repeat(1500), source: "AGENT", edited: false, unsupportedNumbers: [], now: NOW, attachmentKind: "IMAGE", templateName: "launch_offer:en_US"};
  assert.deepEqual(validateOutbound(facts).problems.map(problem => problem.code), [], "longer than a caption, and outside the 24-hour window: allowed for an approved template");
  assert.deepEqual(validateOutbound({...facts, templateName: null}).problems.map(problem => problem.code), ["TOO_LONG", "WINDOW_CLOSED"]);
});
