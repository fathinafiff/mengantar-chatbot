"use client";

interface ChatMessageProps {
  role: "user" | "assistant";
  content: string;
  timestamp: number;
  isStreaming?: boolean;
}

export default function ChatMessage({
  role,
  content,
  timestamp,
  isStreaming,
}: ChatMessageProps) {
  const timeStr = new Date(timestamp).toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
  });

  if (role === "assistant") {
    return (
      <div className="message-row ai">
        <div className="message-avatar ai">
          <span className="material-symbols-outlined text-lg">smart_toy</span>
        </div>
        <div className="message-content-wrapper">
          <span className="message-label">ERHA AI Assistant</span>
          <div className="message-bubble ai">
            {content.split("\n").map((line, i) => (
              <p key={i} className={i > 0 ? "mt-2" : ""}>
                {line}
              </p>
            ))}
            {isStreaming && <span className="streaming-cursor">▊</span>}
          </div>
          <span className="message-time">
            {isStreaming ? "Typing..." : timeStr}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="message-row user">
      <div className="message-content-wrapper items-end">
        <span className="message-label">You</span>
        <div className="message-bubble user">
          {content.split("\n").map((line, i) => (
            <p key={i} className={i > 0 ? "mt-2" : ""}>
              {line}
            </p>
          ))}
        </div>
        <span className="message-time">{timeStr}</span>
      </div>
      <div className="message-avatar user">
        <span className="material-symbols-outlined text-lg">person</span>
      </div>
    </div>
  );
}
