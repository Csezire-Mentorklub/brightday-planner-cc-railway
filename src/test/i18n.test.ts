import { afterEach, describe, expect, it, vi } from "vitest";

import { browserLanguage, localeFor } from "@/i18n";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("the browser language", () => {
  it("is read in lower case", () => {
    expect(browserLanguage({ language: "hu-HU" })).toBe("hu-hu");
  });

  it("is empty when the runtime has no navigator.language (Bun's server)", () => {
    expect(browserLanguage({})).toBe("");
    expect(browserLanguage({ language: 42 })).toBe("");
  });
});

describe("the date locale", () => {
  it("does not fail on a server navigator without a language", () => {
    vi.stubGlobal("navigator", {});
    expect(localeFor("en")).toBe("en-GB");
    expect(localeFor("hu")).toBe("hu-HU");
  });

  it("follows an English browser language", () => {
    vi.stubGlobal("navigator", { language: "en-US" });
    expect(localeFor("en")).toBe("en-US");
  });
});
