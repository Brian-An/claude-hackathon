// ─── Portfolio Builder ───
// Compiles all discovered BenefitResults into a prioritized Portfolio
// with dependency graph, optimal application order, and deduplicated documents.

import type {
  BenefitResult,
  BenefitDependency,
  Portfolio,
  DocumentRequirement,
} from "../../../shared/types/index.ts";

// ── Helpers ────────────────────────────────────────────────────────────────

/** Score a benefit for application ordering: higher = apply first. */
function applicationPriority(benefit: BenefitResult): number {
  const confidenceWeight =
    benefit.confidence === "high" ? 3 : benefit.confidence === "medium" ? 2 : 1;
  // Prioritize by (value * confidence), with a bonus for high confidence
  // so near-certain small benefits don't get buried.
  return benefit.estimatedAnnualValue * confidenceWeight + confidenceWeight * 100;
}

/**
 * Topological sort that respects dependency ordering.
 * Benefits that unlock others should be applied first.
 */
function topoSortBenefits(
  benefits: BenefitResult[],
  dependencies: BenefitDependency[],
): string[] {
  const nameToId = new Map<string, string>();
  for (const b of benefits) {
    nameToId.set(b.name.toLowerCase(), b.id);
  }

  // Build adjacency: from → [unlocks...]
  const graph = new Map<string, string[]>();
  const inDegree = new Map<string, number>();

  for (const b of benefits) {
    graph.set(b.id, []);
    inDegree.set(b.id, 0);
  }

  for (const dep of dependencies) {
    const fromId = nameToId.get(dep.from.toLowerCase());
    const toId = nameToId.get(dep.unlocks.toLowerCase());
    if (fromId && toId && fromId !== toId) {
      graph.get(fromId)!.push(toId);
      inDegree.set(toId, (inDegree.get(toId) ?? 0) + 1);
    }
  }

  // Kahn's algorithm with priority tie-breaking
  const queue: string[] = [];
  for (const [id, deg] of inDegree) {
    if (deg === 0) queue.push(id);
  }

  // Sort queue by applicationPriority (descending) so highest-value items go first
  const benefitById = new Map(benefits.map((b) => [b.id, b]));
  queue.sort((a, b) => {
    const ba = benefitById.get(a)!;
    const bb = benefitById.get(b)!;
    return applicationPriority(bb) - applicationPriority(ba);
  });

  const ordered: string[] = [];
  while (queue.length > 0) {
    const current = queue.shift()!;
    ordered.push(current);

    for (const neighbor of graph.get(current) ?? []) {
      const newDeg = (inDegree.get(neighbor) ?? 1) - 1;
      inDegree.set(neighbor, newDeg);
      if (newDeg === 0) {
        queue.push(neighbor);
        // Re-sort to maintain priority ordering
        queue.sort((a, b) => {
          const ba = benefitById.get(a)!;
          const bb = benefitById.get(b)!;
          return applicationPriority(bb) - applicationPriority(ba);
        });
      }
    }
  }

  // If there are benefits not reachable (cycle edge case), append them by priority
  const inOrdered = new Set(ordered);
  const remaining = benefits
    .filter((b) => !inOrdered.has(b.id))
    .sort((a, b) => applicationPriority(b) - applicationPriority(a))
    .map((b) => b.id);

  return [...ordered, ...remaining];
}

/**
 * Deduplicate the document checklist: group documents and track which
 * benefits need each one.
 */
function buildDocumentChecklist(benefits: BenefitResult[]): DocumentRequirement[] {
  const docMap = new Map<string, Set<string>>();

  for (const benefit of benefits) {
    for (const doc of benefit.requiredDocuments) {
      const normalized = doc.trim().toLowerCase();
      if (!normalized) continue;

      if (!docMap.has(normalized)) {
        docMap.set(normalized, new Set());
      }
      docMap.get(normalized)!.add(benefit.name);
    }
  }

  return Array.from(docMap.entries())
    .map(([doc, benefitNames]) => ({
      // Title-case the document name for display
      document: doc.charAt(0).toUpperCase() + doc.slice(1),
      neededFor: Array.from(benefitNames).sort(),
    }))
    .sort((a, b) => b.neededFor.length - a.neededFor.length); // Most-shared docs first
}

// ── Main entry point ───────────────────────────────────────────────────────

export function buildPortfolio(
  benefits: BenefitResult[],
  dependencies: BenefitDependency[],
): Portfolio {
  // Filter out benefits that still need more info and have zero confidence
  const confirmedBenefits = benefits.filter(
    (b) => !b.needsMoreInfo || b.confidence !== "low",
  );

  const totalAnnualValue = confirmedBenefits.reduce(
    (sum, b) => sum + b.estimatedAnnualValue,
    0,
  );

  const applicationSequence = topoSortBenefits(confirmedBenefits, dependencies);
  const documentChecklist = buildDocumentChecklist(confirmedBenefits);

  return {
    totalAnnualValue,
    benefits: confirmedBenefits,
    dependencies,
    applicationSequence,
    documentChecklist,
  };
}
