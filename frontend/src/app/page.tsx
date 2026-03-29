"use client";

import { useState, useEffect, useCallback } from "react";
import type {
  BenefitResult,
  BenefitCategory,
  ChatMessage,
  Portfolio,
  FormFieldAction,
  WSEvent,
} from "@claimpilot/shared";
import { useWebSocket } from "@/hooks/useWebSocket";
import IntakeChat from "@/components/IntakeChat";
import BenefitCard from "@/components/BenefitCard";
import PortfolioDashboard from "@/components/PortfolioDashboard";
import ApplicationView from "@/components/ApplicationView";

type Phase = "intake" | "hunt" | "portfolio" | "application";

interface ApplicationState {
  benefitId: string;
  benefitName: string;
  screenshot: string | null;
  fields: FormFieldAction[];
  needsInput: FormFieldAction | null;
  readyForApproval: boolean;
}

const PHASES: Phase[] = ["intake", "hunt", "portfolio", "application"];

export default function Home() {
  const { status, lastEvent, send } = useWebSocket();
  const [phase, setPhase] = useState<Phase>("intake");
  const [discoveredBenefits, setDiscoveredBenefits] = useState<BenefitResult[]>([]);
  const [activeCategories, setActiveCategories] = useState<BenefitCategory[]>([]);
  const [completedCategories, setCompletedCategories] = useState<Set<BenefitCategory>>(new Set());
  const [portfolio, setPortfolio] = useState<Portfolio | null>(null);
  const [appState, setAppState] = useState<ApplicationState | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [isAgentTyping, setIsAgentTyping] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  // Process WebSocket events
  useEffect(() => {
    if (!lastEvent) return;

    const event: WSEvent = lastEvent;

    switch (event.type) {
      case "chat_message":
        setChatMessages((prev) => [...prev, event.payload]);
        break;

      case "chat_typing":
        setIsAgentTyping(event.payload.isTyping);
        break;

      case "memory_updated":
        console.log("[memory_updated]", event.payload.summary);
        break;

      case "intake_complete":
        // Backend acknowledged intake
        break;

      case "hunt_started":
        setPhase("hunt");
        setActiveCategories(event.payload.categories);
        break;

      case "benefit_discovered":
        setDiscoveredBenefits((prev) => {
          if (prev.some((b) => b.id === event.payload.id)) return prev;
          return [...prev, event.payload];
        });
        break;

      case "agent_complete":
        setCompletedCategories((prev) => new Set([...prev, event.payload.category]));
        break;

      case "hunt_complete":
        setPortfolio(event.payload);
        setPhase("portfolio");
        break;

      case "form_screenshot":
        setAppState((prev) =>
          prev && prev.benefitId === event.payload.benefitId
            ? { ...prev, screenshot: event.payload.screenshot, fields: event.payload.fields }
            : prev
        );
        break;

      case "form_field_filled":
        setAppState((prev) => {
          if (!prev || prev.benefitId !== event.payload.benefitId) return prev;
          const updated = prev.fields.map((f) =>
            f.selector === event.payload.field.selector ? event.payload.field : f
          );
          // Add if not found
          if (!updated.some((f) => f.selector === event.payload.field.selector)) {
            updated.push(event.payload.field);
          }
          return { ...prev, fields: updated };
        });
        break;

      case "form_needs_input":
        setAppState((prev) =>
          prev && prev.benefitId === event.payload.benefitId
            ? { ...prev, needsInput: event.payload.field }
            : prev
        );
        break;

      case "form_ready_for_approval":
        setAppState((prev) =>
          prev && prev.benefitId === event.payload.benefitId
            ? { ...prev, readyForApproval: true, screenshot: event.payload.screenshot }
            : prev
        );
        break;

      case "error":
        setErrors((prev) => [...prev, event.payload.message]);
        break;
    }
  }, [lastEvent]);

  // Automatically start intake conversation when connected
  useEffect(() => {
    if (status === "connected" && phase === "intake" && chatMessages.length === 0) {
      send({ type: "start_intake", payload: {} });
    }
  }, [status, phase, chatMessages.length, send]);

  const handleSendMessage = useCallback((content: string) => {
    const userMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content,
      timestamp: new Date().toISOString(),
    };
    setChatMessages((prev) => [...prev, userMessage]);
    send({ type: "chat_message", payload: { content } });
  }, [send]);

  const handleStartApplication = useCallback(
    (benefitId: string) => {
      const benefit =
        portfolio?.benefits.find((b) => b.id === benefitId) ??
        discoveredBenefits.find((b) => b.id === benefitId);

      setAppState({
        benefitId,
        benefitName: benefit?.name ?? benefitId,
        screenshot: null,
        fields: [],
        needsInput: null,
        readyForApproval: false,
      });
      setPhase("application");
      send({ type: "start_application", payload: { benefitId } });
    },
    [portfolio, discoveredBenefits, send]
  );

  const handleCancelApplication = useCallback(() => {
    setAppState(null);
    setPhase("portfolio");
  }, []);

  const runningTotal = discoveredBenefits.reduce(
    (sum, b) => sum + b.estimatedAnnualValue,
    0
  );

  // Dismiss errors
  const dismissError = (index: number) => {
    setErrors((prev) => prev.filter((_, i) => i !== index));
  };

  const phaseIndex = PHASES.indexOf(phase);

  return (
    <div className="min-h-screen flex flex-col">
      {/* Nav */}
      <header className="py-6 flex items-center justify-between">
        <span className="text-[18px] font-semibold text-black">ClaimPilot</span>

        <div className="flex items-center gap-4">
          {/* Connection indicator — tiny dot, no label */}
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              status === "connected" ? "bg-active" : "bg-disabled"
            }`}
          />

          {/* Phase indicator — one dot per phase */}
          <div className="hidden sm:flex items-center gap-2">
            {PHASES.map((_, i) => (
              <span
                key={i}
                className={`w-1.5 h-1.5 rounded-full transition-colors duration-300 ${
                  i === phaseIndex ? "bg-active" : "bg-disabled"
                }`}
              />
            ))}
          </div>
        </div>
      </header>

      {/* Error toasts */}
      {errors.length > 0 && (
        <div className="space-y-2 mb-4">
          {errors.map((err, i) => (
            <div
              key={i}
              className="flex items-center justify-between p-3 rounded-lg bg-fog border border-mist animate-fade-in-up"
            >
              <span className="text-charcoal text-sm">{err}</span>
              <button
                onClick={() => dismissError(i)}
                className="ml-3 text-stone hover:text-black transition-colors duration-150"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 pb-12">
        {/* Phase 1: Intake */}
        {phase === "intake" && (
          <IntakeChat
            messages={chatMessages}
            isTyping={isAgentTyping}
            onSendMessage={handleSendMessage}
          />
        )}

        {/* Phase 2: Hunt */}
        {phase === "hunt" && (
          <div className="py-24">
            {/* Hunt Header */}
            <div className="text-center mb-6 animate-fade-in">
              <h2 className="type-page-heading">
                Discovering Your Benefits
              </h2>
              <p className="type-body mt-3">
                Scanning {activeCategories.length} categories for programs you qualify for
              </p>
            </div>

            {/* Running total */}
            {discoveredBenefits.length > 0 && (
              <div className="text-center mb-24 animate-count-up">
                <p className="type-dollar">
                  ${runningTotal.toLocaleString()}
                </p>
                <p className="type-overline mt-2">estimated annual benefits</p>
              </div>
            )}

            {/* Category progress — Agent Status Cards */}
            <div className="grid gap-4 sm:grid-cols-2 mb-24 max-w-2xl mx-auto">
              {activeCategories.map((cat) => {
                const done = completedCategories.has(cat);
                const found = discoveredBenefits.filter((b) => b.category === cat);
                const label = cat
                  .replace(/_/g, " ")
                  .replace(/\b\w/g, (c) => c.toUpperCase());

                let statusText: string;
                let dotClass: string;

                if (done && found.length > 0) {
                  const total = found.reduce((s, b) => s + b.estimatedAnnualValue, 0);
                  statusText = `$${total.toLocaleString()} across ${found.length} program${found.length > 1 ? "s" : ""}`;
                  dotClass = "bg-vault";
                } else if (done) {
                  statusText = "No programs found";
                  dotClass = "bg-stone";
                } else {
                  statusText = "Searching...";
                  dotClass = "bg-black animate-pulse";
                }

                return (
                  <div
                    key={cat}
                    className="relative p-4 bg-white border border-mist rounded-lg animate-fade-in-up"
                  >
                    <span
                      className={`absolute top-4 right-4 w-1.5 h-1.5 rounded-full ${dotClass}`}
                    />
                    <p className="type-overline">{label}</p>
                    <p className="type-label mt-1">{statusText}</p>
                  </div>
                );
              })}
            </div>

            {/* Benefit cards stream */}
            <div className="space-y-4 max-w-2xl mx-auto">
              {discoveredBenefits.map((benefit, i) => (
                <BenefitCard key={benefit.id} benefit={benefit} index={i} />
              ))}
            </div>

            {/* Empty state */}
            {discoveredBenefits.length === 0 && activeCategories.length === 0 && (
              <div className="text-center py-24 animate-fade-in">
                <span className="inline-block w-1.5 h-1.5 rounded-full bg-black animate-pulse" />
                <p className="type-label mt-4">Searching...</p>
              </div>
            )}
          </div>
        )}

        {/* Phase 3: Portfolio */}
        {phase === "portfolio" && portfolio && (
          <PortfolioDashboard
            portfolio={portfolio}
            onStartApplication={handleStartApplication}
          />
        )}

        {/* Phase 4: Application */}
        {phase === "application" && appState && (
          <ApplicationView
            benefitId={appState.benefitId}
            benefitName={appState.benefitName}
            screenshot={appState.screenshot}
            fields={appState.fields}
            needsInput={appState.needsInput}
            readyForApproval={appState.readyForApproval}
            send={send}
            onCancel={handleCancelApplication}
          />
        )}
      </main>
    </div>
  );
}
