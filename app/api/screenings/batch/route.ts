import { NextResponse } from "next/server";
import { checkRateLimit, clientIdentifier } from "@/lib/api/rate-limit";
import { readJsonBody, routeErrorResponse } from "@/lib/api/route-errors";
import { MAX_BATCH_BODY_BYTES, validateCreateBatchScreeningInput, type BatchCandidateProgress, type BatchScreeningEvent, type BatchScreeningRunSummary } from "@/lib/api/screening-contract";
import { beginBatchScreening, finishBatchScreening, getBatchRun, getScreeningById, markBatchCandidateProcessing, persistBatchOutcome } from "@/lib/db/screenings";
import { saveEphemeralScreening } from "@/lib/db/ephemeral-store";
import { loadWorkspaceSettings, toProviderConfig } from "@/lib/settings/server";
import { processCandidateForBatch } from "@/lib/batch";
import { structuredJobToRequirements } from "@/lib/screening/score-candidate";
import type { CandidateScoreResult, JobScreening } from "@/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Request-bound streaming, not a durable worker. Hosting limits still apply.
export const maxDuration = 300;

export async function POST(request: Request) {
  const limit = checkRateLimit(`batch:${clientIdentifier(request)}`, 5, 60_000);
  if (!limit.allowed) return NextResponse.json({ error: "Too many batch runs. Wait a minute and retry." }, { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } });
  const body = await readJsonBody(request, MAX_BATCH_BODY_BYTES);
  if (!body.ok) return body.response;
  const validated = validateCreateBatchScreeningInput(body.value);
  if (!validated.value) return NextResponse.json({ error: "Invalid batch screening payload.", details: validated.errors }, { status: 400 });
  const input = validated.value;
  try {
    const { settings } = await loadWorkspaceSettings();
    // Settings supply default weights; explicit, validated weights override them.
    const raw = body.value as Record<string, unknown>;
    if (raw.weights === undefined) input.weights = settings.weights;
    let dbSession: Awaited<ReturnType<typeof beginBatchScreening>> | null = null;
    try {
      dbSession = await beginBatchScreening(input, settings.provider, settings.provider === "ollama" ? settings.ollamaModel : undefined);
    } catch (dbErr) {
      console.warn("Database unavailable in POST /api/screenings/batch; running in-memory batch fallback.", dbErr);
    }

    const fallbackJobId = `job-${Date.now()}`;
    const fallbackRunId = `run-${Date.now()}`;
    const jobId = dbSession ? dbSession.run.jobId : fallbackJobId;
    const runId = dbSession ? dbSession.run.id : fallbackRunId;
    const requirements = dbSession
      ? dbSession.requirements
      : structuredJobToRequirements(input.requirements, {
          id: fallbackJobId,
          title: input.title,
          department: input.department,
          location: input.location,
          rawDescription: input.rawDescription,
        });

    let disconnected = false;
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        const encoder = new TextEncoder();
        const emit = (event: BatchScreeningEvent) => {
          if (!disconnected) {
            try { controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`)); }
            catch { disconnected = true; }
          }
        };
        emit({ type: "start", screeningId: jobId, runId, totalCandidates: input.candidates.length, provider: settings.provider,
          candidates: input.candidates.map((source, index) => ({ index, name: source.name, sourceName: source.sourceName })) });
        const startedAt = new Date().toISOString();
        const progressList: BatchCandidateProgress[] = [];
        const completedResults: CandidateScoreResult[] = [];
        try {
          for (const [index, source] of input.candidates.entries()) {
            if (disconnected || request.signal.aborted) throw new Error("The batch connection was closed.");
            const processingId = dbSession ? dbSession.run.processingJobs[index].id : `proc-${index}`;
            if (dbSession) {
              await markBatchCandidateProcessing(processingId);
            }
            emit({ type: "candidate", candidate: { index, name: source.name, sourceName: source.sourceName, status: "PROCESSING" } });
            const outcome = await processCandidateForBatch({ candidateId: `cand-${runId}-${index}`, source: { index, ...source }, requirements, weights: input.weights, providerConfig: toProviderConfig(settings) });
            if (dbSession) {
              await persistBatchOutcome(jobId, runId, processingId, outcome);
            }
            if (outcome.status === "completed" && outcome.result) {
              completedResults.push(outcome.result);
            }
            const progress: BatchCandidateProgress = {
              index,
              name: source.name,
              sourceName: source.sourceName,
              status: outcome.status === "completed" ? "COMPLETED" : "FAILED",
              candidateId: outcome.result?.candidateId,
              score: outcome.result?.totalScore,
              routingState: outcome.result?.status,
              attempts: outcome.attempts,
              error: outcome.error,
              providerName: outcome.provider.name,
              fallbackUsed: outcome.provider.fallbackUsed,
              warnings: outcome.warnings,
            };
            progressList.push(progress);
            emit({ type: "candidate", candidate: progress });
          }

          if (dbSession) {
            await finishBatchScreening(jobId, runId);
            const screening = await getScreeningById(jobId);
            const summary = await getBatchRun(jobId, runId);
            if (!screening || !summary) throw new Error("Saved results could not be read back.");
            emit({ type: "complete", screening, run: summary, failed: summary.candidates.filter((item) => item.status === "FAILED").map((item) => ({ name: item.name, sourceName: item.sourceName, error: item.error ?? "Candidate processing failed.", attempts: item.attempts ?? 0 })) });
          } else {
            completedResults.sort((a, b) => b.totalScore - a.totalScore);
            const completedAt = new Date().toISOString();
            const failed = progressList
              .filter((item) => item.status === "FAILED")
              .map((item) => ({
                name: item.name,
                sourceName: item.sourceName,
                error: item.error ?? "Candidate processing failed.",
                attempts: item.attempts ?? 0,
              }));
            const screening: JobScreening = {
              id: jobId,
              title: requirements.title,
              department: requirements.department ?? input.department ?? "Engineering",
              location: requirements.location ?? input.location ?? "Remote",
              createdAt: startedAt,
              status: "completed",
              candidateCount: completedResults.length,
              reviewedCount: 0,
              shortlistedCount: 0,
              requirements,
              candidates: completedResults,
              isSample: false,
            };
            saveEphemeralScreening(screening);
            const summary: BatchScreeningRunSummary = {
              id: runId,
              jobId,
              status: failed.length === input.candidates.length ? "FAILED" : "COMPLETED",
              totalCandidates: input.candidates.length,
              completedCandidates: completedResults.length,
              failedCandidates: failed.length,
              provider: settings.provider,
              startedAt,
              completedAt,
              candidates: progressList,
            };
            emit({ type: "complete", screening, run: summary, failed });
          }
        } catch (error) {
          console.error("[batch screening]", error);
          if (dbSession) {
            try { await finishBatchScreening(jobId, runId, true); } catch (failure) { console.error("[batch finalization]", failure); }
          }
          emit({ type: "error", error: "The run stopped. Completed candidates remain saved; check the recruitment workspace before starting another run." });
        } finally {
          if (!disconnected) controller.close();
        }
      },
      cancel() { disconnected = true; },
    });
    return new Response(stream, { headers: { "Content-Type": "application/x-ndjson", "Cache-Control": "no-store, no-transform", "X-Accel-Buffering": "no" } });
  } catch (error) { return routeErrorResponse(error, "POST /api/screenings/batch"); }
}
