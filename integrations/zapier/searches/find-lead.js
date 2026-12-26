"use strict";

const { url } = require("../lib/api");
const { lead } = require("../lib/samples");

module.exports = {
  key: "find_lead",
  noun: "Lead",
  display: { label: "Find Lead", description: "Finds the newest lead with an email address or a phone number." },
  operation: {
    inputFields: [
      { key: "email", label: "Email" },
      { key: "phone", label: "Phone", helpText: "With the country code. Used only when there is no lead with the email." },
    ],
    perform: async (z, bundle) => {
      const filters = ["email", "phone"].filter(name => bundle.inputData[name]);
      if (!filters.length) throw new z.errors.Error("Enter an email address or a phone number.", "InvalidData", 400);
      for (const name of filters) {
        const { data } = (await z.request({ url: url("/leads"), params: { [name]: bundle.inputData[name], limit: 1 } })).data;
        if (data.length) return data;
      }
      return [];
    },
    sample: lead,
  },
};
