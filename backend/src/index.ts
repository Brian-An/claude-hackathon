// ─── ClaimPilot Backend — Express + WebSocket Server ───

import express from "express";
import cors from "cors";
import { WebSocketServer, WebSocket } from "ws";
import { config, validateConfig } from "./config.ts";
import { createSession, getSession, deleteSession } from "./services/session.ts";
import { handleMessage, registerClient, unregisterClient } from "./ws/handler.ts";

validateConfig();

// ── Express ─────────────────────────────────────────────────────────────────

const app = express();
app.use(cors({ origin: config.frontendOrigin }));
app.use(express.json());

app.get("/health", (_req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

app.post("/api/session", (_req, res) => {
  const session = createSession();
  res.status(201).json({ sessionId: session.id });
});

app.listen(config.port, () => {
  console.log(`[server] HTTP listening on :${config.port}`);
});

// ── WebSocket ───────────────────────────────────────────────────────────────

const wss = new WebSocketServer({ port: config.wsPort });

wss.on("listening", () => {
  console.log(`[server] WebSocket listening on :${config.wsPort}`);
});

wss.on("connection", (ws: WebSocket, req) => {
  // Extract sessionId from query string: ws://host:port?sessionId=xxx
  const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
  const sessionId = url.searchParams.get("sessionId");

  if (!sessionId || !getSession(sessionId)) {
    ws.close(4001, "Invalid or missing sessionId");
    return;
  }

  console.log(`[ws] Client connected for session ${sessionId}`);
  registerClient(sessionId, ws);

  ws.on("message", (data) => {
    const raw = typeof data === "string" ? data : data.toString("utf-8");
    // Fire-and-forget — errors are sent back via WSEvent
    handleMessage(sessionId, raw).catch((err) => {
      console.error(`[ws] Unhandled error for session ${sessionId}:`, err);
    });
  });

  ws.on("close", () => {
    console.log(`[ws] Client disconnected for session ${sessionId}`);
    unregisterClient(sessionId);
  });

  ws.on("error", (err) => {
    console.error(`[ws] Socket error for session ${sessionId}:`, err);
    unregisterClient(sessionId);
  });
});

// ── Graceful Shutdown ───────────────────────────────────────────────────────

function shutdown() {
  console.log("[server] Shutting down...");
  wss.clients.forEach((client) => client.close(1001, "Server shutting down"));
  wss.close();
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
