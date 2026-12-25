import { afterEach, describe, expect, it, vi } from "vitest";

import {
  appOriginFor,
  appTrustedOrigins,
  isTrustedAppOrigin,
  parseTrustedOrigins,
  trustedAppOrigin,
} from "@/lib/app-origin";
import { pushAddress } from "@/lib/google-calendar.server";

const SITE = "https://brightday.up.railway.app";
const PUSH_PATH = "/api/public/google-calendar/push";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("the app's own addresses", () => {
  it("come from SITE_URL, APP_TRUSTED_ORIGINS and Railway's own public domain", () => {
    expect(
      appTrustedOrigins({
        SITE_URL: `${SITE}/`,
        APP_TRUSTED_ORIGINS: " https://teendok.hu/ , not-an-address, http://plain.example ",
        RAILWAY_PUBLIC_DOMAIN: "brightday-production.up.railway.app",
      }),
    ).toEqual([SITE, "https://teendok.hu", "https://brightday-production.up.railway.app"]);
    expect(appTrustedOrigins({ RAILWAY_PUBLIC_DOMAIN: "brightday.up.railway.app" })).toEqual([
      SITE,
    ]);
    expect(appTrustedOrigins({})).toEqual([]);
  });

  it("accept only listed https addresses", () => {
    const trusted = parseTrustedOrigins(`${SITE}, https://teendok.hu`);
    expect(isTrustedAppOrigin(SITE, trusted)).toBe(true);
    expect(isTrustedAppOrigin("https://teendok.hu", trusted)).toBe(true);
    expect(isTrustedAppOrigin("https://teendok.hu/path", trusted)).toBe(false);
    expect(isTrustedAppOrigin("http://brightday.up.railway.app", trusted)).toBe(false);
    expect(isTrustedAppOrigin("https://other.up.railway.app", trusted)).toBe(false);
    expect(isTrustedAppOrigin("https://brightday.up.railway.app.evil.example", trusted)).toBe(
      false,
    );
  });
});

describe("the return address handed to Google sign-in", () => {
  const trusted = [SITE];

  it("is the request's own address when that is one of the app's", () => {
    expect(trustedAppOrigin(`${SITE}/_serverFn/x`, trusted, false)).toBe(SITE);
  });

  it("refuses an address named by the caller that is not the app's own", () => {
    expect(() => trustedAppOrigin("https://evil.example/x", trusted, false)).toThrow();
    expect(() => trustedAppOrigin("https://other.up.railway.app/x", trusted, false)).toThrow();
    expect(() => trustedAppOrigin("http://brightday.up.railway.app/x", trusted, false)).toThrow();
  });

  it("accepts the local dev server only off Railway", () => {
    expect(trustedAppOrigin("http://localhost:8080/x", trusted, true)).toBe(
      "http://localhost:8080",
    );
    expect(trustedAppOrigin("http://127.0.0.1:8080/x", trusted, true)).toBe(
      "http://127.0.0.1:8080",
    );
    expect(() => trustedAppOrigin("http://localhost:8080/x", trusted, false)).toThrow();
  });

  it("reads the setting of the running deployment", () => {
    const request = new Request(`${SITE}/_serverFn/x`);
    expect(appOriginFor(request, { SITE_URL: SITE, RAILWAY_ENVIRONMENT_ID: "env-1" })).toBe(SITE);
    expect(() =>
      appOriginFor(new Request("http://localhost:8080/x"), { RAILWAY_PROJECT_ID: "p-1" }),
    ).toThrow();
    expect(appOriginFor(new Request("http://localhost:8080/x"), {})).toBe("http://localhost:8080");
  });
});

describe("a request behind Railway's proxy", () => {
  const env = { SITE_URL: SITE, RAILWAY_ENVIRONMENT_ID: "env-1" };
  const behindProxy = (url: string, proto?: string) =>
    new Request(url, proto ? { headers: { "x-forwarded-proto": proto } } : {});

  it("is the visitor's https address when the proxy says so", () => {
    expect(appOriginFor(behindProxy("http://brightday.up.railway.app/x", "https"), env)).toBe(SITE);
  });

  it("stays refused without the proxy's https header", () => {
    expect(() => appOriginFor(behindProxy("http://brightday.up.railway.app/x"), env)).toThrow();
    expect(() =>
      appOriginFor(behindProxy("http://brightday.up.railway.app/x", "http"), env),
    ).toThrow();
  });

  it("cannot name another site with a forged header", () => {
    expect(() => appOriginFor(behindProxy("http://evil.example/x", "https"), env)).toThrow();
  });

  it("is not upgraded off Railway", () => {
    expect(() =>
      appOriginFor(behindProxy("http://brightday.up.railway.app/x", "https"), { SITE_URL: SITE }),
    ).toThrow();
  });
});

describe("the address handed to Google push notifications", () => {
  it("uses the app's configured address", () => {
    vi.stubEnv("SITE_URL", SITE);
    expect(pushAddress(new Request(`${SITE}/api/public/jobs/google-calendar-channels`))).toBe(
      `${SITE}${PUSH_PATH}`,
    );
  });

  it("refuses another app's address", () => {
    vi.stubEnv("SITE_URL", SITE);
    vi.stubEnv("RAILWAY_ENVIRONMENT_ID", "env-1");
    expect(() =>
      pushAddress(
        new Request("https://attacker.up.railway.app/api/public/jobs/google-calendar-channels"),
      ),
    ).toThrow();
  });

  it("allows an explicitly configured custom domain", () => {
    vi.stubEnv("APP_TRUSTED_ORIGINS", "https://teendok.hu");
    expect(
      pushAddress(new Request("https://teendok.hu/api/public/jobs/google-calendar-channels")),
    ).toBe(`https://teendok.hu${PUSH_PATH}`);
  });
});
