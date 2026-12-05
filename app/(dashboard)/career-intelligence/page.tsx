"use client";

import * as React from "react";
import { RoleSelector } from "@/components/career/RoleSelector";
import { MarketRequirementsView } from "@/components/career/MarketRequirementsView";
import { CareerFitStudio } from "@/components/career/CareerFitStudio";
import { PageHeader } from "@/components/ui/PageHeader";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { SAMPLE_CAREER_ROLES } from "@/lib/data/sample-data";

export default function CareerIntelligencePage() {
  const defaultRole = SAMPLE_CAREER_ROLES["python-backend-developer"];
  const [view, setView] = React.useState<"studio" | "market">("studio");

  return (
    <div className="space-y-6">
      <PageHeader
        title="Resume fit & learning plan"
        description="See how well your resume matches a job, spot missing skills, and get a 4-week study plan."
        actions={
          <SegmentedControl
            value={view}
            onChange={(v) => setView(v as "studio" | "market")}
            options={[
              { value: "studio", label: "Resume fit & roadmap" },
              { value: "market", label: "Market benchmarks (Sample)" },
            ]}
          />
        }
      />

      {view === "studio" ? (
        <CareerFitStudio />
      ) : (
        <div className="space-y-6">
          <div>
            <p className="mb-2 text-[13px] font-medium text-nirman-text-secondary">
              Target role (Sample dataset)
            </p>
            <RoleSelector activeRoleId="python-backend-developer" />
          </div>
          <MarketRequirementsView role={defaultRole} />
        </div>
      )}
    </div>
  );
}
