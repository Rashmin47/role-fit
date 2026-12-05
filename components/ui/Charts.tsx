"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

interface ScoreRingProps {
  score: number;
  size?: number;
  strokeWidth?: number;
  label?: string;
  tone?: "accent" | "success" | "warning" | "danger";
  className?: string;
}

const TONE_STROKE: Record<NonNullable<ScoreRingProps["tone"]>, string> = {
  accent: "stroke-nirman-accent",
  success: "stroke-nirman-success",
  warning: "stroke-nirman-warning",
  danger: "stroke-nirman-danger",
};

export function ScoreRing({
  score,
  size = 104,
  strokeWidth = 8,
  label = "Match",
  tone = "accent",
  className,
}: ScoreRingProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div
      className={cn("relative inline-flex items-center justify-center", className)}
      style={{ width: size, height: size }}
      role="img"
      aria-label={`${label}: ${clamped} out of 100`}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          className="stroke-nirman-borderSubtle"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className={cn("transition-[stroke-dashoffset] duration-500 ease-out", TONE_STROKE[tone])}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="tabular-nums text-2xl font-semibold leading-none text-nirman-dark">
          {clamped}
        </span>
        <span className="mt-1 text-[11px] font-medium uppercase tracking-wider text-nirman-text-muted">
          {label}
        </span>
      </div>
    </div>
  );
}

interface SegmentItem {
  label: string;
  count: number;
  colorClass: string;
  dotClass: string;
}

export function SegmentedDistributionBar({
  segments,
  emptyLabel = "No items evaluated yet",
  className,
}: {
  segments: SegmentItem[];
  emptyLabel?: string;
  className?: string;
}) {
  const total = segments.reduce((sum, s) => sum + s.count, 0);

  if (total === 0) {
    return (
      <div className={cn("space-y-2", className)}>
        <div className="h-2 w-full rounded-full bg-nirman-inset" />
        <p className="text-xs text-nirman-text-muted">{emptyLabel}</p>
      </div>
    );
  }

  return (
    <div className={cn("space-y-2.5", className)}>
      <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-nirman-inset">
        {segments.map((seg) =>
          seg.count > 0 ? (
            <div
              key={seg.label}
              className={cn("h-full transition-all duration-300", seg.colorClass)}
              style={{ width: `${(seg.count / total) * 100}%` }}
              title={`${seg.label}: ${seg.count}`}
            />
          ) : null
        )}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-nirman-text-secondary">
        {segments.map((seg) => (
          <span key={seg.label} className="inline-flex items-center gap-1.5">
            <span className={cn("h-2 w-2 rounded-full", seg.dotClass)} />
            <span>{seg.label}</span>
            <span className="tabular-nums font-medium text-nirman-dark">
              {seg.count}
            </span>
          </span>
        ))}
      </div>
    </div>
  );
}

export function SkillGapBar({
  matched,
  partial,
  missing,
  className,
}: {
  matched: number;
  partial: number;
  missing: number;
  className?: string;
}) {
  return (
    <SegmentedDistributionBar
      className={className}
      emptyLabel="No skill requirements evaluated"
      segments={[
        {
          label: "Matched",
          count: matched,
          colorClass: "bg-nirman-success",
          dotClass: "bg-nirman-success",
        },
        {
          label: "Partial",
          count: partial,
          colorClass: "bg-nirman-warning",
          dotClass: "bg-nirman-warning",
        },
        {
          label: "Missing",
          count: missing,
          colorClass: "bg-nirman-danger",
          dotClass: "bg-nirman-danger",
        },
      ]}
    />
  );
}

export function ScoreHistogram({
  scores,
  className,
}: {
  scores: number[];
  className?: string;
}) {
  const buckets = [
    { label: "<50", count: scores.filter((s) => s < 50).length, color: "bg-nirman-danger/75" },
    { label: "50–69", count: scores.filter((s) => s >= 50 && s < 70).length, color: "bg-nirman-warning/80" },
    { label: "70–84", count: scores.filter((s) => s >= 70 && s < 85).length, color: "bg-nirman-accent/80" },
    { label: "85+", count: scores.filter((s) => s >= 85).length, color: "bg-nirman-success" },
  ];
  const max = Math.max(1, ...buckets.map((b) => b.count));

  return (
    <div className={cn("space-y-1.5", className)}>
      <div className="flex h-14 items-end gap-2">
        {buckets.map((b) => {
          const heightPct = b.count === 0 ? 8 : Math.max(18, Math.round((b.count / max) * 100));
          return (
            <div key={b.label} className="flex flex-1 flex-col items-center justify-end gap-1 h-full">
              <span className="text-[11px] tabular-nums text-nirman-text-muted leading-none">
                {b.count}
              </span>
              <div
                className={cn("w-full rounded-t-[3px] transition-all duration-300", b.count === 0 ? "bg-nirman-borderSubtle" : b.color)}
                style={{ height: `${heightPct}%` }}
                title={`${b.label}: ${b.count} candidates`}
              />
            </div>
          );
        })}
      </div>
      <div className="flex items-center gap-2 border-t border-nirman-border pt-1">
        {buckets.map((b) => (
          <span key={b.label} className="flex-1 text-center text-[11px] tabular-nums text-nirman-text-muted">
            {b.label}
          </span>
        ))}
      </div>
    </div>
  );
}
