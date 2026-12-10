import {
  ApiError,
  app_origin,
  json_response,
  validate,
  error_response,
  require_same_origin,
  limit_request_body,
} from "@/server/http"
import { sign_in_input, sign_up_input } from "@/server/input"
import {
  ensure_profile,
  sign_in,
  sign_out,
  sign_up,
  verified_session,
} from "@/server/services/authentication"

export async function GET(
  _request: Request,
  context: RouteContext<"/api/auth/[action]">
) {
  try {
    if ((await context.params).action !== "session")
      throw new ApiError(404, "not_found", "Auth route not found")
    const { client, user } = await verified_session()
    return json_response({
      user: { id: user.id, email: user.email },
      profile: await ensure_profile(client, user),
    })
  } catch (error) {
    return error_response(error)
  }
}

export async function POST(
  request: Request,
  context: RouteContext<"/api/auth/[action]">
) {
  try {
    require_same_origin(request)
    request = limit_request_body(request, 8192)
    const { action } = await context.params

    if (action === "sign-up") {
      const input = validate(sign_up_input, await request.json())
      await sign_up(input, new URL("/auth/callback", app_origin(request)).href)
      return json_response({ accepted: true }, 202)
    }

    if (action === "sign-in") {
      const input = validate(sign_in_input, await request.json())
      return json_response(await sign_in(input))
    }

    if (action === "sign-out") {
      await sign_out()
      return json_response({ signedOut: true })
    }

    throw new ApiError(404, "not_found", "Auth route not found")
  } catch (error) {
    return error_response(error, request)
  }
}
