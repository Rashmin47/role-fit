/**
 * Enrichment Schemas & Validators
 *
 * Typed contracts and strict boundary validators for AI-assisted career and
 * recruiter insights. None of these compute match scores or hiring decisions.
 */

export type EnrichmentMode =
  | "gap_notes"
  | "roadmap"
  | "resume_suggestions"
  | "interview_questions"
  | "candidate_qa"
  | "project_to_bullets"
  | "candidate_feedback";

export interface GapNote {
  skill: string;
  importance: "required" | "preferred";
  whyItMatters: string;
}

export interface RoadmapWeekItem {
  week: number;
  skill: string;
  why: string;
  miniProject: string;
  estimatedHours: number;
}

export interface ResumeBulletSuggestion {
  originalBullet: string;
  improvedBullet: string;
  missingMetricFlag: boolean;
  metricPrompt?: string;
  reason: string;
}

export interface InterviewQuestionItem {
  targetSkill: string;
  gapOrClaim: "missing_skill" | "partial_skill" | "unverified_claim";
  question: string;
  whatToListenFor: string;
}

export interface CandidateQaResult {
  question: string;
  answer: string;
  citations: string[];
  insufficientEvidence: boolean;
}

export interface ProjectBulletItem {
  bullet: string;
  evidenceTags: string[];
  missingMetricFlag: boolean;
  metricPrompt?: string;
}

export interface CandidateFeedbackDraft {
  summary: string;
  bullets: string[];
  recommendedFocus: string[];
}

export interface EnrichmentResponse<T = unknown> {
  mode: EnrichmentMode;
  data: T;
  provider: string;
  fallbackUsed: boolean;
  warnings: string[];
}

function asNonEmptyString(val: unknown): string | null {
  return typeof val === "string" && val.trim().length > 0 ? val.trim() : null;
}

export function validateGapNotes(raw: unknown): GapNote[] {
  const list = Array.isArray((raw as { notes?: unknown })?.notes)
    ? (raw as { notes: unknown[] }).notes
    : Array.isArray(raw)
      ? raw
      : [];

  return list
    .map((item): GapNote | null => {
      if (!item || typeof item !== "object") return null;
      const obj = item as Record<string, unknown>;
      const skill = asNonEmptyString(obj.skill);
      const whyItMatters = asNonEmptyString(obj.whyItMatters);
      if (!skill || !whyItMatters) return null;
      return {
        skill,
        importance: obj.importance === "preferred" ? "preferred" : "required",
        whyItMatters,
      };
    })
    .filter((x): x is GapNote => x !== null);
}

export function validateRoadmap(raw: unknown): RoadmapWeekItem[] {
  const list = Array.isArray((raw as { weeks?: unknown })?.weeks)
    ? (raw as { weeks: unknown[] }).weeks
    : Array.isArray(raw)
      ? raw
      : [];

  return list
    .map((item, idx): RoadmapWeekItem | null => {
      if (!item || typeof item !== "object") return null;
      const obj = item as Record<string, unknown>;
      const skill = asNonEmptyString(obj.skill);
      const why = asNonEmptyString(obj.why);
      const miniProject = asNonEmptyString(obj.miniProject);
      if (!skill || !why || !miniProject) return null;
      const weekNum =
        typeof obj.week === "number" && obj.week >= 1 && obj.week <= 4
          ? Math.round(obj.week)
          : Math.min(4, idx + 1);
      const hours =
        typeof obj.estimatedHours === "number" && obj.estimatedHours > 0
          ? Math.min(40, Math.round(obj.estimatedHours))
          : 6;
      return {
        week: weekNum,
        skill,
        why,
        miniProject,
        estimatedHours: hours,
      };
    })
    .filter((x): x is RoadmapWeekItem => x !== null)
    .slice(0, 4);
}

export function validateResumeSuggestions(raw: unknown): ResumeBulletSuggestion[] {
  const list = Array.isArray((raw as { suggestions?: unknown })?.suggestions)
    ? (raw as { suggestions: unknown[] }).suggestions
    : Array.isArray(raw)
      ? raw
      : [];

  return list
    .map((item): ResumeBulletSuggestion | null => {
      if (!item || typeof item !== "object") return null;
      const obj = item as Record<string, unknown>;
      const originalBullet = asNonEmptyString(obj.originalBullet);
      const improvedBullet = asNonEmptyString(obj.improvedBullet);
      const reason = asNonEmptyString(obj.reason) ?? "Clarifies action and technical scope.";
      if (!originalBullet || !improvedBullet) return null;
      const missingMetricFlag = Boolean(obj.missingMetricFlag);
      const metricPrompt = asNonEmptyString(obj.metricPrompt) ?? undefined;
      return {
        originalBullet,
        improvedBullet,
        missingMetricFlag,
        metricPrompt: missingMetricFlag
          ? metricPrompt ?? "Add a metric here (e.g., latency reduction, users impacted, or throughput)."
          : metricPrompt,
        reason,
      };
    })
    .filter((x): x is ResumeBulletSuggestion => x !== null);
}

export function validateInterviewQuestions(raw: unknown): InterviewQuestionItem[] {
  const list = Array.isArray((raw as { questions?: unknown })?.questions)
    ? (raw as { questions: unknown[] }).questions
    : Array.isArray(raw)
      ? raw
      : [];

  return list
    .map((item): InterviewQuestionItem | null => {
      if (!item || typeof item !== "object") return null;
      const obj = item as Record<string, unknown>;
      const targetSkill = asNonEmptyString(obj.targetSkill);
      const question = asNonEmptyString(obj.question);
      const whatToListenFor =
        asNonEmptyString(obj.whatToListenFor) ?? "Concrete project examples, trade-offs, and ownership.";
      if (!targetSkill || !question) return null;
      const gapOrClaim =
        obj.gapOrClaim === "partial_skill" || obj.gapOrClaim === "unverified_claim"
          ? obj.gapOrClaim
          : "missing_skill";
      return {
        targetSkill,
        gapOrClaim,
        question,
        whatToListenFor,
      };
    })
    .filter((x): x is InterviewQuestionItem => x !== null);
}

export function validateCandidateQa(raw: unknown, question: string): CandidateQaResult | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const answer = asNonEmptyString(obj.answer);
  if (!answer) return null;
  const citations = Array.isArray(obj.citations)
    ? obj.citations
        .map((c) => asNonEmptyString(c))
        .filter((c): c is string => c !== null)
    : [];
  return {
    question,
    answer,
    citations,
    insufficientEvidence: Boolean(obj.insufficientEvidence) || citations.length === 0,
  };
}

export function validateProjectBullets(raw: unknown): ProjectBulletItem[] {
  const list = Array.isArray((raw as { bullets?: unknown })?.bullets)
    ? (raw as { bullets: unknown[] }).bullets
    : Array.isArray(raw)
      ? raw
      : [];

  return list
    .map((item): ProjectBulletItem | null => {
      if (!item || typeof item !== "object") return null;
      const obj = item as Record<string, unknown>;
      const bullet = asNonEmptyString(obj.bullet);
      if (!bullet) return null;
      const evidenceTags = Array.isArray(obj.evidenceTags)
        ? obj.evidenceTags
            .map((t) => asNonEmptyString(t))
            .filter((t): t is string => t !== null)
        : [];
      const missingMetricFlag = Boolean(obj.missingMetricFlag);
      const metricPrompt = asNonEmptyString(obj.metricPrompt) ?? undefined;
      return {
        bullet,
        evidenceTags,
        missingMetricFlag,
        metricPrompt: missingMetricFlag
          ? metricPrompt ?? "Add a real outcome metric here (e.g., users, latency, or accuracy)."
          : metricPrompt,
      };
    })
    .filter((x): x is ProjectBulletItem => x !== null)
    .slice(0, 3);
}

export function validateCandidateFeedback(raw: unknown): CandidateFeedbackDraft | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const summary = asNonEmptyString(obj.summary);
  const bullets = Array.isArray(obj.bullets)
    ? obj.bullets.map((b) => asNonEmptyString(b)).filter((b): b is string => b !== null).slice(0, 3)
    : [];
  const recommendedFocus = Array.isArray(obj.recommendedFocus)
    ? obj.recommendedFocus.map((f) => asNonEmptyString(f)).filter((f): f is string => f !== null).slice(0, 3)
    : [];

  if (!summary || bullets.length === 0) return null;
  return {
    summary,
    bullets,
    recommendedFocus,
  };
}
