// ─── Benefit Search Agent ───
// Each agent focuses on a single BenefitCategory, using Claude + web search
// to discover government programs the user may qualify for.

import Anthropic from "@anthropic-ai/sdk";
import { v4 as uuidv4 } from "uuid";
import type {
  UserProfile,
  BenefitCategory,
  BenefitResult,
} from "../../../shared/types/index.ts";

// ── Types ──────────────────────────────────────────────────────────────────

export interface AgentCallbacks {
  /** Called when the agent discovers a benefit (streaming). */
  onBenefitDiscovered: (result: BenefitResult) => void;
  /** Called when the agent needs more info from the user. Returns the answer. */
  onQuestionNeeded: (agentId: string, category: BenefitCategory, question: string) => Promise<string>;
  /** Called on non-fatal warnings. */
  onWarning: (message: string) => void;
}

const CATEGORY_LABELS: Record<BenefitCategory, string> = {
  federal_tax_credits: "Federal Tax Credits & Deductions",
  federal_benefits: "Federal Government Benefits",
  provincial_state_benefits: "Provincial / State Benefits",
  housing_assistance: "Housing & Rental Assistance",
  education_training: "Education & Training Grants",
  health_disability: "Health & Disability Programs",
  child_family: "Child & Family Benefits",
  utility_energy: "Utility & Energy Rebates",
  emergency_crisis: "Emergency & Crisis Assistance",
  municipal_programs: "Municipal / Local Programs",
};

const AGENT_TIMEOUT_MS = 120_000; // 2 minutes per agent

// ── System prompt builder ──────────────────────────────────────────────────

function buildSystemPrompt(profile: UserProfile, category: BenefitCategory): string {
  const members = profile.household.members
    .map((m) => `${m.relationship} (age ${m.age})`)
    .join(", ");

  return `You are a government benefits expert specializing in "${CATEGORY_LABELS[category]}".

Your job is to find EVERY program the following person may qualify for in the "${CATEGORY_LABELS[category]}" category.

## User Profile
- Location: ${profile.location.province}, ${profile.location.country} (postal code: ${profile.location.postalCode})
- Employment: ${profile.employment.status}${profile.employment.details ? ` — ${profile.employment.details}` : ""}
- Income range: ${profile.income.range}${profile.income.approximate ? ` (~$${profile.income.approximate}/yr)` : ""}
- Residency status: ${profile.residency.status}${profile.residency.details ? ` — ${profile.residency.details}` : ""}
- Household members: ${members || "just self"}

## Instructions
1. Use web search to find current government programs in "${CATEGORY_LABELS[category]}" for someone in ${profile.location.province}, ${profile.location.country}.
2. For EACH program found, provide:
   - name: official program name
   - estimatedAnnualValue: estimated dollar value per year (use 0 if non-monetary)
   - confidence: "high" | "medium" | "low" — how confident you are the user qualifies
   - whyYouQualify: 1-2 sentence explanation specific to this user
   - applicationUrl: direct URL to apply (not a search URL)
   - source: URL of the official source where you found the info
   - requiredDocuments: list of documents needed to apply
   - needsMoreInfo: true if you need more info from the user to confirm eligibility
   - question: if needsMoreInfo is true, the question you need answered (otherwise null)

3. Return your findings as a JSON array wrapped in <benefits> tags:
<benefits>
[
  { "name": "...", "estimatedAnnualValue": 1200, "confidence": "high", ... }
]
</benefits>

Be thorough — it is better to include a low-confidence match than to miss a real benefit.
Do NOT invent programs. Every result must come from a real, verifiable source found via web search.
Focus on programs that are currently active (2025–2026).`;
}

// ── Parse benefits from Claude response ────────────────────────────────────

function parseBenefitsFromResponse(
  text: string,
  category: BenefitCategory,
): BenefitResult[] {
  const match = text.match(/<benefits>([\s\S]*?)<\/benefits>/);
  if (!match) return [];

  try {
    const raw = JSON.parse(match[1]) as Array<Record<string, unknown>>;
    return raw.map((item) => ({
      id: uuidv4(),
      name: String(item.name ?? "Unknown Program"),
      category,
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
    return [];
  }
}

// ── Main agent runner ──────────────────────────────────────────────────────

export async function runBenefitAgent(
  profile: UserProfile,
  category: BenefitCategory,
  callbacks: AgentCallbacks,
): Promise<BenefitResult[]> {
  const agentId = uuidv4();
  const anthropic = new Anthropic();

  const systemPrompt = buildSystemPrompt(profile, category);

  // Wrap in a timeout
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), AGENT_TIMEOUT_MS);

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
          content: `Search for all ${CATEGORY_LABELS[category]} programs available in ${profile.location.province}, ${profile.location.country} that this person may qualify for. Be thorough and check multiple sources. Return results in the specified JSON format inside <benefits> tags.`,
        },
      ],
    });

    // Extract text from content blocks
    const textBlocks = response.content
      .filter((block): block is Anthropic.TextBlock => block.type === "text")
      .map((block) => block.text);
    const fullText = textBlocks.join("\n");

    const results = parseBenefitsFromResponse(fullText, category);

    // Stream each discovered benefit back via callback
    for (const result of results) {
      callbacks.onBenefitDiscovered(result);
    }

    // Handle benefits that need more info — ask the user and update
    const finalResults: BenefitResult[] = [];
    for (const result of results) {
      if (result.needsMoreInfo && result.question) {
        try {
          const answer = await callbacks.onQuestionNeeded(
            agentId,
            category,
            result.question,
          );
          // Mark as answered; a production system would re-evaluate eligibility
          finalResults.push({
            ...result,
            needsMoreInfo: false,
            question: null,
            whyYouQualify: `${result.whyYouQualify} (User confirmed: ${answer})`,
          });
        } catch {
          // If question fails, keep result as-is
          finalResults.push(result);
        }
      } else {
        finalResults.push(result);
      }
    }

    return finalResults;
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    callbacks.onWarning(`Agent for ${category} failed: ${message}`);
    return [];
  } finally {
    clearTimeout(timeout);
  }
}
