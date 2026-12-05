import { NextResponse } from "next/server";
import { checkRateLimit, clientIdentifier } from "@/lib/api/rate-limit";
import {
  loadWorkspaceSettings,
  toProviderConfig,
} from "@/lib/settings/server";
import type { EnrichmentMode } from "@/lib/ai/enrichment-schemas";
import {
  generateEnrichmentOnServer,
  type EnrichmentRequestPayload,
} from "@/lib/ai/server-enrichment";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 30;
const MAX_BODY_BYTES = 200_000;

const VALID_MODES = new Set<EnrichmentMode>([
  "gap_notes",
  "roadmap",
  "resume_suggestions",
  "interview_questions",
  "candidate_qa",
  "project_to_bullets",
  "candidate_feedback",
]);

export async function POST(request: Request) {
  const rateLimit = checkRateLimit(
    `extract-enrich:${clientIdentifier(request)}`,
    RATE_LIMIT_MAX,
    RATE_LIMIT_WINDOW_MS
  );

  if (!rateLimit.allowed) {
    return NextResponse.json(
      { error: "Too many enrichment requests. Wait a minute and try again." },
      {
        status: 429,
        headers: { "Retry-After": String(rateLimit.retryAfterSeconds) },
      }
    );
  }

  let rawBody: string;
  try {
    rawBody = await request.text();
  } catch {
    return NextResponse.json(
      { error: "The request body could not be read." },
      { status: 400 }
    );
  }

  if (Buffer.byteLength(rawBody, "utf8") > MAX_BODY_BYTES) {
    return NextResponse.json(
      { error: "The enrichment payload is too large." },
      { status: 413 }
    );
  }

  let body: unknown;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return NextResponse.json(
      { error: "Expected a JSON request body." },
      { status: 400 }
    );
  }

  if (!body || typeof body !== "object") {
    return NextResponse.json(
      { error: "Expected a JSON object payload." },
      { status: 400 }
    );
  }

  const record = body as Record<string, unknown>;
  const mode = record.mode;
  if (typeof mode !== "string" || !VALID_MODES.has(mode as EnrichmentMode)) {
    return NextResponse.json(
      {
        error:
          "Invalid enrichment mode. Expected one of: gap_notes, roadmap, resume_suggestions, interview_questions, candidate_qa, project_to_bullets, candidate_feedback.",
      },
      { status: 400 }
    );
  }

  if (
    mode === "project_to_bullets" &&
    (typeof record.projectDescription !== "string" ||
      record.projectDescription.trim().length < 15)
  ) {
    return NextResponse.json(
      { error: "projectDescription of at least 15 characters is required for project_to_bullets." },
      { status: 400 }
    );
  }

  if (
    mode === "candidate_qa" &&
    (typeof record.question !== "string" || record.question.trim().length < 3)
  ) {
    return NextResponse.json(
      { error: "A question of at least 3 characters is required for candidate_qa." },
      { status: 400 }
    );
  }

  const { settings } = await loadWorkspaceSettings();
  const baseConfig = toProviderConfig(settings);
  const providerConfig = {
    ...baseConfig,
    // Allow env override when GEMINI_API_KEY is set and AI_PROVIDER="gemini"
    provider:
      process.env.AI_PROVIDER?.toLowerCase() === "gemini"
        ? "gemini"
        : baseConfig.provider,
  };

  const result = await generateEnrichmentOnServer(
    record as unknown as EnrichmentRequestPayload,
    providerConfig
  );

  return NextResponse.json(result);
}
