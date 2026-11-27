import "server-only";
import { administratorAllowed } from "./authorization.ts";
import { metadataFixture } from "./test-metadata.ts";

export function adminMetadataTransport(): typeof fetch {
  // This deterministic metadata-only seam is restricted to the existing protected
  // disposable fixture identity. It never supplies model-generated feedback.
  if (process.env.COACH_ADMIN_METADATA_FIXTURE === process.env.COACH_OFFLINE_FIXTURE_ID && process.env.COACH_OFFLINE_FIXTURE_ID
    && administratorAllowed(process.env.COACH_PILOT_OWNER ?? "") && process.env.COACH_ADMIN_TEST_CONTAINER) return metadataFixture;
  return fetch;
}
