// Which web addresses the app may hand to an outside service as "come back here".
// The address of an incoming request is named by its caller, so it is only used
// when it is one of the app's own.
//
// The app's own addresses are SITE_URL, the extra addresses in APP_TRUSTED_ORIGINS
// (e.g. a custom domain), and the public domain Railway itself gives this service
// (RAILWAY_PUBLIC_DOMAIN). Off Railway, a local dev server's own http://localhost
// address is accepted as well.

type Env = Record<string, string | undefined>;

/** Addresses from a comma-separated setting; anything but an https address is dropped. */
export function parseTrustedOrigins(setting: string | undefined): string[] {
  const origins: string[] = [];
  for (const part of (setting ?? "").split(",")) {
    const value = part.trim();
    if (!value) continue;
    try {
      const url = new URL(value);
      if (url.protocol === "https:") origins.push(url.origin);
    } catch {
      // not an address
    }
  }
  return origins;
}

/** Every address this deployment answers on, from its settings. */
export function appTrustedOrigins(env: Env = process.env): string[] {
  // Railway gives the host name without a scheme.
  const railwayHost = env["RAILWAY_PUBLIC_DOMAIN"] ? `https://${env["RAILWAY_PUBLIC_DOMAIN"]}` : "";
  return [
    ...new Set(
      parseTrustedOrigins([env["SITE_URL"], env["APP_TRUSTED_ORIGINS"], railwayHost].join(",")),
    ),
  ];
}

export function isTrustedAppOrigin(origin: string, trusted: readonly string[]): boolean {
  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    return false;
  }
  return url.protocol === "https:" && url.origin === origin && trusted.includes(url.origin);
}

function isLocalHost(hostname: string): boolean {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
}

/** True on a Railway deployment: Railway sets these in every service. */
export function onRailway(env: Env = process.env): boolean {
  return Boolean(env["RAILWAY_ENVIRONMENT_ID"] || env["RAILWAY_PROJECT_ID"]);
}

/**
 * The app's own address for this request. A local address is accepted only when
 * `allowLocal` is set (a dev server, never a Railway deployment). Any address that
 * is not the app's own is refused.
 */
export function trustedAppOrigin(
  requestUrl: string,
  trusted: readonly string[],
  allowLocal: boolean,
): string {
  const url = new URL(requestUrl);
  if (isLocalHost(url.hostname)) {
    if (allowLocal) return url.origin;
  } else if (isTrustedAppOrigin(url.origin, trusted)) {
    return url.origin;
  }
  throw new Error("This address is not one of the app's own addresses.");
}

/** The app's own address for an incoming request, from this deployment's settings. */
export function appOriginFor(request: Request, env: Env = process.env): string {
  return trustedAppOrigin(request.url, appTrustedOrigins(env), !onRailway(env));
}
