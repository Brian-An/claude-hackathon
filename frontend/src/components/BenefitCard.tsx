"use client";

import { useState } from "react";
import type { BenefitResult, BenefitCategory } from "@claimpilot/shared";

const CATEGORY_LABELS: Record<BenefitCategory, string> = {
  federal_tax_credits: "Federal Tax Credit",
  federal_benefits: "Federal Benefit",
  provincial_state_benefits: "Provincial Benefit",
  housing_assistance: "Housing Assistance",
  education_training: "Education & Training",
  health_disability: "Health & Disability",
  child_family: "Child & Family",
  utility_energy: "Utility & Energy",
  emergency_crisis: "Emergency & Crisis",
  municipal_programs: "Municipal Program",
};

const CONFIDENCE_LABELS: Record<string, string> = {
  high: "High confidence",
  medium: "Medium confidence",
  low: "Low confidence",
};

function formatCurrency(value: number): string {
  return new Intl.NumberFormat("en-CA", {
    style: "currency",
    currency: "CAD",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value);
}

interface BenefitCardProps {
  benefit: BenefitResult;
  index?: number;
  onApply?: (benefitId: string) => void;
}

export default function BenefitCard({ benefit, index = 0, onApply }: BenefitCardProps) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div
      className="rounded-lg border border-mist bg-surface p-6
                 hover:border-border-hover transition-colors duration-150 ease
                 cursor-pointer animate-fade-in-up"
      style={{ animationDelay: `${index * 80}ms` }}
      onClick={() => setExpanded(!expanded)}
    >
      {/* Category overline */}
      <span className="type-overline">
        {CATEGORY_LABELS[benefit.category]}
      </span>

      {/* Benefit name — 16px below overline */}
      <h3 className="mt-4 text-lg font-semibold text-black leading-snug">
        {benefit.name}
      </h3>

      {/* Dollar value — 12px below name */}
      <p className="mt-3 text-[28px] font-semibold text-vault tabular-nums leading-tight">
        {formatCurrency(benefit.estimatedAnnualValue)}/yr
      </p>

      {/* Qualification reason — 16px below value */}
      <p className="mt-4 text-sm font-normal text-charcoal leading-relaxed">
        {benefit.whyYouQualify}
      </p>

      {/* Confidence — plain text in stone */}
      <p className="mt-3 text-sm text-stone">
        {CONFIDENCE_LABELS[benefit.confidence]}
      </p>

      {/* Apply link — 16px below reason */}
      {onApply && (
        <a
          className="mt-4 inline-block text-sm font-semibold text-black
                     hover:underline cursor-pointer"
          onClick={(e) => {
            e.stopPropagation();
            onApply(benefit.id);
          }}
        >
          Apply &rarr;
        </a>
      )}

      {/* Expanded details */}
      {expanded && (
        <div className="mt-6 space-y-6 animate-fade-in">
          {/* Required Documents */}
          {benefit.requiredDocuments.length > 0 && (
            <div>
              <h4 className="type-overline mb-3">Required Documents</h4>
              <ul className="space-y-2">
                {benefit.requiredDocuments.map((doc, i) => (
                  <li key={i} className="flex items-center gap-2 text-sm text-charcoal">
                    <svg
                      className="w-4 h-4 text-stone shrink-0"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={1.5}
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                      />
                    </svg>
                    {doc}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Source link */}
          <a
            href={benefit.applicationUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="inline-flex items-center gap-1 text-sm text-stone hover:underline"
          >
            {benefit.source}
            <svg
              className="w-3.5 h-3.5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={1.5}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M7 17L17 7M17 7H7M17 7v10"
              />
            </svg>
          </a>
        </div>
      )}

      {/* Expand chevron */}
      <div className="mt-4 flex justify-center">
        <svg
          className={`w-4 h-4 text-stone transition-transform duration-200 ease ${
            expanded ? "rotate-180" : ""
          }`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={1.5}
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
        </svg>
      </div>
    </div>
  );
}

export { formatCurrency, CATEGORY_LABELS };
