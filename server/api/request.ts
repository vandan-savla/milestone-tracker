import "server-only"
import { ApiError } from "@/server/api_error"

export function app_origin(request: Request) {
  if (process.env.APP_URL) return new URL(process.env.APP_URL).origin
  if (process.env.NODE_ENV === "production")
    throw new ApiError(
      503,
      "not_configured",
      "Application URL is not configured"
    )
  return new URL(request.url).origin
}

export function require_same_origin(request: Request) {
  const origin = request.headers.get("origin")
  if (
    origin
      ? origin !== app_origin(request)
      : request.headers.get("sec-fetch-site") === "cross-site"
  )
    throw new ApiError(
      403,
      "invalid_origin",
      "Cross-origin changes are not allowed"
    )
}

export function limit_request_body(
  request: Request,
  maxBytes = 262_144,
  bodyType = "application/json"
) {
  if (!request.body || request.headers.get("content-length") === "0")
    return request

  const contentType = request.headers
    .get("content-type")
    ?.split(";")[0]
    .trim()
    .toLowerCase()
  if (contentType !== bodyType)
    throw new ApiError(
      415,
      bodyType === "application/json"
        ? "json_required"
        : "invalid_content_type",
      `Use ${bodyType}`
    )

  const tooLarge = new ApiError(
    413,
    "payload_too_large",
    "The request body exceeds the size limit"
  )
  if (Number(request.headers.get("content-length")) > maxBytes) throw tooLarge

  let bytes = 0
  const body = request.body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        bytes += chunk.byteLength
        if (bytes > maxBytes) throw tooLarge
        controller.enqueue(chunk)
      },
    })
  )
  const init = {
    body,
    duplex: "half",
    method: request.method,
    headers: request.headers,
    signal: request.signal,
  }
  return new Request(request.url, init)
}
