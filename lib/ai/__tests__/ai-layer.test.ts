import { afterEach, describe, expect, it, vi } from "vitest";
import {
  GeminiAIProvider,
  clearGeminiCache,
  getGeminiCacheSize,
} from "@/lib/ai/gemini-provider";
import { MockAIProvider, getAIProvider } from "@/lib/ai/provider";
import { redactCandidateProfile } from "@/lib/ai/bias-safe";
import { generateEnrichmentOnServer } from "@/lib/ai/server-enrichment";
import {
  validateCandidateQa,
  validateGapNotes,
  validateInterviewQuestions,
  validateResumeSuggestions,
  validateRoadmap,
} from "@/lib/ai/enrichment-schemas";

afterEach(() => {
  clearGeminiCache();
  vi.restoreAllMocks();
});

describe("GeminiAIProvider", () => {
  it("falls back to MockAIProvider with warning when GEMINI_API_KEY is missing", async () => {
    const provider = new GeminiAIProvider("", "gemini-2.5-flash");
    const result = await provider.extractJobRequirements(
      "Backend Engineer",
      "Requirements:\n- 3+ years of Python\n- PostgreSQL experience\nPreferred:\n- Docker is a plus"
    );

    expect(result.requiredSkills.length).toBeGreaterThan(0);
    const info = provider.getLastRunInfo();
    expect(info.fallbackUsed).toBe(true);
    expect(info.warning).toContain("GEMINI_API_KEY");
  });

  it("caches valid Gemini responses and avoids duplicate fetch calls", async () => {
    const mockJobJson = {
      title: "Senior Backend Engineer",
      summary: "Build scalable APIs",
      minimumExperienceYears: 4,
      requiredSkills: [
        { name: "Python", type: "skill", importance: "required", confidence: 0.96, evidence: "4+ years Python" },
      ],
      preferredSkills: [
        { name: "Docker", type: "skill", importance: "preferred", confidence: 0.85, evidence: "Docker preferred" },
      ],
      educationRequirements: [],
      responsibilities: ["Design APIs"],
      domainKnowledge: ["Distributed Systems"],
    };

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: JSON.stringify(mockJobJson) }] } }],
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const provider = new GeminiAIProvider("test-key", "gemini-2.5-flash");
    const first = await provider.extractJobRequirements(
      "Senior Backend Engineer",
      "Looking for 4+ years Python. Docker preferred."
    );
    const second = await provider.extractJobRequirements(
      "Senior Backend Engineer",
      "Looking for 4+ years Python. Docker preferred."
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(getGeminiCacheSize()).toBe(1);
    expect(first.title).toBe("Senior Backend Engineer");
    expect(second.requiredSkills[0]?.name).toBe("Python");
    expect(provider.getLastRunInfo().fallbackUsed).toBe(false);
  });

  it("falls back cleanly when Gemini HTTP request fails", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 503,
    });
    vi.stubGlobal("fetch", fetchMock);

    const provider = new GeminiAIProvider("test-key", "gemini-2.5-flash");
    const profile = await provider.extractCandidateProfile(
      "Jane Doe\n5 years of experience\nSkills: Python, FastAPI, PostgreSQL",
      "Jane Doe"
    );

    expect(profile.name).toBe("Jane Doe");
    expect(provider.getLastRunInfo().fallbackUsed).toBe(true);
    expect(provider.getLastRunInfo().warning).toContain("Gemini");
  });

  it("retries once when Gemini returns invalid JSON before succeeding", async () => {
    const validJob = {
      title: "Frontend Engineer",
      summary: "Build UI",
      minimumExperienceYears: 2,
      requiredSkills: [{ name: "React", type: "skill", importance: "required" }],
      preferredSkills: [],
    };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          candidates: [{ content: { parts: [{ text: "{bad json" }] } }],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          candidates: [{ content: { parts: [{ text: JSON.stringify(validJob) }] } }],
        }),
      });
    vi.stubGlobal("fetch", fetchMock);

    const provider = new GeminiAIProvider("test-key", "gemini-2.5-flash");
    const result = await provider.extractJobRequirements(
      "Frontend Engineer",
      "Requirements:\n- React"
    );

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.requiredSkills[0]?.name).toBe("React");
    expect(provider.getLastRunInfo().fallbackUsed).toBe(false);
  });

  it("forces MockAIProvider when GEMINI_MOCK=true", () => {
    process.env.GEMINI_MOCK = "true";
    try {
      const provider = getAIProvider({ provider: "gemini", geminiApiKey: "test-key" });
      expect(provider).toBeInstanceOf(MockAIProvider);
    } finally {
      delete process.env.GEMINI_MOCK;
    }
  });
});

describe("Enrichment Schemas & Server Fallback", () => {
  it("generates deterministic gap notes in fallback mode", async () => {
    const res = await generateEnrichmentOnServer(
      {
        mode: "gap_notes",
        jobTitle: "Backend Engineer",
        missingSkills: [{ name: "Docker", importance: "required" }],
        partialSkills: [{ name: "Redis", importance: "preferred" }],
      },
      { provider: "mock" }
    );

    expect(res.mode).toBe("gap_notes");
    expect(res.fallbackUsed).toBe(false);
    const notes = res.data as Array<{ skill: string; importance: string; whyItMatters: string }>;
    expect(notes).toHaveLength(2);
    expect(notes[0]?.skill).toBe("Docker");
    expect(notes[0]?.whyItMatters).toContain("Backend Engineer");
  });

  it("generates a 4-week max roadmap in fallback mode", async () => {
    const res = await generateEnrichmentOnServer(
      {
        mode: "roadmap",
        jobTitle: "Platform Engineer",
        missingSkills: [
          { name: "Docker" },
          { name: "Kubernetes" },
          { name: "Terraform" },
          { name: "Prometheus" },
          { name: "Go" },
        ],
      },
      { provider: "mock" }
    );

    const weeks = res.data as Array<{ week: number; skill: string; miniProject: string }>;
    expect(weeks).toHaveLength(4);
    expect(weeks[0]?.week).toBe(1);
    expect(weeks[3]?.week).toBe(4);
  });

  it("flags resume bullets lacking metrics without inventing numbers", async () => {
    const res = await generateEnrichmentOnServer(
      {
        mode: "resume_suggestions",
        resumeBullets: [
          "built backend APIs for customer portal",
          "Reduced API p95 latency by 42% using Redis caching",
        ],
      },
      { provider: "mock" }
    );

    const suggestions = res.data as Array<{
      missingMetricFlag: boolean;
      metricPrompt?: string;
      improvedBullet: string;
    }>;
    expect(suggestions).toHaveLength(2);
    expect(suggestions[0]?.missingMetricFlag).toBe(true);
    expect(suggestions[0]?.metricPrompt).toBeTruthy();
    expect(/\d/.test(suggestions[0]?.improvedBullet ?? "")).toBe(false);
    expect(suggestions[1]?.missingMetricFlag).toBe(false);
  });

  it("generates targeted interview questions for missing and unverified skills", async () => {
    const res = await generateEnrichmentOnServer(
      {
        mode: "interview_questions",
        missingSkills: [{ name: "Kubernetes" }],
        unverifiedSkills: ["GraphQL"],
      },
      { provider: "mock" }
    );

    const questions = res.data as Array<{ targetSkill: string; gapOrClaim: string }>;
    expect(questions).toHaveLength(2);
    expect(questions[0]?.gapOrClaim).toBe("missing_skill");
    expect(questions[1]?.gapOrClaim).toBe("unverified_claim");
  });

  it("answers candidate Q&A strictly from extracted data with citations", async () => {
    const res = await generateEnrichmentOnServer(
      {
        mode: "candidate_qa",
        question: "Does this candidate have PostgreSQL experience?",
        candidateProfile: {
          name: "Alex Rivera",
          skills: [{ name: "PostgreSQL", evidenceSnippet: "Built schema in PostgreSQL 15" }],
          experience: [],
        },
      },
      { provider: "mock" }
    );

    const qa = res.data as { citations: string[]; insufficientEvidence: boolean };
    expect(qa.insufficientEvidence).toBe(false);
    expect(qa.citations[0]).toContain("PostgreSQL");

    const missing = await generateEnrichmentOnServer(
      {
        mode: "candidate_qa",
        question: "Does this candidate have Rust experience?",
        candidateProfile: {
          name: "Alex Rivera",
          skills: [{ name: "PostgreSQL", evidenceSnippet: "Built schema in PostgreSQL 15" }],
          experience: [],
        },
      },
      { provider: "mock" }
    );
    const missingQa = missing.data as { citations: string[]; insufficientEvidence: boolean };
    expect(missingQa.insufficientEvidence).toBe(true);
    expect(missingQa.citations).toHaveLength(0);
  });

  it("validates and repairs malformed enrichment payloads safely", () => {
    expect(validateGapNotes({ notes: [{ skill: "Go", whyItMatters: "Fast services" }, { skill: "" }] })).toHaveLength(1);
    expect(validateRoadmap({ weeks: [{ week: 99, skill: "Docker", why: "Containers", miniProject: "Dockerize app", estimatedHours: 200 }] })[0]?.estimatedHours).toBe(40);
    expect(validateResumeSuggestions({ suggestions: [{ originalBullet: "Did X", improvedBullet: "Built X", missingMetricFlag: true }] })[0]?.metricPrompt).toContain("Add a metric");
    expect(validateInterviewQuestions({ questions: [{ targetSkill: "SQL", question: "Explain indexes?" }] })[0]?.gapOrClaim).toBe("missing_skill");
    expect(validateCandidateQa({ answer: "Yes", citations: [] }, "Has SQL?")?.insufficientEvidence).toBe(true);
  });

  it("converts a project description into resume bullets with evidence tags and metric flags", async () => {
    const res = await generateEnrichmentOnServer(
      {
        mode: "project_to_bullets",
        projectDescription:
          "Built a real-time hackathon job matcher using Next.js, TypeScript, and Gemini. Deployed with Docker.",
      },
      { provider: "mock" }
    );

    const bullets = res.data as Array<{
      bullet: string;
      evidenceTags: string[];
      missingMetricFlag: boolean;
    }>;
    expect(bullets.length).toBeGreaterThanOrEqual(1);
    expect(bullets[0]?.evidenceTags).toContain("TypeScript");
    expect(bullets[0]?.missingMetricFlag).toBe(true);
  });

  it("drafts constructive 3-bullet candidate feedback citing exact gaps", async () => {
    const res = await generateEnrichmentOnServer(
      {
        mode: "candidate_feedback",
        jobTitle: "Backend Engineer",
        matchedSkills: ["Python", "PostgreSQL"],
        missingSkills: [{ name: "Kubernetes", importance: "required" }],
      },
      { provider: "mock" }
    );

    const draft = res.data as {
      summary: string;
      bullets: string[];
      recommendedFocus: string[];
    };
    expect(draft.bullets).toHaveLength(3);
    expect(draft.bullets.join(" ")).toContain("Kubernetes");
    expect(draft.recommendedFocus.length).toBeGreaterThan(0);
  });
});

describe("Bias-Safe Blind Review Redactor", () => {
  it("strips name, contact info, pronouns, and college name while keeping skills and experience", () => {
    const redacted = redactCandidateProfile({
      name: "Alice Johnson",
      email: "alice@example.com",
      phone: "+1 555-123-4567",
      location: "San Francisco, CA",
      summary: "Alice built distributed APIs. She led a 4-person backend team.",
      totalExperienceYears: 4,
      skills: [{ name: "Python", level: "Strong", evidenceSnippet: "She wrote Python services" }],
      experience: [
        {
          company: "Acme Corp",
          title: "Backend Engineer",
          years: 4,
          description: "Alice designed PostgreSQL schemas and mentored her teammates.",
          technologies: ["Python", "PostgreSQL"],
        },
      ],
      education: [
        { institution: "Stanford University", degree: "B.S.", field: "Computer Science", graduationYear: 2020 },
      ],
    });

    expect(redacted.name).toBe("Candidate (Blind Review)");
    expect(redacted.email).toBeUndefined();
    expect(redacted.phone).toBeUndefined();
    expect(redacted.location).toBeUndefined();
    expect(redacted.summary).not.toContain("Alice");
    expect(redacted.summary).not.toMatch(/\bShe\b/);
    expect(redacted.education[0]?.institution).toBe("Redacted Institution");
    expect(redacted.education[0]?.field).toBe("Computer Science");
    expect(redacted.totalExperienceYears).toBe(4);
    expect(redacted.skills[0]?.name).toBe("Python");
  });
});
