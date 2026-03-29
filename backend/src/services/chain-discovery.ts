// ─── Chain Discovery Service ───
// After the initial hunt completes, this service analyzes discovered benefits
// to find additional programs unlocked by combinations of existing eligibility.

import Anthropic from "@anthropic-ai/sdk";
import { v4 as uuidv4 } from "uuid";
import type {
  UserProfile,
  BenefitResult,
  BenefitDependency,
} from "../../../shared/types/index.ts";

// ── Types ──────────────────────────────────────────────────────────────────

export interface ChainDiscoveryResult {
  additionalBenefits: BenefitResult[];
  dependencies: BenefitDependency[];
}

const CHAIN_TIMEOUT_MS = 90_000; // 90 seconds

// ── System prompt ──────────────────────────────────────────────────────────

function buildChainPrompt(profile: UserProfile, benefits: BenefitResult[]): string {
  const benefitSummary = benefits
    .map(
      (b) =>
        `- ${b.name} (${b.category}, ~$${b.estimatedAnnualValue}/yr, confidence: ${b.confidence})`,
    )
    .join("\n");

  const members = profile.household.members
    .map((m) => `${m.relationship} (age ${m.age})`)
    .join(", ");

  return `You are a government benefits expert analyzing benefit chains and dependencies.

## User Profile
- Location: ${profile.location.province}, ${profile.location.country}
- Employment: ${profile.employment.status}
- Income range: ${profile.income.range}
- Residency: ${profile.residency.status}
- Household: ${members || "just self"}

## Already Discovered Benefits
${benefitSummary}

## Instructions
Analyze whether any combination of the above discovered benefits unlocks eligibility for ADDITIONAL programs that were not already found. Common patterns include:

1. Receiving one benefit (e.g., GST/HST credit) automatically qualifying someone for another (e.g., Ontario Trillium Benefit)
2. Being enrolled in a provincial drug plan unlocking supplementary coverage
3. Having children enrolled in a child benefit triggering eligibility for education savings grants
4. Low-income status confirmed by one program making someone eligible for municipal programs

For each NEW benefit found, provide it in the same JSON format. Also list all dependency relationships.

Return your findings in these tags:

<chain_benefits>
[
  {
    "name": "...",
    "category": "...",
    "estimatedAnnualValue": 0,
    "confidence": "high" | "medium" | "low",
    "whyYouQualify": "...",
    "applicationUrl": "...",
    "source": "...",
    "requiredDocuments": [],
    "needsMoreInfo": false,
    "question": null,
    "unlockedBy": "Name of the benefit that unlocks this one",
    "chainReason": "Why the existing benefit unlocks this one"
  }
]
</chain_benefits>

<dependencies>
[
  {
    "from": "Name of the prerequisite benefit",
    "unlocks": "Name of the newly unlocked benefit",
    "reason": "Explanation of the dependency"
  }
]
</dependencies>

If no chain discoveries exist, return empty arrays in both tags.
Do NOT invent programs. Only include real, verifiable programs found via web search.`;
}

// ── Parse chain response ───────────────────────────────────────────────────

function parseChainResponse(text: string): ChainDiscoveryResult {
  const benefitsMatch = text.match(/<chain_benefits>([\s\S]*?)<\/chain_benefits>/);
  const depsMatch = text.match(/<dependencies>([\s\S]*?)<\/dependencies>/);

  let additionalBenefits: BenefitResult[] = [];
  let dependencies: BenefitDependency[] = [];

  if (benefitsMatch) {
    try {
      const raw = JSON.parse(benefitsMatch[1]) as Array<Record<string, unknown>>;
      additionalBenefits = raw.map((item) => ({
        id: uuidv4(),
        name: String(item.name ?? "Unknown Program"),
        category: String(item.category ?? "federal_benefits") as BenefitResult["category"],
        estimatedAnnualValue: Number(item.estimatedAnnualValue ?? 0),
        confidence: (["high", "medium", "low"].includes(String(item.confidence))
          ? String(item.confidence)
          : "low") as BenefitResult["confidence"],
        whyYouQualify: String(item.whyYouQualify ?? ""),
        applicationUrl: String(item.applicationUrl ?? ""),
        source: String(item.source ?? ""),
        requiredDocuments: Array.isArray(item.requiredDocuments)
          ? item.requiredDocuments.map(String)
          : [],
        needsMoreInfo: Boolean(item.needsMoreInfo),
        question: item.question ? String(item.question) : null,
      }));
    } catch {
      // Parse failure — return empty
    }
  }

  if (depsMatch) {
    try {
      const raw = JSON.parse(depsMatch[1]) as Array<Record<string, unknown>>;
      dependencies = raw.map((item) => ({
        from: String(item.from ?? ""),
        unlocks: String(item.unlocks ?? ""),
        reason: String(item.reason ?? ""),
      }));
    } catch {
      // Parse failure — return empty
    }
  }

  return { additionalBenefits, dependencies };
}

// ── Main entry point ───────────────────────────────────────────────────────

export async function discoverChains(
  profile: UserProfile,
  existingBenefits: BenefitResult[],
): Promise<ChainDiscoveryResult> {
  // No point running chain discovery with fewer than 2 benefits
  if (existingBenefits.length < 2) {
    return { additionalBenefits: [], dependencies: [] };
  }

  const anthropic = new Anthropic();
  const systemPrompt = buildChainPrompt(profile, existingBenefits);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), CHAIN_TIMEOUT_MS);

  try {
    const response = await anthropic.messages.create({
      model: "claude-sonnet-4-20250514",
      max_tokens: 4096,
      system: systemPrompt,
      tools: [
        {
          type: "web_search_20260209",
          name: "web_search",
        } satisfies Anthropic.Messages.WebSearchTool20260209,
      ],
      messages: [
        {
          role: "user",
          content:
            "Analyze the discovered benefits above and search for any additional programs that are unlocked by having one or more of these benefits. Focus on real dependency chains in Canadian/provincial benefit systems. Return results in the specified format.",
        },
      ],
    });

    const textBlocks = response.content
      .filter((block): block is Anthropic.TextBlock => block.type === "text")
      .map((block) => block.text);
    const fullText = textBlocks.join("\n");

    const result = parseChainResponse(fullText);

    // Deduplicate: remove any "new" benefits that were already discovered
    const existingNames = new Set(existingBenefits.map((b) => b.name.toLowerCase()));
    result.additionalBenefits = result.additionalBenefits.filter(
      (b) => !existingNames.has(b.name.toLowerCase()),
    );

    return result;
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[chain-discovery] Failed: ${message}`);
    return { additionalBenefits: [], dependencies: [] };
  } finally {
    clearTimeout(timeout);
  }
}
