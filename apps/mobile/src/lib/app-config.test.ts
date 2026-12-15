import { parseAppConfig } from "./app-config";

describe("parseAppConfig", () => {
  it("accepts a development build on plain http and trims a trailing slash", () => {
    expect(parseAppConfig({ variant: "development", apiUrl: "http://10.0.2.2:3000/" })).toEqual({
      variant: "development",
      apiUrl: "http://10.0.2.2:3000",
      androidMaps: false,
    });
  });

  it("knows when the build has a Google Maps key for Android", () => {
    expect(parseAppConfig({ variant: "development", apiUrl: "http://localhost:3000", androidMaps: true }).androidMaps).toBe(true);
  });

  it("accepts staging over https", () => {
    const config = parseAppConfig({ variant: "staging", apiUrl: "https://estateos-staging--estateos-staging.us-east4.hosted.app" });
    expect(config.variant).toBe("staging");
  });

  it("refuses staging or production over plain http", () => {
    expect(() => parseAppConfig({ variant: "staging", apiUrl: "http://example.com" })).toThrow(/https/);
    expect(() => parseAppConfig({ variant: "production", apiUrl: "http://example.com" })).toThrow(/https/);
  });

  it("refuses a missing or unknown configuration", () => {
    expect(() => parseAppConfig(undefined)).toThrow(/Invalid app configuration/);
    expect(() => parseAppConfig({ variant: "beta", apiUrl: "https://example.com" })).toThrow(/Invalid app configuration/);
    expect(() => parseAppConfig({ variant: "staging", apiUrl: "ftp://example.com" })).toThrow(/Invalid app configuration/);
  });
});
