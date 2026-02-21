// ─── Pino Structured Logger ────────────────────────────────────────────

import pino from "pino";

export const logger = pino({
  level: process.env.LOG_LEVEL || "info",
  transport:
    process.env.NODE_ENV === "development"
      ? {
          target: "pino/file",
          options: { destination: 1 }, // stdout
        }
      : undefined,
  base: {
    service: "erha-sales-chatbot",
  },
});

/**
 * Log a structured chat request.
 */
export function logRequest(data: {
  sessionId: string;
  stage: string;
  intentScore: number;
  latencyMs: number;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  errorType?: string;
}) {
  if (data.errorType) {
    logger.error(data, "Chat request completed with error");
  } else {
    logger.info(data, "Chat request completed");
  }
}
