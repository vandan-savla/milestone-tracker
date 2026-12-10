import {
  json_response,
  validate,
  error_response,
  require_same_origin,
} from "@/server/http"
import { notification_id, page_limit } from "@/server/input"
import {
  list_notifications,
  read_all_notifications,
} from "@/server/models/notifications"
import { verified_session } from "@/server/services/authentication"

export async function GET(request: Request) {
  try {
    const { client, user } = await verified_session()
    const params = new URL(request.url).searchParams
    const limit = validate(page_limit, params.get("limit") ?? undefined)
    const before = validate(
      notification_id.optional(),
      params.get("before") ?? undefined
    )
    return json_response(
      await list_notifications(client, user.id, limit, before)
    )
  } catch (error) {
    return error_response(error)
  }
}

export async function PATCH(request: Request) {
  try {
    require_same_origin(request)
    const { client, user } = await verified_session()
    return json_response(await read_all_notifications(client, user.id))
  } catch (error) {
    return error_response(error)
  }
}
