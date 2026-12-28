"use strict";

const { version: platformVersion } = require("zapier-platform-core");
const { version } = require("./package.json");
const authentication = require("./authentication");
const { addApiKey, readErrors } = require("./lib/api");
const triggers = require("./triggers");
const createLead = require("./creates/create-lead");
const addNote = require("./creates/add-note");
const findLead = require("./searches/find-lead");

module.exports = {
  version,
  platformVersion,
  authentication,
  beforeRequest: [addApiKey],
  afterResponse: [readErrors],
  triggers,
  creates: { [createLead.key]: createLead, [addNote.key]: addNote },
  searches: { [findLead.key]: findLead },
  // "Find lead, and create it if there is none" as one step.
  searchOrCreates: {
    [findLead.key]: {
      key: findLead.key,
      display: { label: "Find or Create Lead", description: "Finds a lead by email or phone, and creates it when there is none." },
      search: findLead.key,
      create: createLead.key,
    },
  },
};
