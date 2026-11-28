import type {
  MedusaNextFunction,
  MedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"

type RateLimitOptions = {
  windowMs: number
  max: number
  // Bucket key. Defaults to the client IP; authenticated routes should key by account.
  key?: (req: MedusaRequest) => string | undefined
}

type Bucket = { count: number; resetAt: number }

/**
 * Fixed-window limiter per client IP, for public write routes (newsletter,
 * contact). State is in memory, so it is per process and resets on restart:
 * enough to stop casual spam, not a replacement for an edge rate limiter.
 * Behind a reverse proxy `req.ip` is the proxy's address unless Express
 * `trust proxy` is configured, which would put every visitor in one bucket.
 */
export function rateLimit({ windowMs, max, key: keyOf }: RateLimitOptions) {
  const buckets = new Map<string, Bucket>()

  return (req: MedusaRequest, res: MedusaResponse, next: MedusaNextFunction) => {
    const now = Date.now()

    // Drop expired buckets so the map cannot grow without bound.
    if (buckets.size > 1000) {
      for (const [key, bucket] of buckets) {
        if (bucket.resetAt <= now) {
          buckets.delete(key)
        }
      }
    }

    const key = keyOf?.(req) ?? req.ip ?? "unknown"
    const bucket = buckets.get(key)

    if (!bucket || bucket.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + windowMs })
      return next()
    }

    if (bucket.count >= max) {
      res.setHeader("Retry-After", Math.ceil((bucket.resetAt - now) / 1000))
      return res.status(429).json({
        type: "too_many_requests",
        message: "Too many requests, please try again later.",
      })
    }

    bucket.count += 1
    return next()
  }
}
