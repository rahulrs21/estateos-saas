import assert from "node:assert/strict";
import { test } from "node:test";
import { headerFileProblem, normalizeTemplate, renderTemplate, selectable, templateComponents, templateValueProblems, templateValues, type MetaTemplate } from "../src/modules/inbox/whatsapp-templates";
import { MEDIA_MAX_ATTEMPTS, mediaBackoffMs, mediaUrlAllowed } from "../src/modules/inbox/whatsapp-media";
import { whatsappDelivery } from "../src/modules/inbox/outbound";
import { whatsappErrorCode, whatsappFailureReason } from "../src/modules/inbox/whatsapp-errors";

test("a failed WhatsApp message explains Meta's reason in plain words", () => {
  assert.equal(whatsappErrorCode("failed:131042"), "131042");
  assert.equal(whatsappErrorCode("failed"), null, "no code, no reason");
  assert.equal(whatsappErrorCode("delivered"), null);
  assert.equal(whatsappErrorCode("failed:<script>"), null);
  assert.match(whatsappFailureReason("failed:131042")!, /payment method.*\(WhatsApp error 131042\)$/);
  assert.match(whatsappFailureReason("failed:131026")!, /not be on WhatsApp/);
  assert.equal(whatsappFailureReason("failed:999999"), "WhatsApp did not deliver it. (WhatsApp error 999999)", "an unknown code still shows the code");
  assert.equal(whatsappFailureReason(null), null);
});

test("WhatsApp reaches real customers only on a channel the owner switched over, and only where the server allows it; otherwise test numbers only", () => {
  const base = {connectionStatus: "VERIFIED", sendingEnabled: true, liveSending: false, serverAllowsLive: false, testConfigured: true, testRecipient: false};
  const decide = (extra: Partial<typeof base>) => whatsappDelivery({...base, ...extra});
  assert.deepEqual(decide({testRecipient: true}), {mode: "WHATSAPP", live: false, note: null}, "a test number in test mode");
  assert.equal(decide({}).mode, null, "anyone else in test mode");
  assert.match(decide({}).note!, /test numbers/);
  assert.deepEqual(decide({liveSending: true, serverAllowsLive: true}), {mode: "WHATSAPP", live: true, note: null}, "any customer on a live channel");
  assert.equal(decide({liveSending: true, serverAllowsLive: false, testRecipient: true}).mode, null, "a live channel on a server that does not allow it sends nothing, not even to test numbers");
  assert.match(decide({liveSending: true, serverAllowsLive: false}).note!, /INBOX_WHATSAPP_LIVE_SENDING/);
  assert.equal(decide({liveSending: false, serverAllowsLive: true}).mode, null, "the server allowing it is not enough: the owner must switch the channel");
  assert.equal(decide({liveSending: true, serverAllowsLive: true, sendingEnabled: false}).mode, null, "sending off stops everything");
  assert.equal(decide({liveSending: true, serverAllowsLive: true, connectionStatus: "ERROR"}).mode, null, "an unverified channel sends nothing");
  assert.match(decide({testConfigured: false}).note!, /none are set/);
});

test("WhatsApp media is fetched with the token only from Meta's https media hosts, with growing waits between tries", () => {
  for (const ok of ["https://lookaside.fbsbx.com/whatsapp_business/attachments/?mid=123&ext=1", "https://mmg.whatsapp.net/v/t62/abc", "https://scontent.xx.fbcdn.net/x.jpg"]) assert.ok(mediaUrlAllowed(ok), ok);
  for (const bad of ["http://lookaside.fbsbx.com/x", "https://lookaside.fbsbx.com.evil.test/x", "https://evilfbsbx.com/x", "https://user:pass@lookaside.fbsbx.com/x", "https://lookaside.fbsbx.com:8443/x",
    "https://169.254.169.254/latest/meta-data", "file:///etc/passwd", "javascript:alert(1)", "", null]) assert.equal(mediaUrlAllowed(bad), false, String(bad));
  assert.ok(mediaUrlAllowed("http://127.0.0.1:4100/media/1", "http://127.0.0.1:4100"), "the local test server, only when it is the configured one");
  assert.equal(mediaUrlAllowed("http://127.0.0.1:4100/media/1", null), false);
  assert.deepEqual([0, 1, 2, 3, 4, 9].map(mediaBackoffMs), [60_000, 240_000, 960_000, 3_840_000, 15_360_000, 21_600_000], "a minute, then four times longer, at most six hours");
  assert.equal(MEDIA_MAX_ATTEMPTS, 5);
});

/* Phase 7B.2: WhatsApp templates read from Meta, filled in, previewed and sent exactly as approved. */

const positional: MetaTemplate = {
  id: "1234567890", name: "viewing_followup", language: "en_US", status: "APPROVED", category: "UTILITY", parameter_format: "POSITIONAL",
  components: [
    {type: "HEADER", format: "TEXT", text: "Hello {{1}}", example: {header_text: ["Layla"]}},
    {type: "BODY", text: "Thank you for your interest in {{1}}. Would {{2}} suit you for a viewing?", example: {body_text: [["Villa 12", "Tuesday at 10"]]}},
    {type: "FOOTER", text: "Faza Home Real Estate"},
    {type: "BUTTONS", buttons: [{type: "QUICK_REPLY", text: "Yes"}, {type: "PHONE_NUMBER", text: "Call us", phone_number: "+971500000000"}]},
  ],
};
const named: MetaTemplate = {
  name: "new_enquiry", language: "ar", status: "APPROVED", category: "MARKETING", parameter_format: "NAMED",
  components: [{type: "BODY", text: "Hi {{first_name}}, {{agent_name}} from our team will call you about {{first_name}}'s enquiry.",
    example: {body_text_named_params: [{param_name: "first_name", example: "Omar"}, {param_name: "agent_name", example: "Sara"}]}}],
};

test("Meta's templates are reduced to what can be chosen: blanks in order, examples, and the kinds EstateOS cannot send marked", () => {
  const template = normalizeTemplate(positional)!;
  assert.deepEqual({name: template.name, language: template.language, header: template.header, footer: template.footer, format: template.format, supported: template.supported},
    {name: "viewing_followup", language: "en_US", header: "Hello {{1}}", footer: "Faza Home Real Estate", format: "POSITIONAL", supported: true});
  assert.deepEqual(template.variables.map(item => [item.id, item.example]), [["HEADER:1", "Layla"], ["BODY:1", "Villa 12"], ["BODY:2", "Tuesday at 10"]]);
  assert.ok(selectable(template));
  const namedTemplate = normalizeTemplate(named)!;
  assert.deepEqual(namedTemplate.variables.map(item => [item.id, item.example]), [["BODY:first_name", "Omar"], ["BODY:agent_name", "Sara"]], "a repeated blank is asked once");

  // Phase 7G.3: photo, video and document headers are sendable (tested below); a location header is not.
  const media = normalizeTemplate({...positional, components: [{type: "HEADER", format: "LOCATION"}, {type: "BODY", text: "See the place"}]})!;
  assert.equal(media.supported, false);
  assert.match(media.unsupportedReason!, /location header/);
  const dynamicLink = normalizeTemplate({...positional, components: [{type: "BODY", text: "Hi"}, {type: "BUTTONS", buttons: [{type: "URL", text: "Open", url: "https://example.test/{{1}}"}]}]})!;
  assert.match(dynamicLink.unsupportedReason!, /link button with a blank/);
  assert.equal(normalizeTemplate({...positional, components: [{type: "BODY", text: "Hi"}, {type: "CAROUSEL"}]})!.supported, false);
  assert.equal(selectable(normalizeTemplate({...positional, status: "PAUSED"})!), false, "only approved templates can be chosen");
  assert.equal(normalizeTemplate({...positional, name: "Bad Name"}), null);
  assert.equal(normalizeTemplate({...positional, language: "english"}), null);
});

test("filled blanks are checked under Meta's rules before anything is drafted", () => {
  const template = normalizeTemplate(positional)!;
  assert.deepEqual(Object.keys(templateValueProblems(template, {})).sort(), ["BODY:1", "BODY:2", "HEADER:1"], "every blank must be filled");
  const good = {"HEADER:1": "Layla", "BODY:1": "Villa 12", "BODY:2": "Tuesday at 10"};
  assert.deepEqual(templateValueProblems(template, good), {});
  assert.match(templateValueProblems(template, {...good, "BODY:1": "Line one\nline two"})["BODY:1"], /line breaks/);
  assert.match(templateValueProblems(template, {...good, "BODY:1": "too     many spaces"})["BODY:1"], /four spaces/);
  assert.match(templateValueProblems(template, {...good, "BODY:2": "{{3}}"})["BODY:2"], /braces/);
  assert.match(templateValueProblems(template, {...good, "HEADER:1": "x".repeat(60)}).HEADER, /header would be longer/);
  assert.match(templateValueProblems(template, {...good, "BODY:1": "x".repeat(1000)}).BODY, /longer than 1024/);
  assert.deepEqual(templateValues(template, {...good, "BODY:9": "not a blank", other: 5}), good, "only this template's blanks are kept");
});

test("the preview is exactly the text sent, and the components match Meta's send format", () => {
  const template = normalizeTemplate(positional)!;
  const values = {"HEADER:1": "Layla", "BODY:1": "Villa 12", "BODY:2": "Tuesday at 10"};
  assert.equal(renderTemplate(template, values).text, "Hello Layla\n\nThank you for your interest in Villa 12. Would Tuesday at 10 suit you for a viewing?\n\nFaza Home Real Estate\n\n[Yes] [Call us]");
  assert.match(renderTemplate(template, {}).body, /\{\{1\}\}/, "an empty blank shows its placeholder");
  assert.deepEqual(templateComponents(template, values), [
    {type: "header", parameters: [{type: "text", text: "Layla"}]},
    {type: "body", parameters: [{type: "text", text: "Villa 12"}, {type: "text", text: "Tuesday at 10"}]},
  ]);
  const namedTemplate = normalizeTemplate(named)!;
  assert.deepEqual(templateComponents(namedTemplate, {"BODY:first_name": "Omar", "BODY:agent_name": "Sara"}),
    [{type: "body", parameters: [{type: "text", parameter_name: "first_name", text: "Omar"}, {type: "text", parameter_name: "agent_name", text: "Sara"}]}], "named blanks are sent by name");
  assert.equal(renderTemplate(namedTemplate, {"BODY:first_name": "Omar", "BODY:agent_name": "Sara"}).text, "Hi Omar, Sara from our team will call you about Omar's enquiry.");
  assert.deepEqual(templateComponents(normalizeTemplate({name: "hello_world", language: "en_US", status: "APPROVED", components: [{type: "BODY", text: "Hello World"}]})!, {}), [], "no blanks, no components");
});

test("Phase 7G.3: photo, video and document headers are sendable; the header takes the file uploaded for this message", () => {
  const base = {name: "launch_offer", language: "en_US", status: "APPROVED", category: "MARKETING"};
  const image = normalizeTemplate({...base, components: [{type: "HEADER", format: "IMAGE"}, {type: "BODY", text: "Hi {{1}}, the launch is here"}]})!;
  assert.deepEqual({supported: image.supported, headerMedia: image.headerMedia, header: image.header, selectable: selectable(image)}, {supported: true, headerMedia: "IMAGE", header: null, selectable: true});
  assert.equal(normalizeTemplate({...base, components: [{type: "HEADER", format: "VIDEO"}, {type: "BODY", text: "Tour"}]})!.headerMedia, "VIDEO");
  assert.equal(normalizeTemplate({...base, components: [{type: "HEADER", format: "DOCUMENT"}, {type: "BODY", text: "Brochure"}]})!.headerMedia, "DOCUMENT");
  const location = normalizeTemplate({...base, components: [{type: "HEADER", format: "LOCATION"}, {type: "BODY", text: "Here"}]})!;
  assert.equal(location.supported, false, "a location header is not supported yet");
  assert.match(location.unsupportedReason!, /location header/);
  assert.deepEqual(templateComponents(image, {"BODY:1": "Omar"}, {mediaId: "MEDIA-1"}), [
    {type: "header", parameters: [{type: "image", image: {id: "MEDIA-1"}}]},
    {type: "body", parameters: [{type: "text", text: "Omar"}]},
  ]);
  const document = normalizeTemplate({...base, components: [{type: "HEADER", format: "DOCUMENT"}, {type: "BODY", text: "Brochure"}]})!;
  assert.deepEqual(templateComponents(document, {}, {mediaId: "MEDIA-2", fileName: "brochure.pdf"}), [{type: "header", parameters: [{type: "document", document: {id: "MEDIA-2", filename: "brochure.pdf"}}]}]);
  // The file must be what Meta takes for that header: JPEG or PNG photos, MP4 video, PDF documents.
  assert.equal(headerFileProblem(image, "image/png"), null);
  assert.match(headerFileProblem(image, "application/pdf")!, /JPEG or PNG/);
  assert.match(headerFileProblem(image, null)!, /Choose the file/);
  assert.match(headerFileProblem(document, "application/vnd.openxmlformats-officedocument.wordprocessingml.document")!, /a PDF/);
  assert.equal(headerFileProblem(normalizeTemplate({...base, components: [{type: "BODY", text: "Plain"}]})!, null), null, "a text template needs no file");
  assert.match(headerFileProblem(normalizeTemplate({...base, components: [{type: "BODY", text: "Plain"}]})!, "image/png")!, /no photo, video or document header/);
});
