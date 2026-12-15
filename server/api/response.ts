import "server-only"
import { ZodError } from "zod"
import { ApiError } from "@/server/api_error"

export const response_headers = { "Cache-Control": "private, no-store" }

export function error_response(error: unknown, json_request?: Request) {
  if (error instanceof ZodError) {
    const details = error.issues.map(({ path, message }) => ({
      path: path.join("."),
      message,
    }))
    error = new ApiError(
      400,
      "invalid_input",
      "Check the supplied values",
      details
    )
  }
  if (
    error instanceof SyntaxError &&
    json_request &&
    (json_request.bodyUsed || !json_request.body)
  )
    error = new ApiError(
      400,
      "invalid_json",
      "The request body is not valid JSON"
    )

  if (!(error instanceof ApiError)) {
    console.error("API request failed", {
      name: error instanceof Error ? error.name : "UnknownError",
    })
    error = new ApiError(
      500,
      "internal_error",
      "The request could not be completed"
    )
  }
  const { status, code, message, details } = error as ApiError
  return Response.json(
    { error: { code, message, details } },
    { status, headers: response_headers }
  )
}
