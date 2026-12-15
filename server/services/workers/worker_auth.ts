import "server-only"
import { timingSafeEqual } from "node:crypto"
import { ApiError } from "@/server/api_error"

export function require_worker_token(authorization: string | null) {
  const secret = process.env.CRON_SECRET
  if (!secret || secret.length < 32)
    throw new ApiError(
      503,
      "cron_not_configured",
      "The background worker is not configured"
    )

  const expected = Buffer.from(`Bearer ${secret}`)
  const supplied = Buffer.from(authorization ?? "")
  if (
    supplied.length !== expected.length ||
    !timingSafeEqual(supplied, expected)
  )
    throw new ApiError(
      401,
      "invalid_cron_token",
      "A valid worker token is required"
    )
}
