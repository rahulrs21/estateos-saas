import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { settingsGroups, settingsGroupsFor, settingsItemAt } from "../src/config/settings-navigation";

const ids = (role: string | null) => settingsGroupsFor(role).flatMap(group => group.items.map(item => item.id));

describe("The Settings menu", () => {
  it("shows owners and administrators every page", () => {
    for (const role of ["OWNER", "ADMIN"]) assert.equal(ids(role).length, settingsGroups.flatMap(group => group.items).length);
  });
  it("shows everyone else only what they can open, without empty groups", () => {
    for (const role of ["MANAGER", "AGENT", null, "owner"]) {
      assert.deepEqual(ids(role), ["company", "inbox", "calling", "ai-content"], String(role));
      assert.ok(settingsGroupsFor(role).every(group => group.items.length > 0));
    }
  });
  it("finds the page a path belongs to", () => {
    assert.equal(settingsItemAt("/settings/team/invitations")?.id, "team");
    assert.equal(settingsItemAt("/settings/integrations/mailchimp")?.id, "integrations");
    assert.equal(settingsItemAt("/settings/teams"), null);
    assert.equal(settingsItemAt("/leads"), null);
  });
});
