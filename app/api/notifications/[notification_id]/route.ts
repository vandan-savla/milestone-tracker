import {
  json_response,
  validate,
  error_response,
  require_same_origin,
} from "@/server/http"
import { notification_id } from "@/server/input"
import { read_notification } from "@/server/models/notifications"
import { verified_session } from "@/server/services/authentication"

export async function PATCH(
  request: Request,
  context: RouteContext<"/api/notifications/[notification_id]">
) {
  try {
    require_same_origin(request)
    const { client, user } = await verified_session()
    return json_response(
      await read_notification(
        client,
        user.id,
        validate(notification_id, (await context.params).notification_id)
      )
    )
  } catch (error) {
    return error_response(error)
  }
}
