import assert from "node:assert/strict";
import test from "node:test";
import { assertCanManageMembership, type ActiveMembership } from "../src/modules/organizations/server/permission-policy";
import { teamInviteSchema } from "../src/modules/organizations/team-validation";
import { grantableRoles, inviteEmail, managesTeam, memberLine, mobileTeamSchema, toMobileTeam, type TeamSource } from "../src/modules/mobile/team";

const roles = ["OWNER", "ADMIN", "MANAGER", "AGENT"];
const now = "2026-12-24T12:00:00.000Z";
const member = (id: string, role: string, status = "ACTIVE") => ({ id, email: `${id}@example.test`, role, status, userProfile: { displayName: id } });
const invitation = (role: string, extra = {}) => ({ membershipId: `i-${role}`, email: `${role}@example.test`.toLowerCase(), role, status: "PENDING", deliveryStatus: "PREVIEW", expiresAt: "2026-12-30T12:00:00.000Z", reinvitable: false, ...extra });
const source = (extra: Partial<TeamSource> = {}): TeamSource => ({ organization: { id: "o1" }, actor: { id: "me", role: "OWNER" }, filters: { page: 1 }, total: 1, now, members: [], invitations: [], ...extra });

test("only owners and administrators manage the team; an unknown role does not", () => {
  assert.deepEqual([...roles, ""].map(managesTeam), [true, true, false, false, false]);
  assert.deepEqual(grantableRoles("ADMIN"), ["MANAGER", "AGENT"]);
  assert.deepEqual(grantableRoles("MANAGER"), []);
});

test("the app offers to manage exactly the members the server lets this member manage", () => {
  for (const actorRole of roles) for (const targetRole of roles) for (const status of ["ACTIVE", "SUSPENDED", "REMOVED"]) for (const id of ["me", "other"]) {
    const actor = { id: "me", organizationId: "o1", userUid: "u-me", email: "me@example.test", role: actorRole, status: "ACTIVE" } as ActiveMembership;
    const target = { id, organizationId: "o1", userUid: `u-${id}`, email: `${id}@example.test`, role: targetRole, status };
    let allowed = true;
    try { assertCanManageMembership(actor, target, "ACTIVE"); } catch { allowed = false; }
    const shown = toMobileTeam(source({ actor: { id: "me", role: actorRole }, members: [member(id, targetRole, status)] })).members[0]!;
    assert.equal(shown.canManage, allowed, `${actorRole} → ${targetRole} ${status} ${id}`);
  }
});

test("invitations: an administrator cannot renew an administrator's, and a late one reads as expired", () => {
  const invitations = [invitation("ADMIN"), invitation("AGENT"), invitation("MANAGER", { expiresAt: now }), invitation("AGENT", { status: "REVOKED", reinvitable: true }), invitation("ADMIN", { status: "REVOKED", reinvitable: true })];
  const rows = mobileTeamSchema.parse(toMobileTeam(source({ actor: { id: "me", role: "ADMIN" }, invitations }))).invitations;
  assert.deepEqual(rows.map(row => row.state), ["PENDING", "PENDING", "EXPIRED", "REVOKED", "REVOKED"]);
  assert.deepEqual(rows.map(row => row.canRenew), [false, true, true, false, false]);
  assert.deepEqual(rows.map(row => row.canReinvite), [false, false, false, true, false]);
});

test("pages end with the last row", () => {
  assert.equal(toMobileTeam(source({ total: 25 })).hasNext, false);
  assert.equal(toMobileTeam(source({ total: 26 })).hasNext, true);
  assert.equal(toMobileTeam(source({ total: 26, filters: { page: 2 } })).hasNext, false);
});

test("an address the app accepts is one the server accepts, written the same way", () => {
  for (const value of ["  Sara@Example.com ", "sara", "", "a@b", `${"a".repeat(250)}@example.com`]) {
    const server = teamInviteSchema.safeParse({ email: value, role: "AGENT" });
    assert.equal(inviteEmail(value), server.success ? server.data.email : null, value);
  }
});

test("a line names the status only when a member is not active", () => {
  assert.equal(memberLine({ role: "AGENT", status: "ACTIVE" }), "Agent");
  assert.equal(memberLine({ role: "ADMIN", status: "SUSPENDED" }), "Admin · Suspended");
});
