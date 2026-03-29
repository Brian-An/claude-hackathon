// ─── WebSocket Message Handler ───

import type { WebSocket } from "ws";
import type { WSCommand, WSEvent } from "../../../shared/types/index.ts";
import {
  getSession,
  updateSession,
  resolveAnswer,
} from "../services/session.ts";
import { startIntake, handleUserMessage } from "../services/intake.ts";

/** Map of sessionId → connected WebSocket client. */
const clientsBySession = new Map<string, WebSocket>();

// ── Public API ──────────────────────────────────────────────────────────────

export function registerClient(sessionId: string, ws: WebSocket): void {
  clientsBySession.set(sessionId, ws);
}

export function unregisterClient(sessionId: string): void {
  clientsBySession.delete(sessionId);
}

export function sendEvent(sessionId: string, event: WSEvent): void {
  const ws = clientsBySession.get(sessionId);
  if (!ws || ws.readyState !== ws.OPEN) return;
  ws.send(JSON.stringify(event));
}

// ── Message Routing ─────────────────────────────────────────────────────────

export async function handleMessage(sessionId: string, raw: string): Promise<void> {
  let command: WSCommand;
  try {
    command = JSON.parse(raw) as WSCommand;
  } catch {
    sendEvent(sessionId, { type: "error", payload: { message: "Invalid JSON" } });
    return;
  }

  if (!command.type) {
    sendEvent(sessionId, { type: "error", payload: { message: "Missing command type" } });
    return;
  }

  try {
    switch (command.type) {
      case "chat_message":
        await handleUserMessage(
          sessionId,
          command.payload.content,
          (event: WSEvent) => sendEvent(sessionId, event),
        );
        break;
      case "start_intake":
        await startIntake(
          sessionId,
          (event: WSEvent) => sendEvent(sessionId, event),
        );
        break;
      case "answer_question":
        handleAnswerQuestion(sessionId, command.payload);
        break;
      case "start_application":
        handleStartApplication(sessionId, command.payload);
        break;
      case "fill_sensitive_field":
        handleFillSensitiveField(sessionId, command.payload);
        break;
      case "approve_submission":
        handleApproveSubmission(sessionId, command.payload);
        break;
      case "cancel_application":
        handleCancelApplication(sessionId, command.payload);
        break;
      default:
        sendEvent(sessionId, {
          type: "error",
          payload: { message: `Unknown command type: ${(command as { type: string }).type}` },
        });
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : "Internal error";
    console.error(`[ws:handler] Error processing ${command.type}:`, err);
    sendEvent(sessionId, { type: "error", payload: { message } });
  }
}

// ── Command Handlers ────────────────────────────────────────────────────────

function handleAnswerQuestion(
  sessionId: string,
  payload: { questionId: string; answer: string },
): void {
  const session = getSession(sessionId);
  if (!session) {
    sendEvent(sessionId, { type: "error", payload: { message: "Session not found" } });
    return;
  }

  resolveAnswer(sessionId, payload.questionId, payload.answer);
}

function handleStartApplication(
  sessionId: string,
  payload: { benefitId: string },
): void {
  const session = getSession(sessionId);
  if (!session) {
    sendEvent(sessionId, { type: "error", payload: { message: "Session not found" } });
    return;
  }

  updateSession(sessionId, { activeBrowser: { benefitId: payload.benefitId } });

  // TODO: launch Playwright form-filler
  // import { launchFormFiller } from "../services/form-filler.ts";
  // launchFormFiller(sessionId, payload.benefitId);
}

function handleFillSensitiveField(
  sessionId: string,
  payload: { benefitId: string; selector: string; value: string },
): void {
  const session = getSession(sessionId);
  if (!session || session.activeBrowser?.benefitId !== payload.benefitId) {
    sendEvent(sessionId, {
      type: "error",
      payload: { message: "No active browser session for this benefit" },
    });
    return;
  }

  // TODO: pass value directly to the running Playwright page
  // import { fillSensitiveField } from "../services/form-filler.ts";
  // fillSensitiveField(sessionId, payload.selector, payload.value);
}

function handleApproveSubmission(
  sessionId: string,
  payload: { benefitId: string },
): void {
  const session = getSession(sessionId);
  if (!session || session.activeBrowser?.benefitId !== payload.benefitId) {
    sendEvent(sessionId, {
      type: "error",
      payload: { message: "No active browser session for this benefit" },
    });
    return;
  }

  // TODO: signal the form-filler to click submit
  // import { approveSubmission } from "../services/form-filler.ts";
  // approveSubmission(sessionId);
}

function handleCancelApplication(
  sessionId: string,
  payload: { benefitId: string },
): void {
  const session = getSession(sessionId);
  if (!session) {
    sendEvent(sessionId, { type: "error", payload: { message: "Session not found" } });
    return;
  }

  // TODO: kill the browser process
  // import { killBrowser } from "../services/form-filler.ts";
  // killBrowser(sessionId);

  updateSession(sessionId, { activeBrowser: null });
}
