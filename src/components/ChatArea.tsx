"use client";

import { useRef, useEffect } from "react";
import ChatMessage from "./ChatMessage";
import TypingIndicator from "./TypingIndicator";
import QuickReplies from "./QuickReplies";
import type { ChatMessage as ChatMessageType } from "@/types/chat";

interface ChatAreaProps {
  messages: ChatMessageType[];
  streamingContent: string;
  isLoading: boolean;
  inputValue: string;
  sessionId: string;
  onInputChange: (value: string) => void;
  onSend: (message: string) => void;
  onEndSession: () => void;
  showQuickReplies: boolean;
  error: string | null;
}

export default function ChatArea({
  messages,
  streamingContent,
  isLoading,
  inputValue,
  sessionId,
  onInputChange,
  onSend,
  onEndSession,
  showQuickReplies,
  error,
}: ChatAreaProps) {
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Auto-scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streamingContent]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (inputValue.trim() && !isLoading) {
      onSend(inputValue.trim());
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e);
    }
  };

  const handleQuickReply = (text: string) => {
    onSend(text);
  };

  return (
    <section className="chat-area">
      {/* Chat Header */}
      <div className="chat-header">
        <div className="chat-header-left">
          <div className="chat-header-avatar">
            <div className="ai-avatar-md">
              <span className="material-symbols-outlined">smart_toy</span>
            </div>
            <div className="avatar-status-dot" />
          </div>
          <div>
            <h3 className="chat-header-title">
              AI Assistant{" "}
              <span className="chat-header-session">
                Session ID: #{sessionId.slice(0, 8).toUpperCase()}
              </span>
            </h3>
            <p className="chat-header-sub">Stable v1.0.0 • Consultation Mode</p>
          </div>
        </div>
        <div className="chat-header-actions">
          <button className="btn-secondary" onClick={onEndSession}>
            <span className="material-symbols-outlined text-sm">history</span>
            Reset
          </button>
          <button className="btn-danger" onClick={onEndSession}>
            End Session
          </button>
        </div>
      </div>

      {/* Messages */}
      <div className="messages-container">
        {messages.map((msg, i) => (
          <ChatMessage
            key={`${msg.timestamp}-${i}`}
            role={msg.role}
            content={msg.content}
            timestamp={msg.timestamp}
          />
        ))}

        {/* Streaming message */}
        {streamingContent && (
          <ChatMessage
            role="assistant"
            content={streamingContent}
            timestamp={Date.now()}
            isStreaming
          />
        )}

        {/* Typing indicator (before streaming starts) */}
        {isLoading && !streamingContent && <TypingIndicator />}

        {/* Error */}
        {error && (
          <div className="error-banner">
            <span className="material-symbols-outlined text-sm">warning</span>
            {error}
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Bottom: Quick Replies + Input */}
      <div className="chat-bottom">
        <QuickReplies onSelect={handleQuickReply} visible={showQuickReplies} />

        <form className="chat-input-row" onSubmit={handleSubmit}>
          <div className="chat-input-wrapper">
            <input
              ref={inputRef}
              type="text"
              className="chat-input"
              placeholder="Ketik pesanmu di sini..."
              value={inputValue}
              onChange={(e) => onInputChange(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={isLoading}
              maxLength={800}
            />
          </div>
          <button
            type="submit"
            className="send-btn"
            disabled={isLoading || !inputValue.trim()}
          >
            <span className="material-symbols-outlined">send</span>
          </button>
        </form>
      </div>
    </section>
  );
}
