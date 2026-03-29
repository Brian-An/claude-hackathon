"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import type { ChatMessage } from "@claimpilot/shared";

interface IntakeChatProps {
  messages: ChatMessage[];
  isTyping: boolean;
  onSendMessage: (content: string) => void;
}

export default function IntakeChat({
  messages,
  isTyping,
  onSendMessage,
}: IntakeChatProps) {
  const [input, setInput] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Auto-scroll to bottom on new messages or typing state change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isTyping]);

  // Focus input on mount
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const handleSend = useCallback(() => {
    const text = input.trim();
    if (!text) return;
    onSendMessage(text);
    setInput("");
  }, [input, onSendMessage]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        handleSend();
      }
    },
    [handleSend]
  );

  const hasMessages = messages.length > 0;

  // Find the index of the first assistant message for the "ClaimPilot" label
  const firstAssistantIndex = messages.findIndex(
    (m) => m.role === "assistant"
  );

  return (
    <div className="flex flex-col h-full">
      {/* Messages area */}
      <div className="flex-1 overflow-y-auto px-5">
        <div className="max-w-[640px] mx-auto py-8">
          {/* Empty state */}
          {!hasMessages && !isTyping && (
            <div className="flex flex-col items-center justify-center h-full min-h-[60vh]">
              <h1 className="type-section-heading mb-4">ClaimPilot</h1>
              <p className="type-body text-center max-w-sm">
                Tell me a bit about yourself so I can find benefits you qualify
                for.
              </p>
            </div>
          )}

          {/* Message list */}
          {hasMessages && (
            <div className="flex flex-col gap-4">
              {messages.map((message, index) => (
                <div
                  key={message.id}
                  className={`animate-fade-in ${
                    message.role === "user"
                      ? "flex justify-end"
                      : "flex justify-start"
                  }`}
                >
                  <div
                    className={
                      message.role === "user"
                        ? "max-w-[75%] bg-fog rounded-lg py-3 px-4 text-black"
                        : "max-w-[85%]"
                    }
                  >
                    {/* ClaimPilot label above first agent message only */}
                    {message.role === "assistant" &&
                      index === firstAssistantIndex && (
                        <div className="type-overline mb-2">ClaimPilot</div>
                      )}
                    <p
                      className={
                        message.role === "user"
                          ? "text-base font-normal leading-relaxed text-black"
                          : "text-base font-normal leading-relaxed text-charcoal"
                      }
                    >
                      {message.content}
                    </p>
                  </div>
                </div>
              ))}

              {/* Typing indicator */}
              {isTyping && (
                <div className="flex justify-start">
                  <div className="pl-0">
                    <span className="inline-block w-1.5 h-1.5 rounded-full bg-black animate-pulse" />
                  </div>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>
          )}

          {/* Typing indicator when no messages yet */}
          {!hasMessages && isTyping && (
            <div className="flex flex-col items-start justify-end min-h-[60vh]">
              <span className="inline-block w-1.5 h-1.5 rounded-full bg-black animate-pulse" />
              <div ref={messagesEndRef} />
            </div>
          )}
        </div>
      </div>

      {/* Input area — pinned at bottom */}
      <div className="border-t border-mist bg-surface">
        <div className="max-w-[640px] mx-auto px-5 py-4">
          <div className="flex gap-3">
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Type a message..."
              className="flex-1 h-12 rounded-lg bg-white border border-mist px-4
                         text-base text-black placeholder:text-stone
                         focus:outline-none focus:border-active
                         transition-colors duration-150 ease"
            />
            <button
              onClick={handleSend}
              disabled={!input.trim()}
              className="h-12 px-5 rounded-lg bg-active text-white text-sm font-semibold
                         disabled:opacity-40 disabled:cursor-not-allowed
                         transition-colors duration-150 ease"
            >
              Send
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
