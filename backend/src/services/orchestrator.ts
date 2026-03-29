// ─── ClaimPilot Orchestrator ───
// The core AI brain that spawns parallel sub-agents to discover government
// benefits, deduplicates questions, runs chain discovery, and compiles the
// final Portfolio.

import { v4 as uuidv4 } from "uuid";
import type {
  UserProfile,
  BenefitCategory,
  BenefitResult,
  BenefitDependency,
  Portfolio,
  WSEvent,
} from "../../../shared/types/index.ts";
import { BENEFIT_CATEGORIES } from "../../../shared/types/index.ts";
import { runBenefitAgent } from "./benefit-agent.ts";
import { discoverChains } from "./chain-discovery.ts";
import { buildPortfolio } from "./portfolio-builder.ts";
import {
  registerAgent,
  updateAgent,
  waitForAnswer,
  type Session,
} from "./session.ts";

// ── Types ──────────────────────────────────────────────────────────────────

export type BroadcastFn = (event: WSEvent) => void;

// ── Question deduplication ─────────────────────────────────────────────────

/**
 * Normalizes a question string for dedup comparison.
 * Strips punctuation, lowercases, and trims whitespace so that
 * "What is your monthly rent?" and "what is your monthly rent" match.
 */
function normalizeQuestion(question: string): string {
  return question
    .toLowerCase()
    .replace(/[?!.,;:'"]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Tracks which normalized questions map to a canonical questionId so that
 * multiple agents asking the same thing only prompt the user once.
 */
class QuestionDeduplicator {
  private normalizedToId = new Map<string, string>();

  /** Returns an existing questionId if this question was already asked, or creates a new one. */
  getOrCreateId(question: string): { questionId: string; isNew: boolean } {
    const key = normalizeQuestion(question);
    const existing = this.normalizedToId.get(key);
    if (existing) {
      return { questionId: existing, isNew: false };
    }
    const questionId = uuidv4();
    this.normalizedToId.set(key, questionId);
    return { questionId, isNew: true };
  }
}

// ── Orchestrator ───────────────────────────────────────────────────────────

export async function runHunt(
  session: Session,
  profile: UserProfile,
  broadcast: BroadcastFn,
): Promise<Portfolio> {
  const dedup = new QuestionDeduplicator();

  // Notify client that the hunt is starting
  broadcast({
    type: "hunt_started",
    payload: { categories: [...BENEFIT_CATEGORIES] },
  });

  // ── Phase 1: Parallel agent execution ──────────────────────────────────

  const agentPromises = BENEFIT_CATEGORIES.map((category) => {
    const agentId = uuidv4();

    // Register agent in session for tracking
    registerAgent(session.id, {
      id: agentId,
      category,
      status: "running",
    });

    return runBenefitAgent(profile, category, {
      onBenefitDiscovered(result: BenefitResult) {
        broadcast({ type: "benefit_discovered", payload: result });
      },

      async onQuestionNeeded(
        _agentId: string,
        cat: BenefitCategory,
        question: string,
      ): Promise<string> {
        // Deduplicate: if another agent already asked the same question,
        // piggy-back on the same promise.
        const { questionId, isNew } = dedup.getOrCreateId(question);

        updateAgent(session.id, agentId, {
          status: "waiting_for_answer",
          pendingQuestionId: questionId,
        });

        // Only broadcast the question to the client if it's new
        if (isNew) {
          broadcast({
            type: "agent_question",
            payload: { agentId, category: cat, question },
          });
        }

        // Wait for the user's answer (session handles dedup resolution)
        const answer = await waitForAnswer(session.id, questionId);

        updateAgent(session.id, agentId, {
          status: "running",
          pendingQuestionId: undefined,
        });

        return answer;
      },

      onWarning(message: string) {
        console.warn(`[orchestrator][${category}] ${message}`);
        broadcast({
          type: "error",
          payload: { message, category },
        });
      },
    }).then((results) => {
      // Notify client that this category is done
      updateAgent(session.id, agentId, { status: "complete" });
      broadcast({
        type: "agent_complete",
        payload: { category, results },
      });
      return { category, results };
    });
  });

  // Run all 10 agents in parallel — allSettled so one failure doesn't kill the rest
  const settled = await Promise.allSettled(agentPromises);

  // Collect results from successful agents
  const allBenefits: BenefitResult[] = [];
  for (const outcome of settled) {
    if (outcome.status === "fulfilled") {
      allBenefits.push(...outcome.value.results);
    } else {
      console.error("[orchestrator] Agent failed:", outcome.reason);
    }
  }

  // ── Phase 2: Chain discovery ───────────────────────────────────────────

  let chainDependencies: BenefitDependency[] = [];
  try {
    const chainResult = await discoverChains(profile, allBenefits);

    if (chainResult.additionalBenefits.length > 0) {
      // Stream chain-discovered benefits to the client
      for (const benefit of chainResult.additionalBenefits) {
        broadcast({ type: "benefit_discovered", payload: benefit });
      }
      allBenefits.push(...chainResult.additionalBenefits);
    }

    chainDependencies = chainResult.dependencies;
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[orchestrator] Chain discovery failed: ${message}`);
    broadcast({
      type: "error",
      payload: { message: `Chain discovery failed: ${message}` },
    });
  }

  // ── Phase 3: Build portfolio ───────────────────────────────────────────

  const portfolio = buildPortfolio(allBenefits, chainDependencies);

  broadcast({ type: "hunt_complete", payload: portfolio });

  return portfolio;
}
