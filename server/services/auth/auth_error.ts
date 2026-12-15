import "server-only"
import { ApiError } from "@/server/api_error"

export function auth_failure(
  error: { status?: number; code?: string; name?: string },
  status = 400
) {
  if (error.status === 429)
    return new ApiError(429, "rate_limited", "Wait and try again")
  if ((error.status ?? 0) >= 500 || error.name === "AuthRetryableFetchError") {
    return new ApiError(
      503,
      "auth_unavailable",
      "Authentication is temporarily unavailable"
    )
  }
  if (error.code === "email_not_confirmed")
    return new ApiError(
      403,
      "email_unverified",
      "Confirm your email before signing in"
    )
  return new ApiError(
    status,
    "auth_failed",
    status === 401 ? "Sign-in failed" : "Authentication could not complete"
  )
}
