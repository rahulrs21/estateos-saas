import assert from "node:assert/strict";
import { test } from "node:test";
import { meSchema, toMeView } from "../src/modules/mobile/api";
import { resolveCompanyWorkspace } from "../src/modules/organizations/workspace-policy";

const uid = "agent-uid";
const companyA = "11111111-1111-4111-8111-111111111111";
const companyB = "22222222-2222-4222-8222-222222222222";
const row = (organizationId: string, name: string, role: string, overrides: Record<string, unknown> = {}) => ({
  organizationId, userProfileUid: uid, status: "ACTIVE", role,
  organization: { id: organizationId, name, slug: name.toLowerCase().replace(/\s+/g, "-") },
  ...overrides,
});

test("GET /api/me carries only what the app needs and matches the app's schema", () => {
  const workspace = resolveCompanyWorkspace(uid, companyB, [row(companyA, "Demo Realty", "AGENT"), row(companyB, "Gulf Homes", "MANAGER")]);
  const view = toMeView({ ...workspace, wallpaper: "dunes", user: { uid, email: "agent@example.test", displayName: "Aisha Rahman" } } as Parameters<typeof toMeView>[0]);
  assert.deepEqual(meSchema.parse(view), view);
  assert.deepEqual(view, {
    user: { uid, email: "agent@example.test", displayName: "Aisha Rahman" },
    companies: [{ id: companyA, name: "Demo Realty", role: "AGENT" }, { id: companyB, name: "Gulf Homes", role: "MANAGER" }],
    activeCompany: { id: companyB, name: "Gulf Homes", role: "MANAGER" },
    hasPendingInvitations: false,
  });
  assert.ok(!JSON.stringify(view).includes("slug") && !JSON.stringify(view).includes("wallpaper"));
});

test("the app sees only active memberships of the signed-in user, and never invents an active company", () => {
  const workspace = resolveCompanyWorkspace(uid, companyB, [
    row(companyA, "Demo Realty", "AGENT"),
    row(companyB, "Gulf Homes", "MANAGER", { status: "SUSPENDED" }),
    row(companyB, "Gulf Homes", "OWNER", { userProfileUid: "someone-else" }),
  ]);
  const view = toMeView({ ...workspace, user: { uid, email: "agent@example.test", displayName: null } });
  assert.deepEqual(view.companies.map(company => company.id), [companyA]);
  assert.equal(view.activeCompany, null, "a stale selection of a company the user left is not active");
});

test("people without a company get an empty list and the invitation flag", () => {
  const view = toMeView({ ...resolveCompanyWorkspace(uid, null, [], true), user: { uid, email: "new@example.test", displayName: null } });
  assert.deepEqual(meSchema.parse(view), { user: { uid, email: "new@example.test", displayName: null }, companies: [], activeCompany: null, hasPendingInvitations: true });
});
