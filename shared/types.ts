/**
 * Role Fit — Frozen Shared Contracts (3-Person Hackathon Split)
 *
 * REVIEWED & FROZEN CONTRACT:
 * - Imported by Person A (`components/`, `app/`, `lib/api/`), Person B (`lib/ai/`),
 *   and Person C (`app/api/`, `lib/scoring/`, `lib/screening/`).
 * - Additive-only after T+0:30: you may add optional fields (`field?: T`),
 *   but NEVER rename or delete existing properties.
 * - Re-exports canonical engine types from `@/lib/domain/types` so existing
 *   Prisma & deterministic engine modules stay 100% compatible.
 */

export * from "@/lib/domain/types";

import type {
  CandidateProfile,
  JobRequirements,
  MatchStatus,
  DecisionStatus,
  ScoringWeights,
} from "@/lib/domain/types";

/**
 * Feature #9: Evidence Confidence Provenance
 * Distinguishes skills backed by work history or projects from bare keyword claims.
 */
export type EvidenceConfidenceLevel =
  | "verified_work"
  | "verified_project"
  | "claimed_only"
  | "missing";

/**
 * Feature #1: Structured Resume Extraction (`POST /api/resume/analyze`)
 */
export interface ResumeSkillEvidence {
  name: string;
  canonicalName?: string;
  category: "language" | "framework" | "database" | "tool" | "cloud" | "other";
  yearsOfExperience?: number;
  confidenceFlag: Exclude<EvidenceConfidenceLevel, "missing">;
  /** Exact verbatim line from the resume proving this skill. */
  evidenceQuote: string;
  sourceSection: "experience" | "projects" | "skills" | "education" | "certifications";
}

export interface ResumeWorkItem {
  company: string;
  role: string;
  durationLabel: string;
  years: number;
  bullets: string[];
  tools: string[];
}

export interface ResumeProjectItem {
  name: string;
  summary: string;
  tools: string[];
  evidenceQuote: string;
}

export interface ResumeEducationItem {
  institution: string;
  degree: string;
  field: string;
  graduationYear?: number;
}

export interface ResumeData {
  id: string;
  candidateName: string;
  /** Anonymized alias used when Bias-Safe Mode is toggled ON. */
  anonymizedLabel: string;
  email?: string;
  location?: string;
  headline: string;
  yearsOfExperience: number;
  skills: ResumeSkillEvidence[];
  tools: string[];
  experience: ResumeWorkItem[];
  projects: ResumeProjectItem[];
  education: ResumeEducationItem[];
  certifications?: string[];
  rawText: string;
  isSample?: boolean;
  /** Optional bridge to canonical engine profile for direct `calculateFinalMatchScore` calls. */
  canonicalProfile?: CandidateProfile;
}

/**
 * Feature #1: Structured Job Description Extraction (`POST /api/job/analyze`)
 */
export interface JobRequirementItem {
  id: string;
  skill: string;
  importance: "must_have" | "nice_to_have";
  category: "language" | "framework" | "database" | "tool" | "cloud" | "concept";
  minimumYears?: number;
  /** Exact verbatim phrase from the job description. */
  sourceQuote: string;
  /** Short Gemini explanation of why this skill matters for day-1 execution. */
  whyItMatters: string;
}

export interface JobData {
  id: string;
  title: string;
  companyLabel?: string;
  department: string;
  location: string;
  minimumYears: number;
  educationRequirement?: string;
  summary: string;
  mustHave: JobRequirementItem[];
  niceToHave: JobRequirementItem[];
  rawText: string;
  isSample?: boolean;
  /** Optional bridge to canonical engine requirements. */
  canonicalRequirements?: JobRequirements;
}

/**
 * Feature #2 & #3: Explainable Deterministic Match & Skill Gap Report (`POST /api/match`)
 */
export type RequirementMatchState = "matched" | "partial" | "missing";

export interface RequirementBreakdownItem {
  requirementId: string;
  skill: string;
  importance: "must_have" | "nice_to_have";
  state: RequirementMatchState;
  confidenceFlag: EvidenceConfidenceLevel;
  /** Verbatim quote from the candidate's resume (undefined if missing). */
  evidenceQuote?: string;
  sourceSection?: string;
  whyItMatters: string;
}

export interface SkillGapItem {
  skill: string;
  importance: "must_have" | "nice_to_have";
  state: RequirementMatchState;
  coveragePercent: number; // 100 = matched, 55 = partial/claimed_only, 0 = missing
  confidenceFlag: EvidenceConfidenceLevel;
  /** Gemini-generated role-contextual explanation of why closing this gap matters. */
  whyItMatters: string;
  suggestedNextStep: string;
}

/**
 * Raw deterministic inputs enabling 0ms client-side slider re-ranking
 * with 100% mathematical parity with `lib/scoring/index.ts`.
 */
export interface RawDeterministicRatios {
  matchedMustHave: number;
  totalMustHave: number;
  candidateYears: number;
  requiredYears: number;
  matchedNiceToHave: number;
  totalNiceToHave: number;
  /** 0..10 raw points: 4*hasExp + 3*hasProjects + 2*hasEdu + 1*hasCert */
  rawEvidencePoints: number;
}

export interface BiasSafeRedactionReport {
  enabled: boolean;
  redactedFields: string[];
  scoreBeforeRedaction: number;
  scoreAfterRedaction: number;
}

export interface MatchResult {
  id: string;
  resumeId: string;
  jobId: string;
  candidateName: string;
  anonymizedLabel: string;
  totalScore: number;
  status: MatchStatus;
  weights: ScoringWeights;
  componentScores: {
    requiredSkills: number;
    experience: number;
    preferredSkills: number;
    evidenceQuality: number;
  };
  rawRatios: RawDeterministicRatios;
  formulaDisplay: string;
  breakdown: RequirementBreakdownItem[];
  skillGaps: SkillGapItem[];
  biasSafeReport?: BiasSafeRedactionReport;
  calculatedAt: string;
}

/**
 * Feature #4: Personalized 4-Week Learning Roadmap (`POST /api/roadmap`)
 */
export interface RoadmapWeekItem {
  week: 1 | 2 | 3 | 4;
  skill: string;
  priority: "must_have" | "nice_to_have" | "depth_upgrade";
  whyItMatters: string;
  miniProjectTitle: string;
  miniProjectBrief: string;
  proofDeliverable: string;
  estimatedHours: number;
}

export interface Roadmap {
  id: string;
  resumeId: string;
  jobId: string;
  targetRole: string;
  totalEstimatedHours: number;
  summaryNote: string;
  weeks: RoadmapWeekItem[];
}

/**
 * Feature #5: Fact-Grounded Resume Improvement Suggestions (`POST /api/resume/improve`)
 */
export interface BulletSuggestion {
  id: string;
  sourceSection: string;
  originalBullet: string;
  improvedBullet: string;
  /** Prompt asking the candidate to supply real numbers—never fabricated by Gemini. */
  metricPrompt: string;
  factsPreserved: string[];
}

/**
 * Feature #6 & #8: Recruiter Shortlist Ranking (`POST /api/rank`)
 */
export interface RankedCandidate {
  rank: number;
  resumeId: string;
  candidateName: string;
  anonymizedLabel: string;
  email?: string;
  location?: string;
  educationSummary: string;
  yearsOfExperience: number;
  requiredYears: number;
  totalScore: number;
  status: MatchStatus;
  decision: DecisionStatus;
  componentScores: MatchResult["componentScores"];
  rawRatios: RawDeterministicRatios;
  matchedSkills: string[];
  missingMustHave: string[];
  claimedOnlySkills: string[];
  topEvidenceQuote: string;
}

/**
 * Feature #7: AI Interview Question Generator (`POST /api/interview-questions`)
 */
export interface InterviewQuestion {
  id: string;
  category: "missing_skill" | "claimed_only_probe" | "architecture_depth";
  targetSkill: string;
  question: string;
  whyAsk: string;
  whatGoodLooksLike: string;
  triggerContext: string;
}

/**
 * Feature #10: Grounded Candidate-vs-Role Q&A (`POST /api/candidate/chat`)
 */
export interface CandidateChatCitation {
  section: string;
  quote: string;
}

export interface CandidateChatResponse {
  question: string;
  answer: string;
  answerableFromResume: boolean;
  citations: CandidateChatCitation[];
}
