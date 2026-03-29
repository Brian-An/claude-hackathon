"use client";

import { useState } from "react";
import { Check, Lock, CircleDot, Pause, Flag } from "lucide-react";
import type { FormFieldAction, WSCommand } from "@claimpilot/shared";

interface ApplicationViewProps {
  benefitId: string;
  benefitName: string;
  benefitValue?: string;
  screenshot: string | null;
  fields: FormFieldAction[];
  needsInput: FormFieldAction | null;
  readyForApproval: boolean;
  send: (command: WSCommand) => void;
  onCancel: () => void;
}

export default function ApplicationView({
  benefitId,
  benefitName,
  benefitValue,
  screenshot,
  fields,
  needsInput,
  readyForApproval,
  send,
  onCancel,
}: ApplicationViewProps) {
  const [inputValue, setInputValue] = useState("");
  const [showConfirm, setShowConfirm] = useState(false);

  const handleSendInput = () => {
    if (!needsInput || !inputValue.trim()) return;
    send({
      type: "fill_sensitive_field",
      payload: {
        benefitId,
        selector: needsInput.selector,
        value: inputValue.trim(),
      },
    });
    setInputValue("");
  };

  const handleApprove = () => {
    send({ type: "approve_submission", payload: { benefitId } });
    setShowConfirm(false);
  };

  const handleCancel = () => {
    send({ type: "cancel_application", payload: { benefitId } });
    onCancel();
  };

  return (
    <div className="h-full flex flex-col bg-surface">
      {/* ── Header ── */}
      <div className="px-6 pt-6 pb-6">
        <p className="type-overline mb-2">Applying for</p>
        <h2 className="type-section-heading">
          {benefitName}
          {benefitValue && (
            <span className="text-vault"> &middot; {benefitValue}</span>
          )}
        </h2>
      </div>

      {/* ── Split View ── */}
      <div className="flex-1 flex overflow-hidden border-t border-mist">
        {/* Left: Screenshot */}
        <div className="flex-1 p-4">
          <div className="h-full border border-mist rounded-lg overflow-hidden flex items-center justify-center bg-surface">
            {screenshot ? (
              <img
                src={`data:image/png;base64,${screenshot}`}
                alt="Application form"
                className="w-full h-full object-contain animate-crossfade"
              />
            ) : (
              <div className="text-center">
                <div
                  className="w-3 h-3 rounded-full bg-black mx-auto mb-4 animate-pulse"
                />
                <p className="type-label">Loading form...</p>
              </div>
            )}
          </div>
        </div>

        {/* Right: Activity + Input */}
        <div className="w-80 border-l border-mist flex flex-col">
          {/* Activity List */}
          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-1">
            {fields.length === 0 && (
              <p className="text-sm text-stone">
                Fields will appear as the agent processes the form...
              </p>
            )}
            {fields.map((field, i) => {
              const isCurrent =
                needsInput?.selector === field.selector;
              return (
                <div
                  key={field.selector + i}
                  className={`flex items-center gap-3 py-2 ${
                    field.action === "skip" ? "opacity-60" : ""
                  }`}
                >
                  <FieldIcon action={field.action} isCurrent={isCurrent} />
                  <span
                    className={`text-sm font-normal truncate ${
                      isCurrent
                        ? "text-black"
                        : field.action === "fill" || field.action === "skip"
                          ? "text-stone"
                          : field.action === "sensitive"
                            ? "text-waiting"
                            : "text-black"
                    }`}
                  >
                    {field.label}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Sensitive / Ask Input Area */}
          {needsInput && (
            <div className="pt-4">
              <div className="bg-fog border border-mist rounded-lg p-4 animate-fade-in">
                <p className="text-sm text-charcoal mb-3">
                  {needsInput.question ?? `Please provide: ${needsInput.label}`}
                </p>
                <input
                  type={needsInput.action === "sensitive" ? "password" : "text"}
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleSendInput()}
                  placeholder={needsInput.label}
                  className="w-full h-12 px-4 bg-white border border-mist rounded-lg text-sm text-black
                             placeholder:text-stone
                             focus:outline-none focus:border-active
                             transition-colors duration-150"
                />
                <button
                  onClick={handleSendInput}
                  disabled={!inputValue.trim()}
                  className="mt-3 w-full h-12 bg-active text-white text-sm font-semibold rounded-lg
                             hover:bg-charcoal disabled:opacity-40 transition-colors duration-150"
                >
                  Confirm &rarr;
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── Control Bar ── */}
      <div className="border-t border-mist px-6 py-4 flex items-center justify-center gap-3">
        <button
          onClick={handleCancel}
          className="inline-flex items-center gap-2 px-5 h-12 rounded-lg border border-active text-sm font-semibold text-black bg-white
                     hover:bg-fog transition-colors duration-150"
        >
          <Pause size={20} strokeWidth={1.5} />
          Pause
        </button>
        <button
          onClick={handleCancel}
          className="inline-flex items-center gap-2 px-5 h-12 rounded-lg border border-active text-sm font-semibold text-black bg-white
                     hover:bg-fog transition-colors duration-150"
        >
          <Flag size={20} strokeWidth={1.5} />
          Flag an error
        </button>
        {readyForApproval && (
          <button
            onClick={() => setShowConfirm(true)}
            className="inline-flex items-center gap-2 px-5 h-12 rounded-lg bg-active text-white text-sm font-semibold
                       hover:bg-charcoal transition-colors duration-150"
          >
            <Check size={20} strokeWidth={1.5} />
            Approve &rarr;
          </button>
        )}
      </div>

      {/* ── Confirmation Dialog ── */}
      {showConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 animate-fade-in">
          <div className="bg-surface border border-mist rounded-lg p-6 max-w-md mx-4 animate-fade-in-up">
            <h3 className="type-section-heading mb-2">Confirm Submission</h3>
            <p className="type-body text-charcoal mb-6">
              Are you sure you want to submit this application for{" "}
              <strong className="text-black font-semibold">{benefitName}</strong>?
              Please review the form screenshot before confirming.
            </p>
            <div className="flex gap-3 justify-end">
              <button
                onClick={() => setShowConfirm(false)}
                className="px-5 h-12 rounded-lg border border-active text-sm font-semibold text-black bg-white
                           hover:bg-fog transition-colors duration-150"
              >
                Go Back
              </button>
              <button
                onClick={handleApprove}
                className="px-5 h-12 rounded-lg bg-active text-white text-sm font-semibold
                           hover:bg-charcoal transition-colors duration-150"
              >
                Yes, Submit
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ── Field Status Icons ── */

function FieldIcon({
  action,
  isCurrent,
}: {
  action: FormFieldAction["action"];
  isCurrent: boolean;
}) {
  const size = 16;
  const stroke = 1.5;

  switch (action) {
    case "fill":
      return <Check size={size} strokeWidth={stroke} className="shrink-0 text-stone" />;
    case "sensitive":
      return <Lock size={size} strokeWidth={stroke} className="shrink-0 text-waiting" />;
    case "ask":
      return isCurrent ? (
        <span className="relative shrink-0 flex items-center justify-center w-4 h-4">
          <CircleDot size={size} strokeWidth={stroke} className="text-black" />
          <span className="absolute top-0 right-0 w-1.5 h-1.5 rounded-full bg-black animate-pulse" />
        </span>
      ) : (
        <CircleDot size={size} strokeWidth={stroke} className="shrink-0 text-black" />
      );
    case "skip":
      return (
        <span className="shrink-0 w-4 h-4 flex items-center justify-center">
          <span className="text-stone text-sm">—</span>
        </span>
      );
  }
}
