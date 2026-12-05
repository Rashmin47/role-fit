"use client";

import * as React from "react";
import { CandidateScoreResult, DecisionStatus } from "@/types";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button, ButtonLink } from "@/components/ui/Button";
import { StatusBadge } from "@/components/ui/Badge";
import { PageHeader } from "@/components/ui/PageHeader";
import { Callout } from "@/components/ui/Callout";
import { Progress } from "@/components/ui/Input";
import { ScoreRing, SkillGapBar } from "@/components/ui/Charts";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Input } from "@/components/ui/Input";
import { redactBiasedText } from "@/lib/ai/bias-safe";
import { requestEnrichment } from "@/lib/api/extraction-client";
import type {
  CandidateFeedbackDraft,
  CandidateQaResult,
  InterviewQuestionItem,
} from "@/lib/ai/enrichment-schemas";
import { cn, formatYears } from "@/lib/utils";
import {
  ArrowLeft,
  Check,
  Eye,
  EyeOff,
  Loader2,
  MessageSquare,
  PauseCircle,
  ShieldCheck,
  Sparkles,
  ThumbsDown,
} from "lucide-react";

interface CandidateDetailViewProps {
  candidate: CandidateScoreResult;
  jobId: string;
  onDecisionChange?: (
    candidateId: string,
    decision: DecisionStatus,
    notes?: string
  ) => void | boolean | Promise<void | boolean>;
}

export function CandidateDetailView({
  candidate,
  jobId,
  onDecisionChange,
}: CandidateDetailViewProps) {
  const [activeDecision, setActiveDecision] = React.useState<DecisionStatus>(
    candidate.decision
  );
  const [recruiterNotes, setRecruiterNotes] = React.useState<string>(
    candidate.reviewNotes ?? ""
  );
  const [savedSuccess, setSavedSuccess] = React.useState<boolean>(false);
  const [isSaving, setIsSaving] = React.useState<boolean>(false);
  const [blindMode, setBlindMode] = React.useState<boolean>(false);

  const [assistantTab, setAssistantTab] = React.useState<
    "questions" | "qa" | "feedback"
  >("questions");
  const [questions, setQuestions] = React.useState<InterviewQuestionItem[] | null>(
    null
  );
  const [loadingQuestions, setLoadingQuestions] = React.useState(false);

  const [qaQuestion, setQaQuestion] = React.useState("");
  const [qaResult, setQaResult] = React.useState<CandidateQaResult | null>(null);
  const [loadingQa, setLoadingQa] = React.useState(false);

  const [feedbackDraft, setFeedbackDraft] =
    React.useState<CandidateFeedbackDraft | null>(null);
  const [loadingFeedback, setLoadingFeedback] = React.useState(false);

  const handleDecision = async (decision: DecisionStatus) => {
    setActiveDecision(decision);
    setIsSaving(true);
    const outcome = await onDecisionChange?.(
      candidate.candidateId,
      decision,
      recruiterNotes
    );
    setIsSaving(false);

    if (outcome === false) {
      // The server rejected the update; revert the optimistic local state.
      setActiveDecision(candidate.decision);
      return;
    }

    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 2500);
  };

  const decisions: Array<{
    value: DecisionStatus;
    label: string;
    icon: typeof Check;
    activeClass: string;
  }> = [
    {
      value: "shortlisted",
      label: "Shortlist",
      icon: Check,
      activeClass:
        "bg-nirman-success text-white border-nirman-success hover:bg-[#186340]",
    },
    {
      value: "held",
      label: "Hold",
      icon: PauseCircle,
      activeClass:
        "bg-nirman-warning text-white border-nirman-warning hover:bg-[#855900]",
    },
    {
      value: "not_recommended",
      label: "Not recommended",
      icon: ThumbsDown,
      activeClass:
        "bg-nirman-danger text-white border-nirman-danger hover:bg-[#9f1f16]",
    },
  ];

  const breakdown = [
    {
      label: "Required skills",
      value: candidate.skillScore,
      max: candidate.maxSkillScore,
    },
    {
      label: "Experience",
      value: candidate.experienceScore,
      max: candidate.maxExperienceScore,
    },
    {
      label: "Preferred skills",
      value: candidate.preferredScore,
      max: candidate.maxPreferredScore,
    },
    {
      label: "Evidence quality",
      value: candidate.evidenceScore,
      max: candidate.maxEvidenceScore,
    },
  ];

  const matchedCount = candidate.matches.filter((m) => m.matched).length;
  const partialCount = candidate.gaps.filter(
    (g) => g.category === "depth"
  ).length;
  const missingCount = Math.max(
    0,
    candidate.matches.filter((m) => !m.matched).length - partialCount
  );

  const displayName = blindMode
    ? "Candidate (Blind Review)"
    : candidate.candidateName;

  const ringTone =
    candidate.status === "Strong Match"
      ? "success"
      : candidate.status === "Review"
        ? "warning"
        : "danger";

  const generateQuestions = async () => {
    setLoadingQuestions(true);
    try {
      const res = await requestEnrichment<InterviewQuestionItem[]>({
        mode: "interview_questions",
        missingSkills: candidate.matches
          .filter((m) => !m.matched)
          .map((m) => ({ name: m.requirementName })),
        unverifiedSkills: candidate.gaps
          .filter((g) => g.category === "depth")
          .map((g) => g.skill),
      });
      setQuestions(res.data);
    } finally {
      setLoadingQuestions(false);
    }
  };

  const askCandidateQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (qaQuestion.trim().length < 3) return;
    setLoadingQa(true);
    try {
      const res = await requestEnrichment<CandidateQaResult>({
        mode: "candidate_qa",
        question: qaQuestion.trim(),
        candidateProfile: {
          name: displayName,
          totalExperienceYears: candidate.calculatedExperienceYears,
          skills: candidate.matches
            .filter((m) => m.matched)
            .map((m) => ({
              name: m.requirementName,
              evidenceSnippet: m.evidenceSnippet,
            })),
          experience: [],
        },
      });
      setQaResult(res.data);
    } finally {
      setLoadingQa(false);
    }
  };

  const generateFeedbackDraft = async () => {
    setLoadingFeedback(true);
    try {
      const res = await requestEnrichment<CandidateFeedbackDraft>({
        mode: "candidate_feedback",
        matchedSkills: candidate.matches
          .filter((m) => m.matched)
          .map((m) => m.requirementName),
        missingSkills: candidate.matches
          .filter((m) => !m.matched)
          .map((m) => ({ name: m.requirementName })),
        partialSkills: candidate.gaps
          .filter((g) => g.category === "depth")
          .map((g) => ({ name: g.skill })),
      });
      setFeedbackDraft(res.data);
    } finally {
      setLoadingFeedback(false);
    }
  };

  return (
    <div className="space-y-8">
      <PageHeader
        title={displayName}
        description={`${formatYears(candidate.calculatedExperienceYears)} experience · ${matchedCount} of ${
          candidate.matches.length
        } requirements met`}
        meta={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={candidate.status} />
            <StatusBadge status={candidate.decision} />
            <Button
              size="sm"
              variant={blindMode ? "primary" : "secondary"}
              onClick={() => setBlindMode((v) => !v)}
              aria-pressed={blindMode}
              className="h-7 px-2.5 text-xs"
            >
              {blindMode ? (
                <>
                  <EyeOff className="h-3.5 w-3.5" />
                  Blind review on
                </>
              ) : (
                <>
                  <Eye className="h-3.5 w-3.5" />
                  Blind review
                </>
              )}
            </Button>
            <ButtonLink
              href={`/recruitment/${jobId}`}
              variant="ghost"
              size="sm"
              className="-ml-1 h-7 px-2"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to shortlist
            </ButtonLink>
          </div>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {decisions.map((d) => {
              const Icon = d.icon;
              const isActive = activeDecision === d.value;
              return (
                <Button
                  key={d.value}
                  size="sm"
                  variant="secondary"
                  onClick={() => handleDecision(d.value)}
                  aria-pressed={isActive}
                  disabled={isSaving}
                  className={cn(isActive && d.activeClass)}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {d.label}
                </Button>
              );
            })}
          </div>
        }
      />

      {savedSuccess && (
        <Callout tone="success" className="animate-fade-in">
          Decision and notes saved.
        </Callout>
      )}

      {candidate.extractionConfidence !== undefined &&
        candidate.extractionConfidence < 0.6 && (
          <Callout tone="warning" title="Low-confidence extraction">
            This profile was extracted with{" "}
            {Math.round(candidate.extractionConfidence * 100)}% confidence. Some
            evidence may be missing. Verify the source document before deciding.
            {candidate.extractionWarnings &&
              candidate.extractionWarnings.length > 0 && (
                <ul className="mt-2 list-disc space-y-0.5 pl-4 text-xs">
                  {candidate.extractionWarnings.slice(0, 3).map((warning, index) => (
                    <li key={index}>{warning}</li>
                  ))}
                </ul>
              )}
          </Callout>
        )}

      {blindMode && (
        <Callout tone="info" title="Blind review is on">
          Names and personal details are hidden so you can focus on skills fairly. Scores stay the same.
        </Callout>
      )}

      {/* Score overview */}
      <Card>
        <div className="grid grid-cols-1 gap-6 p-5 sm:grid-cols-[minmax(0,220px)_1fr] sm:gap-8">
          <div className="flex items-center gap-4">
            <ScoreRing score={candidate.totalScore} tone={ringTone} size={96} />
            <div>
              <span className="block text-[13px] font-medium text-nirman-text-secondary">
                Match score
              </span>
              <p className="mt-1 text-xs leading-relaxed text-nirman-text-muted">
                Calculated from skills, experience, and proof.
              </p>
            </div>
          </div>

          <div className="space-y-4 sm:border-l sm:border-nirman-border sm:pl-8">
            <div className="space-y-2.5">
              {breakdown.map((item) => (
                <div key={item.label} className="flex items-center gap-4">
                  <span className="w-32 shrink-0 text-[13px] text-nirman-text-secondary">
                    {item.label}
                  </span>
                  <Progress
                    value={item.max ? (item.value / item.max) * 100 : 0}
                    max={100}
                    size="sm"
                    tone="accent"
                    className="flex-1"
                  />
                  <span className="w-14 shrink-0 text-right tabular-nums text-[13px] text-nirman-text-primary">
                    {item.value} / {item.max}
                  </span>
                </div>
              ))}
            </div>
            <div className="border-t border-nirman-border pt-3">
              <SkillGapBar
                matched={matchedCount}
                partial={partialCount}
                missing={missingCount}
              />
            </div>
          </div>
        </div>
      </Card>

      {/* Requirement comparison */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Requirements</CardTitle>
            <p className="mt-0.5 text-[13px] text-nirman-text-secondary">
              Each row cites the candidate evidence behind the result.
            </p>
          </div>
          <span className="tabular-nums text-[13px] text-nirman-text-muted">
            {matchedCount} / {candidate.matches.length} met
          </span>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-nirman-border bg-nirman-inset text-nirman-text-secondary">
                  <th scope="col" className="w-1/4 px-5 py-2.5 font-medium">
                    Requirement
                  </th>
                  <th scope="col" className="w-24 px-5 py-2.5 font-medium">
                    Result
                  </th>
                  <th scope="col" className="px-5 py-2.5 font-medium">
                    Evidence
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-nirman-border">
                {candidate.matches.map((item, idx) => (
                  <tr key={idx} className="align-top">
                    <td className="px-5 py-3.5">
                      <span className="font-medium text-nirman-dark">
                        {item.requirementName}
                      </span>
                      {item.candidateValue && (
                        <span className="mt-0.5 block text-xs text-nirman-text-muted">
                          Stated: {item.candidateValue}
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3.5">
                      <span
                        className={cn(
                          "inline-flex items-center gap-1.5 text-xs font-medium",
                          item.matched
                            ? "text-nirman-success-text"
                            : "text-nirman-danger-text"
                        )}
                      >
                        <span
                          className={cn(
                            "h-1.5 w-1.5 rounded-full",
                            item.matched
                              ? "bg-nirman-success"
                              : "bg-nirman-danger"
                          )}
                          aria-hidden
                        />
                        {item.matched ? "Met" : "Not found"}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      {item.evidenceSnippet ? (
                        <p className="leading-relaxed text-nirman-text-secondary">
                          “
                          {blindMode
                            ? redactBiasedText(
                                item.evidenceSnippet,
                                candidate.candidateName
                              )
                            : item.evidenceSnippet}
                          ”
                          <span className="ml-1.5 text-xs text-nirman-text-muted">
                            {item.sourceDocument || "Resume"}
                          </span>
                        </p>
                      ) : (
                        <p className="text-nirman-text-muted">
                          Not mentioned in this resume.
                        </p>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Gaps & review */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Gaps</CardTitle>
            <span className="tabular-nums text-[13px] text-nirman-text-muted">
              {candidate.gaps.length} identified
            </span>
          </CardHeader>
          <CardContent className="p-0">
            {candidate.gaps.length === 0 ? (
              <p className="px-5 py-6 text-[13px] text-nirman-text-secondary">
                No requirement gaps identified for this role.
              </p>
            ) : (
              <ul className="divide-y divide-nirman-border">
                {candidate.gaps.map((gap, i) => (
                  <li key={i} className="space-y-1.5 px-5 py-4">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-[13px] font-medium text-nirman-dark">
                        {gap.skill}
                      </span>
                      <span
                        className={cn(
                          "text-xs",
                          gap.importance === "high"
                            ? "text-nirman-danger-text"
                            : "text-nirman-text-muted"
                        )}
                      >
                        {gap.importance === "high" ? "High priority" : "Secondary"}
                      </span>
                    </div>
                    <p className="text-[13px] leading-relaxed text-nirman-text-secondary">
                      {gap.whyItMatters}
                    </p>
                    <p className="text-xs leading-relaxed text-nirman-text-muted">
                      Next step: {gap.suggestedLearningDirection}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="flex flex-col">
          <CardHeader>
            <CardTitle>Review notes</CardTitle>
            <span className="text-xs text-nirman-text-muted">Saved with your decision</span>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col gap-4">
            <div className="flex-1">
              <label
                htmlFor="recruiter-notes"
                className="mb-1.5 block text-[13px] font-medium text-nirman-text-primary"
              >
                Notes for the hiring team
              </label>
              <textarea
                id="recruiter-notes"
                rows={6}
                value={recruiterNotes}
                onChange={(e) => setRecruiterNotes(e.target.value)}
                placeholder="Record what you verified, what to probe in an interview, and why you reached this decision."
                className="w-full rounded-md border border-nirman-border bg-white p-3 text-[13px] leading-relaxed text-nirman-dark placeholder:text-nirman-text-muted focus:border-nirman-accent focus:outline-none focus:ring-2 focus:ring-nirman-accent/20"
              />
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-nirman-border pt-4">
              <span className="text-xs text-nirman-text-muted">
                Current decision:{" "}
                <span className="capitalize text-nirman-text-secondary">
                  {activeDecision.replace("_", " ")}
                </span>
              </span>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => handleDecision(activeDecision)}
                disabled={isSaving}
              >
                {isSaving ? "Saving…" : "Save notes"}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Recruiter AI Assistant */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-nirman-accent" />
              Hiring helper
            </CardTitle>
            <p className="mt-0.5 text-[13px] text-nirman-text-secondary">
              Get tailored interview questions, ask about the resume, or draft candidate feedback.
            </p>
          </div>
          <SegmentedControl
            value={assistantTab}
            onChange={(v) =>
              setAssistantTab(v as "questions" | "qa" | "feedback")
            }
            options={[
              { value: "questions", label: "Interview questions" },
              { value: "qa", label: "Ask Q&A" },
              { value: "feedback", label: "Feedback draft" },
            ]}
          />
        </CardHeader>
        <CardContent>
          {assistantTab === "questions" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <p className="text-[13px] text-nirman-text-secondary">
                  Generate targeted questions for missing or unverified requirements.
                </p>
                <Button
                  size="sm"
                  onClick={generateQuestions}
                  disabled={loadingQuestions}
                >
                  {loadingQuestions ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Generating…
                    </>
                  ) : (
                    "Generate questions"
                  )}
                </Button>
              </div>
              {questions && questions.length > 0 && (
                <ul className="space-y-3">
                  {questions.map((q, i) => (
                    <li
                      key={i}
                      className="rounded-lg border border-nirman-border bg-nirman-inset p-4 space-y-1.5"
                    >
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-semibold text-nirman-dark">
                          {q.targetSkill}
                        </span>
                        <span className="rounded bg-white px-2 py-0.5 text-[11px] text-nirman-text-muted border border-nirman-border">
                          {q.gapOrClaim.replace("_", " ")}
                        </span>
                      </div>
                      <p className="text-[13px] font-medium text-nirman-dark">
                        {q.question}
                      </p>
                      <p className="text-xs text-nirman-text-secondary">
                        Listen for: {q.whatToListenFor}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {assistantTab === "qa" && (
            <div className="space-y-4">
              <form onSubmit={askCandidateQuestion} className="flex gap-2">
                <Input
                  value={qaQuestion}
                  onChange={(e) => setQaQuestion(e.target.value)}
                  placeholder="Ask e.g. 'Does this candidate have PostgreSQL experience?'"
                  className="flex-1"
                />
                <Button type="submit" size="sm" disabled={loadingQa}>
                  {loadingQa ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <MessageSquare className="h-3.5 w-3.5" />
                  )}
                  Ask
                </Button>
              </form>
              {qaResult && (
                <div className="rounded-lg border border-nirman-border bg-nirman-inset p-4 space-y-2">
                  <p className="text-[13px] font-medium text-nirman-dark">
                    {qaResult.answer}
                  </p>
                  {qaResult.citations.length > 0 ? (
                    <ul className="list-disc space-y-1 pl-4 text-xs text-nirman-text-secondary">
                      {qaResult.citations.map((c, idx) => (
                        <li key={idx}>{c}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-nirman-warning-text">
                      No supporting evidence found in extracted candidate data.
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {assistantTab === "feedback" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <p className="text-[13px] text-nirman-text-secondary">
                  Draft respectful, evidence-based feedback for human review before sending.
                </p>
                <Button
                  size="sm"
                  onClick={generateFeedbackDraft}
                  disabled={loadingFeedback}
                >
                  {loadingFeedback ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Drafting…
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Draft feedback
                    </>
                  )}
                </Button>
              </div>
              {feedbackDraft && (
                <div className="rounded-lg border border-nirman-border bg-nirman-inset p-4 space-y-2.5">
                  <p className="text-xs font-medium text-nirman-text-muted">
                    {feedbackDraft.summary}
                  </p>
                  <ul className="list-disc space-y-1.5 pl-4 text-[13px] text-nirman-dark">
                    {feedbackDraft.bullets.map((b, i) => (
                      <li key={i}>{b}</li>
                    ))}
                  </ul>
                  {feedbackDraft.recommendedFocus.length > 0 && (
                    <div className="border-t border-nirman-border pt-2.5">
                      <p className="text-xs font-medium text-nirman-text-secondary">
                        Recommended focus:
                      </p>
                      <ul className="mt-1 list-disc space-y-1 pl-4 text-xs text-nirman-text-secondary">
                        {feedbackDraft.recommendedFocus.map((f, i) => (
                          <li key={i}>{f}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
