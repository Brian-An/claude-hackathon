// ─── Session Manager ───

import { v4 as uuidv4 } from "uuid";
import type { UserProfile, Portfolio, BenefitCategory, ChatMessage } from "../../../shared/types/index.ts";

export interface ActiveAgent {
  id: string;
  category: BenefitCategory;
  status: "running" | "waiting_for_answer" | "complete" | "error";
  pendingQuestionId?: string;
}

export interface Session {
  id: string;
  createdAt: Date;
  userProfile: UserProfile | null;
  portfolio: Portfolio | null;
  activeAgents: Map<string, ActiveAgent>;
  activeBrowser: { benefitId: string; pid?: number } | null;
  /** Maps questionId → answer. Used for deduplication: if two agents ask the same
   *  underlying question we resolve both from a single user answer. */
  answeredQuestions: Map<string, string>;
  /** Maps questionId → list of resolve callbacks waiting for that answer. */
  pendingQuestions: Map<string, Array<(answer: string) => void>>;
  /** Chat history for the AI intake conversation. */
  chatHistory: ChatMessage[];
}

const sessions = new Map<string, Session>();

// ── CRUD ────────────────────────────────────────────────────────────────────

export function createSession(): Session {
  const session: Session = {
    id: uuidv4(),
    createdAt: new Date(),
    userProfile: null,
    portfolio: null,
    activeAgents: new Map(),
    activeBrowser: null,
    answeredQuestions: new Map(),
    pendingQuestions: new Map(),
    chatHistory: [],
  };
  sessions.set(session.id, session);
  return session;
}

export function getSession(id: string): Session | undefined {
  return sessions.get(id);
}

export function updateSession(id: string, patch: Partial<Pick<Session, "userProfile" | "portfolio" | "activeBrowser">>): Session {
  const session = sessions.get(id);
  if (!session) throw new Error(`Session ${id} not found`);
  Object.assign(session, patch);
  return session;
}

export function deleteSession(id: string): boolean {
  return sessions.delete(id);
}

// ── Agent tracking ──────────────────────────────────────────────────────────

export function registerAgent(sessionId: string, agent: ActiveAgent): void {
  const session = sessions.get(sessionId);
  if (!session) throw new Error(`Session ${sessionId} not found`);
  session.activeAgents.set(agent.id, agent);
}

export function updateAgent(sessionId: string, agentId: string, patch: Partial<ActiveAgent>): void {
  const session = sessions.get(sessionId);
  if (!session) throw new Error(`Session ${sessionId} not found`);
  const agent = session.activeAgents.get(agentId);
  if (!agent) throw new Error(`Agent ${agentId} not found in session ${sessionId}`);
  Object.assign(agent, patch);
}

// ── Question deduplication ──────────────────────────────────────────────────

/**
 * Register a question and return a promise that resolves when the user answers.
 * If the same `questionId` was already answered, resolves immediately.
 * If another agent already asked the same question, piggy-backs on the same promise.
 */
export function waitForAnswer(sessionId: string, questionId: string): Promise<string> {
  const session = sessions.get(sessionId);
  if (!session) return Promise.reject(new Error(`Session ${sessionId} not found`));

  // Already answered — return cached answer immediately.
  const cached = session.answeredQuestions.get(questionId);
  if (cached !== undefined) return Promise.resolve(cached);

  return new Promise<string>((resolve) => {
    const list = session.pendingQuestions.get(questionId) ?? [];
    list.push(resolve);
    session.pendingQuestions.set(questionId, list);
  });
}

/**
 * Resolve all callbacks waiting for the given questionId.
 */
export function resolveAnswer(sessionId: string, questionId: string, answer: string): void {
  const session = sessions.get(sessionId);
  if (!session) throw new Error(`Session ${sessionId} not found`);

  session.answeredQuestions.set(questionId, answer);
  const waiters = session.pendingQuestions.get(questionId);
  if (waiters) {
    for (const resolve of waiters) resolve(answer);
    session.pendingQuestions.delete(questionId);
  }
}
