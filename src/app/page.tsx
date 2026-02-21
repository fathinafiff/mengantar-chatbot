"use client";

import { useState, useCallback, useEffect } from "react";
import { v4 as uuidv4 } from "uuid";
import Header from "@/components/Header";
import ChatArea from "@/components/ChatArea";
import DebugPanel from "@/components/DebugPanel";
import KnowledgePanel from "@/components/KnowledgePanel";
import HistoryPanel from "@/components/HistoryPanel";
import type { ChatMessage, StreamMetadata } from "@/types/chat";

function createInitialMessage(): ChatMessage {
  return {
    role: "assistant",
    content:
      "Halo! 👋 Aku di sini untuk bantu kamu soal perawatan kulit berjerawat dan berminyak. Rasanya pasti nggak nyaman ya kalau kulit lagi bermasalah, apalagi kalau sudah coba banyak produk tapi belum nemu yang pas.\n\nCeritain dong, gimana kondisi kulitmu sekarang? Aku dengerin kok! 😊",
    timestamp: Date.now(),
  };
}

export default function Home() {
  const [sessionId, setSessionId] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputValue, setInputValue] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [streamingContent, setStreamingContent] = useState("");
  const [metadata, setMetadata] = useState<StreamMetadata | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showQuickReplies, setShowQuickReplies] = useState(true);
  const [mounted, setMounted] = useState(false);
  const [activeTab, setActiveTab] = useState<"chat" | "knowledge" | "history">(
    "chat",
  );

  // Initialize client-only values after hydration
  useEffect(() => {
    setSessionId(uuidv4());
    setMessages([createInitialMessage()]);
    setMounted(true);
  }, []);

  const handleNewSession = useCallback(() => {
    const newId = uuidv4();
    setSessionId(newId);
    setMessages([createInitialMessage()]);
    setMetadata(null);
    setStreamingContent("");
    setError(null);
    setInputValue("");
    setShowQuickReplies(true);
  }, []);

  const handleSend = useCallback(
    async (message: string) => {
      if (!message.trim() || isLoading) return;

      setError(null);
      setShowQuickReplies(false);
      setInputValue("");

      // Add user message
      const userMsg: ChatMessage = {
        role: "user",
        content: message,
        timestamp: Date.now(),
      };
      setMessages((prev) => [...prev, userMsg]);
      setIsLoading(true);
      setStreamingContent("");

      const requestId = uuidv4();

      try {
        const response = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sessionId,
            message,
            requestId,
          }),
        });

        if (!response.ok) {
          const errorData = await response.json().catch(() => null);
          throw new Error(
            errorData?.error || `Server error: ${response.status}`,
          );
        }

        if (!response.body) {
          throw new Error("No response body");
        }

        // Read SSE stream
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let accumulated = "";
        let fullContent = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          accumulated += decoder.decode(value, { stream: true });

          // Process SSE events
          const lines = accumulated.split("\n");
          accumulated = lines.pop() || ""; // Keep incomplete line

          for (const line of lines) {
            if (line.startsWith("data: ")) {
              const data = line.slice(6).trim();

              if (data === "[DONE]") {
                continue;
              }

              try {
                const parsed = JSON.parse(data);

                if (parsed.type === "content") {
                  fullContent += parsed.text;
                  setStreamingContent(fullContent);
                } else if (parsed.type === "replace") {
                  fullContent = parsed.text;
                  setStreamingContent(fullContent);
                } else if (parsed.type === "metadata") {
                  setMetadata(parsed as StreamMetadata);
                }
              } catch {
                // Ignore JSON parse errors for partial chunks
              }
            }
          }
        }

        // Finalize: move streaming content to messages
        if (fullContent) {
          const assistantMsg: ChatMessage = {
            role: "assistant",
            content: fullContent,
            timestamp: Date.now(),
          };
          setMessages((prev) => [...prev, assistantMsg]);
        }
      } catch (err: unknown) {
        console.error("Chat error:", err);
        setError(
          err instanceof Error
            ? err.message
            : "Terjadi kesalahan. Coba lagi ya!",
        );
      } finally {
        setIsLoading(false);
        setStreamingContent("");
      }
    },
    [sessionId, isLoading],
  );

  return (
    <div className="app-container">
      <Header
        sessionId={sessionId}
        onNewSession={handleNewSession}
        activeTab={activeTab}
        onTabChange={setActiveTab}
      />
      <main className="main-content">
        {activeTab === "chat" && (
          <>
            <ChatArea
              messages={messages}
              streamingContent={streamingContent}
              isLoading={isLoading}
              inputValue={inputValue}
              sessionId={sessionId}
              onInputChange={setInputValue}
              onSend={handleSend}
              onEndSession={handleNewSession}
              showQuickReplies={showQuickReplies}
              error={error}
            />
            <DebugPanel metadata={metadata} />
          </>
        )}
        {activeTab === "knowledge" && <KnowledgePanel />}
        {activeTab === "history" && <HistoryPanel />}
      </main>
    </div>
  );
}
