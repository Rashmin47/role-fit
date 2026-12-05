"use client";

import * as React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge, StatusBadge } from "@/components/ui/Badge";
import { Callout } from "@/components/ui/Callout";
import { Input, Textarea } from "@/components/ui/Input";
import { ScoreRing, SkillGapBar } from "@/components/ui/Charts";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import {
  requestCandidateExtraction,
  requestEnrichment,
  requestJobExtraction,
} from "@/lib/api/extraction-client";
import {
  scoreCandidateProfile,
  structuredJobToRequirements,
} from "@/lib/screening/score-candidate";
import { DEMO_JOB_DESCRIPTION, DEMO_RESUME_POOL } from "@/lib/data/demo-resumes";
import type { CandidateScoreResult } from "@/types";
import type {
  GapNote,
  ProjectBulletItem,
  RoadmapWeekItem,
} from "@/lib/ai/enrichment-schemas";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Loader2,
  Sparkles,
  UploadCloud,
  Wrench,
} from "lucide-react";

type StudioTab = "gaps" | "roadmap" | "bullets";

export function CareerFitStudio() {
  const [jobTitle, setJobTitle] = React.useState("");
  const [jobText, setJobText] = React.useState("");
  const [resumeText, setResumeText] = React.useState("");
  const [isAnalyzing, setIsAnalyzing] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const [result, setResult] = React.useState<CandidateScoreResult | null>(null);
  const [activeTab, setActiveTab] = React.useState<StudioTab>("gaps");

  const [gapNotes, setGapNotes] = React.useState<GapNote[] | null>(null);
  const [roadmap, setRoadmap] = React.useState<RoadmapWeekItem[] | null>(null);
  const [loadingEnrich, setLoadingEnrich] = React.useState(false);

  const [projectText, setProjectText] = React.useState("");
  const [projectBullets, setProjectBullets] = React.useState<ProjectBulletItem[] | null>(null);
  const [loadingBullets, setLoadingBullets] = React.useState(false);
  const [isUploadingResume, setIsUploadingResume] = React.useState(false);
  const [uploadedFileName, setUploadedFileName] = React.useState<string | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const handleResumeUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingResume(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append("files", file);
      const res = await fetch("/api/ingest", { method: "POST", body: formData });
      const data = (await res.json()) as {
        documents?: Array<{ name: string; text: string }>;
        failed?: Array<{ name: string; error: string }>;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || "Could not read resume file.");
      }
      const doc = data.documents?.[0];
      if (doc?.text) {
        setResumeText(doc.text);
        setUploadedFileName(doc.name);
      } else {
        throw new Error(data.failed?.[0]?.error || "No readable text found in file.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not upload resume file.");
    } finally {
      setIsUploadingResume(false);
      e.target.value = "";
    }
  };

  const loadSample = () => {
    const sampleResume = DEMO_RESUME_POOL[1] ?? DEMO_RESUME_POOL[0];
    setJobTitle("Python Backend Developer");
    setJobText(DEMO_JOB_DESCRIPTION);
    setResumeText(sampleResume.text);
    setProjectText(
      "Built an open-source API rate-limiter and metrics dashboard in Python, FastAPI, and PostgreSQL for a university hackathon. Containerized with Docker and deployed to a cloud VM."
    );
    setError(null);
  };

  const runAnalysis = async () => {
    if (jobText.trim().length < 20 || resumeText.trim().length < 20) {
      setError("Please enter both a job description and a resume (or click Load sample).");
      return;
    }

    setIsAnalyzing(true);
    setError(null);
    setGapNotes(null);
    setRoadmap(null);

    try {
      const [jobRes, candRes] = await Promise.all([
        requestJobExtraction(jobTitle.trim() || "Target Role", jobText),
        requestCandidateExtraction(resumeText),
      ]);

      const requirements = structuredJobToRequirements(jobRes.requirements, {
        id: `career-jd-${Date.now()}`,
        title: jobTitle.trim() || jobRes.requirements.title || "Target Role",
        department: jobRes.requirements.department || "Engineering",
        location: jobRes.requirements.location || "Remote",
        rawDescription: jobText,
      });

      const scored = scoreCandidateProfile({
        candidateId: `career-self-${Date.now()}`,
        profile: candRes.profile,
        requirements,
      });
      setResult(scored);

      // Automatically fetch gap notes + 4-week roadmap for missing/partial skills
      const missingSkills = scored.gaps.map((g) => ({
        name: g.skill,
        importance: (g.category === "preferred" ? "preferred" : "required") as
          | "required"
          | "preferred",
      }));

      if (missingSkills.length > 0) {
        setLoadingEnrich(true);
        const [notesRes, roadmapRes] = await Promise.all([
          requestEnrichment<GapNote[]>({
            mode: "gap_notes",
            jobTitle: jobRes.requirements.title,
            missingSkills,
          }),
          requestEnrichment<RoadmapWeekItem[]>({
            mode: "roadmap",
            jobTitle: jobRes.requirements.title,
            missingSkills,
          }),
        ]);
        setGapNotes(notesRes.data);
        setRoadmap(roadmapRes.data);
        setLoadingEnrich(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not analyze fit.");
    } finally {
      setIsAnalyzing(false);
      setLoadingEnrich(false);
    }
  };

  const convertProjectBullets = async () => {
    if (projectText.trim().length < 15) return;
    setLoadingBullets(true);
    try {
      const res = await requestEnrichment<ProjectBulletItem[]>({
        mode: "project_to_bullets",
        projectDescription: projectText,
      });
      setProjectBullets(res.data);
    } catch {
      // Ignore transient error; user can retry
    } finally {
      setLoadingBullets(false);
    }
  };

  const matchedCount = result?.matches.filter((m) => m.matched).length ?? 0;
  const partialCount =
    result?.gaps.filter((g) => g.category === "depth").length ?? 0;
  const missingCount = Math.max(
    0,
    (result?.matches.filter((m) => !m.matched).length ?? 0) - partialCount
  );

  const ringTone =
    result?.status === "Strong Match"
      ? "success"
      : result?.status === "Review"
        ? "warning"
        : "danger";

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Check your fit for a job</CardTitle>
            <p className="mt-0.5 text-[13px] text-nirman-text-secondary">
              Paste a job post and your resume to see what matches, what is missing, and what to learn next.
            </p>
          </div>
          <Button variant="secondary" size="sm" onClick={loadSample}>
            <Sparkles className="h-3.5 w-3.5" />
            Load sample
          </Button>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="space-y-2.5">
              <label className="block text-[13px] font-medium text-nirman-dark">
                Target role &amp; job description
              </label>
              <Input
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                placeholder="Role title (e.g. Python Backend Developer)"
              />
              <Textarea
                rows={7}
                value={jobText}
                onChange={(e) => setJobText(e.target.value)}
                placeholder="Paste the job description here..."
              />
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label className="block text-[13px] font-medium text-nirman-dark">
                  Your resume (upload PDF/DOCX or paste text)
                </label>
                <div className="flex items-center gap-2">
                  {uploadedFileName && (
                    <span className="max-w-[140px] truncate text-xs text-nirman-text-muted">
                      {uploadedFileName}
                    </span>
                  )}
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.docx,.txt,.md"
                    className="sr-only"
                    onChange={handleResumeUpload}
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isUploadingResume}
                  >
                    {isUploadingResume ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <UploadCloud className="h-3.5 w-3.5" />
                    )}
                    Upload file
                  </Button>
                </div>
              </div>
              <Textarea
                rows={9}
                value={resumeText}
                onChange={(e) => setResumeText(e.target.value)}
                placeholder="Paste your resume text here, or upload a PDF/DOCX/TXT file..."
              />
            </div>
          </div>

          {error && <Callout tone="danger">{error}</Callout>}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <p className="text-xs text-nirman-text-muted">
              Score breakdown: Required skills (50%) · Experience (25%) · Nice-to-have (15%) · Proof (10%)
            </p>
            <Button onClick={runAnalysis} disabled={isAnalyzing}>
              {isAnalyzing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Analyzing fit…
                </>
              ) : (
                "Analyze fit & build roadmap"
              )}
            </Button>
          </div>
        </CardContent>
      </Card>

      {result && (
        <div className="space-y-6">
          <Card>
            <CardContent className="grid grid-cols-1 items-center gap-6 p-5 sm:grid-cols-[auto_1fr]">
              <div className="flex items-center gap-5">
                <ScoreRing score={result.totalScore} tone={ringTone} />
                <div className="space-y-1.5">
                  <StatusBadge status={result.status} />
                  <p className="text-sm font-medium text-nirman-dark">
                    {matchedCount} of {result.matches.length} requirements met
                  </p>
                  <p className="text-xs text-nirman-text-muted">
                    Required {result.skillScore}/{result.maxSkillScore} · Exp{" "}
                    {result.experienceScore}/{result.maxExperienceScore} · Pref{" "}
                    {result.preferredScore}/{result.maxPreferredScore} · Evid{" "}
                    {result.evidenceScore}/{result.maxEvidenceScore}
                  </p>
                </div>
              </div>

              <div className="sm:border-l sm:border-nirman-border sm:pl-6">
                <p className="mb-2 text-[13px] font-medium text-nirman-dark">
                  How your skills match up
                </p>
                <SkillGapBar
                  matched={matchedCount}
                  partial={partialCount}
                  missing={missingCount}
                />
              </div>
            </CardContent>
          </Card>

          <div className="flex items-center justify-between gap-4">
            <SegmentedControl
              value={activeTab}
              onChange={(v) => setActiveTab(v as StudioTab)}
              options={[
                { value: "gaps", label: "Skill gaps & why it matters" },
                { value: "roadmap", label: "4-week roadmap" },
                { value: "bullets", label: "Project-to-bullets" },
              ]}
            />
          </div>

          {activeTab === "gaps" && (
            <Card>
              <CardHeader>
                <CardTitle>Requirement-by-requirement evidence &amp; gaps</CardTitle>
                {loadingEnrich && (
                  <span className="inline-flex items-center gap-1.5 text-xs text-nirman-text-muted">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Generating gap notes…
                  </span>
                )}
              </CardHeader>
              <CardContent className="divide-y divide-nirman-border p-0">
                {result.matches.map((m) => {
                  const note = gapNotes?.find(
                    (n) => n.skill.toLowerCase() === m.requirementName.toLowerCase()
                  );
                  return (
                    <div
                      key={m.requirementId}
                      className="flex flex-col gap-1.5 px-5 py-3.5 sm:flex-row sm:items-start sm:justify-between"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-[13px] font-medium text-nirman-dark">
                            {m.requirementName}
                          </span>
                          <Badge variant={m.matched ? "success" : "danger"}>
                            {m.matched ? "Matched" : "Missing"}
                          </Badge>
                        </div>
                        {m.evidenceSnippet ? (
                          <p className="text-xs text-nirman-text-secondary">
                            Evidence: &ldquo;{m.evidenceSnippet}&rdquo;
                          </p>
                        ) : note ? (
                          <p className="text-xs text-nirman-text-secondary">
                            Why it matters: {note.whyItMatters}
                          </p>
                        ) : (
                          <p className="text-xs text-nirman-text-muted">
                            No supporting evidence found in resume.
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          )}

          {activeTab === "roadmap" && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {loadingEnrich ? (
                <Card className="md:col-span-2">
                  <CardContent className="flex items-center gap-2 p-6 text-sm text-nirman-text-secondary">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Building your 4-week roadmap…
                  </CardContent>
                </Card>
              ) : roadmap && roadmap.length > 0 ? (
                roadmap.map((item) => (
                  <Card key={item.week}>
                    <CardContent className="space-y-2.5 p-5">
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant="accent">
                          <Calendar className="mr-1 h-3 w-3" />
                          Week {item.week}
                        </Badge>
                        <span className="text-xs tabular-nums text-nirman-text-muted">
                          ~{item.estimatedHours} hrs
                        </span>
                      </div>
                      <p className="text-sm font-semibold text-nirman-dark">
                        {item.skill}
                      </p>
                      <p className="text-xs text-nirman-text-secondary">{item.why}</p>
                      <div className="rounded-md border border-nirman-border bg-nirman-inset p-3">
                        <p className="text-[11px] font-medium uppercase tracking-wider text-nirman-text-muted">
                          Practice project
                        </p>
                        <p className="mt-1 text-xs text-nirman-dark">
                          {item.miniProject}
                        </p>
                      </div>
                    </CardContent>
                  </Card>
                ))
              ) : (
                <Card className="md:col-span-2">
                  <CardContent className="flex items-center gap-2 p-6 text-sm text-nirman-success-text">
                    <CheckCircle2 className="h-4 w-4" />
                    No missing skills detected — you meet all extracted requirements!
                  </CardContent>
                </Card>
              )}
            </div>
          )}

          {activeTab === "bullets" && (
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Turn a project into resume bullets</CardTitle>
                  <p className="mt-0.5 text-[13px] text-nirman-text-secondary">
                    Describe a school, hackathon, or side project to get clean resume bullet points.
                  </p>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <Textarea
                  rows={4}
                  value={projectText}
                  onChange={(e) => setProjectText(e.target.value)}
                  placeholder="Describe what you built, the stack used, and any real outcomes..."
                />
                <div className="flex justify-end">
                  <Button
                    size="sm"
                    onClick={convertProjectBullets}
                    disabled={loadingBullets || projectText.trim().length < 15}
                  >
                    {loadingBullets ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Converting…
                      </>
                    ) : (
                      <>
                        <Wrench className="h-3.5 w-3.5" />
                        Convert to resume bullets
                      </>
                    )}
                  </Button>
                </div>

                {projectBullets && projectBullets.length > 0 && (
                  <ul className="space-y-3 pt-2">
                    {projectBullets.map((b, idx) => (
                      <li
                        key={idx}
                        className="rounded-lg border border-nirman-border bg-nirman-inset p-4 space-y-2"
                      >
                        <p className="text-[13px] font-medium text-nirman-dark">
                          • {b.bullet}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {b.evidenceTags.map((tag) => (
                            <Badge key={tag} variant="neutral">
                              {tag}
                            </Badge>
                          ))}
                        </div>
                        {b.missingMetricFlag && b.metricPrompt && (
                          <p className="flex items-center gap-1.5 text-xs text-nirman-warning-text">
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                            {b.metricPrompt}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
