import { app_origin } from "@/server/api/request"
import { error_response } from "@/server/api/response"
import { confirm_email } from "@/server/services/auth/authentication"

export async function GET(request: Request) {
  try {
    const redirect = new URL("/", app_origin(request))
    const confirmed = await confirm_email(new URL(request.url).searchParams)
    redirect.searchParams.set("auth", confirmed ? "confirmed" : "invalid")

    return new Response(null, {
      status: 303,
      headers: {
        Location: redirect.href,
        "Cache-Control": "private, no-store",
        "Referrer-Policy": "no-referrer",
      },
    })
  } catch (error) {
    return error_response(error)
  }
}
