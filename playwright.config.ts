// The isolated wrapper supplies a generated config, synthetic Auth and its own
// server. Direct default invocation must never load the everyday Hosted file.
function requireIsolatedWrapper(): never {
  throw new Error("Direct Playwright configuration is disabled. Use npm run test:e2e for the isolated synthetic wrapper.");
}
export default requireIsolatedWrapper();
