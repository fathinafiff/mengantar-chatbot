"use client";

import { useState, useEffect, useCallback } from "react";
import {
  History,
  MessageSquare,
  ChevronRight,
  ArrowLeft,
  User,
  Bot,
  Loader2,
  Zap,
  Clock,
  Eye,
  EyeOff,
} from "lucide-react";

// ─── Types ────────────────────────────────────────────────────────────

interface SessionSummary {
  id: string;
  stage: string;
  intentScore: number;
  skinProfile: string;
  turnCount: number;
  totalTokens: number;
  createdAt: string;
  lastActiveAt: string;
  messageCount: number;
}

interface MessageDetail {
  id: string;
  role: string;
  content: string;
  inputTokens: number | null;
  outputTokens: number | null;
  systemPrompt: string | null;
  developerPrompt: string | null;
  createdAt: string;
}

interface SessionDetail {
  id: string;
  stage: string;
  intentScore: number;
  skinProfile: string;
  turnCount: number;
  totalTokens: number;
  painPoints: string[];
  objections: string[];
  summary: string;
}

// ─── Stage Colors ─────────────────────────────────────────────────────

const STAGE_COLORS: Record<string, string> = {
  sapa: "#10b981", // emerald-500
  pembukaan: "#3b82f6", // blue-500
  konsultasi: "#8b5cf6", // violet-500
  testimoni: "#f59e0b", // amber-500
  promo: "#ef4444", // red-500
  closing: "#ec4899", // pink-500
  penutup: "#6b7280", // gray-500
};

// ─── Component ────────────────────────────────────────────────────────

export default function HistoryPanel() {
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedSession, setSelectedSession] = useState<string | null>(null);
  const [sessionDetail, setSessionDetail] = useState<SessionDetail | null>(
    null,
  );
  const [messages, setMessages] = useState<MessageDetail[]>([]);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [expandedPrompts, setExpandedPrompts] = useState<Set<string>>(
    new Set(),
  );

  const fetchSessions = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/sessions");
      if (res.ok) {
        const data = await res.json();
        setSessions(data.sessions);
      }
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSessions();
  }, [fetchSessions]);

  const selectSession = async (id: string) => {
    setSelectedSession(id);
    setLoadingDetail(true);
    setExpandedPrompts(new Set());
    try {
      const res = await fetch(`/api/sessions/${id}`);
      if (res.ok) {
        const data = await res.json();
        setSessionDetail(data.session);
        setMessages(data.messages);
      }
    } catch {
      // silent
    } finally {
      setLoadingDetail(false);
    }
  };

  const togglePrompt = (msgId: string) => {
    setExpandedPrompts((prev) => {
      const next = new Set(prev);
      if (next.has(msgId)) next.delete(msgId);
      else next.add(msgId);
      return next;
    });
  };

  const formatTime = (dateStr: string) => {
    const d = new Date(dateStr);
    return d.toLocaleString("id-ID", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const formatTimeFull = (dateStr: string) => {
    return new Date(dateStr).toLocaleString("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  };

  // ─── Loading ──────────────────────────────────────────────────────

  if (loading) {
    return (
      <section className="knowledge-panel">
        <div className="knowledge-empty">
          <Loader2 size={24} className="spin" />
          <p>Loading sessions...</p>
        </div>
      </section>
    );
  }

  // ─── Session Detail View ──────────────────────────────────────────

  if (selectedSession && sessionDetail) {
    return (
      <section className="knowledge-panel">
        {/* Header */}
        <div className="knowledge-header">
          <div className="knowledge-header-left">
            <button
              className="history-back-btn"
              onClick={() => {
                setSelectedSession(null);
                setSessionDetail(null);
                setMessages([]);
              }}
            >
              <ArrowLeft size={18} />
            </button>
            <div>
              <h3 className="knowledge-title">
                Session {selectedSession.slice(0, 8)}...
              </h3>
              <p className="knowledge-sub">
                <span
                  className="history-stage-dot"
                  style={{
                    background: STAGE_COLORS[sessionDetail.stage] || "#6b7280",
                  }}
                />
                {sessionDetail.stage} • intent: {sessionDetail.intentScore} •
                skin: {sessionDetail.skinProfile} • {messages.length} messages •{" "}
                {sessionDetail.totalTokens.toLocaleString()} tokens
              </p>
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="knowledge-list history-messages">
          {loadingDetail ? (
            <div className="knowledge-empty">
              <Loader2 size={24} className="spin" />
            </div>
          ) : (
            messages.map((msg) => {
              const isAssistant = msg.role === "assistant";
              const hasPrompt = msg.systemPrompt || msg.developerPrompt;
              const isExpanded = expandedPrompts.has(msg.id);
              const totalTokens =
                (msg.inputTokens || 0) + (msg.outputTokens || 0);

              return (
                <div
                  key={msg.id}
                  className={`history-msg ${isAssistant ? "assistant" : "user"}`}
                >
                  <div className="history-msg-header">
                    <div className="history-msg-role">
                      {isAssistant ? <Bot size={14} /> : <User size={14} />}
                      <span>{isAssistant ? "AI" : "User"}</span>
                      <span className="history-msg-time">
                        <Clock size={10} />
                        {formatTimeFull(msg.createdAt)}
                      </span>
                    </div>
                    <div className="history-msg-meta">
                      {isAssistant && totalTokens > 0 && (
                        <span className="history-token-badge">
                          <Zap size={10} />
                          {msg.inputTokens?.toLocaleString()} in /{" "}
                          {msg.outputTokens?.toLocaleString()} out
                        </span>
                      )}
                      {hasPrompt && (
                        <button
                          className="history-prompt-toggle"
                          onClick={() => togglePrompt(msg.id)}
                        >
                          {isExpanded ? (
                            <EyeOff size={12} />
                          ) : (
                            <Eye size={12} />
                          )}
                          {isExpanded ? "Hide" : "Prompts"}
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="history-msg-content">{msg.content}</div>

                  {isExpanded && hasPrompt && (
                    <div className="history-prompts">
                      {msg.systemPrompt && (
                        <div className="history-prompt-block">
                          <div className="history-prompt-label">
                            System Prompt
                          </div>
                          <pre className="history-prompt-text">
                            {msg.systemPrompt}
                          </pre>
                        </div>
                      )}
                      {msg.developerPrompt && (
                        <div className="history-prompt-block developer">
                          <div className="history-prompt-label">
                            Developer Prompt (Stage Context)
                          </div>
                          <pre className="history-prompt-text">
                            {msg.developerPrompt}
                          </pre>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </section>
    );
  }

  // ─── Sessions List View ───────────────────────────────────────────

  return (
    <section className="knowledge-panel">
      {/* Header */}
      <div className="knowledge-header">
        <div className="knowledge-header-left">
          <div className="knowledge-icon">
            <History size={20} />
          </div>
          <div>
            <h3 className="knowledge-title">Chat History</h3>
            <p className="knowledge-sub">
              {sessions.length} session{sessions.length !== 1 ? "s" : ""}
            </p>
          </div>
        </div>
      </div>

      <div className="knowledge-list">
        {sessions.length === 0 ? (
          <div className="kb-empty-inline">
            <MessageSquare size={18} />
            <span>No chat sessions yet</span>
          </div>
        ) : (
          sessions.map((s) => (
            <div
              key={s.id}
              className="history-session-card"
              onClick={() => selectSession(s.id)}
            >
              <div className="history-session-left">
                <div
                  className="history-stage-badge"
                  style={{
                    background: STAGE_COLORS[s.stage] || "var(--gray-500)",
                  }}
                >
                  {s.stage.slice(0, 3).toUpperCase()}
                </div>
                <div>
                  <p className="history-session-id">{s.id.slice(0, 8)}...</p>
                  <div className="knowledge-doc-meta">
                    <span className="knowledge-chunks">
                      {s.messageCount} msgs
                    </span>
                    <span className="history-token-info">
                      <Zap size={10} />
                      {s.totalTokens.toLocaleString()} tkns
                    </span>
                    <span className="knowledge-date">int: {s.intentScore}</span>
                    <span className="knowledge-date">
                      skin: {s.skinProfile}
                    </span>
                  </div>
                </div>
              </div>
              <div className="history-session-right">
                <span className="knowledge-date">
                  {formatTime(s.lastActiveAt)}
                </span>
                <ChevronRight size={16} />
              </div>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
