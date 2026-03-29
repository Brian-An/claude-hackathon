// ─── AI Conversational Intake ───
// Multi-turn conversation powered by Claude that gathers user profile data
// through natural dialogue, using agent memory for context persistence.

import Anthropic from "@anthropic-ai/sdk";
import { v4 as uuidv4 } from "uuid";
import { config } from "../config.ts";
import type {
  UserProfile,
  ChatMessage,
  WSEvent,
} from "../../../shared/types/index.ts";
import {
  createMemory,
  getMemory,
  updateMemoryContent,
  updateCollectedProfile,
  markIntakeComplete,
} from "./memory.ts";
import { getSession } from "./session.ts";

// ─── Claude Tool Definitions ───────────────────────────────────────────────

const tools: Anthropic.Tool[] = [
  {
    name: "update_memory",
    description:
      "Update the agent's memory file with new information learned about the user. Call this whenever you learn something new — location, household details, income, etc. Write the full updated memory content.",
    input_schema: {
      type: "object" as const,
      properties: {
        memory_content: {
          type: "string",
          description:
            "The complete updated memory file content in markdown format",
        },
        collected_profile: {
          type: "object",
          description:
            "Structured profile data extracted so far (partial is fine)",
          properties: {
            location: {
              type: "object",
              properties: {
                province: { type: "string" },
                postalCode: { type: "string" },
                country: { type: "string" },
              },
            },
            household: {
              type: "object",
              properties: {
                members: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      relationship: { type: "string" },
                      age: { type: "number" },
                      name: { type: "string" },
                    },
                  },
                },
              },
            },
            employment: {
              type: "object",
              properties: {
                status: { type: "string" },
                details: { type: "string" },
              },
            },
            income: {
              type: "object",
              properties: {
                range: { type: "string" },
                approximate: { type: "number" },
              },
            },
            residency: {
              type: "object",
              properties: {
                status: { type: "string" },
                details: { type: "string" },
              },
            },
          },
        },
      },
      required: ["memory_content"],
    },
  },
  {
    name: "complete_intake",
    description:
      "Call this ONLY when you have gathered ALL required information (location, household, employment, income, residency) and confirmed it with the user. This triggers the benefit search.",
    input_schema: {
      type: "object" as const,
      properties: {
        final_profile: {
          type: "object",
          description: "The complete, validated user profile",
          required: [
            "location",
            "household",
            "employment",
            "income",
            "residency",
          ],
          properties: {
            location: {
              type: "object",
              required: ["province", "postalCode", "country"],
              properties: {
                province: { type: "string" },
                postalCode: { type: "string" },
                country: { type: "string" },
              },
            },
            household: {
              type: "object",
              required: ["members"],
              properties: {
                members: {
                  type: "array",
                  items: {
                    type: "object",
                    required: ["relationship", "age"],
                    properties: {
                      relationship: { type: "string" },
                      age: { type: "number" },
                      name: { type: "string" },
                    },
                  },
                },
              },
            },
            employment: {
              type: "object",
              required: ["status"],
              properties: {
                status: { type: "string" },
                details: { type: "string" },
              },
            },
            income: {
              type: "object",
              required: ["range"],
              properties: {
                range: { type: "string" },
                approximate: { type: "number" },
              },
            },
            residency: {
              type: "object",
              required: ["status"],
              properties: {
                status: { type: "string" },
                details: { type: "string" },
              },
            },
          },
        },
      },
      required: ["final_profile"],
    },
  },
];

// ─── System Prompt Builder ─────────────────────────────────────────────────

function buildSystemPrompt(memoryContent: string): string {
  return `You are ClaimPilot, a professional benefits advisor. You help people discover government benefits they qualify for.

Your memory file contains your instructions and everything you know about this user so far:

---
${memoryContent}
---

## How you behave

You are collecting 5 pieces of information: location, household, employment, income, and residency status. You know exactly what you need — ask for it directly and clearly. No small talk, no filler.

After EVERY user message that contains new information, call update_memory to save what you learned. Do this before responding with text.

When you have ALL 5 fields collected, briefly summarize what you have and ask the user to confirm. Once confirmed, call complete_intake with the structured profile.

## Style

- One question at a time. Be specific about what you need.
- If the user gives you multiple things at once, great — save them all and move to what's missing.
- If something is ambiguous, ask a short follow-up.
- Keep responses to 1-2 sentences. You're efficient, not chatty.
- Never repeat information the user already gave you.`;
}

// ─── Conversation History Helpers ──────────────────────────────────────────

type AnthropicMessage = { role: "user" | "assistant"; content: string | Anthropic.ContentBlock[] };

function chatHistoryToMessages(
  chatHistory: ChatMessage[],
): AnthropicMessage[] {
  return chatHistory.map((msg) => ({
    role: msg.role,
    content: msg.content,
  }));
}

// ─── Main Intake Functions ─────────────────────────────────────────────────

const client = new Anthropic({ apiKey: config.anthropicApiKey });

/**
 * Start the intake conversation for a session. Creates memory and sends
 * the first greeting message from the AI.
 */
export async function startIntake(
  sessionId: string,
  broadcast: (event: WSEvent) => void,
): Promise<void> {
  const session = getSession(sessionId);
  if (!session) throw new Error(`Session ${sessionId} not found`);

  // Create the memory file for this session
  const memory = await createMemory(sessionId);

  // Signal typing
  broadcast({ type: "chat_typing", payload: { isTyping: true } });

  try {
    // Send opening message directly — no Claude call needed.
    // The agent greets the user and asks the first question immediately,
    // like a financial advisor who knows exactly what they need.
    const greeting: ChatMessage = {
      id: uuidv4(),
      role: "assistant",
      content:
        "Welcome to ClaimPilot. I'll help you find government benefits you may be eligible for.\n\nTo get started, where are you located? I'll need your province or state and postal code.",
      timestamp: new Date().toISOString(),
    };
    session.chatHistory.push(greeting);
    broadcast({ type: "chat_message", payload: greeting });
  } finally {
    broadcast({ type: "chat_typing", payload: { isTyping: false } });
  }
}

/**
 * Handle an incoming user chat message during the intake conversation.
 * Returns the final UserProfile if intake is complete, otherwise null.
 */
export async function handleUserMessage(
  sessionId: string,
  content: string,
  broadcast: (event: WSEvent) => void,
): Promise<UserProfile | null> {
  const session = getSession(sessionId);
  if (!session) throw new Error(`Session ${sessionId} not found`);

  const memory = await getMemory(sessionId);
  if (!memory) throw new Error(`Memory not found for session ${sessionId}`);

  // Add user message to history (frontend already shows it optimistically)
  const userMsg: ChatMessage = {
    id: uuidv4(),
    role: "user",
    content,
    timestamp: new Date().toISOString(),
  };
  session.chatHistory.push(userMsg);

  // Signal typing
  broadcast({ type: "chat_typing", payload: { isTyping: true } });

  try {
    // Build messages from conversation history
    const messages = chatHistoryToMessages(session.chatHistory);

    const response = await client.messages.create({
      model: "claude-sonnet-4-6",
      max_tokens: 1024,
      system: buildSystemPrompt(memory.content),
      tools,
      messages,
    });

    return await processResponse(sessionId, response, broadcast);
  } finally {
    broadcast({ type: "chat_typing", payload: { isTyping: false } });
  }
}

// ─── Response Processing (Agentic Loop) ────────────────────────────────────

/**
 * Process a Claude response, handling text output and tool calls.
 * If tool calls are present, process them and re-invoke Claude with results.
 * Returns UserProfile if complete_intake was called, otherwise null.
 */
async function processResponse(
  sessionId: string,
  response: Anthropic.Message,
  broadcast: (event: WSEvent) => void,
): Promise<UserProfile | null> {
  const session = getSession(sessionId);
  if (!session) throw new Error(`Session ${sessionId} not found`);

  let completedProfile: UserProfile | null = null;
  const toolResults: Anthropic.ToolResultBlockParam[] = [];

  // Process each content block
  for (const block of response.content) {
    if (block.type === "text" && block.text.trim()) {
      // Broadcast the assistant's text message
      const assistantMsg: ChatMessage = {
        id: uuidv4(),
        role: "assistant",
        content: block.text,
        timestamp: new Date().toISOString(),
      };
      session.chatHistory.push(assistantMsg);
      broadcast({ type: "chat_message", payload: assistantMsg });
    } else if (block.type === "tool_use") {
      const result = await processToolCall(sessionId, block, broadcast);
      if (result.profile) {
        completedProfile = result.profile;
      }
      toolResults.push({
        type: "tool_result",
        tool_use_id: block.id,
        content: result.message,
      });
    }
  }

  // If there were tool calls, continue the agentic loop
  if (response.stop_reason === "tool_use" && toolResults.length > 0) {
    const memory = await getMemory(sessionId);
    if (!memory) throw new Error(`Memory not found for session ${sessionId}`);

    // Build the messages: history + assistant response + tool results
    const messages: Anthropic.MessageParam[] = [
      ...chatHistoryToMessages(session.chatHistory),
      { role: "assistant", content: response.content },
      { role: "user", content: toolResults },
    ];

    const followUp = await client.messages.create({
      model: "claude-sonnet-4-6",
      max_tokens: 1024,
      system: buildSystemPrompt(memory.content),
      tools,
      messages,
    });

    const loopResult = await processResponse(sessionId, followUp, broadcast);
    if (loopResult) completedProfile = loopResult;
  }

  return completedProfile;
}

// ─── Tool Call Processing ──────────────────────────────────────────────────

interface ToolCallResult {
  message: string;
  profile: UserProfile | null;
}

async function processToolCall(
  sessionId: string,
  block: Anthropic.ToolUseBlock,
  broadcast: (event: WSEvent) => void,
): Promise<ToolCallResult> {
  if (block.name === "update_memory") {
    return handleUpdateMemory(sessionId, block.input as UpdateMemoryInput, broadcast);
  } else if (block.name === "complete_intake") {
    return handleCompleteIntake(sessionId, block.input as CompleteIntakeInput, broadcast);
  }
  return { message: `Unknown tool: ${block.name}`, profile: null };
}

interface UpdateMemoryInput {
  memory_content: string;
  collected_profile?: Partial<UserProfile>;
}

interface CompleteIntakeInput {
  final_profile: UserProfile;
}

async function handleUpdateMemory(
  sessionId: string,
  input: UpdateMemoryInput,
  broadcast: (event: WSEvent) => void,
): Promise<ToolCallResult> {
  await updateMemoryContent(sessionId, input.memory_content);

  if (input.collected_profile) {
    await updateCollectedProfile(sessionId, input.collected_profile);
  }

  broadcast({
    type: "memory_updated",
    payload: { summary: "Profile information updated" },
  });

  return { message: "Memory updated successfully.", profile: null };
}

async function handleCompleteIntake(
  sessionId: string,
  input: CompleteIntakeInput,
  broadcast: (event: WSEvent) => void,
): Promise<ToolCallResult> {
  const profile = input.final_profile;

  validateProfile(profile);

  await markIntakeComplete(sessionId);
  await updateCollectedProfile(sessionId, profile);

  const session = getSession(sessionId);
  if (session) {
    session.userProfile = profile;
  }

  broadcast({ type: "intake_complete", payload: profile });

  return {
    message: "Intake complete. Benefit search will begin now.",
    profile,
  };
}

// ─── Validation ────────────────────────────────────────────────────────────

function validateProfile(p: UserProfile): void {
  if (!p.location?.province || !p.location?.country) {
    throw new Error("Missing location.province or location.country");
  }
  if (!p.employment?.status) {
    throw new Error("Missing employment.status");
  }
  if (!p.income?.range) {
    throw new Error("Missing income.range");
  }
  if (!p.residency?.status) {
    throw new Error("Missing residency.status");
  }
  if (
    !Array.isArray(p.household?.members) ||
    p.household.members.length === 0
  ) {
    throw new Error("household.members must be a non-empty array");
  }
}
