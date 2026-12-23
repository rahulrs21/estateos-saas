import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/*
 * Builds dataconnect/connector-messaging/inbox.gql, inbox-outbound.gql and video-calls.gql from their templates in scripts/sql-templates.
 * {{V}} is the inbox visibility rule, repeated in every operation so the
 * database enforces it (docs/INBOX_SECURITY.md#visibility). Edit the template,
 * then run `node scripts/build-inbox-connector.mjs` and `npm run sql:generate`.
 */
const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
export const VISIBILITY = `{_or: [
      {organization: {memberships_on_organization: {exist: {userProfileUid: {eq_expr: "auth.uid"}, status: {eq: ACTIVE}, role: {in: [OWNER, ADMIN]}}}}},
      {assignedMembership: {userProfileUid: {eq_expr: "auth.uid"}, status: {eq: ACTIVE}}},
      {lead: {assignedMembership: {userProfileUid: {eq_expr: "auth.uid"}, status: {eq: ACTIVE}}}},
      {assignedMembershipId: {isNull: true}, organization: {memberships_on_organization: {exist: {userProfileUid: {eq_expr: "auth.uid"}, status: {eq: ACTIVE}, role: {eq: MANAGER}}}}}
    ]}`;
/** Phase 7G.2: {{P}} is the inventory's property media rule (OWNERs and ADMINs every property; AGENTs only those assigned to them). */
export const PROPERTY_ACCESS = `{_or: [
      {organization: {memberships_on_organization: {exist: {userProfileUid: {eq_expr: "auth.uid"}, status: {eq: ACTIVE}, role: {in: [OWNER, ADMIN]}}}}},
      {assignedMembership: {userProfileUid: {eq_expr: "auth.uid"}, status: {eq: ACTIVE}, role: {eq: AGENT}}}
    ]}`;
/**
 * Video calls (docs/VIDEO_CALLS.md#access). {{A}}: who sees and joins a call: its host, the colleagues invited and,
 * for client calls only, the lead's agent and OWNERs and ADMINs. Team calls stay private to the people in them.
 * {{H}}: who manages it: its host and, for client calls only, OWNERs and ADMINs.
 */
const MINE = `userProfileUid: {eq_expr: "auth.uid"}, status: {eq: ACTIVE}`;
const VIDEO_HOST = `{hostMembership: {${MINE}}},
      {kind: {eq: CLIENT}, organization: {memberships_on_organization: {exist: {${MINE}, role: {in: [OWNER, ADMIN]}}}}}`;
export const VIDEO_MANAGE = `{_or: [
      ${VIDEO_HOST}
    ]}`;
export const VIDEO_ACCESS = `{_or: [
      ${VIDEO_HOST},
      {videoCallInvitees_on_call: {exist: {membership: {${MINE}}}}},
      {kind: {eq: CLIENT}, lead: {assignedMembership: {${MINE}}}}
    ]}`;
for (const name of ["inbox", "inbox-outbound", "video-calls"]) {
  const template = readFileSync(join(root, "scripts", "sql-templates", `${name}.gql.template`), "utf8");
  writeFileSync(join(root, "dataconnect", "connector-messaging", `${name}.gql`), template.replaceAll("{{V}}", VISIBILITY).replaceAll("{{P}}", PROPERTY_ACCESS)
    .replaceAll("{{A}}", VIDEO_ACCESS).replaceAll("{{H}}", VIDEO_MANAGE));
  console.log(`dataconnect/connector-messaging/${name}.gql written.`);
}
