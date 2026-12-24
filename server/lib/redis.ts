import { Redis } from "@upstash/redis";
import { Ratelimit } from "@upstash/ratelimit";

const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();

export const redis =
  url && token
    ? new Redis({
        url,
        token,
        automaticDeserialization: true,
        enableAutoPipelining: true,
      })
    : null;

export const createUpstashRatelimit = (
  prefix: string,
  limit: number,
  windowMs: number,
) => {
  if (!redis) return null;

  return new Ratelimit({
    redis,
    prefix,
    limiter: Ratelimit.slidingWindow(limit, `${Math.ceil(windowMs / 1000)} s`),
    analytics: true,
  });
};
