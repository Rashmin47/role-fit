/**
 * Server-only AI Enrichment Boundary
 *
 * Provides gap explanations, 4-week learning roadmaps, evidence-honest resume
 * bullet suggestions, targeted interview questions, and cited candidate Q&A.
 * Uses Gemini (when configured), Ollama, or deterministic offline mock fallbacks.
 */

import type { CandidateProfile } from "@/lib/domain/types";
import type { AIProviderConfig } from "./provider";
import { callGeminiJson } from "./gemini-provider";
import {
  type CandidateFeedbackDraft,
  type CandidateQaResult,
  type EnrichmentMode,
  type EnrichmentResponse,
  type GapNote,
  type InterviewQuestionItem,
  type ProjectBulletItem,
  type ResumeBulletSuggestion,
  type RoadmapWeekItem,
  validateCandidateFeedback,
  validateCandidateQa,
  validateGapNotes,
  validateInterviewQuestions,
  validateProjectBullets,
  validateResumeSuggestions,
  validateRoadmap,
} from "./enrichment-schemas";
import {
  CANDIDATE_FEEDBACK_RESPONSE_SCHEMA,
  CANDIDATE_QA_RESPONSE_SCHEMA,
  ENRICHMENT_PROMPTS,
  GAP_NOTES_RESPONSE_SCHEMA,
  INTERVIEW_QUESTIONS_RESPONSE_SCHEMA,
  PROJECT_TO_BULLETS_RESPONSE_SCHEMA,
  RESUME_SUGGESTIONS_RESPONSE_SCHEMA,
  ROADMAP_RESPONSE_SCHEMA,
} from "./prompts/enrichment";

if (typeof window !== "undefined") {
  throw new Error(
    "Server enrichment was imported into client code. Call /api/extract/enrich instead."
  );
}

export interface EnrichmentRequestPayload {
  mode: EnrichmentMode;
  jobTitle?: string;
  missingSkills?: Array<{ name: string; importance?: "required" | "preferred" }>;
  partialSkills?: Array<{ name: string; importance?: "required" | "preferred" }>;
  unverifiedSkills?: string[];
  matchedSkills?: string[];
  resumeBullets?: string[];
  projectDescription?: string;
  candidateProfile?: Partial<CandidateProfile>;
  question?: string;
}

function mockGapNotes(payload: EnrichmentRequestPayload): GapNote[] {
  const role = payload.jobTitle || "this role";
  const items = [...(payload.missingSkills ?? []), ...(payload.partialSkills ?? [])].slice(0, 8);
  return items.map((s) => ({
    skill: s.name,
    importance: s.importance === "preferred" ? "preferred" : "required",
    whyItMatters:
      s.importance === "preferred"
        ? `${s.name} strengthens day-to-day delivery and system reliability for ${role}, even though it is listed as nice-to-have.`
        : `${s.name} is a core requirement for ${role}; teams rely on it directly in production workflows.`,
  }));
}

function mockRoadmap(payload: EnrichmentRequestPayload): RoadmapWeekItem[] {
  const role = payload.jobTitle || "the target role";
  const skills = (payload.missingSkills ?? []).map((s) => s.name);
  const targets = skills.length > 0 ? skills.slice(0, 4) : ["Core System Design", "Testing & CI"];

  return targets.map((skill, idx) => ({
    week: idx + 1,
    skill,
    why: `Closes a direct requirement gap for ${role} with verifiable hands-on proof.`,
    miniProject: `Build a small, documented repository demonstrating ${skill} end-to-end with tests and a README.`,
    estimatedHours: 6 + (idx % 2) * 2,
  }));
}

function mockResumeSuggestions(payload: EnrichmentRequestPayload): ResumeBulletSuggestion[] {
  const bullets = (payload.resumeBullets ?? [])
    .map((b) => b.trim())
    .filter((b) => b.length > 0)
    .slice(0, 8);

  return bullets.map((bullet) => {
    const hasNumber = /\d/.test(bullet);
    const cleaned = bullet.replace(/^[-•*]\s*/, "");
    return {
      originalBullet: bullet,
      improvedBullet: cleaned.charAt(0).toUpperCase() + cleaned.slice(1),
      missingMetricFlag: !hasNumber,
      metricPrompt: !hasNumber
        ? "Add a metric here (e.g., latency %, error reduction, or user/request volume) without inventing numbers."
        : undefined,
      reason: hasNumber
        ? "Preserves your stated metric while tightening phrasing."
        : "Flagged for a missing measurable outcome; add real metrics from your work.",
    };
  });
}

function mockInterviewQuestions(payload: EnrichmentRequestPayload): InterviewQuestionItem[] {
  const questions: InterviewQuestionItem[] = [];
  for (const s of (payload.missingSkills ?? []).slice(0, 3)) {
    questions.push({
      targetSkill: s.name,
      gapOrClaim: "missing_skill",
      question: `We didn't see ${s.name} on your resume — have you used it or an equivalent tool in a project, and how would you ramp up on it?`,
      whatToListenFor: "Transferable fundamentals, honest self-assessment, and concrete ramp-up examples.",
    });
  }
  for (const s of (payload.unverifiedSkills ?? []).slice(0, 3)) {
    questions.push({
      targetSkill: s,
      gapOrClaim: "unverified_claim",
      question: `You listed ${s} under skills. Walk me through a specific production issue or project where you used ${s} directly.`,
      whatToListenFor: "Hands-on debugging/architecture details rather than high-level definitions.",
    });
  }
  return questions;
}

function mockCandidateQa(payload: EnrichmentRequestPayload): CandidateQaResult {
  const question = payload.question?.trim() || "";
  const profile = payload.candidateProfile;
  if (!profile || !question) {
    return {
      question,
      answer: "Insufficient candidate profile data or empty question.",
      citations: [],
      insufficientEvidence: true,
    };
  }

  const tokens = question
    .toLowerCase()
    .split(/[^a-z0-9+#.]+/)
    .filter((t) => t.length >= 3);

  const citations: string[] = [];
  for (const skill of profile.skills ?? []) {
    const text = `${skill.name} ${skill.evidenceSnippet ?? ""}`.toLowerCase();
    if (tokens.some((t) => text.includes(t))) {
      citations.push(
        skill.evidenceSnippet
          ? `Skill "${skill.name}": "${skill.evidenceSnippet}"`
          : `Skill listed: ${skill.name}`
      );
    }
  }
  for (const exp of profile.experience ?? []) {
    const text = `${exp.title} ${exp.company} ${exp.description} ${(exp.technologies ?? []).join(" ")}`.toLowerCase();
    if (tokens.some((t) => text.includes(t))) {
      citations.push(`${exp.title} at ${exp.company}: ${exp.description.slice(0, 140)}`);
    }
  }

  const uniqueCitations = Array.from(new Set(citations)).slice(0, 5);
  if (uniqueCitations.length === 0) {
    return {
      question,
      answer: "No matching evidence was found in the extracted candidate profile for this question.",
      citations: [],
      insufficientEvidence: true,
    };
  }

  return {
    question,
    answer: `Found ${uniqueCitations.length} supporting reference(s) in the extracted candidate profile.`,
    citations: uniqueCitations,
    insufficientEvidence: false,
  };
}

function mockProjectToBullets(payload: EnrichmentRequestPayload): ProjectBulletItem[] {
  const raw = (payload.projectDescription ?? "").trim();
  if (!raw) return [];

  const sentences = raw
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 12)
    .slice(0, 3);

  const techKeywords = [
    "TypeScript", "JavaScript", "React", "Next.js", "Node.js", "Python",
    "FastAPI", "Django", "PostgreSQL", "Docker", "Kubernetes", "Redis",
    "Tailwind", "Prisma", "Gemini", "GraphQL", "AWS",
  ];

  const targets = sentences.length > 0 ? sentences : [raw.slice(0, 180)];
  return targets.map((sentence) => {
    const lower = sentence.toLowerCase();
    const tags = techKeywords.filter((kw) => lower.includes(kw.toLowerCase()));
    const hasNumber = /\d/.test(sentence);
    return {
      bullet: sentence.replace(/^[-•*]\s*/, ""),
      evidenceTags: tags.length > 0 ? tags : ["Project Implementation"],
      missingMetricFlag: !hasNumber,
      metricPrompt: !hasNumber
        ? "Add a concrete metric here (e.g., users served, build time saved, or test coverage)."
        : undefined,
    };
  });
}

function mockCandidateFeedback(payload: EnrichmentRequestPayload): CandidateFeedbackDraft {
  const role = payload.jobTitle || "this role";
  const matched = (payload.matchedSkills ?? []).slice(0, 3);
  const missing = (payload.missingSkills ?? []).map((s) => s.name).slice(0, 3);
  const partial = (payload.partialSkills ?? []).map((s) => s.name).slice(0, 2);

  const bullets: string[] = [
    matched.length > 0
      ? `Demonstrated relevant foundation in ${matched.join(", ")} for ${role}.`
      : `Thank you for sharing your background for ${role}.`,
    missing.length > 0
      ? `Key requirement gaps observed for this role: ${missing.join(", ")}.`
      : `Some role requirements need deeper production examples.`,
    partial.length > 0
      ? `Skills with partial or unverified depth (${partial.join(", ")}) would benefit from concrete project outcomes.`
      : `Adding specific project metrics and system ownership details will strengthen future applications.`,
  ];

  const recommendedFocus =
    missing.length > 0
      ? missing.slice(0, 2).map((s) => `Build and document a hands-on project using ${s}.`)
      : ["Highlight measurable production impact and system ownership in your top projects."];

  return {
    summary: `Constructive review draft for ${role} (for human review before sending).`,
    bullets,
    recommendedFocus,
  };
}

function buildUserPrompt(payload: EnrichmentRequestPayload): string {
  return JSON.stringify(payload, null, 2).slice(0, 12_000);
}

function schemaForMode(mode: EnrichmentMode): Record<string, unknown> {
  switch (mode) {
    case "gap_notes":
      return GAP_NOTES_RESPONSE_SCHEMA;
    case "roadmap":
      return ROADMAP_RESPONSE_SCHEMA;
    case "resume_suggestions":
      return RESUME_SUGGESTIONS_RESPONSE_SCHEMA;
    case "interview_questions":
      return INTERVIEW_QUESTIONS_RESPONSE_SCHEMA;
    case "candidate_qa":
      return CANDIDATE_QA_RESPONSE_SCHEMA;
    case "project_to_bullets":
      return PROJECT_TO_BULLETS_RESPONSE_SCHEMA;
    case "candidate_feedback":
      return CANDIDATE_FEEDBACK_RESPONSE_SCHEMA;
  }
}

function systemForMode(mode: EnrichmentMode): string {
  switch (mode) {
    case "gap_notes":
      return ENRICHMENT_PROMPTS.gapNotes.system;
    case "roadmap":
      return ENRICHMENT_PROMPTS.roadmap.system;
    case "resume_suggestions":
      return ENRICHMENT_PROMPTS.resumeSuggestions.system;
    case "interview_questions":
      return ENRICHMENT_PROMPTS.interviewQuestions.system;
    case "candidate_qa":
      return ENRICHMENT_PROMPTS.candidateQa.system;
    case "project_to_bullets":
      return ENRICHMENT_PROMPTS.projectToBullets.system;
    case "candidate_feedback":
      return ENRICHMENT_PROMPTS.candidateFeedback.system;
  }
}

export async function generateEnrichmentOnServer(
  payload: EnrichmentRequestPayload,
  config: AIProviderConfig = {}
): Promise<EnrichmentResponse> {
  const providerType = (
    config.provider ??
    process.env.AI_PROVIDER ??
    "mock"
  ).toLowerCase();

  const geminiKey = (config.geminiApiKey ?? process.env.GEMINI_API_KEY ?? "").trim();
  const geminiModel = (
    config.geminiModel ??
    process.env.GEMINI_MODEL ??
    "gemini-2.5-flash"
  ).trim();

  const runFallback = (warning?: string): EnrichmentResponse => {
    let data: unknown;
    switch (payload.mode) {
      case "gap_notes":
        data = mockGapNotes(payload);
        break;
      case "roadmap":
        data = mockRoadmap(payload);
        break;
      case "resume_suggestions":
        data = mockResumeSuggestions(payload);
        break;
      case "interview_questions":
        data = mockInterviewQuestions(payload);
        break;
      case "candidate_qa":
        data = mockCandidateQa(payload);
        break;
      case "project_to_bullets":
        data = mockProjectToBullets(payload);
        break;
      case "candidate_feedback":
        data = mockCandidateFeedback(payload);
        break;
    }
    return {
      mode: payload.mode,
      data,
      provider: "Local Deterministic Fallback",
      fallbackUsed: Boolean(warning),
      warnings: warning ? [warning] : [],
    };
  };

  if (providerType !== "gemini" || !geminiKey) {
    const warning =
      providerType === "gemini" && !geminiKey
        ? "GEMINI_API_KEY is not configured; deterministic fallback was used."
        : undefined;
    return runFallback(warning);
  }

  try {
    const raw = await callGeminiJson({
      apiKey: geminiKey,
      model: geminiModel,
      systemInstruction: systemForMode(payload.mode),
      userPrompt: buildUserPrompt(payload),
      responseSchema: schemaForMode(payload.mode),
      cacheNamespace: `enrich:${payload.mode}`,
    });

    switch (payload.mode) {
      case "gap_notes": {
        const notes = validateGapNotes(raw);
        if (notes.length > 0) {
          return { mode: payload.mode, data: notes, provider: "Google Gemini", fallbackUsed: false, warnings: [] };
        }
        break;
      }
      case "roadmap": {
        const weeks = validateRoadmap(raw);
        if (weeks.length > 0) {
          return { mode: payload.mode, data: weeks, provider: "Google Gemini", fallbackUsed: false, warnings: [] };
        }
        break;
      }
      case "resume_suggestions": {
        const suggestions = validateResumeSuggestions(raw);
        if (suggestions.length > 0) {
          return { mode: payload.mode, data: suggestions, provider: "Google Gemini", fallbackUsed: false, warnings: [] };
        }
        break;
      }
      case "interview_questions": {
        const questions = validateInterviewQuestions(raw);
        if (questions.length > 0) {
          return { mode: payload.mode, data: questions, provider: "Google Gemini", fallbackUsed: false, warnings: [] };
        }
        break;
      }
      case "candidate_qa": {
        const qa = validateCandidateQa(raw, payload.question ?? "");
        if (qa) {
          return { mode: payload.mode, data: qa, provider: "Google Gemini", fallbackUsed: false, warnings: [] };
        }
        break;
      }
      case "project_to_bullets": {
        const bullets = validateProjectBullets(raw);
        if (bullets.length > 0) {
          return { mode: payload.mode, data: bullets, provider: "Google Gemini", fallbackUsed: false, warnings: [] };
        }
        break;
      }
      case "candidate_feedback": {
        const feedback = validateCandidateFeedback(raw);
        if (feedback) {
          return { mode: payload.mode, data: feedback, provider: "Google Gemini", fallbackUsed: false, warnings: [] };
        }
        break;
      }
    }

    return runFallback("Gemini returned an empty or invalid enrichment payload; deterministic fallback was used.");
  } catch {
    return runFallback("Gemini enrichment request failed; deterministic fallback was used.");
  }
}
