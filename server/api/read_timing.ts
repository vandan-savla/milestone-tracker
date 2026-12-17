import "server-only"
import { response_headers } from "./response"

export function read_timing_headers(auth_ms: number, data_ms: number) {
  if (process.env.API_TIMING !== "1") return response_headers

  return {
    ...response_headers,
    "Server-Timing": `auth;dur=${auth_ms.toFixed(1)}, data;dur=${data_ms.toFixed(1)}`,
  }
}
