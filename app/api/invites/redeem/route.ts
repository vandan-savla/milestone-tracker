import {
  json_response,
  validate,
  error_response,
  require_same_origin,
  limit_request_body,
} from "@/server/http"
import { redemption_input } from "@/server/input"
import {
  ensure_profile,
  verified_session,
} from "@/server/services/authentication"
import { redeem_invite } from "@/server/services/invitations"

export async function POST(request: Request) {
  try {
    require_same_origin(request)
    request = limit_request_body(request, 8192)
    const { client, user } = await verified_session()
    const { token } = validate(redemption_input, await request.json())
    await ensure_profile(client, user)
    return json_response({ projectId: await redeem_invite(user.id, token) })
  } catch (error) {
    return error_response(error, request)
  }
}
