/**
 * Gemini AI Provider
 *
 * Uses Gemini's REST `generateContent` API with `responseMimeType: "application/json"`
 * and strict `responseSchema` for reliable structured extraction.
 * Includes an in-memory response cache and automatic fallback to MockAIProvider.
 */

import fs from "node:fs";
import path from "node:path";
import {
  StructuredJobRequirements,
  CandidateProfile,
  validateJobRequirementsOutput,
  validateCandidateProfileOutput,
} from "./schemas";
import type { AIProviderRunInfo } from "./provider";
import { MockAIProvider } from "./mock-provider";
import {
  JOB_EXTRACTION_SYSTEM_PROMPT,
  buildJobExtractionUserPrompt,
} from "./prompts/job-extraction";

const REQUEST_TIMEOUT_MS = 55_000;
const DEFAULT_GEMINI_MODEL = "gemini-2.5-flash";
const MAX_CACHE_ENTRIES = 64;
const DISK_CACHE_DIR = path.join(process.cwd(), "lib", "ai", ".cache");

const responseCache = new Map<string, unknown>();

export function clearGeminiCache(): void {
  responseCache.clear();
  try {
    if (fs.existsSync(DISK_CACHE_DIR)) {
      for (const file of fs.readdirSync(DISK_CACHE_DIR)) {
        if (file.endsWith(".json")) {
          fs.unlinkSync(path.join(DISK_CACHE_DIR, file));
        }
      }
    }
  } catch {
    // Ignore disk cache cleanup failures in read-only environments.
  }
}

export function getGeminiCacheSize(): number {
  return responseCache.size;
}

function safeCacheFilename(key: string): string {
  return key.replace(/[^a-zA-Z0-9_-]/g, "_") + ".json";
}

function getCached<T>(key: string): T | undefined {
  if (responseCache.has(key)) {
    return responseCache.get(key) as T;
  }
  if (process.env.GEMINI_DISK_CACHE === "false") {
    return undefined;
  }
  try {
    const filePath = path.join(DISK_CACHE_DIR, safeCacheFilename(key));
    if (fs.existsSync(filePath)) {
      const parsed = JSON.parse(fs.readFileSync(filePath, "utf8")) as T;
      responseCache.set(key, parsed);
      return parsed;
    }
  } catch {
    // Ignore disk cache read errors.
  }
  return undefined;
}

function setCached(key: string, value: unknown): void {
  if (responseCache.size >= MAX_CACHE_ENTRIES) {
    const oldest = responseCache.keys().next().value;
    if (oldest !== undefined) responseCache.delete(oldest);
  }
  responseCache.set(key, value);
  if (process.env.GEMINI_DISK_CACHE === "false") {
    return;
  }
  try {
    fs.mkdirSync(DISK_CACHE_DIR, { recursive: true });
    const filePath = path.join(DISK_CACHE_DIR, safeCacheFilename(key));
    fs.writeFileSync(filePath, JSON.stringify(value), "utf8");
  } catch {
    // Ignore disk cache write errors in read-only environments.
  }
}

const JOB_RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    title: { type: "STRING" },
    summary: { type: "STRING" },
    minimumExperienceYears: { type: "NUMBER" },
    requiredSkills: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          name: { type: "STRING" },
          type: { type: "STRING" },
          importance: { type: "STRING" },
          confidence: { type: "NUMBER" },
          evidence: { type: "STRING" },
        },
        required: ["name"],
      },
    },
    preferredSkills: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          name: { type: "STRING" },
          type: { type: "STRING" },
          importance: { type: "STRING" },
          confidence: { type: "NUMBER" },
          evidence: { type: "STRING" },
        },
        required: ["name"],
      },
    },
    educationRequirements: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          name: { type: "STRING" },
          type: { type: "STRING" },
          importance: { type: "STRING" },
          confidence: { type: "NUMBER" },
        },
        required: ["name"],
      },
    },
    responsibilities: { type: "ARRAY", items: { type: "STRING" } },
    domainKnowledge: { type: "ARRAY", items: { type: "STRING" } },
  },
  required: ["title", "minimumExperienceYears", "requiredSkills", "preferredSkills"],
};

const CANDIDATE_RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    name: { type: "STRING" },
    summary: { type: "STRING" },
    totalExperienceYears: { type: "NUMBER" },
    skills: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          name: { type: "STRING" },
          level: { type: "STRING" },
          evidenceSnippet: { type: "STRING" },
        },
        required: ["name", "evidenceSnippet"],
      },
    },
    experience: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          company: { type: "STRING" },
          title: { type: "STRING" },
          startDate: { type: "STRING" },
          endDate: { type: "STRING" },
          current: { type: "BOOLEAN" },
          years: { type: "NUMBER" },
          description: { type: "STRING" },
          technologies: { type: "ARRAY", items: { type: "STRING" } },
          evidenceSnippet: { type: "STRING" },
        },
        required: ["company", "title", "years", "description", "technologies"],
      },
    },
    projects: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          name: { type: "STRING" },
          description: { type: "STRING" },
          technologies: { type: "ARRAY", items: { type: "STRING" } },
        },
        required: ["name", "description", "technologies"],
      },
    },
    education: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          institution: { type: "STRING" },
          degree: { type: "STRING" },
          field: { type: "STRING" },
          graduationYear: { type: "INTEGER" },
        },
        required: ["institution", "degree", "field"],
      },
    },
    certifications: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          name: { type: "STRING" },
          issuer: { type: "STRING" },
          year: { type: "INTEGER" },
        },
        required: ["name", "issuer"],
      },
    },
  },
  required: ["name", "totalExperienceYears", "skills", "experience", "education"],
};

function cacheKey(prefix: string, model: string, input: string): string {
  // Simple deterministic FNV-1a hash to keep cache keys compact.
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `${prefix}:${model}:${input.length}:${hash >>> 0}`;
}

export async function callGeminiJson<T = unknown>(params: {
  apiKey: string;
  model: string;
  systemInstruction: string;
  userPrompt: string;
  responseSchema: Record<string, unknown>;
  cacheNamespace?: string;
}): Promise<T> {
  const key = params.cacheNamespace
    ? cacheKey(params.cacheNamespace, params.model, `${params.systemInstruction}\n${params.userPrompt}`)
    : null;

  if (key) {
    const cached = getCached<T>(key);
    if (cached !== undefined) {
      return cached;
    }
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    params.model
  )}:generateContent?key=${encodeURIComponent(params.apiKey)}`;

  let lastError: unknown;
  // Retry once if Gemini returns invalid JSON or an empty response.
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: params.systemInstruction }],
          },
          contents: [
            {
              role: "user",
              parts: [{ text: params.userPrompt }],
            },
          ],
          generationConfig: {
            temperature: 0.1,
            responseMimeType: "application/json",
            responseSchema: params.responseSchema,
          },
        }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });

      if (!res.ok) {
        throw new Error(`Gemini HTTP error ${res.status}`);
      }

      const payload = (await res.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string }> };
        }>;
      };

      const text = payload.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) {
        throw new Error("Gemini returned an empty response");
      }

      const parsed = JSON.parse(text) as T;
      if (key) {
        setCached(key, parsed);
      }
      return parsed;
    } catch (error) {
      lastError = error;
      const isJsonError =
        error instanceof SyntaxError ||
        (error instanceof Error && error.message.includes("empty response"));
      if (!isJsonError || attempt === 1) {
        throw error;
      }
    }
  }

  throw lastError;
}

export class GeminiAIProvider {
  name = "Google Gemini (Structured JSON)";
  private apiKey: string;
  private model: string;
  private fallback: MockAIProvider;
  private lastRunInfo: AIProviderRunInfo;

  constructor(
    apiKey = process.env.GEMINI_API_KEY ?? "",
    model = process.env.GEMINI_MODEL ?? DEFAULT_GEMINI_MODEL
  ) {
    this.apiKey = apiKey.trim();
    this.model = model.trim() || DEFAULT_GEMINI_MODEL;
    this.fallback = new MockAIProvider();
    this.lastRunInfo = { provider: this.name, fallbackUsed: false };
  }

  getLastRunInfo(): AIProviderRunInfo {
    return this.lastRunInfo;
  }

  private markFallback(warning: string): void {
    this.lastRunInfo = {
      provider: this.name,
      fallbackUsed: true,
      warning,
    };
  }

  async extractJobRequirements(
    jobTitle: string,
    rawDescription: string
  ): Promise<StructuredJobRequirements> {
    this.lastRunInfo = { provider: this.name, fallbackUsed: false };

    if (!this.apiKey) {
      this.markFallback(
        "GEMINI_API_KEY is not configured; the offline extractor was used instead."
      );
      return this.fallback.extractJobRequirements(jobTitle, rawDescription);
    }

    try {
      const rawJson = await callGeminiJson({
        apiKey: this.apiKey,
        model: this.model,
        systemInstruction: JOB_EXTRACTION_SYSTEM_PROMPT,
        userPrompt: buildJobExtractionUserPrompt(jobTitle, rawDescription),
        responseSchema: JOB_RESPONSE_SCHEMA,
        cacheNamespace: "job",
      });

      const validated = validateJobRequirementsOutput(rawJson);
      if (validated.valid && validated.data) {
        return validated.data;
      }

      this.markFallback(
        "Gemini returned an invalid job structure; the offline extractor was used instead."
      );
      return this.fallback.extractJobRequirements(jobTitle, rawDescription);
    } catch {
      this.markFallback(
        "Gemini could not be reached; the offline extractor was used instead."
      );
      return this.fallback.extractJobRequirements(jobTitle, rawDescription);
    }
  }

  async extractCandidateProfile(
    rawResumeText: string,
    candidateNameHint?: string
  ): Promise<CandidateProfile> {
    this.lastRunInfo = { provider: this.name, fallbackUsed: false };

    if (!this.apiKey) {
      this.markFallback(
        "GEMINI_API_KEY is not configured; the offline extractor was used instead."
      );
      return this.fallback.extractCandidateProfile(rawResumeText, candidateNameHint);
    }

    try {
      const systemInstruction = `You are a strict resume extraction engine for Role Fit.
Extract ONLY facts explicitly stated in the resume text.
Rules:
1. Never invent employers, degrees, dates, years of experience, or skills.
2. For every skill, include an exact short quote from the resume in "evidenceSnippet".
3. Set skill "level" to "Strong" when backed by work/project depth, or "Working knowledge" when only listed/mentioned.
4. Compute totalExperienceYears conservatively from stated roles or explicit years; use 0 if unclear.
5. Never compute hiring scores or make hiring recommendations.`;

      const userPrompt = `${candidateNameHint ? `Candidate Name Hint: ${candidateNameHint}\n` : ""}Resume Text:
${rawResumeText.slice(0, 12_000)}`;

      const rawJson = await callGeminiJson<Record<string, unknown>>({
        apiKey: this.apiKey,
        model: this.model,
        systemInstruction,
        userPrompt,
        responseSchema: CANDIDATE_RESPONSE_SCHEMA,
        cacheNamespace: "candidate",
      });

      const validated = validateCandidateProfileOutput(
        {
          confidence: 0.94,
          ...rawJson,
        },
        candidateNameHint
      );

      if (validated.valid && validated.data) {
        return validated.data;
      }

      this.markFallback(
        "Gemini returned an invalid candidate structure; the offline extractor was used instead."
      );
      return this.fallback.extractCandidateProfile(rawResumeText, candidateNameHint);
    } catch {
      this.markFallback(
        "Gemini could not be reached; the offline extractor was used instead."
      );
      return this.fallback.extractCandidateProfile(rawResumeText, candidateNameHint);
    }
  }
}
