"use strict";

const { url } = require("./lib/api");

module.exports = {
  type: "custom",
  fields: [{
    key: "apiKey", label: "API key", required: true, type: "password",
    helpText: "In EstateOS, open Settings, then Integrations, and choose **Create a key for Zapier**. You need to be an owner or administrator.",
  }],
  test: async z => {
    const { company, key } = (await z.request({ url: url("/me") })).data.data;
    return { companyName: company.name, keyName: key.name };
  },
  connectionLabel: "{{companyName}} ({{keyName}})",
};
