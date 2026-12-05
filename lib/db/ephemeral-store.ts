/**
 * Ephemeral in-memory fallback store for serverless deployments (e.g., Vercel)
 * where a local writable SQLite database is unavailable.
 */

import type { JobScreening } from "@/types";
import { SAMPLE_SCREENINGS } from "@/lib/data/sample-data";

const globalStore = globalThis as unknown as {
  roleFitEphemeralScreenings?: Map<string, JobScreening>;
};

function getMap(): Map<string, JobScreening> {
  if (!globalStore.roleFitEphemeralScreenings) {
    globalStore.roleFitEphemeralScreenings = new Map(
      SAMPLE_SCREENINGS.map((s) => [s.id, s])
    );
  }
  return globalStore.roleFitEphemeralScreenings;
}

export function listEphemeralScreenings(): JobScreening[] {
  return Array.from(getMap().values());
}

export function getEphemeralScreening(jobId: string): JobScreening | undefined {
  return getMap().get(jobId);
}

export function saveEphemeralScreening(screening: JobScreening): void {
  getMap().set(screening.id, screening);
}
