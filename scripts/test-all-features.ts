/**
 * End-to-End Feature Runner (Real Data Smoke Test)
 *
 * Run with:
 *   npm run test:features
 * Or with live Gemini:
 *   AI_PROVIDER=gemini GEMINI_API_KEY=your-key npm run test:features
 */

import "dotenv/config";
import assert from "node:assert/strict";
import {
  extractCandidateProfileOnServer,
  extractJobRequirementsOnServer,
} from "../lib/ai/server-extraction";
import { generateEnrichmentOnServer } from "../lib/ai/server-enrichment";
import { redactCandidateProfile } from "../lib/ai/bias-safe";
import {
  scoreCandidateProfile,
  structuredJobToRequirements,
} from "../lib/screening/score-candidate";

const REAL_JOB_TITLE = "Full-Stack TypeScript Engineer";
const REAL_JOB_DESCRIPTION = `
We are hiring a Full-Stack TypeScript Engineer with 3+ years of production experience.
Required skills:
- TypeScript and React (Next.js App Router)
- Node.js REST APIs and PostgreSQL
- Automated testing (Vitest or Jest)
Preferred skills:
- Docker and CI/CD pipelines
- Redis caching
Responsibilities:
- Build reliable, accessible web applications and backend APIs.
`;

const REAL_RESUME = `
Maya Lin
Seattle, WA | maya.lin@example.com | +1 206-555-0192

SUMMARY
Software engineer with 4 years of experience building React and Node.js web apps. She led frontend architecture for an internal analytics portal.

EXPERIENCE
Senior Frontend Engineer | Northstar Cloud | Jan 2023 - Present
- Built customer dashboards with Next.js, TypeScript, and React.
- Wrote Vitest unit and integration tests covering core checkout flows.

Software Engineer | Harbor Labs | Jun 2021 - Dec 2022
- Developed Node.js APIs backed by PostgreSQL for billing reports.

EDUCATION
B.S. in Computer Science
University of Washington | 2021

PROJECTS
- OpenMetrics CLI: Built a TypeScript CLI tool that exports PostgreSQL query stats.
`;

async function main() {
  const provider = (process.env.AI_PROVIDER ?? "mock").toLowerCase();
  console.log(`\n=== Role Fit End-to-End Feature Test (provider: ${provider}) ===\n`);

  // 1. Job Extraction
  const jobRes = await extractJobRequirementsOnServer(REAL_JOB_TITLE, REAL_JOB_DESCRIPTION, {
    provider,
  });
  assert(jobRes.requirements.requiredSkills.length > 0, "Expected required skills from JD");
  console.log(
    `[1/9] Job Extraction (${jobRes.provider.name}): ${jobRes.requirements.requiredSkills.length} required, ${jobRes.requirements.preferredSkills.length} preferred`
  );

  // 2. Candidate Extraction
  const candRes = await extractCandidateProfileOnServer(REAL_RESUME, "Maya Lin", { provider });
  assert(candRes.profile.skills.length > 0, "Expected skills from resume");
  console.log(
    `[2/9] Candidate Extraction (${candRes.provider.name}): ${candRes.profile.name}, ${candRes.profile.skills.length} skills, ${candRes.profile.totalExperienceYears}y exp`
  );

  // 3. Deterministic Scoring (Normal)
  const requirements = structuredJobToRequirements(jobRes.requirements, {
    id: "test-job-1",
    title: REAL_JOB_TITLE,
    department: "Engineering",
    location: "Seattle, WA",
    rawDescription: REAL_JOB_DESCRIPTION,
  });
  const normalScore = scoreCandidateProfile({
    candidateId: "cand-maya-1",
    profile: candRes.profile,
    requirements,
  });
  console.log(
    `[3/9] Deterministic Score: ${normalScore.totalScore}/100 (${normalScore.status}) | ${normalScore.matches.filter((m) => m.matched).length}/${normalScore.matches.length} matched`
  );

  // 4. Bias-Safe Blind Review + Deterministic Invariance Check
  const redactedProfile = redactCandidateProfile(candRes.profile);
  assert.equal(redactedProfile.name, "Candidate (Blind Review)");
  assert.equal(redactedProfile.email, undefined);
  if (redactedProfile.education.length > 0) {
    assert.equal(redactedProfile.education[0]?.institution, "Redacted Institution");
  }

  const blindScore = scoreCandidateProfile({
    candidateId: "cand-maya-1",
    profile: redactedProfile,
    requirements,
  });
  assert.equal(
    blindScore.totalScore,
    normalScore.totalScore,
    "Blind review score must match normal score 100%"
  );
  console.log(
    `[4/9] Bias-Safe Blind Review: name="${redactedProfile.name}", score=${blindScore.totalScore}/100 (identical to unredacted)`
  );

  // 5. Gap Notes
  const missingSkills = normalScore.gaps.map((g) => ({
    name: g.skill,
    importance: (g.category === "preferred" ? "preferred" : "required") as "required" | "preferred",
  }));
  const gapNotes = await generateEnrichmentOnServer(
    { mode: "gap_notes", jobTitle: REAL_JOB_TITLE, missingSkills },
    { provider }
  );
  console.log(`[5/9] Gap Notes (${gapNotes.provider}): ${(gapNotes.data as unknown[]).length} notes`);

  // 6. 4-Week Learning Roadmap
  const roadmap = await generateEnrichmentOnServer(
    { mode: "roadmap", jobTitle: REAL_JOB_TITLE, missingSkills },
    { provider }
  );
  console.log(`[6/9] 4-Week Roadmap (${roadmap.provider}): ${(roadmap.data as unknown[]).length} weeks`);

  // 7. Project-to-Resume Bullets + Resume Bullet Improvement
  const projectBullets = await generateEnrichmentOnServer(
    {
      mode: "project_to_bullets",
      projectDescription:
        "Built a real-time hackathon resume matcher using Next.js, TypeScript, and PostgreSQL. Deployed with Docker.",
    },
    { provider }
  );
  console.log(
    `[7/9] Project-to-Bullets (${projectBullets.provider}): ${(projectBullets.data as unknown[]).length} bullets`
  );

  // 8. Interview Questions & Candidate Feedback Draft
  const questions = await generateEnrichmentOnServer(
    {
      mode: "interview_questions",
      missingSkills,
      unverifiedSkills: ["Redis"],
    },
    { provider }
  );
  const feedback = await generateEnrichmentOnServer(
    {
      mode: "candidate_feedback",
      jobTitle: REAL_JOB_TITLE,
      matchedSkills: normalScore.matches.filter((m) => m.matched).map((m) => m.requirementName),
      missingSkills,
    },
    { provider }
  );
  console.log(
    `[8/9] Interview Questions (${(questions.data as unknown[]).length}) & Feedback Draft (${(feedback.data as { bullets: string[] }).bullets.length} bullets)`
  );

  // 9. Cited Candidate Q&A
  const qa = await generateEnrichmentOnServer(
    {
      mode: "candidate_qa",
      question: "Does this candidate have PostgreSQL experience?",
      candidateProfile: candRes.profile,
    },
    { provider }
  );
  const qaData = qa.data as { answer: string; citations: string[]; insufficientEvidence: boolean };
  console.log(
    `[9/9] Candidate Q&A: insufficientEvidence=${qaData.insufficientEvidence}, citations=${qaData.citations.length}`
  );

  console.log("\nAll 9 end-to-end feature checks passed!\n");
}

main().catch((err) => {
  console.error("Feature test failed:", err);
  process.exit(1);
});
