"use client";

export default function TypingIndicator() {
  return (
    <div className="message-row ai">
      <div className="message-avatar ai">
        <span className="material-symbols-outlined text-lg">smart_toy</span>
      </div>
      <div className="message-content-wrapper">
        <span className="message-label">ERHA AI Assistant</span>
        <div className="message-bubble ai">
          <div className="typing-indicator">
            <span className="typing-dot" />
            <span className="typing-dot" />
            <span className="typing-dot" />
          </div>
        </div>
      </div>
    </div>
  );
}
