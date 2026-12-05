/**
 * Ephemeral in-memory fallback store for serverless deployments (e.g., Vercel)
 * where a local writable SQLite database is unavailable.
 */

import type {
  CandidateScoreResult,
  DecisionStatus,
  JobScreening,
  ScoringWeights,
} from "@/types";
import { SAMPLE_SCREENINGS } from "@/lib/data/sample-data";
import { determineRecruiterRecommendation } from "@/lib/scoring";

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

export function updateEphemeralCandidateDecision(
  jobId: string,
  candidateId: string,
  input: { decision: DecisionStatus; reviewNotes?: string }
): CandidateScoreResult | null {
  const screening = getMap().get(jobId);
  if (!screening) return null;

  const target = screening.candidates.find((c) => c.candidateId === candidateId);
  if (!target) return null;

  const updatedCandidate: CandidateScoreResult = {
    ...target,
    decision: input.decision,
    reviewNotes:
      input.reviewNotes !== undefined ? input.reviewNotes : target.reviewNotes,
    reviewedAt: new Date().toISOString(),
  };

  const candidates = screening.candidates.map((c) =>
    c.candidateId === candidateId ? updatedCandidate : c
  );
  const reviewedCount = candidates.filter((c) => c.decision !== "pending").length;
  const shortlistedCount = candidates.filter(
    (c) => c.decision === "shortlisted"
  ).length;

  getMap().set(jobId, {
    ...screening,
    candidates,
    reviewedCount,
    shortlistedCount,
  });

  return updatedCandidate;
}

export function recomputeEphemeralScreeningWeights(
  jobId: string,
  weights: ScoringWeights
): JobScreening | null {
  const screening = getMap().get(jobId);
  if (!screening) return null;

  const candidates = screening.candidates
    .map((c) => {
      const skillScore = Math.round(
        (c.skillScore / (c.maxSkillScore || 1)) * weights.requiredSkills
      );
      const experienceScore = Math.round(
        (c.experienceScore / (c.maxExperienceScore || 1)) * weights.experience
      );
      const preferredScore = Math.round(
        (c.preferredScore / (c.maxPreferredScore || 1)) * weights.preferredSkills
      );
      const evidenceScore = Math.round(
        (c.evidenceScore / (c.maxEvidenceScore || 1)) * weights.evidenceQuality
      );
      const totalScore = Math.min(
        100,
        skillScore + experienceScore + preferredScore + evidenceScore
      );
      const missingRequired = c.gaps.filter((g) => g.category === "required").length;
      const status = determineRecruiterRecommendation(
        totalScore,
        missingRequired,
        c.calculatedExperienceYears,
        c.requiredExperienceYears
      );
      return {
        ...c,
        skillScore,
        maxSkillScore: weights.requiredSkills,
        experienceScore,
        maxExperienceScore: weights.experience,
        preferredScore,
        maxPreferredScore: weights.preferredSkills,
        evidenceScore,
        maxEvidenceScore: weights.evidenceQuality,
        totalScore,
        status,
        scoringWeights: weights,
      };
    })
    .sort((a, b) => b.totalScore - a.totalScore);

  const updated: JobScreening = {
    ...screening,
    candidates,
  };
  getMap().set(jobId, updated);
  return updated;
}
