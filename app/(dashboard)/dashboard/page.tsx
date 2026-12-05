"use client";

import * as React from "react";
import Link from "next/link";
import {
  Briefcase,
  CheckCircle2,
  ChevronRight,
  Clock,
  Compass,
  Plus,
  Users,
} from "lucide-react";
import { ButtonLink } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { PageHeader } from "@/components/ui/PageHeader";
import { ScoreMeter } from "@/components/ui/ScoreMeter";
import { Progress } from "@/components/ui/Input";
import { EmptyState } from "@/components/ui/EmptyState";
import { Badge } from "@/components/ui/Badge";
import { Avatar } from "@/components/ui/Avatar";
import { Callout } from "@/components/ui/Callout";
import {
  ScoreHistogram,
  ScoreRing,
  SegmentedDistributionBar,
} from "@/components/ui/Charts";
import { useScreeningStore } from "@/lib/store/screening-store";
import { formatYears } from "@/lib/utils";

function MetricTile({
  label,
  value,
  hint,
  icon: Icon,
}: {
  label: string;
  value: React.ReactNode;
  hint: string;
  icon: typeof Briefcase;
}) {
  return (
    <div className="flex items-start justify-between gap-3 rounded-lg border border-nirman-border bg-white p-4">
      <div>
        <span className="block text-[12px] font-medium text-nirman-text-secondary">
          {label}
        </span>
        <span className="mt-1 block tabular-nums text-2xl font-semibold tracking-tight text-nirman-dark">
          {value}
        </span>
        <span className="mt-0.5 block text-[11px] text-nirman-text-muted">
          {hint}
        </span>
      </div>
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-nirman-inset text-nirman-text-secondary border border-nirman-borderSubtle">
        <Icon className="h-4 w-4" aria-hidden />
      </span>
    </div>
  );
}

export default function DashboardPage() {
  const { screenings, isLoading, error } = useScreeningStore();

  const allCandidates = screenings.flatMap((s) =>
    s.candidates.map((c) => ({ candidate: c, jobId: s.id, jobTitle: s.title }))
  );
  const totalCandidates = screenings.reduce((acc, s) => acc + s.candidateCount, 0);
  const pendingReviewCandidates = allCandidates.filter(
    ({ candidate }) => candidate.decision === "pending"
  );
  const shortlisted = screenings.reduce((acc, s) => acc + s.shortlistedCount, 0);

  const scores = allCandidates.map(({ candidate }) => candidate.totalScore);
  const avgScore =
    scores.length > 0
      ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
      : 0;

  const strongCount = allCandidates.filter(
    ({ candidate }) => candidate.status === "Strong Match"
  ).length;
  const reviewCount = allCandidates.filter(
    ({ candidate }) => candidate.status === "Review"
  ).length;
  const verifyCount = allCandidates.filter(
    ({ candidate }) => candidate.status === "Needs Verification"
  ).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Overview"
        description="Compare resumes to job posts with clear reasons, or check how well your own resume fits a role."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <ButtonLink href="/career-intelligence" variant="secondary" size="sm">
              <Compass className="h-4 w-4" />
              Check resume fit
            </ButtonLink>
            <ButtonLink href="/recruitment/new" size="sm">
              <Plus className="h-4 w-4" />
              New screening
            </ButtonLink>
          </div>
        }
      />

      {error && (
        <Callout tone="danger" title="Could not load the workspace">
          {error}
        </Callout>
      )}

      {/* Layer 1: KPIs + Visual Pipeline Analytics */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="grid grid-cols-2 gap-3 lg:col-span-5">
          <MetricTile
            label="Active screenings"
            value={isLoading ? "—" : screenings.length}
            hint="Open roles"
            icon={Briefcase}
          />
          <MetricTile
            label="Resumes checked"
            value={isLoading ? "—" : totalCandidates}
            hint="Scored & ready"
            icon={Users}
          />
          <MetricTile
            label="Awaiting review"
            value={isLoading ? "—" : pendingReviewCandidates.length}
            hint="Needs decision"
            icon={Clock}
          />
          <MetricTile
            label="Shortlisted"
            value={isLoading ? "—" : shortlisted}
            hint="Human approved"
            icon={CheckCircle2}
          />
        </div>

        <Card className="lg:col-span-7">
          <CardContent className="flex h-full flex-col justify-between gap-5 p-5">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-4">
                <ScoreRing
                  score={avgScore}
                  size={84}
                  strokeWidth={7}
                  label="Avg fit"
                  tone={avgScore >= 75 ? "success" : avgScore >= 55 ? "accent" : "warning"}
                />
                <div>
                  <p className="text-sm font-semibold text-nirman-dark">
                    Candidate scores overview
                  </p>
                  <p className="mt-0.5 text-xs text-nirman-text-secondary">
                    {allCandidates.length > 0
                      ? `Average across ${allCandidates.length} checked resume${allCandidates.length === 1 ? "" : "s"}`
                      : "Start a job screening to see score trends"}
                  </p>
                </div>
              </div>

              <div className="w-full sm:w-52">
                <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wider text-nirman-text-muted">
                  Score range
                </p>
                <ScoreHistogram scores={scores} />
              </div>
            </div>

            <div className="border-t border-nirman-border pt-3.5">
              <SegmentedDistributionBar
                emptyLabel="No resumes checked yet"
                segments={[
                  {
                    label: "Strong Match",
                    count: strongCount,
                    colorClass: "bg-nirman-success",
                    dotClass: "bg-nirman-success",
                  },
                  {
                    label: "Review",
                    count: reviewCount,
                    colorClass: "bg-nirman-warning",
                    dotClass: "bg-nirman-warning",
                  },
                  {
                    label: "Needs Verification",
                    count: verifyCount,
                    colorClass: "bg-nirman-danger",
                    dotClass: "bg-nirman-danger",
                  },
                ]}
              />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Layer 2: Actionable Worklists */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Active screenings</CardTitle>
            <Link
              href="/recruitment"
              className="inline-flex items-center gap-0.5 text-[13px] font-medium text-nirman-accent transition-colors hover:text-nirman-accent-hover"
            >
              View all
              <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            {isLoading ? (
              <div className="p-5 text-[13px] text-nirman-text-secondary">
                Loading persisted screenings…
              </div>
            ) : screenings.length === 0 ? (
              <div className="p-5">
                <EmptyState
                  title="No active screenings"
                  description="Create a screening to extract requirements and evaluate candidates."
                  action={
                    <ButtonLink href="/recruitment/new" size="sm">
                      <Plus className="h-4 w-4" /> New screening
                    </ButtonLink>
                  }
                />
              </div>
            ) : (
              <ul className="divide-y divide-nirman-border">
                {screenings.map((screening) => {
                  const pending = screening.candidates.filter(
                    (c) => c.decision === "pending"
                  ).length;
                  const reviewPct = Math.round(
                    (screening.reviewedCount / (screening.candidateCount || 1)) * 100
                  );
                  return (
                    <li key={screening.id}>
                      <Link
                        href={`/recruitment/${screening.id}`}
                        className="block px-5 py-3.5 transition-colors hover:bg-nirman-inset"
                      >
                        <div className="flex items-center justify-between gap-4">
                          <div className="min-w-0">
                            <span className="flex min-w-0 items-center gap-2">
                              <span className="truncate text-sm font-medium text-nirman-dark">
                                {screening.title}
                              </span>
                              {screening.isSample && (
                                <Badge variant="neutral">Sample</Badge>
                              )}
                            </span>
                            <p className="mt-0.5 text-xs text-nirman-text-secondary">
                              {screening.department} · {screening.location}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-4">
                            <div className="hidden w-28 sm:block">
                              <Progress
                                value={reviewPct}
                                max={100}
                                size="sm"
                                tone="accent"
                              />
                            </div>
                            <div className="text-right">
                              <span className="tabular-nums text-[13px] font-medium text-nirman-dark">
                                {reviewPct}%
                              </span>
                              <span className="block text-[11px] text-nirman-text-muted">
                                {pending} pending
                              </span>
                            </div>
                          </div>
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Needs decision</CardTitle>
            <span className="tabular-nums text-[13px] text-nirman-text-muted">
              {pendingReviewCandidates.length}
            </span>
          </CardHeader>
          <CardContent className="p-0">
            {isLoading ? (
              <div className="p-5 text-[13px] text-nirman-text-secondary">
                Loading the review queue…
              </div>
            ) : pendingReviewCandidates.length === 0 ? (
              <div className="p-5">
                <EmptyState
                  title="All caught up"
                  description="No candidates are waiting on a human decision."
                />
              </div>
            ) : (
              <>
                <ul className="divide-y divide-nirman-border">
                  {pendingReviewCandidates.slice(0, 5).map(({ candidate, jobId, jobTitle }) => (
                    <li
                      key={`${jobId}-${candidate.candidateId}`}
                      className="flex items-center justify-between gap-3 px-5 py-3"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <Avatar name={candidate.candidateName} size="sm" />
                        <div className="min-w-0">
                          <span className="block truncate text-[13px] font-medium text-nirman-dark">
                            {candidate.candidateName}
                          </span>
                          <p className="mt-0.5 truncate text-xs text-nirman-text-muted">
                            {jobTitle} · {formatYears(candidate.calculatedExperienceYears)}
                          </p>
                        </div>
                      </div>
                      <Link
                        href={`/recruitment/${jobId}/candidate/${candidate.candidateId}`}
                        className="shrink-0 rounded-md p-1 transition-colors hover:bg-black/[0.04]"
                        aria-label={`Review ${candidate.candidateName}`}
                      >
                        <ScoreMeter score={candidate.totalScore} />
                      </Link>
                    </li>
                  ))}
                </ul>
                {pendingReviewCandidates.length > 5 && (
                  <div className="border-t border-nirman-border px-5 py-2.5">
                    <Link
                      href="/candidates"
                      className="text-xs font-medium text-nirman-accent transition-colors hover:text-nirman-accent-hover"
                    >
                      View all {pendingReviewCandidates.length} candidates
                    </Link>
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
