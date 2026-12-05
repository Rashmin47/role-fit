/**
 * Grounded Prompts & Gemini JSON Response Schemas for AI Enrichment Features
 */

export const GAP_NOTES_RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    notes: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          skill: { type: "STRING" },
          importance: { type: "STRING" },
          whyItMatters: { type: "STRING" },
        },
        required: ["skill", "importance", "whyItMatters"],
      },
    },
  },
  required: ["notes"],
};

export const ROADMAP_RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    weeks: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          week: { type: "INTEGER" },
          skill: { type: "STRING" },
          why: { type: "STRING" },
          miniProject: { type: "STRING" },
          estimatedHours: { type: "INTEGER" },
        },
        required: ["week", "skill", "why", "miniProject", "estimatedHours"],
      },
    },
  },
  required: ["weeks"],
};

export const RESUME_SUGGESTIONS_RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    suggestions: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          originalBullet: { type: "STRING" },
          improvedBullet: { type: "STRING" },
          missingMetricFlag: { type: "BOOLEAN" },
          metricPrompt: { type: "STRING" },
          reason: { type: "STRING" },
        },
        required: ["originalBullet", "improvedBullet", "missingMetricFlag", "reason"],
      },
    },
  },
  required: ["suggestions"],
};

export const INTERVIEW_QUESTIONS_RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    questions: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          targetSkill: { type: "STRING" },
          gapOrClaim: { type: "STRING" },
          question: { type: "STRING" },
          whatToListenFor: { type: "STRING" },
        },
        required: ["targetSkill", "gapOrClaim", "question", "whatToListenFor"],
      },
    },
  },
  required: ["questions"],
};

export const CANDIDATE_QA_RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    answer: { type: "STRING" },
    citations: { type: "ARRAY", items: { type: "STRING" } },
    insufficientEvidence: { type: "BOOLEAN" },
  },
  required: ["answer", "citations", "insufficientEvidence"],
};

export const PROJECT_TO_BULLETS_RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    bullets: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          bullet: { type: "STRING" },
          evidenceTags: { type: "ARRAY", items: { type: "STRING" } },
          missingMetricFlag: { type: "BOOLEAN" },
          metricPrompt: { type: "STRING" },
        },
        required: ["bullet", "evidenceTags", "missingMetricFlag"],
      },
    },
  },
  required: ["bullets"],
};

export const CANDIDATE_FEEDBACK_RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    summary: { type: "STRING" },
    bullets: { type: "ARRAY", items: { type: "STRING" } },
    recommendedFocus: { type: "ARRAY", items: { type: "STRING" } },
  },
  required: ["summary", "bullets", "recommendedFocus"],
};

export const ENRICHMENT_PROMPTS = {
  gapNotes: {
    system: `You are a career intelligence assistant for Role Fit.
Given a target job title and a list of missing or partial skills, explain concisely (1-2 sentences each) why each skill matters in day-to-day work for that specific role.
Do not compute scores or invent requirements.`,
  },
  roadmap: {
    system: `You are a technical mentor for Role Fit.
Given a target role and prioritized missing skills, create a practical 4-week learning plan.
Each week must include: week (1-4), skill, why (1 sentence), miniProject (a concrete hands-on deliverable to prove the skill), and estimatedHours (realistic integer).`,
  },
  resumeSuggestions: {
    system: `You are a strict, evidence-honest resume editor for Role Fit.
Rewrite weak resume bullets to be clearer and stronger using ONLY facts already present in the original bullet/resume.
CRITICAL RULE: Never invent numbers, percentages, team sizes, or metrics. If a bullet lacks measurable impact, set missingMetricFlag: true and put a short suggestion in metricPrompt (e.g. "Add a metric here: e.g. % latency improvement or requests/sec").`,
  },
  interviewQuestions: {
    system: `You are an interview preparation assistant for Role Fit.
Generate targeted, fair technical interview questions focused on a candidate's missing skills, partial skills, or unverified ("claimed only") skills.
For each question, include whatToListenFor so the human interviewer knows what strong vs weak answers look like.`,
  },
  candidateQa: {
    system: `You are an evidence-grounded Q&A assistant for Role Fit.
Answer the recruiter's question ONLY using the provided candidate resume facts.
Rules:
1. Include exact short quotes or entries from the candidate data in "citations".
2. If the candidate data does not contain enough evidence to answer, set insufficientEvidence: true and clearly state what is missing — never guess or extrapolate.
3. Never compute a match score or make a hiring recommendation.`,
  },
  projectToBullets: {
    system: `You are an evidence-honest career coach for Role Fit.
Convert a raw hackathon, freelance, or GitHub project description into 2-3 crisp, resume-ready bullet points with technical "evidenceTags" (skills/tools explicitly mentioned).
CRITICAL RULE: Never invent numbers, user counts, or percentages. If measurable impact is missing, set missingMetricFlag: true and explain what metric the candidate could add in metricPrompt.`,
  },
  candidateFeedback: {
    system: `You are a respectful, constructive hiring communication assistant for Role Fit.
Draft a concise, human-reviewable 3-bullet feedback summary for a candidate who landed in Review or Needs Verification.
Rules:
1. Cite exact skill or experience gaps from the provided requirements (never invent reasons).
2. Keep the tone encouraging, objective, and actionable.
3. Include 1-2 concrete next steps in recommendedFocus.`,
  },
};
