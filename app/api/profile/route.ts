import {
  json_response,
  validate,
  error_response,
  require_same_origin,
  limit_request_body,
} from "@/server/http"
import { profile_input } from "@/server/input"
import { update_profile } from "@/server/models/profiles"
import {
  ensure_profile,
  verified_session,
} from "@/server/services/authentication"

export async function GET() {
  try {
    const { client, user } = await verified_session()
    return json_response(await ensure_profile(client, user))
  } catch (error) {
    return error_response(error)
  }
}

export async function PATCH(request: Request) {
  try {
    require_same_origin(request)
    request = limit_request_body(request, 8192)
    const { client, user } = await verified_session()
    const input = validate(profile_input, await request.json())
    await ensure_profile(client, user)
    return json_response(await update_profile(client, user.id, input))
  } catch (error) {
    return error_response(error, request)
  }
}
