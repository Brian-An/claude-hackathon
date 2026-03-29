// ─── Agent Memory Service (Supabase-backed) ───

import type { AgentMemory, UserProfile } from "../../../shared/types/index.ts";
import { supabase } from "./supabase.ts";

const INITIAL_MEMORY_CONTENT = `# ClaimPilot Agent Memory

## Collection Instructions
Gather the following through natural conversation. Be warm but efficient — like a financial advisor, not a government form.
- Location (province/state, postal code)
- Household composition (who lives with them, ages, relationships)
- Employment status and details
- Approximate annual household income
- Citizenship or residency status

## Conversation Guidelines
- Ask one thing at a time
- Infer what you can from context (e.g., if they mention kids, note ages)
- If they volunteer extra info (rent amount, disability status, recent job loss), capture it immediately
- Don't ask for information they've already provided
- When all required fields are collected, confirm the profile summary and tell the user you're starting the benefit search

## Collected Profile
(empty — update this section as information is gathered)

## Additional Context
(write freeform notes here — things relevant to benefit eligibility that don't fit the structured profile)
`;

// ─── Helpers ──────────────────────────────────────────────────────────────

function rowToMemory(row: {
  session_id: string;
  content: string;
  collected_profile: Record<string, unknown>;
  is_intake_complete: boolean;
  updated_at: string;
}): AgentMemory {
  return {
    sessionId: row.session_id,
    content: row.content,
    collectedProfile: row.collected_profile as Partial<UserProfile>,
    isIntakeComplete: row.is_intake_complete,
    updatedAt: row.updated_at,
  };
}

// ─── CRUD ─────────────────────────────────────────────────────────────────

export async function createMemory(sessionId: string): Promise<AgentMemory> {
  const now = new Date().toISOString();

  const { data, error } = await supabase
    .from("agent_memory")
    .upsert({
      session_id: sessionId,
      content: INITIAL_MEMORY_CONTENT,
      collected_profile: {},
      is_intake_complete: false,
      updated_at: now,
    })
    .select()
    .single();

  if (error) throw new Error(`Failed to create memory: ${error.message}`);
  return rowToMemory(data);
}

export async function getMemory(sessionId: string): Promise<AgentMemory | null> {
  const { data, error } = await supabase
    .from("agent_memory")
    .select("*")
    .eq("session_id", sessionId)
    .single();

  if (error) {
    if (error.code === "PGRST116") return null; // not found
    throw new Error(`Failed to get memory: ${error.message}`);
  }
  return rowToMemory(data);
}

export async function updateMemoryContent(
  sessionId: string,
  content: string,
): Promise<AgentMemory> {
  const { data, error } = await supabase
    .from("agent_memory")
    .update({ content, updated_at: new Date().toISOString() })
    .eq("session_id", sessionId)
    .select()
    .single();

  if (error) throw new Error(`Failed to update memory content: ${error.message}`);
  return rowToMemory(data);
}

export async function updateCollectedProfile(
  sessionId: string,
  profile: Partial<UserProfile>,
): Promise<AgentMemory> {
  // Merge with existing profile
  const existing = await getMemory(sessionId);
  if (!existing) throw new Error(`Memory not found for session ${sessionId}`);

  const merged = { ...existing.collectedProfile, ...profile };

  const { data, error } = await supabase
    .from("agent_memory")
    .update({
      collected_profile: merged,
      updated_at: new Date().toISOString(),
    })
    .eq("session_id", sessionId)
    .select()
    .single();

  if (error) throw new Error(`Failed to update profile: ${error.message}`);
  return rowToMemory(data);
}

export async function markIntakeComplete(sessionId: string): Promise<AgentMemory> {
  const { data, error } = await supabase
    .from("agent_memory")
    .update({
      is_intake_complete: true,
      updated_at: new Date().toISOString(),
    })
    .eq("session_id", sessionId)
    .select()
    .single();

  if (error) throw new Error(`Failed to mark intake complete: ${error.message}`);
  return rowToMemory(data);
}
