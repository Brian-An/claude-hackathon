"use client";

import { useState, useEffect, useRef } from "react";
import { ArrowRight } from "lucide-react";
import type { Portfolio } from "@claimpilot/shared";
import BenefitCard, { formatCurrency } from "./BenefitCard";

interface PortfolioDashboardProps {
  portfolio: Portfolio;
  onStartApplication: (benefitId: string) => void;
}

export default function PortfolioDashboard({ portfolio, onStartApplication }: PortfolioDashboardProps) {
  const [displayValue, setDisplayValue] = useState(0);
  const [checkedDocs, setCheckedDocs] = useState<Set<string>>(new Set());
  const startTimeRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);

  // Count-up animation: 1200ms, cubic-bezier(0.16, 1, 0.3, 1)
  useEffect(() => {
    const target = portfolio.totalAnnualValue;
    const duration = 1200;

    // Attempt to approximate cubic-bezier(0.16, 1, 0.3, 1) with a custom easing
    // This curve has a fast start and long settle
    function easeOut(t: number): number {
      // Attempt an approximation of cubic-bezier(0.16, 1, 0.3, 1)
      // Using a simple power curve that gives fast-start, long-settle feel
      return 1 - Math.pow(1 - t, 4);
    }

    function tick(timestamp: number) {
      if (startTimeRef.current === null) startTimeRef.current = timestamp;
      const elapsed = timestamp - startTimeRef.current;
      const progress = Math.min(elapsed / duration, 1);
      const easedProgress = easeOut(progress);
      setDisplayValue(Math.round(easedProgress * target));

      if (progress < 1) {
        rafRef.current = requestAnimationFrame(tick);
      }
    }

    startTimeRef.current = null;
    rafRef.current = requestAnimationFrame(tick);

    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [portfolio.totalAnnualValue]);

  const toggleDoc = (doc: string) => {
    setCheckedDocs((prev) => {
      const next = new Set(prev);
      if (next.has(doc)) next.delete(doc);
      else next.add(doc);
      return next;
    });
  };

  const sortedBenefits = [...portfolio.benefits].sort(
    (a, b) => b.estimatedAnnualValue - a.estimatedAnnualValue
  );

  return (
    <div className="py-8">
      {/* Dollar Counter - Hero */}
      <div className="text-center">
        <p
          className="text-vault font-semibold leading-none"
          style={{
            fontSize: "4rem",
            letterSpacing: "-0.03em",
            fontVariantNumeric: "tabular-nums",
          }}
        >
          {formatCurrency(displayValue)}
        </p>
        <p
          className="text-stone uppercase font-semibold mt-3"
          style={{
            fontSize: "11px",
            letterSpacing: "0.08em",
            lineHeight: "1.3",
          }}
        >
          estimated annual benefits
        </p>
      </div>

      {/* Benefits List */}
      <div style={{ marginTop: "96px" }}>
        <h3
          className="text-black font-semibold"
          style={{
            fontSize: "22px",
            letterSpacing: "-0.01em",
            lineHeight: "1.3",
            marginBottom: "24px",
          }}
        >
          Your Benefits
        </h3>
        <div className="stagger-children" style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          {sortedBenefits.map((benefit, i) => (
            <BenefitCard
              key={benefit.id}
              benefit={benefit}
              index={i}
              onApply={onStartApplication}
            />
          ))}
        </div>
      </div>

      {/* Document Checklist */}
      {portfolio.documentChecklist.length > 0 && (
        <div style={{ marginTop: "96px" }}>
          <h3
            className="text-black font-semibold"
            style={{
              fontSize: "22px",
              letterSpacing: "-0.01em",
              lineHeight: "1.3",
              marginBottom: "24px",
            }}
          >
            Document Checklist
          </h3>
          <div
            className="bg-white border border-mist rounded-lg"
            style={{ padding: "16px" }}
          >
            <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              {portfolio.documentChecklist.map((item) => {
                const isChecked = checkedDocs.has(item.document);
                return (
                  <label
                    key={item.document}
                    className="flex items-start gap-3 cursor-pointer"
                  >
                    <div className="pt-0.5">
                      <div
                        className="border border-mist rounded-md flex items-center justify-center cursor-pointer"
                        style={{ width: "20px", height: "20px" }}
                        onClick={(e) => {
                          e.preventDefault();
                          toggleDoc(item.document);
                        }}
                      >
                        {isChecked && (
                          <svg
                            className="text-black"
                            width="14"
                            height="14"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth={2.5}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <path d="M20 6L9 17l-5-5" />
                          </svg>
                        )}
                      </div>
                    </div>
                    <div className="flex-1">
                      <p
                        className={`transition-all ${
                          isChecked
                            ? "line-through text-stone font-normal"
                            : "text-black font-semibold"
                        }`}
                        style={{ fontSize: "14px" }}
                      >
                        {item.document}
                      </p>
                      <p
                        className="text-stone"
                        style={{
                          fontSize: "13px",
                          fontWeight: 500,
                          letterSpacing: "0.02em",
                          lineHeight: "1.4",
                          marginTop: "2px",
                        }}
                      >
                        Needed for: {item.neededFor.join(", ")}
                      </p>
                    </div>
                  </label>
                );
              })}
            </div>
            <div className="flex justify-end" style={{ marginTop: "16px" }}>
              <p
                className="text-stone"
                style={{
                  fontSize: "13px",
                  fontWeight: 500,
                  letterSpacing: "0.02em",
                  lineHeight: "1.4",
                }}
              >
                {checkedDocs.size} of {portfolio.documentChecklist.length} gathered
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Dependency Graph */}
      {portfolio.dependencies.length > 0 && (
        <div style={{ marginTop: "96px" }}>
          <h3
            className="text-black font-semibold"
            style={{
              fontSize: "22px",
              letterSpacing: "-0.01em",
              lineHeight: "1.3",
              marginBottom: "24px",
            }}
          >
            Benefit Dependencies
          </h3>
          <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            {portfolio.dependencies.map((dep, i) => {
              const fromBenefit = portfolio.benefits.find((b) => b.id === dep.from);
              const unlocksBenefit = portfolio.benefits.find((b) => b.id === dep.unlocks);
              return (
                <div
                  key={i}
                  className="flex items-center flex-wrap"
                  style={{ gap: "8px" }}
                >
                  <span
                    className="text-stone"
                    style={{
                      fontSize: "13px",
                      fontWeight: 500,
                      letterSpacing: "0.02em",
                      lineHeight: "1.4",
                    }}
                  >
                    {fromBenefit?.name ?? dep.from}
                  </span>
                  <ArrowRight className="text-stone" size={14} />
                  <span
                    className="text-stone"
                    style={{
                      fontSize: "13px",
                      fontWeight: 500,
                      letterSpacing: "0.02em",
                      lineHeight: "1.4",
                    }}
                  >
                    {unlocksBenefit?.name ?? dep.unlocks}
                  </span>
                  <span
                    className="text-stone"
                    style={{
                      fontSize: "13px",
                      fontWeight: 500,
                      letterSpacing: "0.02em",
                      lineHeight: "1.4",
                      marginLeft: "4px",
                    }}
                  >
                    {dep.reason}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Application Sequence */}
      {portfolio.applicationSequence.length > 0 && (
        <div style={{ marginTop: "96px" }}>
          <h3
            className="text-black font-semibold"
            style={{
              fontSize: "22px",
              letterSpacing: "-0.01em",
              lineHeight: "1.3",
              marginBottom: "24px",
            }}
          >
            Recommended Application Order
          </h3>
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            {portfolio.applicationSequence.map((id, i) => {
              const benefit = portfolio.benefits.find((b) => b.id === id);
              return (
                <div
                  key={id}
                  className="flex items-center bg-white border border-mist rounded-lg"
                  style={{ padding: "16px", gap: "16px" }}
                >
                  <span
                    className="bg-active text-white font-semibold flex items-center justify-center shrink-0 rounded-lg"
                    style={{ width: "32px", height: "32px", fontSize: "14px" }}
                  >
                    {i + 1}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p
                      className="text-black font-semibold truncate"
                      style={{ fontSize: "16px" }}
                    >
                      {benefit?.name ?? id}
                    </p>
                  </div>
                  {benefit && (
                    <span
                      className="text-vault font-semibold shrink-0"
                      style={{ fontSize: "16px" }}
                    >
                      {formatCurrency(benefit.estimatedAnnualValue)}
                    </span>
                  )}
                  <button
                    onClick={() => onStartApplication(id)}
                    className="text-black font-semibold shrink-0 hover:underline cursor-pointer bg-transparent border-none"
                    style={{ fontSize: "14px", padding: 0 }}
                  >
                    Apply
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
