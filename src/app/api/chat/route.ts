import { streamText } from "ai";
import { openai } from "@ai-sdk/openai";
import { NextRequest, NextResponse } from "next/server";
import { chatRequestSchema } from "@/types/chat";
import type { ChatMessage, StreamMetadata, TokenUsage } from "@/types/chat";
import { sanitizeInput } from "@/lib/safety/sanitize";
import {
  checkViolations,
  FALLBACK_MESSAGES,
  getCorrectionPrompt,
} from "@/lib/safety/guardrails";

import { logger, logRequest } from "@/lib/obs/logger";
import {
  buildSystemPrompt,
  formatProductsForPrompt,
} from "@/lib/prompts/system";
import { buildDeveloperPrompt } from "@/lib/prompts/templates";
import {
  getOrCreateSession,
  updateSession,
  addTokenUsage,
  saveAssistantMessage,
  recordError,
  isCircuitOpen,
  resetCircuit,
} from "@/lib/store/session";
import {
  updateIntentScore,
  detectSkinProfile,
  extractPainPoints,
  extractObjections,
} from "@/lib/flow/scorer";
import { determineNextStage } from "@/lib/flow/stages";
import { db } from "@/lib/db";
import {
  retrieveRelevantChunks,
  formatChunksAsContext,
} from "@/lib/rag/retriever";

const MODEL_NAME = "gpt-4o-mini";
const MAX_OUTPUT_TOKENS = 280;
const TEMPERATURE = 0.4;
const SLIDING_WINDOW_SIZE = 6; // Keep last 6 messages (3 turns)

export async function POST(request: NextRequest) {
  const startTime = Date.now();

  try {
    // ─── Parse & Validate with Zod ─────────────────────────────────
    const body = await request.json();
    const parsed = chatRequestSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid request" },
        { status: 400 },
      );
    }

    const { sessionId, message } = parsed.data;

    // ─── Input Sanitization ────────────────────────────────────────
    const sanitized = sanitizeInput(message);
    if (!sanitized.valid) {
      return NextResponse.json({ error: sanitized.error }, { status: 400 });
    }

    // ─── Load Session ──────────────────────────────────────────────
    const session = await getOrCreateSession(sessionId);

    // ─── Circuit Breaker ───────────────────────────────────────────
    if (await isCircuitOpen(sessionId)) {
      return createSSEResponse(FALLBACK_MESSAGES.circuitOpen, session, {
        inputTokens: 0,
        outputTokens: 0,
        totalTokens: 0,
      });
    }

    // ─── Deterministic State Updates (code-controlled) ─────────────
    const userMessage = sanitized.sanitized;
    const newIntentScore = updateIntentScore(userMessage, session.intentScore);
    const newSkinProfile = detectSkinProfile(userMessage, session.skinProfile);
    const newPainPoints = extractPainPoints(userMessage, session.painPoints);
    const newObjections = extractObjections(userMessage, session.objections);

    const userMsg: ChatMessage = {
      role: "user",
      content: userMessage,
      timestamp: Date.now(),
    };

    await updateSession(sessionId, {
      intentScore: newIntentScore,
      skinProfile: newSkinProfile,
      painPoints: newPainPoints,
      objections: newObjections,
      messages: [...session.messages, userMsg],
      turnCount: session.turnCount + 1,
    });

    // Determine next stage (deterministic)
    const updatedSession = await getOrCreateSession(sessionId);
    const nextStage = determineNextStage(updatedSession);
    await updateSession(sessionId, { stage: nextStage });

    // ─── Build Prompts ─────────────────────────────────────────────
    const freshSession = await getOrCreateSession(sessionId);

    // Structured product data from products table (source of truth)
    let productsText: string | undefined;
    try {
      if (db) {
        const { products } = await import("@/lib/db/schema");
        const allProducts = await db.select().from(products);
        if (allProducts.length > 0) {
          productsText = formatProductsForPrompt(
            allProducts.map((p) => ({
              ...p,
              keyIngredients: (p.keyIngredients as string[]) ?? [],
              benefits: (p.benefits as string[]) ?? [],
              usage: (p.usage as string[]) ?? [],
            })),
          );
        }
      }
    } catch (err) {
      logger.warn({ err }, "Failed to load products from DB");
    }

    // RAG: retrieve relevant knowledge chunks (supplementary)
    let ragContext: string | undefined;
    try {
      if (db) {
        const chunks = await retrieveRelevantChunks(userMessage, 5);
        if (chunks.length > 0) {
          ragContext = formatChunksAsContext(chunks);
        }
      }
    } catch (err) {
      logger.warn({ err }, "RAG retrieval failed");
    }

    const systemPrompt = buildSystemPrompt(productsText, ragContext);
    const developerPrompt = buildDeveloperPrompt(freshSession);

    // Sliding window: keep only last N messages to reduce token usage
    const allMessages = freshSession.messages;
    let messagesForModel: { role: "user" | "assistant"; content: string }[];

    if (allMessages.length > SLIDING_WINDOW_SIZE) {
      // Summarize older messages into context
      const olderMessages = allMessages.slice(0, -SLIDING_WINDOW_SIZE);
      const recentMessages = allMessages.slice(-SLIDING_WINDOW_SIZE);

      const summaryText = olderMessages
        .map((m) => `${m.role === "user" ? "User" : "AI"}: ${m.content}`)
        .join(" | ");

      // Update session summary for developer prompt context
      await updateSession(sessionId, {
        summary: `Ringkasan percakapan sebelumnya: ${summaryText}`,
      });

      // Inject summary as first message + recent window
      messagesForModel = [
        {
          role: "user" as const,
          content: `[Konteks sebelumnya: ${summaryText}]`,
        },
        ...recentMessages.map((m) => ({
          role: m.role as "user" | "assistant",
          content: m.content,
        })),
      ];
    } else {
      messagesForModel = allMessages.map((m) => ({
        role: m.role as "user" | "assistant",
        content: m.content,
      }));
    }

    // ─── Stream with Vercel AI SDK ─────────────────────────────────
    try {
      let fullResponse = "";
      let inputTokens = 0;
      let outputTokens = 0;

      const stream = new ReadableStream({
        async start(controller) {
          try {
            const result = streamText({
              model: openai(MODEL_NAME),
              system: `${systemPrompt}\n\n---\n\n${developerPrompt}`,
              messages: messagesForModel,
              maxOutputTokens: MAX_OUTPUT_TOKENS,
              temperature: TEMPERATURE,
              maxRetries: 1,
              abortSignal: AbortSignal.timeout(10000),
            });

            // Stream text chunks
            for await (const textPart of (await result).textStream) {
              if (textPart) {
                fullResponse += textPart;
                const sseData = JSON.stringify({
                  type: "content",
                  text: textPart,
                });
                controller.enqueue(
                  new TextEncoder().encode(`data: ${sseData}\n\n`),
                );
              }
            }

            // Get usage after stream completes
            const usage = await (await result).usage;
            inputTokens = usage.inputTokens ?? 0;
            outputTokens = usage.outputTokens ?? 0;

            // ─── Guardrail Post-Processing ─────────────────────────
            const violationCheck = checkViolations(fullResponse);

            if (!violationCheck.safe) {
              try {
                const correctionPrompt = getCorrectionPrompt(
                  violationCheck.violations.map((v) => v.message),
                );

                const retryResult = await streamText({
                  model: openai(MODEL_NAME),
                  system: `${systemPrompt}\n\n---\n\n${developerPrompt}`,
                  messages: [
                    ...messagesForModel,
                    {
                      role: "assistant" as const,
                      content: fullResponse,
                    },
                    {
                      role: "user" as const,
                      content: correctionPrompt,
                    },
                  ],
                  maxOutputTokens: MAX_OUTPUT_TOKENS,
                  temperature: TEMPERATURE,
                });

                const retryText = await retryResult.text;
                const retryCheck = checkViolations(retryText);

                if (retryCheck.safe) {
                  fullResponse = retryText;
                } else {
                  fullResponse = FALLBACK_MESSAGES.violationFallback;
                }

                const sseData = JSON.stringify({
                  type: "replace",
                  text: fullResponse,
                });
                controller.enqueue(
                  new TextEncoder().encode(`data: ${sseData}\n\n`),
                );

                const retryUsage = await retryResult.usage;
                inputTokens += retryUsage.inputTokens ?? 0;
                outputTokens += retryUsage.outputTokens ?? 0;
              } catch {
                fullResponse = FALLBACK_MESSAGES.violationFallback;
                const sseData = JSON.stringify({
                  type: "replace",
                  text: FALLBACK_MESSAGES.violationFallback,
                });
                controller.enqueue(
                  new TextEncoder().encode(`data: ${sseData}\n\n`),
                );
              }
            }

            // ─── Update Session ────────────────────────────────────
            const turnUsage: TokenUsage = {
              inputTokens,
              outputTokens,
              totalTokens: inputTokens + outputTokens,
            };

            const assistantMsg: ChatMessage = {
              role: "assistant",
              content: fullResponse,
              timestamp: Date.now(),
            };

            await addTokenUsage(sessionId, turnUsage);

            // Save assistant message with prompt snapshot + token data
            await saveAssistantMessage(sessionId, fullResponse, {
              systemPrompt: systemPrompt,
              developerPrompt: developerPrompt,
              inputTokens,
              outputTokens,
            });

            const finalSession = await updateSession(sessionId, {
              summary: fullResponse.slice(0, 200),
            });

            await resetCircuit(sessionId);

            // Log request
            logRequest({
              sessionId,
              stage: finalSession.stage,
              intentScore: finalSession.intentScore,
              latencyMs: Date.now() - startTime,
              inputTokens,
              outputTokens,
              totalTokens: inputTokens + outputTokens,
            });

            // ─── Send Metadata ─────────────────────────────────────
            const metadata: StreamMetadata = {
              stage: finalSession.stage,
              stageIndex: [
                "sapa",
                "pembukaan",
                "konsultasi",
                "testimoni",
                "promo",
                "closing",
                "penutup",
              ].indexOf(finalSession.stage),
              intentScore: finalSession.intentScore,
              skinProfile: finalSession.skinProfile,
              painPoints: finalSession.painPoints,
              objections: finalSession.objections,
              lastTurnUsage: turnUsage,
              sessionUsageTotal: finalSession.sessionUsageTotal,
              turnCount: finalSession.turnCount,
              modelName: MODEL_NAME,
              flowControllerActive: true,
              guardrailsActive: true,
            };

            const metaSSE = JSON.stringify({ type: "metadata", ...metadata });
            controller.enqueue(
              new TextEncoder().encode(`data: ${metaSSE}\n\n`),
            );
            controller.enqueue(new TextEncoder().encode("data: [DONE]\n\n"));
            controller.close();
          } catch (error: unknown) {
            logger.error({ error, sessionId }, "Stream error");
            await recordError(sessionId);

            // Retry once
            try {
              const retryResult = await streamText({
                model: openai(MODEL_NAME),
                system: `${systemPrompt}\n\n---\n\n${developerPrompt}`,
                messages: messagesForModel,
                maxOutputTokens: MAX_OUTPUT_TOKENS,
                temperature: TEMPERATURE,
              });

              const retryText = await retryResult.text;
              fullResponse = retryText;

              const sseData = JSON.stringify({
                type: "content",
                text: retryText,
              });
              controller.enqueue(
                new TextEncoder().encode(`data: ${sseData}\n\n`),
              );

              const retryUsage = await retryResult.usage;
              const turnUsage: TokenUsage = {
                inputTokens: retryUsage.inputTokens ?? 0,
                outputTokens: retryUsage.outputTokens ?? 0,
                totalTokens:
                  (retryUsage.inputTokens ?? 0) +
                  (retryUsage.outputTokens ?? 0),
              };

              const assistantMsg: ChatMessage = {
                role: "assistant",
                content: retryText,
                timestamp: Date.now(),
              };

              await addTokenUsage(sessionId, turnUsage);
              const finalSession = await updateSession(sessionId, {
                messages: [...freshSession.messages, assistantMsg],
                summary: retryText.slice(0, 200),
              });

              await resetCircuit(sessionId);

              logRequest({
                sessionId,
                stage: finalSession.stage,
                intentScore: finalSession.intentScore,
                latencyMs: Date.now() - startTime,
                inputTokens: retryUsage.inputTokens ?? 0,
                outputTokens: retryUsage.outputTokens ?? 0,
                totalTokens:
                  (retryUsage.inputTokens ?? 0) +
                  (retryUsage.outputTokens ?? 0),
              });

              const metadata: StreamMetadata = {
                stage: finalSession.stage,
                stageIndex: [
                  "sapa",
                  "pembukaan",
                  "konsultasi",
                  "testimoni",
                  "promo",
                  "closing",
                  "penutup",
                ].indexOf(finalSession.stage),
                intentScore: finalSession.intentScore,
                skinProfile: finalSession.skinProfile,
                painPoints: finalSession.painPoints,
                objections: finalSession.objections,
                lastTurnUsage: turnUsage,
                sessionUsageTotal: finalSession.sessionUsageTotal,
                turnCount: finalSession.turnCount,
                modelName: MODEL_NAME,
                flowControllerActive: true,
                guardrailsActive: true,
              };

              const metaSSE = JSON.stringify({ type: "metadata", ...metadata });
              controller.enqueue(
                new TextEncoder().encode(`data: ${metaSSE}\n\n`),
              );
              controller.enqueue(new TextEncoder().encode("data: [DONE]\n\n"));
              controller.close();
            } catch {
              // Double failure - circuit breaker
              await recordError(sessionId);
              const circuitNowOpen = await isCircuitOpen(sessionId);
              const fallback = circuitNowOpen
                ? FALLBACK_MESSAGES.circuitOpen
                : FALLBACK_MESSAGES.modelError;

              logRequest({
                sessionId,
                stage: freshSession.stage,
                intentScore: freshSession.intentScore,
                latencyMs: Date.now() - startTime,
                inputTokens: 0,
                outputTokens: 0,
                totalTokens: 0,
                errorType: "double_failure",
              });

              const sseData = JSON.stringify({
                type: "content",
                text: fallback,
              });
              controller.enqueue(
                new TextEncoder().encode(`data: ${sseData}\n\n`),
              );

              const fSession = await getOrCreateSession(sessionId);
              const metadata: StreamMetadata = {
                stage: fSession.stage,
                stageIndex: [
                  "sapa",
                  "pembukaan",
                  "konsultasi",
                  "testimoni",
                  "promo",
                  "closing",
                  "penutup",
                ].indexOf(fSession.stage),
                intentScore: fSession.intentScore,
                skinProfile: fSession.skinProfile,
                painPoints: fSession.painPoints,
                objections: fSession.objections,
                lastTurnUsage: {
                  inputTokens: 0,
                  outputTokens: 0,
                  totalTokens: 0,
                },
                sessionUsageTotal: fSession.sessionUsageTotal,
                turnCount: fSession.turnCount,
                modelName: MODEL_NAME,
                flowControllerActive: true,
                guardrailsActive: false,
              };

              const metaSSE = JSON.stringify({ type: "metadata", ...metadata });
              controller.enqueue(
                new TextEncoder().encode(`data: ${metaSSE}\n\n`),
              );
              controller.enqueue(new TextEncoder().encode("data: [DONE]\n\n"));
              controller.close();
            }
          }
        },
      });

      return new NextResponse(stream, {
        headers: {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache",
          Connection: "keep-alive",
        },
      });
    } catch (error: unknown) {
      logger.error({ error, sessionId }, "Model init error");
      await recordError(sessionId);

      logRequest({
        sessionId,
        stage: freshSession.stage,
        intentScore: freshSession.intentScore,
        latencyMs: Date.now() - startTime,
        inputTokens: 0,
        outputTokens: 0,
        totalTokens: 0,
        errorType: "model_init",
      });

      return createSSEResponse(
        FALLBACK_MESSAGES.modelError,
        await getOrCreateSession(sessionId),
        { inputTokens: 0, outputTokens: 0, totalTokens: 0 },
      );
    }
  } catch (error: unknown) {
    logger.error({ error }, "Request parse error");
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}

// ─── Helper ────────────────────────────────────────────────────────────

function createSSEResponse(
  message: string,
  session: Awaited<ReturnType<typeof getOrCreateSession>>,
  turnUsage: TokenUsage,
) {
  const metadata: StreamMetadata = {
    stage: session.stage,
    stageIndex: [
      "sapa",
      "pembukaan",
      "konsultasi",
      "testimoni",
      "promo",
      "closing",
      "penutup",
    ].indexOf(session.stage),
    intentScore: session.intentScore,
    skinProfile: session.skinProfile,
    painPoints: session.painPoints,
    objections: session.objections,
    lastTurnUsage: turnUsage,
    sessionUsageTotal: session.sessionUsageTotal,
    turnCount: session.turnCount,
    modelName: MODEL_NAME,
    flowControllerActive: true,
    guardrailsActive: true,
  };

  const body = [
    `data: ${JSON.stringify({ type: "content", text: message })}\n\n`,
    `data: ${JSON.stringify({ type: "metadata", ...metadata })}\n\n`,
    `data: [DONE]\n\n`,
  ].join("");

  return new NextResponse(body, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}
