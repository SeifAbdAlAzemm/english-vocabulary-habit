export function disposableMockAllowed(environment: { nodeEnv?: string; enabled?: string; fixtureId?: string; credentialPresent: boolean; url?: string }, databaseFixture: string | null): boolean {
  if (environment.nodeEnv === "production" || environment.enabled !== "1" || !databaseFixture
    || !/^coach_m4_[a-f0-9]{32}$/.test(databaseFixture) || databaseFixture !== environment.fixtureId || !environment.credentialPresent) return false;
  try {
    const url = new URL(environment.url ?? "");
    return url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname) && !!url.port && url.port !== "54321"
      && !url.username && !url.password && url.pathname === "/" && !url.search && !url.hash;
  } catch { return false; }
}
