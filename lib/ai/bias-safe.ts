/**
 * Bias-Safe Blind Review Redactor
 *
 * Deterministically strips personally identifying and bias-inducing attributes
 * (candidate name, email, phone, location, gender pronouns, and college/university
 * names) while preserving all technical skills, experience years, projects, and
 * degree level/field so deterministic scoring remains identical.
 */

import type { CandidateProfile } from "@/lib/domain/types";

const PRONOUN_MAP: Array<[RegExp, string]> = [
  [/\b(he|she)\b/gi, "they"],
  [/\b(him|her)\b/gi, "them"],
  [/\b(his|hers)\b/gi, "their"],
  [/\b(himself|herself)\b/gi, "themselves"],
  [/\b(mr\.|mrs\.|ms\.|miss)\s+/gi, ""],
];

const EMAIL_RE = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
const PHONE_RE = /(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)|\d{2,4})[\s.-]?\d{3,4}[\s.-]?\d{3,4}/g;

export function redactBiasedText(text: string, candidateName?: string): string {
  let out = text.replace(EMAIL_RE, "[REDACTED_EMAIL]").replace(PHONE_RE, "[REDACTED_PHONE]");

  if (candidateName && candidateName.trim().length > 1) {
    const parts = candidateName
      .trim()
      .split(/\s+/)
      .filter((p) => p.length >= 2);
    for (const part of parts) {
      const escaped = part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      out = out.replace(new RegExp(`\\b${escaped}\\b`, "gi"), "[Candidate]");
    }
  }

  for (const [pattern, replacement] of PRONOUN_MAP) {
    out = out.replace(pattern, replacement);
  }

  return out;
}

export function redactCandidateProfile(profile: CandidateProfile): CandidateProfile {
  const originalName = profile.name;

  return {
    ...profile,
    name: "Candidate (Blind Review)",
    email: undefined,
    phone: undefined,
    location: undefined,
    summary: profile.summary ? redactBiasedText(profile.summary, originalName) : undefined,
    skills: profile.skills.map((skill) => ({
      ...skill,
      evidenceSnippet: skill.evidenceSnippet
        ? redactBiasedText(skill.evidenceSnippet, originalName)
        : undefined,
    })),
    experience: profile.experience.map((exp) => ({
      ...exp,
      description: redactBiasedText(exp.description, originalName),
      evidenceSnippet: exp.evidenceSnippet
        ? redactBiasedText(exp.evidenceSnippet, originalName)
        : undefined,
    })),
    projects: profile.projects?.map((proj) => ({
      ...proj,
      description: redactBiasedText(proj.description, originalName),
    })),
    education: profile.education.map((edu) => ({
      ...edu,
      institution: "Redacted Institution",
    })),
  };
}
