// ─── Rate Limiting (Upstash + In-Memory Fallback) ─────────────────────

import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { logger } from "./logger";

const SESSION_MAX_TURNS = 20;

// ─── Upstash rate limiter (optional) ──────────────────────────────────

let ratelimit: Ratelimit | null = null;

try {
  if (
    process.env.UPSTASH_REDIS_REST_URL &&
    process.env.UPSTASH_REDIS_REST_TOKEN
  ) {
    ratelimit = new Ratelimit({
      redis: new Redis({
        url: process.env.UPSTASH_REDIS_REST_URL,
        token: process.env.UPSTASH_REDIS_REST_TOKEN,
      }),
      limiter: Ratelimit.slidingWindow(30, "5m"),
      analytics: true,
      prefix: "ratelimit:chat",
    });
    logger.info("Upstash rate limiter initialized");
  }
} catch (err) {
  logger.error({ err }, "Failed to initialize Upstash rate limiter");
}

// ─── In-Memory Fallback Rate Limiter ──────────────────────────────────

const IP_WINDOW_MS = 5 * 60 * 1000;
const IP_MAX_REQUESTS = 30;
const ipStore = new Map<string, number[]>();

if (typeof setInterval !== "undefined") {
  setInterval(() => {
    const now = Date.now();
    for (const [ip, timestamps] of ipStore) {
      const filtered = timestamps.filter((t) => now - t < IP_WINDOW_MS);
      if (filtered.length === 0) {
        ipStore.delete(ip);
      } else {
        ipStore.set(ip, filtered);
      }
    }
  }, 60 * 1000);
}

// ─── Public API ───────────────────────────────────────────────────────

export interface RateLimitResult {
  allowed: boolean;
  message?: string;
}

export async function checkRateLimit(
  ip: string,
  sessionTurnCount: number,
): Promise<RateLimitResult> {
  // Session turn limit
  if (sessionTurnCount >= SESSION_MAX_TURNS) {
    return {
      allowed: false,
      message: `Sesi ini sudah mencapai batas ${SESSION_MAX_TURNS} percakapan. Kamu bisa mulai sesi baru ya! 😊`,
    };
  }

  // Upstash rate limiter
  if (ratelimit) {
    try {
      const { success } = await ratelimit.limit(ip);
      if (!success) {
        return {
          allowed: false,
          message:
            "Terlalu banyak permintaan. Coba tunggu beberapa menit ya! 🙏",
        };
      }
      return { allowed: true };
    } catch (err) {
      logger.error({ err }, "Upstash ratelimit failed, falling back to memory");
    }
  }

  // In-memory fallback
  const now = Date.now();
  let timestamps = ipStore.get(ip) ?? [];
  timestamps = timestamps.filter((t) => now - t < IP_WINDOW_MS);

  if (timestamps.length >= IP_MAX_REQUESTS) {
    return {
      allowed: false,
      message: "Terlalu banyak permintaan. Coba tunggu beberapa menit ya! 🙏",
    };
  }

  timestamps.push(now);
  ipStore.set(ip, timestamps);
  return { allowed: true };
}
